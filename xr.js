import * as T from './vendor/three.module.min.js'
import {piece} from './models.js'
const V=T.Vector3,Q=T.Quaternion
const names=['thumb-tip','index-finger-tip','middle-finger-tip','wrist','middle-finger-phalanx-proximal','index-finger-phalanx-proximal','pinky-finger-phalanx-proximal','ring-finger-tip','pinky-finger-tip']
import {proxy,writeHand} from './hand.js'
export {proxy,writeHand}
const direction=q=>new V(0,0,-1).applyQuaternion(q)
const xyz=pose=>new V().copy(pose.transform.position)
function read(frame,ref,space,joint=false){
 if(!space)return null
 try{return joint?frame.getJointPose(space,ref):frame.getPose(space,ref)}catch{return null}
}
export class Spatial{
 constructor(renderer,arena,menu,hooks){
   this.renderer=renderer;this.xr=renderer.xr;this.match=arena.match;this.menu=menu;this.hooks=hooks
   this.xr.setReferenceSpaceType('local-floor')
   this.eye=new V(0,1.62,0);this.look=new V(0,0,-1);this.seen=new Set();this.resetInput()
   this.cursor=piece(arena.scene,new T.SphereGeometry(.006,16,12),new T.MeshBasicMaterial({color:0xbbf8ff,transparent:true,depthTest:false}))
   this.cursor.renderOrder=50;this.cursor.visible=false
   this.ballOcclusion=arena.ballOcclusion
 }
 async support(){
   const test=async mode=>{try{return !!(await navigator.xr?.isSessionSupported('immersive-'+mode))}catch{return false}}
   return Promise.all([test('ar'),test('vr')])
 }
 resetInput(){
   this.inputs=new Map();this.selecting=new Set()
   this.press=null;this.deferred=null;this.recent=null;this.block=0
 }
 state(src){
   const key=src.hand&&src.handedness!=='none'?src.handedness:src
   if(!this.inputs.has(key))this.inputs.set(key,{closed:false,used:false,last:0})
   return this.inputs.get(key)
 }
 remembered(){
   return this.match.age<this.recentUntil&&this.recent?.p.node.visible?this.recent:null
 }
 note(mode){
   if(!this.seen.has(mode)){this.seen.add(mode);this.hooks.log('input.'+mode)}
 }
 aim(pose){
   return this.menu.hit(xyz(pose),direction(pose.transform.orientation),true)
 }
 gaze(frame,ref){
   for(const src of this.session.inputSources){
     if(src.targetRayMode!=='gaze')continue
     const pose=read(frame,ref,src.targetRaySpace)
     if(pose)return pose
   }
   return null
 }
 selectStart(e){
   const src=e.inputSource,ref=this.xr.getReferenceSpace()
   if(this.selecting.has(src)||!ref)return
   this.selecting.add(src)
   const mode=src.targetRayMode
   if(mode)this.note(mode)
   // A transient eye/hand ray can vanish before the next animation frame.
   // Resolve it on the event's XRFrame and keep only the UI intersection.
   const ray=read(e.frame,ref,src.targetRaySpace)
   const direct=mode==='transient-pointer'||mode==='gaze'||mode==='screen'
   const gaze=direct?ray:this.gaze(e.frame,ref)
   const hit=gaze?this.aim(gaze):this.menu.hit(this.eye,this.look,true)||(ray&&this.aim(ray))
   const state=this.state(src)
   if(!state.used&&(direct||!this.press))this.press={hit:hit||this.remembered(),state}
 }
 async enter(){
   if(this.session||this.pending)return
   this.pending=true
   try{
     // Morning build 171: transparent room, system passthrough, input only.
     const options={requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking']}
     this.hooks.log('request.room')
     const session=await navigator.xr.requestSession('immersive-ar',options)
     if(session.environmentBlendMode!=='alpha-blend'){
       await session.end().catch(()=>{})
       throw new DOMException('No color passthrough','PassthroughError')
     }
     this.session=session;this.match.mr=true;this.anchor=true;this.first=true;this.seen=new Set()
     this.resetInput();this.menu.hover(null)
     session.addEventListener('selectstart',e=>this.selectStart(e))
     session.addEventListener('select',e=>{
       if(!this.selecting.has(e.inputSource)){
         this.selectStart(e);this.selecting.delete(e.inputSource)
       }
     })
     session.addEventListener('selectend',e=>this.selecting.delete(e.inputSource))
     session.addEventListener('visibilitychange',()=>{
       this.match.a[105]=1;this.resetInput();this.menu.hover(null);this.cursor.visible=false
     })
     session.addEventListener('end',()=>{
       if(this.session!==session)return
       this.leaving=false;this.resetInput()
       this.session=null;this.match.mr=false;this.cursor.visible=false
       this.ballOcclusion?.clear();this.menu.hover(null)
       this.match.a[105]=1;this.match.a.fill(0,0,72)
       this.match.a[72]=1.62;this.match.a[73]=this.match.a[74]=0
       this.match.a[75]=0;this.match.a[76]=-1
       this.match.sim.center();this.hooks.exit();this.hooks.log('session.end')
     },{once:true})
     try{
       await this.xr.setSession(session)
       if(this.session!==session)return
       const layer=this.xr.getBaseLayer?.()
       if(layer&&'blendTextureSourceAlpha' in layer){
         layer.blendTextureSourceAlpha=true
         if(!layer.blendTextureSourceAlpha)throw new DOMException('No layer alpha','PassthroughError')
       }
       this.xr.getReferenceSpace()?.addEventListener('reset',()=>{this.anchor=true})
       this.hooks.log('session.ar '+session.environmentBlendMode)
     }catch(e){await session.end().catch(()=>{});throw e}
   }finally{this.pending=false}
 }
 async leave(){
   const session=this.session
   if(!session||this.leaving)return
   this.leaving=true
   try{await session.end()}
   finally{if(this.session===session)this.leaving=false}
 }
 update(frame){
   const s=this.session,ref=this.xr.getReferenceSpace()
   if(this.leaving||!s||!ref||s.visibilityState&&s.visibilityState!=='visible')return false
   const viewer=frame.getViewerPose(ref),{a,o,age}=this.match
   if(!viewer||viewer.transform.position.y<.25){a[105]=1;return false}
   this.eye.copy(viewer.transform.position);this.look.copy(direction(viewer.transform.orientation))
   if(this.anchor){
     a[72]=this.eye.y;a[73]=this.eye.x;a[74]=this.eye.z;a[75]=this.look.x;a[76]=this.look.z
     this.match.sim.center();a[105]=1;this.anchor=false
   }
   // Keep throwing and court placement tied to the head. Only UI uses gaze.
   const gaze=this.gaze(frame,ref)
   const look=gaze?this.aim(gaze):this.menu.hit(this.eye,this.look,true)
   let best=look,edge=null
   for(const [key,state] of this.inputs)if(age-state.last>.35)this.inputs.delete(key)
   for(const src of this.selecting)if(!Array.from(s.inputSources).includes(src))this.selecting.delete(src)
   this.cursor.visible=false
   this.ballOcclusion?.clear()
   for(const src of s.inputSources){
     const mode=src.targetRayMode
     if(mode)this.note(mode)
     const side=src.handedness==='left'?0:1
     const ray=mode==='gaze'?null:read(frame,ref,src.targetRaySpace)
     const hit=gaze?look:look||(ray&&this.aim(ray))
     if(hit&&!best)best=hit
     const state=this.state(src)
     state.last=age
     let button=!!src.gamepad?.buttons[0]?.pressed
     if(src.hand){
       const points=new Map()
       for(const [name,joint] of src.hand){
         const j=read(frame,ref,joint,true);if(!j)continue
         const v=xyz(j);v.radius=j.radius;points.set(name,v)
       }
       this.ballOcclusion?.update(side,points)
       // UI only needs two fingertips. Partial poses never enter the ball solver.
       const thumb=points.get('thumb-tip'),index=points.get('index-finger-tip')
       // Use the measured gap independently per hand. A gamepad's sticky
       // primary button must not suppress a new pinch by either hand.
       if(thumb&&index){
         const gap=thumb.distanceTo(index)
         const close=T.MathUtils.clamp((thumb.radius||.010)+(index.radius||.009)+.010,.028,.035)
         button=gap<(state.closed?close+.012:close)
         state.tracked=age
       }else if(state.closed&&age-state.tracked<.13)button=true
       const h=writeHand(a,side,names.map(n=>points.get(n)))
       if(h&&!this.seen.has(side)){this.seen.add(side);this.hooks.log('hand.ready')}
     }else{
       const pose=read(frame,ref,src.gripSpace)||ray
       if(pose&&src.targetRayMode==='tracked-pointer'){
         const p=xyz(pose)
         if((button&&!hit)||o[8]===side){
           const q=new Q().copy(pose.transform.orientation)
           proxy(a,side,p,q.multiply(new Q().setFromAxisAngle(new V(1,0,0),button?-.42:-1.39)))
         }
       }
     }
     if(!button)state.used=false
     const target=hit||this.remembered()
     if(button&&!state.closed&&!state.used&&target)edge={hit:target,state,wait:src.hand&&!gaze&&target.p.action!=='move'}
     state.closed=button
   }
   if(best){
     this.recent=best;this.recentUntil=age+.15
   }
   // Use an explicit system target when available. An empty select event
   // cannot cancel a valid fingertip press during the same frame.
   if(edge?.wait&&!this.press)this.deferred={...edge,at:age+.055}
   let click=this.press?.hit?this.press:edge&&!edge.wait?edge:null
   if(!click&&this.deferred&&(this.press||age>=this.deferred.at))click=this.deferred
   click||=this.press
   if(click){
     if(this.deferred?.state.closed)this.deferred.state.used=true
     this.deferred=null
   }
   this.press=null
   if(click){
     best=click.hit||best||this.remembered()
     if(best&&click.state.closed)click.state.used=true
     if(edge&&best)edge.state.used=true
   }
   if(best&&!best.p.node.visible)best=null
   this.menu.hover(best)
   // A visible neutral reticle shows which direction targets the UI even between buttons.
   if(!best&&this.menu.hits?.length){
     this.cursor.position.copy(gaze?xyz(gaze):this.eye).addScaledVector(gaze?direction(gaze.transform.orientation):this.look,1.4)
     this.cursor.scale.setScalar(.68);this.cursor.material.opacity=.68
     this.cursor.visible=true
   }
   if(best){
     this.cursor.scale.setScalar(1.15);this.cursor.material.opacity=1
     this.cursor.visible=true;this.cursor.position.copy(best.point)
     if(best.p.action==='move')a[102]=2
     else if(click&&age>=this.block&&this.menu.choose(best)){
       this.block=age+.22;this.recent=null;this.hooks.log('ui.pinch')
     }
   }
   return true
 }
}
