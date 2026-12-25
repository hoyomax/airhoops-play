import * as T from './vendor/three.module.min.js'
import {geometry,loadModel,model,mat,piece,group,lights,texLoader} from './models.js'
import {ZipSwing,Trail,GlassLag,reflect} from './flight.js'
import {garland,instanceCloud} from './cloud.js'
import {BallOcclusion} from './hands-view.js'
import {Clouds} from './world.js'
import {clamp,free} from './game.mjs'
const V=T.Vector3
// The solver returns 6 rings of 10 knots, staggered by half a segment.
// Reconstruct each ring's offset and span, including the contact wrap from
// Ropes::wrap. Using only the bottom ring lets off-centre shots cut the net.
const radii=[.2636,.230,.187,.149,.135,.103],halfStep=Math.cos(Math.PI/10)
function followNet(u,o,b,s,mx,my,mz){
 const box=u.bounds.value.copy(u.extent.value)
 let hem=0
 for(let i=1;i<6;i++){
   let left=Infinity,right=-Infinity,near=-Infinity,far=Infinity
   for(let j=b+i*30;j<b+(i+1)*30;j+=3){
     left=Math.min(left,o[j]);right=Math.max(right,o[j])
     far=Math.min(far,o[j+2]);near=Math.max(near,o[j+2])
     if(i===5)hem+=o[j+1]
   }
   const r=radii[i],rx=r*(i%2?1:halfStep),rz=r*(i%2?halfStep:1)
   const x=((left+right)*.5-mx)/s,z=((near+far)*.5-mz)/s
   const sx=clamp((right-left)/(2*s*rx),.65,1.9),sz=clamp((near-far)/(2*s*rz),.65,1.9)
   u.rows.value[i].set(x,z,1/sx,1/sz)
   box.x=Math.max(box.x,Math.abs(x)+(r+.039)*sx)
   box.z=Math.max(box.z,Math.abs(z)+(r+.039)*sz)
 }
 const drop=u.drop.value=clamp((hem*.1-my)/s+.456,-.09,.09)
 box.y+=Math.max(0,-drop)
}
class Basket{
 constructor(parent,mini=false){
   this.mini=mini;this.root=group(parent);this.face=group(this.root);this.slider=group(this.root)
   this.ball=group(this.root);this.clouds=[]
 }
 async init(){
   const sets=await Promise.all(['board','rim'].map(part=>model(part,0)))
   for(const [i,g] of sets.entries()){
     ;(i?this.slider:this.face).add(g)
     for(const m of g.children)if(m.material?.isShaderMaterial)instanceCloud(m)
   }
   this.root.traverse(m=>{if(m.name.startsWith('cloud'))this.clouds.push(m)})
 }
 update(o,time,local){
   const mini=this.mini,b=mini?469:88,s=o[mini?773:441]||1,slide=o[mini?467:442]
   const mx=o[b],my=o[b+1]+.011*s,mz=o[b+2]-.2636*s
   this.slider.position.set(slide+mx,my,mz);this.slider.scale.setScalar(s)
   const a=o[mini?775:26],kick=a>=0&&a<.55?Math.sin(a*53)*Math.exp(-13*a)*o[mini?777:33]:0
   this.face.position.z=-.02*kick
   if(!mini)garland(this.face,o,o[28])
   for(const mesh of this.clouds){
     const u=mesh.material.uniforms,f=mesh.name==='cloudFace',ball=u.ball.value
     u.clockSec.value=time%4096
     if(local){
       const q=f?1:s
       ball.set((local.x-(f?0:slide+mx))/q-mesh.position.x,(local.y-(f?0:my))/q-mesh.position.y,(local.z-(f?this.face.position.z:mz))/q-mesh.position.z,.1/q)
     }else ball.w=0
     if(u.rows)followNet(u,o,b,s,mx,my,mz)
   }
 }
}
function image(file){
 const t=texLoader.load('assets/'+file);t.colorSpace=T.SRGBColorSpace
 return new T.SpriteMaterial({map:t,transparent:true,depthWrite:false})
}
function sprite(parent,material){
 const s=new T.Sprite(material);s.renderOrder=7;parent.add(s);return s
}
export class Arena{
 constructor(match){
   this.ballOcclusion=new BallOcclusion()
   this.match=match;this.scene=new T.Scene();lights(this.scene)
   this.home=group(this.scene);this.env=new Clouds(this.scene,this.home)
   this.rack=group(this.home);this.slots=Array.from({length:10},()=>group(this.rack))
   this.current=group(this.scene);this.earlier=Array.from({length:6},()=>group(this.scene))
   this.basket=new Basket(this.home);this.side=new Basket(this.home,true)
   this.models=new Map();this.swing=new ZipSwing();this.lag=new GlassLag();this.trail=new Trail(this.scene)
   const flake=image('flake.png')
   this.snow=Array.from({length:16},()=>sprite(this.basket.root,flake))
   this.pop=[image('nice.png'),image('perfect.png'),image('wow.png')]
   this.cheer=sprite(this.basket.root,this.pop[0]);this.cheer.visible=false
   this.local=new V();this.inv=new T.Quaternion()
 }
 async init(){
   const stand=group(this.rack,.153,0,.070)
   const defs=[['stand',[.55,.65,.70],.82,.24],['gripRail',[.015,.051,.046],.14,.58],['trimRing',[.86,.51,.16],.82,.28]]
   await Promise.all([this.basket.init(),this.side.init(),
     ...free.map(async id=>this.models.set(id,await loadModel('ball',id))),...defs.map(async([key,c,metalness,roughness])=>piece(stand,await geometry(key),mat(new T.Color(...c),{metalness,roughness})))])
   this.moving=await loadModel('ball',0,true)
 }
 put(host,id,alpha=1){
   const base=host===this.current&&id===0?this.moving:this.models.get(id)
   host.visible=!!base&&alpha>.01
   if(!host.visible)return
   if(host.userData.id!==id){
     host.traverse(m=>{if(m.userData.fading)m.material.dispose()})
     host.clear();host.add(base.clone(true));host.userData.id=id;host.userData.alpha=1
     host.traverse(m=>this.ballOcclusion.apply(m.material))
   }
   if(id===9)reflect(host.children[0],this.eye)
   if(host.userData.alpha!==alpha){
     // Fade each projectile independently without shrinking its collision silhouette.
     host.traverse(m=>{
       if(!m.material)return
       if(!m.userData.fading){
         m.userData.fading={base:m.material.opacity,transparent:m.material.transparent}
         m.material=m.material.clone();this.ballOcclusion.apply(m.material)
       }
       const f=m.userData.fading
       m.material.opacity=f.base*alpha
       const blend=f.transparent||alpha<1
       if(m.material.transparent!==blend){m.material.transparent=blend;m.material.needsUpdate=true}
     })
     host.userData.alpha=alpha
   }
 }
 render(o,eye,time,covered=false){
   this.eye=eye
   const active=this.match.active,ready=o[0]===1,phase=o[408]
   const visible=ready&&phase!==0&&!covered,side=visible&&o[84]>0
   this.home.position.fromArray(o,12);this.home.quaternion.fromArray(o,15)
   this.env.update(o,eye,time,this.match.mr)
   this.basket.root.visible=visible;this.side.root.visible=side;this.rack.visible=visible&&active
   this.current.visible=visible&&o[22]>=0
   this.earlier.forEach(m=>m.visible=false)
   this.trail.update(o,time,visible)
   if(!visible)return
   this.rack.position.fromArray(o,403)
   if(active)for(let i=0;i<10;i++){
     const host=this.slots[i];host.visible=!!(o[23]&(1<<i))
     if(host.visible){host.position.fromArray(o,51+3*i);this.put(host,o[450+i])}
   }
   if(this.current.visible){
     this.current.position.fromArray(o,1);this.current.quaternion.fromArray(o,4)
     this.put(this.current,o[449],o[35])
   }
   this.lag.update(this.current,o,time)
   const tab=this.current.visible&&o[449]===0&&this.current.children[0]?.children[1]
   this.swing.update(tab,this.current.quaternion,time,o[8]>=0)
   for(let i=0;i<6;i++){
     const start=653+i*9,host=this.earlier[i]
     if(o[start]<0)continue
     host.position.fromArray(o,start+2);host.quaternion.fromArray(o,start+5)
     this.put(host,o[start],o[start+1])
   }
   const board=this.basket
   board.root.position.fromArray(o,400)
   const local=this.local.fromArray(o,1).sub(this.home.position).applyQuaternion(this.inv.copy(this.home.quaternion).invert()).sub(board.root.position)
   board.update(o,time,this.current.visible?local:null)
   for(let i=0;i<this.snow.length;i++){
     const n=this.snow[i];n.visible=!side
     const u=(i*.618+time*(.13+i%3*.027))%1,a=i*2.4+time*.77
     n.position.set((i%2?.852+i*.024:-.868-i*.021)+.053*Math.sin(a),.85-1.50*u,-.1+.15*Math.cos(a))
     n.scale.setScalar((.024+.017*(i%2))*Math.max(.01,Math.sin(u*Math.PI)))
   }
   this.cheer.visible=o[28]<.83&&o[24]>0
   if(this.cheer.visible){
     this.cheer.material=this.pop[o[440]?1:o[461]>=3?2:0]
     this.cheer.position.set(0,-.59+.15*o[28],.09)
     this.cheer.scale.set(.55,.19,1).multiplyScalar(Math.sin(o[28]*Math.PI/.83)**.35)
   }
   if(!side)return
   const r=this.side,size=o[406]===3?.74:.56,a=o[84],left=2-a
   const k=clamp(Math.min(a/.12,left/.14),.002,1)
   r.root.position.set(o[400]-1.026-size*1.13,o[401]+.042,o[402])
   r.root.rotation.y=o[406]===3?.24:.39;r.root.scale.setScalar(size*k*k*(3-2*k))
   r.ball.position.fromArray(o,36);r.ball.quaternion.fromArray(o,39);r.update(o,time,r.ball.position)
   this.put(r.ball,o[772],clamp((left-.02)/.32,0,1))
 }
}
