import * as THREE from 'three'

// Shared state for every lit material: the baked light, the camera framing for fog,
// time for drifting haze. Uniform objects are shared, so one update reaches all materials.
export const env={
  bakeIrr:{value:null},bakeDir:{value:null},bakeBounce:{value:null},
  bakeFrame:{value:new THREE.Vector4(0,0,1,1)},
  shot:{value:new THREE.Vector4(0,0,15,1)},
  mood:{value:0},                                 // haze strength for the straight-down camera, 0..1     // focus x, z, span (m), close-up amount 0..1
  toCam:{value:new THREE.Vector3(0,1,0)},       // unit vector from scene toward the camera
  time:{value:0},
  fog:{value:new THREE.Vector4(.9,.032,.022,.018)}, // density, base colour rgb (linear)
  bounceGain:{value:.55},
  ambient:{value:new THREE.Color(.006,.0052,.0042)},
  lift:{value:.006},
  bakeOcc:{value:null},bakeK:{value:4},
  // Up to four dynamic fires: position + reach, colour * intensity. Fixed count, no recompiles.
  fireP:{value:[0,1,2,3].map(()=>new THREE.Vector4(0,-100,0,1))},
  fireC:{value:[0,1,2,3].map(()=>new THREE.Vector3())},
  // Wall shadows of each fire, worked out once per fire position (see fireShadows below):
  // a 2 x 2 atlas, one square of FIRE_N texels over FIRE_REACH m around each fire.
  fireVis:{value:null},
  // Game view (see src/game/render.js). wallCut: height walls are cut to, 0 = off.
  wallCut:{value:0},
  hazeGain:{value:-1},                             // >=0 overrides the haze strength
  // Peek holes: things between the camera and these points (xyz, radius) are dithered away.
  peek:{value:Array.from({length:16},()=>new THREE.Vector4(0,-100,0,1))},
  peekN:{value:0},
  // Fog of war: R = how well a room is known, laid over the bake frame.
  exploredMap:{value:white()},
}
export const MAX_FIRES=4
export const FIRE_REACH=9, FIRE_N=128
// Shadows of the fires: for every texel near a fire, how much of the straight line to the fire
// is clear of walls, marched through the bake's wall map exactly as the shader used to do per pixel.
const fireAtlas=new Uint8Array(4*FIRE_N*FIRE_N).fill(255)
const fireAt=[]
export function fireShadows(slot,x,z){
  const prev=fireAt[slot]
  if(prev&&Math.abs(prev[0]-x)<.01&&Math.abs(prev[1]-z)<.01)return
  fireAt[slot]=[x,z]
  const occ=env.bakeOcc.value?.image,frame=env.bakeFrame.value
  if(!env.fireVis.value){
    const t=new THREE.DataTexture(fireAtlas,2*FIRE_N,2*FIRE_N,THREE.RedFormat)
    t.magFilter=t.minFilter=THREE.LinearFilter
    t.unpackAlignment=1
    env.fireVis.value=t
  }
  const ox=(slot%2)*FIRE_N,oy=(slot>>1)*FIRE_N,W=2*FIRE_N
  const sample=(px,pz)=>{
    if(!occ)return 0
    const u=(px-frame.x)/frame.z*occ.width-.5,v=(pz-frame.y)/frame.w*occ.height-.5
    const i=Math.floor(u),j=Math.floor(v),fu=u-i,fv=v-j
    const at=(a,b)=>occ.data[Math.min(occ.height-1,Math.max(0,b))*occ.width+Math.min(occ.width-1,Math.max(0,a))]/255
    return (at(i,j)*(1-fu)+at(i+1,j)*fu)*(1-fv)+(at(i,j+1)*(1-fu)+at(i+1,j+1)*fu)*fv
  }
  for(let j=0;j<FIRE_N;j++)for(let i=0;i<FIRE_N;i++){
    const ax=x+(i/(FIRE_N-1)-.5)*2*FIRE_REACH,az=z+(j/(FIRE_N-1)-.5)*2*FIRE_REACH
    let vis=1
    for(let s=1;s<24&&vis>.002;s++){const t=s/24;vis*=1-sample(ax+(x-ax)*t,az+(z-az)*t)}
    fireAtlas[(oy+j)*W+ox+i]=Math.round(vis*255)
  }
  env.fireVis.value.needsUpdate=true
}
export const MAX_PEEK=16
function white(){const t=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);t.needsUpdate=true;return t}

export function setBake(bake){
  env.bakeIrr.value=bake.irradiance
  env.bakeDir.value=bake.direction
  env.bakeBounce.value=bake.bounce
  env.bakeFrame.value.copy(bake.frame)
  env.bakeOcc.value=bake.occupancy
  env.bakeK.value=bake.k
}

