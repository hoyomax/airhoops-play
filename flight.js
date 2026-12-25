// Port of AirArena.embers, ZipSwing and TrailMotion in build 171.
import * as T from './vendor/three.module.min.js'
import {free,clamp} from './game.mjs'
import {texLoader,group,piece} from './models.js'
const axis=new T.Vector3(.844558,.0906326,.527738).normalize()
export class ZipSwing{
 constructor(){
   this.prev=new T.Quaternion();this.rel=new T.Quaternion()
   this.angle=this.speed=this.rate=0
 }
 update(tab,q,t,held){
   if(!tab||!held){
     this.time=undefined;this.angle=this.speed=this.rate=0
     if(tab)tab.quaternion.identity()
     return
   }
   const dt=t-this.time,dot=q.dot(this.prev),valid=dt>0&&dt<.1&&Math.abs(dot)>.91
   this.time=t
   const {x,y,z,w}=q,gx=-2*(x*y+w*z),gy=2*(x*x+z*z)-1,gz=-2*(y*z-w*x)
   const h=.5299193*gx-.8480481*gz,u=-.076862*gx+.9958844*gy-.048029*gz
   this.rel.copy(this.prev).invert().multiply(q);this.prev.copy(q)
   const rate=valid?clamp(axis.dot(this.rel)*2*Math.sign(dot)/Math.max(dt,.004),-12,12):0
   this.speed=valid?clamp(this.speed+this.rate-rate,-18,18):0;this.rate=rate
   for(let left=Math.min(.05,dt||.01389);left>0;){
     const step=Math.min(.00834,left),force=h*Math.cos(this.angle)+u*Math.sin(this.angle)
     this.speed+=(285*force-8.6*this.speed)*step
     this.angle+=this.speed*step
     if(Math.abs(this.angle)>1.27){
       this.angle=Math.sign(this.angle)*1.27
       this.speed=Math.abs(this.speed)>.85?-.15*this.speed:0
     }
     left-=step
   }
   tab.quaternion.setFromAxisAngle(axis,this.angle)
 }
}
function material(name){
 const map=texLoader.load('assets/'+name+'.png');map.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
}
const {sin,cos}=Math
export class Trail{
 constructor(scene){
   const root=this.root=group(scene),quad=new T.PlaneGeometry()
   this.dust=[0,1,2,3].map(i=>material('dust'+i))
   this.line=material('thread')
   this.sparks=Array.from({length:18},(_,i)=>piece(root,quad,this.dust[i%4]))
   this.lines=Array.from({length:18},()=>piece(root,quad,this.line))
   this.memory=new Float32Array(19*3)
   this.count=0;this.last=-10
   this.line.color.set(0x59bcff)
   for(const m of this.dust)m.color.setRGB(.48,.84,1)
   for(const m of root.children)m.renderOrder=6
 }
 update(o,t,visible){
   const id=o[449],live=visible&&o[22]>=0&&o[8]<0&&o[10]>0&&o[34]>0&&o[81]===0&&o[28]>2&&o[35]>.98&&free.includes(id)
   const a=this.memory
   if(!visible||!live&&t-this.last>=.29){this.root.visible=false;this.count=0;return}
   if(live&&(this.id!==id||this.shot!==o[25]||!this.count||t-this.last>.29)){
     this.id=id;this.shot=o[25];this.count=0;this.last=-10
   }
   if(live&&t-this.last>=.019){
     a.copyWithin(3,0,54);a[0]=o[1];a[1]=o[2];a[2]=o[3]
     this.last=t;this.count=Math.min(19,this.count+1)
   }
   this.root.visible=this.count>=2
   if(!this.root.visible)return
   const angle=Math.atan2(o[16],o[18]),cy=cos(2*angle),sy=sin(2*angle),cap=19
   const fade=live?1:clamp(1-(t-this.last)/.29,0,1)
   for(let i=1;i<19;i++){
     const dust=this.sparks[i-1],line=this.lines[i-1]
     dust.visible=line.visible=i<cap&&i<this.count
     if(!dust.visible)continue
     const j=i*3,u=i/cap,glow=.79+.21*sin(t*28+i*5.61)
     const k=.189*(1-u*u)*fade*glow,dis=.076*u*sin(i*3.93+t*4.21)
     const x=a[j],y=a[j+1],z=a[j+2],dx=a[j-3]-x,dy=a[j-2]-y,dz=a[j-1]-z,len=Math.hypot(dx,dy,dz)
     dust.position.set(x+cy*dis,y+.044*u*cos(i*5.77+t*2.7)-.095*u*u,z-sy*dis)
     dust.quaternion.fromArray(o,15);dust.scale.set(k,k,1)
     if(len<.001||len>.32){line.visible=false;continue}
     const roll=.5*Math.atan2(dy,dx*cy-dz*sy),depth=-.5*Math.asin(clamp((dx*sy+dz*cy)/len,-1,1))
     const cr=cos(roll),sr=sin(roll),cd=cos(depth),sd=sin(depth),c=cos(angle),s=sin(angle)
     line.quaternion.set(-c*sr*sd+s*sr*cd,c*cr*sd+s*cr*cd,c*sr*cd+s*sr*sd,c*cr*cd-s*cr*sd)
     line.position.set(x+.5*dx,y+.5*dy,z+.5*dz);line.scale.set(len*1.04,.018*fade*(1-u),1)
   }
 }
}

