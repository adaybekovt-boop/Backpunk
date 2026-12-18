import * as THREE from 'three'
import {view,cameraDir} from './material.js'
import {env} from './render/lighting.js'

// Render settings the game can change at runtime (see docs/visuals.md).
export const quality={scale:1,samples:4,bloom:.5,grain:.016,exposure:1.0,tint:new THREE.Color(.98,1,.86),saturation:.86}

const passVS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const downFS=`
uniform sampler2D src;uniform vec2 texel;uniform float threshold;varying vec2 vUv;
vec3 s(vec2 o){return texture2D(src,vUv+o*texel).rgb;}
void main(){
  vec3 c=s(vec2(0))*.5+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;
  if(threshold>0.){float l=max(c.r,max(c.g,c.b));float k=clamp((l-threshold)/(threshold*.8),0.,1.);c*=k*k*(3.-2.*k);c=min(c,vec3(40.));}
  gl_FragColor=vec4(c,1.);
}`
const upFS=`
uniform sampler2D src,base;uniform vec2 texel;uniform float radius;varying vec2 vUv;
void main(){
  vec3 c=vec3(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){float w=(i==0?2.:1.)*(j==0?2.:1.);c+=texture2D(src,vUv+vec2(i,j)*texel*radius).rgb*w;}
  gl_FragColor=vec4(texture2D(base,vUv).rgb+c/16.,1.);
}`
const finalFS=`
uniform sampler2D image,bloom;
uniform vec2 px;
uniform float amount,time,bloomGain,grain,exposure,saturation;uniform vec3 tint;
varying vec2 vUv;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 aces(vec3 v){
  const mat3 i=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  v=i*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(o*v,0.,1.);
}
void main(){
  vec2 c=vUv-.5;
  float edge=dot(c,c);
  vec2 shift=c*edge*.006*amount;
  vec3 col=vec3(texture2D(image,vUv+shift).r,texture2D(image,vUv).g,texture2D(image,vUv-shift).b);
  vec3 b=texture2D(bloom,vUv).rgb;
  col+=b*bloomGain;
  col*=exposure;
  col=aces(col);
  float l=dot(col,vec3(.299,.587,.114));
  col=mix(vec3(l),col,saturation);                                  // muted, filmic
  col*=tint;                                   // yellow-olive cast
  col+=vec3(.012,.010,.007)*(1.-l);                          // lifted, smoky blacks
  float vig=smoothstep(.95,.18,length(c*vec2(1.05,1.)));
  col*=mix(1.,.22+.78*vig,.4+.55*amount);
  float g=hash(gl_FragCoord.xy+fract(time*7.31)*311.)-.5;
  col+=g*grain*(1.-.6*l);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
  #include <colorspace_fragment>
}`

function pass(fs,uniforms){
  const m=new THREE.ShaderMaterial({uniforms,vertexShader:passVS,fragmentShader:fs,depthTest:false,depthWrite:false})
  const s=new THREE.Scene()
  const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m)
  q.frustumCulled=false
  s.add(q)
  return {scene:s,uniforms}
}

export function atmosphere(renderer,scene,camera,mounted){
  renderer.toneMapping=THREE.NoToneMapping
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:quality.samples})
  const levels=6
  const mips=Array.from({length:levels},()=>new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false}))
  const ups=Array.from({length:levels-1},()=>new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false}))
  const down=pass(downFS,{src:{value:null},texel:{value:new THREE.Vector2()},threshold:{value:0}})
  const up=pass(upFS,{src:{value:null},base:{value:null},texel:{value:new THREE.Vector2()},radius:{value:1}})
  const final=pass(finalFS,{image:{value:target.texture},bloom:{value:null},px:{value:new THREE.Vector2()},
    amount:{value:0},time:{value:0},tint:{value:quality.tint},saturation:{value:quality.saturation},bloomGain:{value:quality.bloom},grain:{value:quality.grain},exposure:{value:quality.exposure}})
  const ortho=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const size=new THREE.Vector2()
  let w0=0,h0=0
  function resize(w,h){
    if(w===w0&&h===h0)return
    w0=w;h0=h
    target.setSize(w,h)
    let mw=w>>1,mh=h>>1
    for(let i=0;i<levels;i++){mips[i].setSize(Math.max(1,mw),Math.max(1,mh));if(i<levels-1)ups[i].setSize(Math.max(1,mw),Math.max(1,mh));mw>>=1;mh>>=1}
  }
  // o (game view): closeup 0..1 (lamp glows, mounted lamps), haze 0..1, grade 0..1 (vignette and fringe).
  return (x,z,span,angle,yaw,o=null)=>{
    const amount=o?o.closeup:1-THREE.MathUtils.smoothstep(span,15,50)
    // The game camera looks straight down (angle 0) at spans 9-120: keep haze and grade on
    // at play zoom, fade them out toward the whole-map view.
    const mood=o?o.haze:angle?0:.75*(1-THREE.MathUtils.smoothstep(span,60,130))
    env.hazeGain.value=o?o.haze:-1
    env.mood.value=mood
    view.value.set(x,z,span,o||angle ? amount:0)
    cameraDir.value.set(Math.sin(yaw),Math.cos(yaw))
    env.toCam.value.set(Math.sin(angle)*Math.sin(yaw),Math.cos(angle),Math.sin(angle)*Math.cos(yaw))
    env.time.value=performance.now()/1000
    mounted.visible=amount>.2
    renderer.getDrawingBufferSize(size)
    if(target.samples!==quality.samples){target.samples=quality.samples;target.dispose()}
    resize(Math.round(size.x*quality.scale),Math.round(size.y*quality.scale))
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    // Bloom: threshold into half size, five downsamples, tent-filtered upsamples.
    let src=target.texture
    if(quality.bloom>0){
    for(let i=0;i<levels;i++){
      down.uniforms.src.value=src
      down.uniforms.texel.value.set(1/mips[i].width,1/mips[i].height)
      down.uniforms.threshold.value=i===0?1.1:0
      renderer.setRenderTarget(mips[i]);renderer.render(down.scene,ortho)
      src=mips[i].texture
    }
    for(let i=levels-2;i>=0;i--){
      up.uniforms.src.value=src
      up.uniforms.base.value=mips[i].texture
      up.uniforms.texel.value.set(1/mips[i].width,1/mips[i].height)
      renderer.setRenderTarget(ups[i]);renderer.render(up.scene,ortho)
      src=ups[i].texture
    }
    }
    const u=final.uniforms
    u.bloom.value=src
    u.px.value.set(1/size.x,1/size.y)
    u.amount.value=o?o.grade:angle?amount:mood*.8
    u.time.value=env.time.value
    u.saturation.value=quality.saturation;u.bloomGain.value=quality.bloom;u.grain.value=quality.grain;u.exposure.value=quality.exposure
    renderer.setRenderTarget(null)
    renderer.render(final.scene,ortho)
  }
}
