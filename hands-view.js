import * as T from './vendor/three.module.min.js'
const V=T.Vector3, Q=T.Quaternion
const fingers=['thumb','index-finger','middle-finger','ring-finger','pinky-finger']
const chains=fingers.map((finger,i)=>(i===0?
 ['metacarpal','phalanx-proximal','phalanx-distal','tip']:
 ['metacarpal','phalanx-proximal','phalanx-intermediate','phalanx-distal','tip']
).map(j=>finger+'-'+j))
const up=new V(0,1,0)
const shape=new T.SphereGeometry(1,12,10)
// Punch out just the tracked hand silhouette in the cloud layer. The XR
// compositor supplies the real imagery. The app never reads camera frames.
const mask=new T.ShaderMaterial({
 transparent:true,depthWrite:false,depthTest:true,blending:T.CustomBlending,
 blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcAlphaFactor,
 vertexShader:`varying float facing;
 void main(){
   vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
   vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
   facing=abs(dot(n,normalize(-p.xyz)));
   gl_Position=projectionMatrix*p;
 }`,
 fragmentShader:`varying float facing;
 void main(){gl_FragColor=vec4(0.,0.,0.,smoothstep(.035,.26,facing));}`
})
const glove=new T.MeshStandardMaterial({color:0x89d4ee,roughness:.65,metalness:.02})
export class HandView{
 constructor(scene){
   this.mesh=new T.InstancedMesh(shape,glove,60)
   this.mesh.visible=false;this.mesh.frustumCulled=false
   this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   this.matrix=new T.Matrix4();this.size=new V();this.axis=new V();this.mid=new V();this.q=new Q()
   scene.add(this.mesh)
 }
 hide(){this.mesh.visible=false}
 part(center,x,y,z,q){
   this.matrix.compose(center,q,this.size.set(x,y,z))
   this.mesh.setMatrixAt(this.mesh.count++,this.matrix)
 }
 link(a,b,r){
   if(!a||!b)return
   const len=this.axis.subVectors(b,a).length()
   if(len<.001||len>.145)return
   this.q.setFromUnitVectors(up,this.axis.normalize())
   this.part(this.mid.lerpVectors(a,b,.5),r,len*.5+r*.77,r,this.q)
 }
 update(points,passthrough){
   const m=this.mesh,w=points.get('wrist')
   m.count=0;m.material=passthrough?mask:glove;m.renderOrder=passthrough?40:0
   const base=points.get(chains[2][1]),index=points.get(chains[1][1]),pink=points.get(chains[4][1])
   let scale=1
   if(w&&base&&index&&pink){
     const along=base.clone().sub(w),width=index.clone().sub(pink)
     scale=T.MathUtils.clamp(width.length()/.061,.77,1.34)
     const normal=new V().crossVectors(width,along).normalize()
     if(normal.lengthSq()>.9){
       const z=along.clone().normalize(),x=new V().crossVectors(z,normal)
       this.q.setFromRotationMatrix(new T.Matrix4().makeBasis(x,normal,z))
       const center=this.mid.lerpVectors(w,base,.51)
       this.part(center,.049*scale,.027*scale,along.length()*.59,this.q)
       const arm=w.clone().addScaledVector(z,-.10*scale)
       this.link(w,arm,.036*scale)
     }
   }
   for(let f=0;f<chains.length;f++){
     const keys=chains[f]
     let previous=w
     for(let n=0;n<keys.length;n++){
       const p=points.get(keys[n])
       if(!p)continue
       const radius=(f===0?.015:f===4?.0105:.0125)*scale
       const r=Math.max(radius,Math.min(.021,(p.radius||0)*1.17))
       this.link(previous,p,n<2?r*1.25:r)
       previous=p
     }
   }
   m.visible=m.count>0;m.instanceMatrix.needsUpdate=true
 }
 controller(p){
   const m=this.mesh;m.material=glove;m.renderOrder=0;m.count=0
   this.part(p,.018,.018,.018,this.q.identity())
   m.visible=true;m.instanceMatrix.needsUpdate=true
 }
}