const pars=`
uniform sampler2D bakeIrr,bakeDir,bakeBounce,bakeOcc,fireVis;
uniform vec4 fireP[4];
uniform vec3 fireC[4];
uniform float bakeK;
uniform vec4 bakeFrame,shot,fog;
uniform float mood,hazeGain;
uniform vec4 peek[16];
uniform int peekN;
uniform sampler2D exploredMap;
uniform vec3 toCam,ambient;
uniform float time,bounceGain,lift;
varying vec3 vBakeWP;
float bakeOcclusion=1.;
float hazeHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hazeNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hazeHash(i),hazeHash(i+vec2(1,0)),f.x),mix(hazeHash(i+vec2(0,1)),hazeHash(i+vec2(1,1)),f.x),f.y);}
vec2 bakeUV(vec2 xz){return (xz-bakeFrame.xy)/bakeFrame.zw;}
// Dense, slow haze. Thicker away from the focus and below it, lit from inside by the baked light.
vec3 applyHaze(vec3 col,vec3 wp){
  float k=hazeGain>=0.?hazeGain:max(shot.w,mood);
  if(k<.001)return col;
  vec3 focus=vec3(shot.x,0.,shot.y);
  float behind=max(0.,-dot(wp-focus,toCam));
  float rad=length(wp.xz-shot.xy)/max(shot.z,1.);
  vec2 drift=vec2(time*.05,time*.031);
  float n=hazeNoise(wp.xz*.21+drift)*.6+hazeNoise(wp.xz*.63-drift*1.7)*.4;
  float depth=.1+behind*.1+smoothstep(.15,.85,rad)*2.4+max(0.,wp.y-2.4)*.06;
  float amount=1.-exp(-fog.x*depth*(.62+.76*n));
  vec3 lit=texture2D(bakeBounce,bakeUV(wp.xz)).rgb;
  vec3 haze=fog.yzw*(.7+.6*n)+lit*.035*(.5+n);
  return mix(col,haze,clamp(amount,0.,.97)*k);
}
`

// Adds baked lighting and haze to a MeshStandardMaterial (or anything built on its shader).
// The baked light acts as one virtual lamp per texel, so normal maps and roughness respond to it.
export function lit(material,{haze=true,key='',lift=false,peek=!lift}={}){
  if(material.userData.lit)return material
  material.userData.lit=true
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
      .replace('void main() {',pars+`
void main() {
  ${peek?`if(peekN>0){
    vec3 rd=normalize(vBakeWP-cameraPosition);
    float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    for(int i=0;i<16;i++){
      if(i>=peekN)break;
      vec3 d=peek[i].xyz-vBakeWP;
      float t=dot(d,rd);
      if(t<.4)continue;
      float r=length(d-rd*t);
      float open=(1.-smoothstep(peek[i].w*.55,peek[i].w,r))*smoothstep(.4,.95,t);
      if(open>ign+.02)discard;
    }
  }`:''}`)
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
        vec3 bounceLight=texture2D(bakeBounce,uv).rgb*bounceGain;
        irradiance+=bounceLight+ambient;
        // No environment map: metals and glossy tops reflect the room's own bounce light.
        radiance+=bounceLight*1.8+ambient*3.;
        // Fires: wall-aware point lights, marched through the same wall map as the bake.
        for(int i=0;i<4;i++){
          vec3 F=fireP[i].xyz-vBakeWP;
          float fd=length(F);
          if(fireC[i].r<=0. || fd>fireP[i].w)continue;
          vec2 a=vBakeWP.xz+gW.xz*.2;
          vec2 local=clamp((a-fireP[i].xz)/${(2*FIRE_REACH).toFixed(1)}+.5,0.,1.)*${FIRE_N-1}.+.5;
          float vis=texture2D(fireVis,(vec2(float(i-(i/2)*2),float(i/2))*${FIRE_N}.+local)/${2*FIRE_N}.).r;
          IncidentLight fl;
          float win=1.-smoothstep(fireP[i].w*.6,fireP[i].w,fd);
          fl.color=fireC[i]*vis*win/(fd*fd+.35);
          fl.direction=normalize((viewMatrix*vec4(F,0.)).xyz);
          fl.visible=true;
          RE_Direct(fl,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        }
      }`)
      .replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse*=bakeOcclusion;
      ${lift?'reflectedLight.indirectDiffuse+=diffuseColor.rgb*lift;':''}
      reflectedLight.directDiffuse*=mix(1.,bakeOcclusion,.6);`)
      .replace('#include <fog_fragment>',`#include <fog_fragment>
      ${haze?'gl_FragColor.rgb=applyHaze(gl_FragColor.rgb,vBakeWP);':''}
      {
        vec3 gN=normalize(inverseTransformDirection(nonPerturbedNormal,viewMatrix));
        float seen=texture2D(exploredMap,bakeUV(vBakeWP.xz+gN.xz*.4)).r;
        gl_FragColor.rgb=mix(gl_FragColor.rgb*vec3(.3,.29,.27)+vec3(.0035,.0032,.0028),gl_FragColor.rgb,seen);
      }`)
  }
  const prevKey=material.customProgramCacheKey?.bind(material)
  material.customProgramCacheKey=()=>(prevKey?prevKey():'')+'|lit'+key+haze+lift+peek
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
