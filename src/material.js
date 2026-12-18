import * as THREE from 'three'
import {env,lit} from './render/lighting.js'
import {layer} from './render/textures.js'

// view: focus x, z, span and close-up amount. Shared with the baked lighting and haze.
export const view=env.shot
export const cameraDir={value:new THREE.Vector2(0,1)}
export const surfaceMaps={albedo:{value:null},normal:{value:null}}

// Per layer: metres per texture repeat, how much of the photo's own hue survives
// the district tint, roughness scale, normal strength.
const params=[
  ['carpet',.9,.2,1.0,1.7],
  ['wallpaper',1.6,.1,.9,.9],
  ['oldpaper',2.0,.45,.9,1.0],
  ['checker',1.8,.45,.75,.8],
  ['pooltile',1.0,.4,.35,.9],
  ['redplaster',2.2,.35,.8,1.0],
  ['concrete',2.6,.2,.55,1.0],
  ['woodfloor',2.4,.7,.8,1.0],
  ['plaster',2.2,.2,.95,.8],
  ['linoleum',2.0,.6,.6,.7],
  ['stone',2.4,.5,.7,.8],
]
const glslParams=params.map(([n,tile,own,rough,bump])=>`if(id==${layer[n]})return vec4(${tile.toFixed(2)},${own.toFixed(2)},${rough.toFixed(2)},${bump.toFixed(2)});`).join('\n')

const fragmentPars=`
varying float role;
varying vec3 wp;
varying vec3 faceN;
uniform sampler2D planMap;
uniform vec4 frame;
uniform vec2 forward,planSize;
uniform float wallCut;
vec4 planAt(vec2 xz){vec2 uv=(xz-frame.xy)/frame.zw;return texture2D(planMap,(floor(uv*planSize)+.5)/planSize);}
uniform highp sampler2DArray surfAlbedo,surfNormal;
vec3 sfN; float sfRough=.8; float water=0.;
float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
float pattern(vec2 p){
  vec2 t=fract(p*vec2(6.6,4.4))-.5;
  float leaf=abs(t.x)+abs(t.y)*.75;
  return smoothstep(.29,.33,leaf)-smoothstep(.37,.40,leaf)+.63*(1.-smoothstep(.0,.15,leaf));
}
vec4 layerParams(int id){
${glslParams}
  return vec4(2.,.2,.8,1.);
}
`

