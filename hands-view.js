import * as T from './vendor/three.module.min.js'
const fingers=['thumb','index-finger','middle-finger','ring-finger','pinky-finger']
const chains=fingers.map((finger,i)=>(i===0?
 ['metacarpal','phalanx-proximal','phalanx-distal','tip']:
 ['metacarpal','phalanx-proximal','phalanx-intermediate','phalanx-distal','tip']
).map(j=>finger+'-'+j))

// Nothing is drawn for the player. Only the ball's own material can omit
// fragments. No scene-wide mask, virtual glove, camera texture or depth map.
const links=21
const radius=[.012,.010,.010,.0095,.0085]
const code=`
uniform vec4 handBounds[2];
uniform vec4 handLinks[84];
bool inFrontOfBall(vec3 ray){
 for(int h=0;h<2;h++){
   vec4 bound=handBounds[h];
   if(bound.w<=0.)continue;
   vec3 center=bound.xyz-cameraPosition;
   vec3 diff=center-ray*dot(center,ray);
   if(dot(diff,diff)>bound.w*bound.w)continue;
   for(int i=0;i<21;i++){
     int j=h*42+i*2;
     vec4 a=handLinks[j],b=handLinks[j+1];
     if(a.w==0.)break;
     vec3 p=a.xyz-cameraPosition,e=b.xyz-a.xyz;
     // Closest point on the finger to this eye's ray. Deliberately do
     // not compare against ball depth, including during a throw or replay.
     vec3 origin=p-ray*dot(p,ray),edge=e-ray*dot(e,ray);
     float t=clamp(-dot(origin,edge)/max(dot(edge,edge),1.e-9),0.,1.);
     vec3 v=origin+t*edge;
     float r=mix(a.w,b.w,t);
     if(dot(v,v)<=r*r&&dot(p+t*e,ray)>0.)return true;
   }
 }
 return false;
}
`
export class BallOcclusion{
 constructor(){
   this.bounds=[new T.Vector4(0,0,0,0),new T.Vector4(0,0,0,0)]
   this.ends=Array.from({length:links*4},()=>new T.Vector4(0,0,0,0))
   this.mid=new T.Vector3();this.left=new T.Vector3();this.right=new T.Vector3()
   this.materials=new WeakSet()
   this.compile=shader=>{
     shader.uniforms.handBounds={value:this.bounds}
     shader.uniforms.handLinks={value:this.ends}
     shader.fragmentShader=code+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
       '#include <clipping_planes_fragment>\nif(inFrontOfBall(normalize(-vViewPosition*mat3(viewMatrix))))discard;')
   }
 }
 apply(m){
   if(!m?.isMeshStandardMaterial||this.materials.has(m))return
   m.onBeforeCompile=this.compile
   m.customProgramCacheKey=()=>'airhoops-ball-hands-1'
   m.needsUpdate=true;this.materials.add(m)
 }
 clear(){this.bounds[0].w=this.bounds[1].w=0}
 update(side,points){
   const w=points.get('wrist'),index=points.get(chains[1][1]),pink=points.get(chains[4][1])
   const b=this.bounds[side]
   let i=side*links*2
   const stop=i+links*2
   const add=(a,c,r,s=r)=>{
     if(!a||!c||i>=stop||a.distanceToSquared(c)>.16*.16)return
     this.ends[i++].set(a.x,a.y,a.z,r);this.ends[i++].set(c.x,c.y,c.z,s)
   }
   const k=index&&pink?T.MathUtils.clamp(index.distanceTo(pink)/.061,.78,1.3):1
   const center=w||index||points.get('index-finger-tip')
   if(!center){b.w=0;return}
   b.set(center.x,center.y,center.z,.29*k)
   if(w&&index&&pink){
     this.mid.lerpVectors(index,pink,.5)
     this.left.lerpVectors(w,index,.63);this.right.lerpVectors(w,pink,.63)
     add(w,this.mid,.023*k,.02*k)
     add(this.left,this.right,.022*k)
     add(index,pink,.014*k)
     add(w,this.left,.021*k,.019*k)
     add(w,this.right,.021*k,.019*k)
     add(w,points.get(chains[0][1]),.017*k,.016*k)
   }
   for(let f=0;f<chains.length;f++){
     const chain=chains[f],r=radius[f]*k
     let prev=null,prevR=0
     for(let n=f===0?0:1;n<chain.length;n++){
       const p=points.get(chain[n])
       if(!p)continue
       const width=T.MathUtils.clamp(p.radius||r,r*.76,r*1.24)
       if(prev)add(prev,p,prevR,width)
       else if(n===chain.length-1)add(p,p,width)
       prev=p;prevR=width
     }
   }
   if(i<stop)this.ends[i].w=0
 }
}
