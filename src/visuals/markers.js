import * as THREE from 'three'

// Ground markers for the game view: selection, hover, build slots, base sites, path dots.
// Drawn in HDR so the bloom gives them a soft glow; none of them write depth.
const quad=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2)
const ringFS=`
uniform vec3 color;uniform float inner,outer,opacity,dashes,time,fill,spin;
varying vec2 vUv;
void main(){
  vec2 p=vUv*2.-1.;
  float r=length(p);
  float w=fwidth(r)*1.5;
  float band=smoothstep(inner-w,inner+w,r)*(1.-smoothstep(outer-w,outer+w,r));
  float a=atan(p.y,p.x)/6.2831853+.5;
  if(dashes>0.)band*=smoothstep(.34,.42,abs(fract(a*dashes+time*spin)-.5)*2.);
  float glow=exp(-pow((r-(inner+outer)*.5)/max(.02,(outer-inner)*2.2),2.))*.22;
  float disc=(1.-smoothstep(inner-w,inner,r))*fill;
  float alpha=clamp(band+glow+disc,0.,1.)*opacity;
  gl_FragColor=vec4(color*(1.+band*.9),alpha);
}`
const vs='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'

export function ring({color='#ffe27a',radius=.7,width=.1,opacity=.9,dashes=0,fill=0,spin=.1,y=.03}={}){
  const material=new THREE.ShaderMaterial({
    uniforms:{color:{value:new THREE.Color(color)},inner:{value:1-width/radius-.12},outer:{value:.88},opacity:{value:opacity},
      dashes:{value:dashes},time:{value:0},fill:{value:fill},spin:{value:spin}},
    vertexShader:vs,fragmentShader:ringFS,transparent:true,depthWrite:false,
  })
  const mesh=new THREE.Mesh(quad,material)
  mesh.scale.setScalar(radius/.88)
  mesh.position.y=y
  mesh.renderOrder=3
  mesh.userData.setRadius=r=>mesh.scale.setScalar(r/.88)
  mesh.userData.setColor=c=>material.uniforms.color.value.set(c)
  return mesh
}

// A soft column of light standing on a base site, so sites can be found from far away.
const beamGeo=new THREE.CylinderGeometry(1,1,1,24,1,true).translate(0,.5,0)
const beamFS=`
uniform vec3 color;uniform float opacity,time;varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying float vH;
void main(){
  float rim=pow(abs(dot(normalize(vN),normalize(vV))),1.5);
  float up=pow(clamp(1.-vH,0.,1.),2.2);
  float flick=.9+.1*sin(time*2.+vH*9.);
  gl_FragColor=vec4(color*up*rim*opacity*flick,1.);
}`
const beamVS=`varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying float vH;
void main(){vUv=uv;vH=position.y;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`

export function createBaseSiteMarker(site,index){
  const root=new THREE.Group()
  root.position.set(site.x,0,site.z)
  const outer=ring({color:'#f2c94c',radius:site.radius*.95,width:.09,opacity:.85,dashes:28,spin:.04,fill:.05})
  const inner=ring({color:'#f2c94c',radius:.55,width:.07,opacity:.9,y:.035})
  const beam=new THREE.Mesh(beamGeo,new THREE.ShaderMaterial({
    uniforms:{color:{value:new THREE.Color('#f2c94c')},opacity:{value:.5},time:{value:0}},
    vertexShader:beamVS,fragmentShader:beamFS,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}))
  beam.scale.set(.5,3.4,.5)
  beam.renderOrder=4
  root.add(outer,inner,beam)
  function setHighlighted(active,time){
    const c=active?'#9df5b4':'#f2c94c'
    outer.userData.setColor(c);inner.userData.setColor(c);beam.material.uniforms.color.value.set(c)
    outer.material.uniforms.time.value=time
    outer.material.uniforms.opacity.value=active?1:.7
    outer.material.uniforms.fill.value=active?.16:.05
    beam.material.uniforms.time.value=time
    beam.material.uniforms.opacity.value=active?.9:.45
    inner.scale.setScalar((.55+(active?.08:.04)*Math.sin(time*3.5))/.88)
  }
  return {root,setHighlighted}
}

// Dots along a route. update(points) takes [{x,z},...].
export function pathDots(){
  const max=160
  const geo=new THREE.BufferGeometry()
  const pos=new Float32Array(max*3)
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
  geo.setDrawRange(0,0)
  const material=new THREE.ShaderMaterial({
    uniforms:{color:{value:new THREE.Color('#ffe27a')},opacity:{value:.8},size:{value:7}},
    vertexShader:'uniform float size;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size;}',
    fragmentShader:'uniform vec3 color;uniform float opacity;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(color*1.4,opacity*(1.-smoothstep(.55,1.,r)));}',
    transparent:true,depthWrite:false})
  const points=new THREE.Points(geo,material)
  points.frustumCulled=false
  points.renderOrder=3
  function update(route,selected,pixelRatio=2){
    let n=0,carry=0
    const step=.55
    for(let i=1;i<route.length&&n<max;i++){
      const a=route[i-1],b=route[i]
      const len=Math.hypot(b.x-a.x,b.z-a.z)
      let t=step-carry
      while(t<len&&n<max){
        pos[n*3]=a.x+(b.x-a.x)*t/len;pos[n*3+1]=.06;pos[n*3+2]=a.z+(b.z-a.z)*t/len
        n++;t+=step
      }
      carry=(carry+len)%step
    }
    geo.attributes.position.needsUpdate=true
    geo.setDrawRange(0,n)
    material.uniforms.opacity.value=selected?.85:.3
    material.uniforms.size.value=(selected?3.6:2.6)*pixelRatio
    points.visible=n>0
  }
  return {points,update}
}

// A building's footprint while it is being placed: a soft fill with a bright edge, green or red.
const rectFS=`
uniform vec3 color;uniform float opacity,time;uniform vec2 size;
varying vec2 vUv;
void main(){
  vec2 d=min(vUv,1.-vUv)*size;
  float e=min(d.x,d.y);
  float edge=1.-smoothstep(.04,.07,e);
  float stripes=step(.5,fract((vUv.x*size.x+vUv.y*size.y)*2.5-time*.6))*.12;
  gl_FragColor=vec4(color*(1.+edge),(edge*.9+.16+stripes)*opacity);
}`
export function rect({color='#9df5b4',opacity=.9,y=.045}={}){
  const material=new THREE.ShaderMaterial({
    uniforms:{color:{value:new THREE.Color(color)},opacity:{value:opacity},time:{value:0},size:{value:new THREE.Vector2(1,1)}},
    vertexShader:vs,fragmentShader:rectFS,transparent:true,depthWrite:false,
  })
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),material)
  mesh.position.y=y
  mesh.renderOrder=3
  mesh.userData.setSize=(w,d)=>{mesh.scale.set(w,1,d);material.uniforms.size.value.set(w,d)}
  mesh.userData.setColor=c=>material.uniforms.color.value.set(c)
  return mesh
}