// Floors, walls, columns and fixtures share one material; textures come from two arrays.
export function surface(plan,props){
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:0})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{planMap:{value:plan.map},frame:{value:plan.frame},forward:cameraDir,planSize:{value:new THREE.Vector2(plan.map.image.width,plan.map.image.height)},
      surfAlbedo:surfaceMaps.albedo,surfNormal:surfaceMaps.normal,shot:view})
    const layerAttr=props?'const float layerID=0.;':'attribute float layerID;'
    shader.vertexShader=layerAttr+'varying float role; varying vec3 wp; varying vec3 faceN; uniform vec4 shot; uniform vec2 forward; uniform float wallCut;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      role=layerID;
      wp=(instanceMatrix*vec4(position,1.)).xyz;
      faceN=normalize(mat3(instanceMatrix)*normal);
      vec2 diff=instanceMatrix[3].xz-shot.xy;
      if(wallCut>0.){
        // Game view: every wall, column and door frame is cut at one height; lintels go.
        float sy=length(instanceMatrix[1].xyz);
        float baseY=instanceMatrix[3].y-.5*sy;
        if(role<4.5){
          if(baseY>wallCut-.02){
            if(role>2.5)role=-1.;
            else transformed.y-=(baseY-wallCut)/sy;
          }else{
            float wy=(instanceMatrix*vec4(transformed,1.)).y;
            if(wy>wallCut)transformed.y-=(wy-wallCut)/sy;
          }
        }
        if(role==10. || role==11.)role=-1.;
      }else{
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
      }
      wp=(instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader=shader.fragmentShader
      .replace('void main() {',fragmentPars+'\nvoid main() {')
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      if(role<0.)discard;
      vec3 tint=diffuseColor.rgb;
      vec4 ink=texture2D(planMap,(wp.xz-frame.xy)/frame.zw);
      vec3 Nw=normalize(faceN);
      bool horiz=abs(Nw.y)>.5;
      bool top=horiz && wp.y>.2 && ${props?'false':'true'} && role!=12.;
      // Walls read their room's finish from the plan just inside the room.
      vec4 side=planAt(wp.xz+(horiz?vec2(0.):Nw.xz*.35));
      int id=int(floor((horiz?side.b:side.g)*255./20.));
      if(top)id=${layer.concrete};
      if(${props?"true":"false"})id=${layer.plaster};
      vec4 P=layerParams(id);
      vec3 T,B; vec2 st;
      if(horiz){T=vec3(1.,0.,0.);B=vec3(0.,0.,-1.);st=vec2(wp.x,-wp.z);}
      else{vec3 h=normalize(vec3(Nw.x,0.,Nw.z));T=normalize(cross(vec3(0.,1.,0.),h));B=vec3(0.,1.,0.);st=vec2(dot(wp,T),wp.y);}
      vec3 uvw=vec3(st/P.x,float(id));
      vec4 A=texture(surfAlbedo,uvw);
      vec3 avg=textureLod(surfAlbedo,uvw,10.).rgb;
      vec4 Nm=texture(surfNormal,uvw);
      vec3 detail=A.rgb/max(avg,vec3(.04));
      float dl=dot(detail,vec3(.3,.59,.11));
      detail=mix(vec3(dl),detail,P.y);
      if(id==${layer.carpet})detail=1.+(detail-1.)*2.4;
      if(id==${layer.wallpaper})detail=1.+(detail-1.)*1.5;
      vec3 albedo=tint*clamp(detail,0.,2.5);
      float ao=mix(1.,A.a,.8);
      float rough=clamp(Nm.a*P.z,.04,1.);
      float patina=n2(st*1.3)*.55+n2(st*5.)*.3+n2(st*21.)*.15-.5;
      if(${props?'false':'true'}){
        if(top){
          // Cut face of a wall: pale, chipped concrete with a darker rim.
          float chip=n2(wp.xz*9.)*.5+n2(wp.xz*31.)*.5;
          albedo=mix(vec3(.19,.17,.15),vec3(1.05,1.,.9)*(.7+.5*chip),wallCut>0.?1.:0.)*detail;rough=.92;
        }
        else if(role==13.){
          vec2 q=wp.xz*1.7; float t=time*.35;
          float h0=n2(q+vec2(t,.3*t))+.5*n2(q*2.3-vec2(.6*t,t));
          float hx=n2(q+vec2(.05,0)+vec2(t,.3*t))+.5*n2((q+vec2(.05,0))*2.3-vec2(.6*t,t));
          float hz=n2(q+vec2(0,.05)+vec2(t,.3*t))+.5*n2((q+vec2(0,.05))*2.3-vec2(.6*t,t));
          T=vec3(1.,0.,0.);B=vec3(0.,0.,-1.);
          Nm=vec4(.5-(hx-h0)*2.,.5+(hz-h0)*2.,1.,0.);
          float near=1.-smoothstep(18.,55.,shot.z);
          albedo=tint*.3; rough=mix(.5,.09,near); ao=1.; P.w=1.6*near; water=near;
        }
        else if(horiz){
          ao*=1.-.78*ink.r;
          albedo*=1.+patina*.16;
          if(id==${layer.carpet})albedo*=.82+.36*n2(wp.xz*.33)+.1*n2(wp.xz*2.1);
          if(wallCut>0.){
            // Years of use: grime gathered along walls and furniture, old spills, damp patches.
            float blot=n2(wp.xz*.19+7.)*.6+n2(wp.xz*.53-3.)*.4;
            float stain=smoothstep(.58,.74,blot);
            float speck=smoothstep(.78,.95,n2(wp.xz*5.3))*n2(wp.xz*.9);
            float damp=smoothstep(.66,.8,n2(wp.xz*.11-11.)*.7+n2(wp.xz*.7)*.3);
            albedo*=(1.-.34*smoothstep(.02,.7,ink.r))*(1.-.3*stain)*(1.-.2*speck)*(1.-.28*damp);
            albedo=mix(albedo,albedo*vec3(.9,.86,.7),stain*.6);
            if(id==${layer.carpet}){
              // Worn loop pile: a faint repeating motif and fibre mottling that survive at game zoom.
              vec2 c=wp.xz*2.2;vec2 f=fract(c)-.5;
              float motif=smoothstep(.36,.3,length(f))*(.5+.5*hash12(floor(c)))-smoothstep(.16,.1,length(f))*.6;
              float pile=n2(wp.xz*17.)*.6+n2(wp.xz*41.)*.4;
              albedo*=(1.-.11*motif)*(.84+.32*pile);
            }
            rough=mix(rough,rough*.55,damp*step(.5,float(id!=${layer.carpet})))+0.*damp;
          }
        } else {
          float h=wp.y;
          if(id==${layer.wallpaper}){
            albedo*=1.-.2*pattern(st)-.08*step(.992,fract(st.x*1.1));
          }
          albedo*=1.+patina*.22;
          ao*=1.-.45*exp(-4.*max(0.,h-.18));
          if(h<.7 && patina<-.08)albedo*=.8;
          if(wallCut>0.){
            // Scuffed, damp skirting zone, drips under the cut edge, torn patches down to plaster.
            float along=st.x;
            float scuff=smoothstep(.75,.2,h)*(.35+.65*n2(vec2(along*2.3,h*5.)));
            float drip=smoothstep(.55,.9,n2(vec2(along*3.1,4.)))*smoothstep(wallCut-.9,wallCut,h+.25*n2(vec2(along*7.,h*1.5)));
            float torn=smoothstep(.71,.76,n2(vec2(along*.8,h*1.4)+3.)*.65+n2(vec2(along*4.,h*5.))*.35);
            albedo*=(1.-.3*scuff)*(1.-.26*drip);
            albedo=mix(albedo,vec3(.36,.34,.3)*(.8+.4*n2(st*14.)),torn*.85);
            rough=mix(rough,.95,torn);
          }
        }
      }
      sfN=normalize(T*(Nm.x*2.-1.)*P.w+B*(Nm.y*2.-1.)*P.w+Nw*(Nm.z*2.-1.));
      sfRough=rough;
      bakeOcclusion=ao;
      diffuseColor.rgb=albedo;
      `)
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(sfN,0.)).xyz);')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=sfRough;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(role==7. || role==8. || role==11.)totalEmissiveRadiance=vec3(1.,.86,.58)*6.*(1.-.88*step(.5,faceN.y)*smoothstep(.9,.99,toCam.y));
      if(role==10.)diffuseColor.rgb=vec3(.05,.04,.03);
      if(water>.01){
        // Lamps on the far side shimmer across the surface.
        vec2 rip=(sfN.xz)*1.8;
        vec3 lamp=texture2D(bakeIrr,bakeUV(wp.xz+rip+vec2(0.,-1.2))).rgb;
        totalEmissiveRadiance+=lamp*.035*water*(.4+.6*n2(wp.xz*3.+time*.5));
      }`)
  }
  material.customProgramCacheKey=()=>'surface'+String(props)
  return lit(material,{key:'surface'+props})
}

