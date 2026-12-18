import * as THREE from 'three'

// A shared procedural finish keeps the same material scale across room seams.
export const view={value:new THREE.Vector4(0,0,0,0)}
export const cameraDir={value:new THREE.Vector2(0,1)}
export function surface(plan,props){
  const material=new THREE.MeshBasicMaterial({vertexColors:true})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{planMap:{value:plan.map},frame:{value:plan.frame},shot:view,forward:cameraDir})
    const layer=props?'const float layerID=0.;':'attribute float layerID;'
    shader.vertexShader=layer+'varying float role; varying vec3 wp; varying vec3 faceN; uniform vec4 shot; uniform vec2 forward;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      role=layerID;
      wp=(instanceMatrix*vec4(position,1.)).xyz;
      faceN=normalize(mat3(instanceMatrix)*normal);
      vec2 diff=instanceMatrix[3].xz-shot.xy;
      float front=mod(role,2.)>.5 ? diff.y*sign(forward.y):diff.x*sign(forward.x);
      float facing=mod(role,2.)>.5 ? abs(forward.y):abs(forward.x);
      float cut=step(.11,facing)*smoothstep(.105,.28,front/max(1.,shot.z))*shot.w;
      if(role>0. && role<9.){
        if(role>4. && cut>.08) role=-1.;
        if(role>2. && role<5. && (cut>.2 || shot.w<.05) && instanceMatrix[3].y>1.) role=-1.;
        transformed.y-=wp.y*cut*.92/max(.0001,instanceMatrix[1].y);
      }
      if(role==9. && shot.w>.35)role=-1.;
      if((role==10. || role==11.) && dot(diff,forward)>-shot.z*.26)role=-1.;
    `)
    shader.fragmentShader=`
      varying float role;
      varying vec3 wp;
      varying vec3 faceN;
      uniform sampler2D planMap;
      uniform vec4 frame,shot;
      uniform vec2 forward;
      float hash12(vec2 p) {
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float n2(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),
                   mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);
      }
      float pattern(vec2 p){
        vec2 t=fract(p*vec2(6.6,4.4))-.5;
        float leaf=abs(t.x)+abs(t.y)*.75;
        return smoothstep(.29,.33,leaf)-smoothstep(.37,.40,leaf)
          +.63*(1.-smoothstep(.0,.15,leaf));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(role<0.)discard;
      vec2 uv=(wp.xz-frame.xy)/frame.zw;
      vec4 ink=texture2D(planMap,uv);
      float closeup=1.-smoothstep(20.,98.,shot.z);
      vec3 base=diffuseColor.rgb;
      float lamp=ink.g;
      float scale=1.;
      float height=wp.y;
      vec2 st=vec2(wp.x+wp.z,wp.y);
      float grain=hash12(gl_FragCoord.xy)-.5;
      vec2 q=abs(faceN.y)>.5?wp.xz:st;
      float patina=(n2(q*1.7)*.52+n2(q*6.)*.3+n2(q*24.)*.18)-.5;
      float weather=1.+patina*.51+grain*.117;
      vec3 lightTint=vec3(1.,.92,.76);
      float sheen=0.;
      if (${props?'true':'false'}) {
        scale=(.26+.86*lamp+.35*ink.a)*(.63+.37*smoothstep(.0,.45,wp.y));
        scale*=.80+.29*n2(q*vec2(6.,65.));
        sheen=.033*pow(max(dot(normalize(faceN),normalize(vec3(.3,1.,.5))),0.),8.);
      } else if ((wp.y<.164 && faceN.y>.8) || role==12.) {
        float finish=1.;
        if(ink.b>.17 && ink.b<.34){
          vec2 tile=wp.xz*2.5;
          finish=.78+.22*mod(floor(tile.x)+floor(tile.y),2.);
          finish-=.32*step(.95,max(fract(tile.x),fract(tile.y)));
        } else if (ink.b>.49 && ink.b<.75) {
          vec2 tile=wp.xz*3.8;
          finish=.83+.17*hash12(floor(tile));
          finish-=.35*step(.932,max(fract(tile.x),fract(tile.y)));
          lightTint=vec3(.76,.92,1.);
          if(wp.y>.092){
            finish*=.66+.09*sin(wp.x*17.+sin(wp.z*6.));
            sheen=.1*pow(ink.g,4.)*(.8+.3*sin(wp.z*60.+3.*n2(wp.xz*10.)));
          }else sheen=.125*pow(ink.g,5.)*weather;
        } else {
          finish=.89+.11*hash12(floor(wp.xz*1.25));
          finish+=.25*(hash12(floor(wp.xz*95.))-.5);
          finish+=.064*sin(wp.x*99.)*sin(wp.z*99.);
          if(ink.b>.8)finish-=.24*pattern(wp.xz);
        }
        scale=(.13+lamp*.60+ink.a*.53)*finish;
        scale*=1.-.92*ink.r;
      } else if(abs(faceN.y)<.35) {
        float u=wp.x+wp.z;
        float paper=pattern(st);
        float pool=step(base.r,base.b+.014)*step(.24,base.g);
        float lower=1.-.54*exp(-3.*max(0.,height-.12));
        float edge=1.-.22*smoothstep(2.15,3.01,height);
        float halo=ink.a*exp(-1.32*abs(height-2.25));
        float strip=step(.991,fract(u*1.55));
        scale=(.28+.44*lamp+.52*ink.a+halo*1.16)*lower*edge;
        scale*=1.-.29*paper-.118*strip;
        if(pool>.5){
          scale*=1.-.4*step(.95,max(fract(u*5.),fract(height*5.)));
          if(abs(height-1.25)<.093) scale*=.37;
          lightTint=vec3(.8,.95,1.);
        }
        if(base.r>base.g*3.2 && abs(height-.91)<.092)base+=vec3(.12,.085,.04);
        if(height<.66 && patina<-.09) scale*=.74;
      } else if(height>1.6) {
        scale=.56;
      }
      vec3 shaded=base*weather*scale*lightTint+sheen*lightTint;
      float depth=dot(wp.xz-shot.xy,forward)/max(1.,shot.z);
      float air=clamp(.011-depth*.089,0.,.105)*shot.w;
      shaded+=vec3(.88,.65,.35)*(air+.016*ink.a);
      diffuseColor.rgb=mix(base*(1.-ink.r*.63)*(.76+.43*lamp),shaded,closeup);
      if(role==7. || role==8. || role==11.)diffuseColor.rgb=vec3(1.,.91,.61);
      if(role==10.)diffuseColor.rgb=vec3(.18,.13,.08);
    `)
  }
  material.customProgramCacheKey=()=>String(props)
  return material
}

// Camera-facing, depth-tested light scatter. Each quad shares the wall's
// cut direction so a hidden wall never leaves its light source in midair.
export function lampGlow(lamps){
  const geo=new THREE.PlaneGeometry(1,1)
  const material=new THREE.ShaderMaterial({
    uniforms:{shot:view,forward:cameraDir},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    vertexShader:`
      uniform vec4 shot;
      uniform vec2 forward;
      varying vec2 delta;
      varying float gain;
      varying vec3 tint;
      void main(){
        vec3 p=instanceMatrix[3].xyz;
        vec2 dir=instanceMatrix[0].xz;
        float face=dot(dir,forward);
        float front=dot(p.xz-shot.xy,dir)*sign(face);
        gain=step(.05,face)*(1.-smoothstep(.08,.12,front/shot.z))*shot.w;
        tint=instanceColor;
        vec4 center=modelViewMatrix*vec4(p,1.);
        center.xy+=position.xy*vec2(4.6,3.8);
        center.z+=.22;
        gl_Position=projectionMatrix*center;
        delta=position.xy*2.;
      }`,
    fragmentShader:`
      varying vec2 delta;
      varying float gain;
      varying vec3 tint;
      void main(){
        float r=dot(delta,delta);
        float v=.066*exp(-5.3*r)+.19*exp(-31.*r)+.31*exp(-160.*r);
        gl_FragColor=vec4(tint*gain*v,1.);
      }`
  })
  const fixtures=lamps.filter(l=>l.mount)
  const mesh=new THREE.InstancedMesh(geo,material,fixtures.length)
  fixtures.forEach((l,i)=>{
    const a=l.turn*Math.PI/2
    const dir=new THREE.Vector3(Math.sin(a),0,Math.cos(a))
    const t=new THREE.Matrix4().makeRotationY(a-Math.PI/2)
    t.setPosition(l.x+.16*dir.x,l.y,l.z+.16*dir.z)
    mesh.setMatrixAt(i,t)
    mesh.setColorAt(i,new THREE.Color(l.tint==='cool'?'#c6e3f3':l.tint==='red'?'#ffad7b':'#ffcf85'))
  })
  return mesh
}