// GlassLag.kt. The shell turns with the viewer and the contents move with the ball.
const parentRot=new T.Quaternion(),eyeDirection=new T.Vector3(),angles=new T.Euler()
export function reflect(model,eye){
 const shell=model?.children[0]
 if(shell?.name!=='outer')return
 model.getWorldPosition(eyeDirection).sub(eye).negate()
 const {x,y,z}=eyeDirection
 angles.set(-Math.atan2(y,Math.hypot(x,z)),Math.atan2(x,z),0,'YXZ')
 shell.quaternion.setFromEuler(angles).premultiply(model.getWorldQuaternion(parentRot).invert())
}
export class GlassLag{
 constructor(){
   this.q=new T.Quaternion();this.prev=new T.Quaternion()
   this.velocity=new T.Vector3();this.impulse=new T.Vector3();this.pos=new T.Vector3()
   this.speed=new T.Vector3();this.offset=new T.Vector3()
 }
 update(host,o,t){
   const id=host.visible?o[449]:-1
   if(id!==9&&id!==20){this.id=-1;return}
   const inside=host.children[0]?.children[1]
   if(!inside)return
   const dt=t-this.last,{offset,speed,velocity,impulse,q,prev}=this
   if(id!==this.id||!(dt>=.001&&dt<=.08)||o[11]===6){
     offset.setScalar(0);speed.setScalar(0);velocity.setScalar(0)
   }else{
     const dot=prev.dot(host.quaternion),turn=Math.abs(dot)>.64?2*Math.sign(dot):0
     q.copy(prev).invert().multiply(host.quaternion)
     offset.x-=.65*q.x*turn;offset.y-=.62*q.y*turn;offset.z-=.65*q.z*turn
     impulse.subVectors(host.position,this.pos)
     for(const key of ['x','y','z'])impulse[key]=Math.abs(impulse[key])<.23?clamp(impulse[key]/dt,-5,5):0
     impulse.sub(velocity).multiplyScalar(1-Math.exp(-dt*23));velocity.add(impulse)
     const {x,y,z}=impulse.applyQuaternion(q.copy(host.quaternion).invert())
     const strength=id===9?3.3:2.55,steps=Math.ceil(dt*120),step=dt/steps
     speed.x+=(z-.36*y)*strength;speed.y-=.45*x*strength;speed.z-=x*strength
     speed.clampScalar(-5.6,5.6)
     const k=id===9?148:112,damp=id===9?10.8:9.1
     for(let i=0;i<steps;i++)for(const key of ['x','y','z']){
       speed[key]-=(k*offset[key]+damp*speed[key])*step
       offset[key]+=speed[key]*step
       if(Math.abs(offset[key])>.32){
         offset[key]=Math.sign(offset[key])*.32
         if(offset[key]*speed[key]>0)speed[key]*=-.15
       }
     }
   }
   this.id=id;this.last=t;this.pos.copy(host.position);this.prev.copy(host.quaternion)
   inside.quaternion.set(offset.x*.5,offset.y*.5,offset.z*.5,Math.sqrt(1-offset.lengthSq()*.25))
   inside.position.set(offset.z*.0065,(offset.x-offset.y)*.0018,-offset.x*.005).clampLength(0,.0018)
 }
}