// Camera-facing, depth-tested light scatter. Each quad shares the wall's
// cut direction so a hidden wall never leaves its light source in midair.
export function lampGlow(lamps){
  const geo=new THREE.PlaneGeometry(1,1)
  const material=new THREE.ShaderMaterial({
    uniforms:{shot:view,forward:cameraDir,wallCut:env.wallCut},
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    vertexShader:`
      uniform vec4 shot;
      uniform vec2 forward;
      uniform float wallCut;
      varying vec2 delta;
      varying float gain;
      varying vec3 tint;
      void main(){
        vec3 p=instanceMatrix[3].xyz;
        vec2 dir=instanceMatrix[0].xz;
        float face=dot(dir,forward);
        float front=dot(p.xz-shot.xy,dir)*sign(face);
        gain=wallCut>0. ? step(.05,face)*shot.w : step(.05,face)*(1.-smoothstep(.08,.12,front/shot.z))*shot.w;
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
        float v=.05*exp(-5.3*r)+.16*exp(-31.*r)+.5*exp(-160.*r);
        gl_FragColor=vec4(tint*gain*v,1.);
      }`
  })
  const fixtures=lamps.filter(l=>l.mount)
  const TILE=24
  const tiles=new Map()
  for(const l of fixtures){
    const key=Math.floor(l.x/TILE)+','+Math.floor(l.z/TILE)
    let list=tiles.get(key)
    if(!list) tiles.set(key,list=[])
    list.push(l)
  }
  const group=new THREE.Group()
  for(const list of tiles.values()){
    const mesh=new THREE.InstancedMesh(geo,material,list.length)
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
    list.forEach((l,i)=>{
      const a=l.turn*Math.PI/2
      const dir=new THREE.Vector3(Math.sin(a),0,Math.cos(a))
      const px=l.x+.16*dir.x,pz=l.z+.16*dir.z
      const t=new THREE.Matrix4().makeRotationY(a-Math.PI/2)
      t.setPosition(px,l.y,pz)
      mesh.setMatrixAt(i,t)
      mesh.setColorAt(i,new THREE.Color(l.tint==='cool'?'#c6e3f3':l.tint==='red'?'#ffad7b':'#ffcf85'))
      if(px<x0)x0=px; if(px>x1)x1=px; if(pz<z0)z0=pz; if(pz>z1)z1=pz
    })
    mesh.userData.tile={x0:x0-3,z0:z0-3,x1:x1+3,z1:z1+3}
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  return group
}
