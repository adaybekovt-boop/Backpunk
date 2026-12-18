import * as THREE from 'three'
import {view,cameraDir} from './material.js'

export function atmosphere(renderer,scene,camera,mounted){
  const target=new THREE.WebGLRenderTarget(1,1,{samples:4})
  const screen=new THREE.Scene(),ortho=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={image:{value:target.texture},px:{value:new THREE.Vector2()},amount:{value:0}}
  screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    varying vec2 v;
    uniform sampler2D image;
    uniform vec2 px;
    uniform float amount;
    float hash(vec2 p){
      vec3 q=fract(vec3(p.xyx)*.1031);
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float cloud(vec2 p){
      vec2 f=fract(p);p=floor(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+vec2(1,1)),f.x),f.y);
    }
    void main(){
      vec3 col=texture2D(image,v).rgb;
      vec2 point=(v-.5)*vec2(1.04,1.);
      float fog=cloud(v*6.)*.51+cloud(v*15.)*.31+cloud(v*31.)*.18;
      float ring=length(point)+.23*(fog-.5);
      float edge=smoothstep(.175,.605,ring);
      float glow=0.;
      vec2 stepDir=vec2(.001,0.);
      for(int i=0;i<24;i++){
        stepDir=mat2(-.7374,.6755,-.6755,-.7374)*stepDir;
        vec2 off=stepDir*(1.+float(i)*float(i)*.046)*vec2(px.x/px.y,1.);
        vec3 nearby=texture2D(image,v+off).rgb;
        glow+=max(0.,nearby.g-.48);
      }
      col+=vec3(1.,.76,.38)*glow*.046;
      col=mix(col,vec3(.012,.009,.006)*(.7+fog*.68),amount*edge*.989);
      col+=vec3(.009,.006,.003)*fog*amount;
      col+=vec3((hash(gl_FragCoord.xy)-.5)*.009)*amount;
      gl_FragColor=vec4(max(col,vec3(0.)),1.);
      #include <colorspace_fragment>
    }`
  })))
  const size=new THREE.Vector2()
  return (x,z,span,angle,yaw)=>{
    const amount=1-THREE.MathUtils.smoothstep(span,15,50)
    view.value.set(x,z,span,angle ? amount:0)
    cameraDir.value.set(Math.sin(yaw),Math.cos(yaw))
    mounted.visible=amount>.2
    if(amount===0)return renderer.render(scene,camera)
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x,size.y)
    uniforms.px.value.set(1/size.x,1/size.y)
    uniforms.amount.value=amount
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(screen,ortho)
  }
}
