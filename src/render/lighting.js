import * as THREE from 'three'

// Shared state for every lit material: the baked light, the camera framing for fog,
// time for drifting haze. Uniform objects are shared, so one update reaches all materials.
export const env={
  bakeIrr:{value:null},bakeDir:{value:null},bakeBounce:{value:null},
  bakeFrame:{value:new THREE.Vector4(0,0,1,1)},
  shot:{value:new THREE.Vector4(0,0,15,1)},     // focus x, z, span (m), close-up amount 0..1
  toCam:{value:new THREE.Vector3(0,1,0)},       // unit vector from scene toward the camera
  time:{value:0},
  fog:{value:new THREE.Vector4(.9,.032,.022,.018)}, // density, base colour rgb (linear)
  bounceGain:{value:.55},
  ambient:{value:new THREE.Color(.006,.0052,.0042)},
}

export function setBake(bake){
  env.bakeIrr.value=bake.irradiance
  env.bakeDir.value=bake.direction
  env.bakeBounce.value=bake.bounce
  env.bakeFrame.value.copy(bake.frame)
}

const pars=`
uniform sampler2D bakeIrr,bakeDir,bakeBounce;
uniform vec4 bakeFrame,shot,fog;
uniform vec3 toCam,ambient;
uniform float time,bounceGain;
varying vec3 vBakeWP;
float bakeOcclusion=1.;
float hazeHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hazeNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hazeHash(i),hazeHash(i+vec2(1,0)),f.x),mix(hazeHash(i+vec2(0,1)),hazeHash(i+vec2(1,1)),f.x),f.y);}
vec2 bakeUV(vec2 xz){return (xz-bakeFrame.xy)/bakeFrame.zw;}
// Dense, slow haze. Thicker away from the focus and below it, lit from inside by the baked light.
vec3 applyHaze(vec3 col,vec3 wp){
  if(shot.w<.001)return col;
  vec3 focus=vec3(shot.x,0.,shot.y);
  float behind=max(0.,-dot(wp-focus,toCam));
  float rad=length(wp.xz-shot.xy)/max(shot.z,1.);
  vec2 drift=vec2(time*.05,time*.031);
  float n=hazeNoise(wp.xz*.21+drift)*.6+hazeNoise(wp.xz*.63-drift*1.7)*.4;
  float depth=behind*.075+smoothstep(.22,1.05,rad)*1.9+max(0.,wp.y-2.4)*.05;
  float amount=1.-exp(-fog.x*depth*(.62+.76*n));
  vec3 lit=texture2D(bakeBounce,bakeUV(wp.xz)).rgb;
  vec3 haze=fog.yzw*(.8+.5*n)+lit*.011*(.55+.9*n);
  return mix(col,haze,clamp(amount,0.,.97)*shot.w);
}
`

// Adds baked lighting and haze to a MeshStandardMaterial (or anything built on its shader).
// The baked light acts as one virtual lamp per texel, so normal maps and roughness respond to it.
export function lit(material,{haze=true,key=''}={}){
  const prev=material.onBeforeCompile
  material.onBeforeCompile=(shader,renderer)=>{
    prev?.call(material,shader,renderer)
    Object.assign(shader.uniforms,env)
    shader.vertexShader='varying vec3 vBakeWP;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 bakeW=vec4(transformed,1.);
      #ifdef USE_BATCHING
        bakeW=batchingMatrix*bakeW;
      #endif
      #ifdef USE_INSTANCING
        bakeW=instanceMatrix*bakeW;
      #endif
      vBakeWP=(modelMatrix*bakeW).xyz;`)
    shader.fragmentShader=shader.fragmentShader
      .replace('void main() {',pars+'\nvoid main() {')
      .replace('#include <lights_fragment_begin>',`
      #include <lights_fragment_begin>
      {
        vec3 gW=normalize(inverseTransformDirection(nonPerturbedNormal,viewMatrix));
        vec2 uv=bakeUV(vBakeWP.xz+gW.xz*.34);
        vec3 E0=texture2D(bakeIrr,uv).rgb;
        vec4 D=texture2D(bakeDir,uv);
        vec2 off=D.w>1e-6?D.xy/D.w:vec2(0.);
        float H=D.w>1e-6?clamp(D.z/D.w,1.5,6.):3.;
        vec3 Lw=vec3(off.x,H-vBakeWP.y,off.y);
        float d2=max(dot(Lw,Lw),.35);
        float d0=dot(off,off)+H*H;
        float d=sqrt(d2);
        float emit=mix(.38,1.,clamp((H-vBakeWP.y)/d,0.,1.));
        vec3 E=E0*(d0*d0/(H*H))*emit/d2;
        E=min(E,E0*5.+.4);
        IncidentLight baked;
        baked.color=E;
        baked.direction=normalize((viewMatrix*vec4(Lw,0.)).xyz);
        baked.visible=true;
        RE_Direct(baked,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        irradiance+=texture2D(bakeBounce,uv).rgb*bounceGain+ambient;
      }`)
      .replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse*=bakeOcclusion;
      reflectedLight.directDiffuse*=mix(1.,bakeOcclusion,.6);`)
      .replace('#include <fog_fragment>',`#include <fog_fragment>
      ${haze?'gl_FragColor.rgb=applyHaze(gl_FragColor.rgb,vBakeWP);':''}`)
  }
  const prevKey=material.customProgramCacheKey?.bind(material)
  material.customProgramCacheKey=()=>(prevKey?prevKey():'')+'|lit'+key+haze
  return material
}

// Cheap round contact shadow for moving things (people, carried items).
let blobGeo,blobMat
export function blobShadow(radius=.42,strength=.55){
  blobGeo??=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  blobMat??=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{strength:{value:strength}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform float strength;varying vec2 vUv;void main(){float r=length(vUv-.5)*2.;gl_FragColor=vec4(0.,0.,0.,strength*pow(1.-clamp(r,0.,1.),1.6));}'
  })
  const m=new THREE.Mesh(blobGeo,blobMat)
  m.scale.set(radius*2,1,radius*2)
  m.position.y=.012
  m.renderOrder=1
  m.name='shadow'
  return m
}
