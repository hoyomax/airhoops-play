import * as T from './vendor/three.module.min.js'
import {Match,engine,load} from './engine.js'
import {Arena} from './arena.js'
import {Menu,font} from './menu.js'
import {Spatial,proxy} from './xr.js'
import {Chimes} from './chimes.js'
import {clamp} from './game.mjs'
import {webControls} from './web-controls.js'

const $=id=>document.getElementById(id),field=$('field')
const usb=['127.0.0.1','localhost'].includes(location.hostname)&&new URLSearchParams(location.search).has('usb')
function log(msg){if(usb)fetch('/__xr',{method:'POST',body:msg,keepalive:true}).catch(()=>{})}
log('boot.trial.direct')
let cancelHint
function hint(msg,duration=3000){$('hint').textContent=msg;clearTimeout(cancelHint);cancelHint=setTimeout(()=>$('hint').textContent='',duration)}
const V=T.Vector3,Q=T.Quaternion
const chimes=new Chimes()
function audioEvent(type,id,result){
 chimes.event(type,id,result)
 if(type==='storage')hint('当前浏览器无法保存进度')
 if(['start','pickup','throw','swish','finish'].includes(type))log(type)
}

async function start(){
 const renderer=new T.WebGLRenderer({canvas:field,alpha:true,antialias:true,powerPreference:'high-performance'})
 renderer.xr.enabled=true;renderer.setClearColor(0,0)
 const camera=new T.PerspectiveCamera(65,1,.03,75)
 const [runtime]=await Promise.all([engine(),font()])
 const match=new Match(runtime,load()),arena=new Arena(match),menu=new Menu(arena)
 const {a,o}=match
 const eye=new V(0,1.62,0),look=new V(0,0,-1)
 let drag,arm,baseFov,first=true,last=0,desktopTime=0
 function resize(){
   if(renderer.xr.isPresenting)return
   const aspect=innerWidth/innerHeight
   camera.aspect=aspect;baseFov=camera.fov=Math.max(55,2*Math.atan(.414/aspect)*180/Math.PI)
   camera.position.copy(eye);camera.rotation.set(0,0,0)
   camera.updateProjectionMatrix();camera.updateMatrixWorld()
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,2048/Math.max(innerWidth,innerHeight)));renderer.setSize(innerWidth,innerHeight,false)
 }
 resize();window.addEventListener('resize',resize)
 await arena.init();match.event=audioEvent;match.sound=chimes
 const xr=new Spatial(renderer,arena,menu,{log,exit:()=>{
   document.documentElement.classList.remove('in-xr')
   last=desktopTime=0;arm=drag=null;$('hint').textContent=''
   // Let WebXRManager restore the window framebuffer before resizing it.
   queueMicrotask(resize)
 }})
 async function leaveTrial(){
   if(xr.leaving||xr.pending)return
   try{
     await xr.leave()
     if(document.fullscreenElement)await document.exitFullscreen()
   }catch(e){log('exit.error '+e.name);hint('请重试退出试玩')}
 }
 const begin=async (startHit=null)=>{
   if(xr.session||xr.pending)return
   try{
     drag=arm=null;last=0
     await xr.enter()
     if(!xr.session)return
     // Keep the GPU canvas attached for XR. Hide the non-immersive page
     // immediately, including any DOM buttons left over from the last frame.
     document.documentElement.classList.add('in-xr')
     syncControls(false)
     if(startHit)menu.choose(startHit)
   }
   catch(e){
     log('session.error '+e.name)
     if(e.name==='PassthroughError')hint('头显未开启彩色透视，请检查透视设置后重试',6500)
     else if(e.name==='NotSupportedError'&&startHit){
       // Desktop browsers can advertise AR even with no headset attached.
       // Keep the flat trial playable without ever requesting opaque VR.
       menu.choose(startHit)
       hint('当前无法开启彩色透视，已在网页中开始。可从右上角重试',6000)
     }else if(e.name==='NotSupportedError')hint('暂时无法使用透视或手部追踪，请退出其他沉浸画面并检查手部追踪',7000)
     else hint('请允许浏览器使用空间模式和手部追踪，然后重试',6000)
   }
 }
 $('ar').onclick=()=>begin()
 xr.support().then(([ar,vr])=>{
   xr.ar=ar;xr.vr=vr;xr.available=ar;document.querySelector('nav').hidden=!ar;$('ar').hidden=!ar
   log('ready ar.'+ar+' vr.'+vr)
 })
 const ray=new T.Raycaster()
 function hit(e){
   ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},camera)
   return menu.hit(ray.ray.origin,ray.ray.direction)
 }
 // Start passthrough directly in the user activation. Never start a timer
 // behind a permission prompt. A player already in MR stays in their session.
 const startFromPage=found=>!!found&&found.p===menu.cards.get('start')&&
   (xr.ar===true||(xr.ar===undefined&&!!navigator.xr))
 const syncControls=webControls(menu,camera,found=>{
   if(xr.session||xr.pending)return
   if(startFromPage(found))begin(found)
   else {
     if(found?.p===menu.cards.get('start')&&xr.vr&&!xr.ar)hint('当前浏览器未提供彩色透视，已留在网页模式',5500)
     menu.choose(found)
   }
 })
 let pendingStart=null
 field.onpointerdown=e=>{
   if(xr.session||xr.pending||e.button!==0)return
   pendingStart=null
   const found=hit(e)
   if(startFromPage(found)){pendingStart=e.pointerId;return}
   if(found){menu.choose(found);return}
   field.setPointerCapture(e.pointerId)
   drag={x:e.clientX,y:e.clientY,id:e.pointerId}
 }
 field.onpointermove=e=>{
   if(xr.session)return
   // Only dedicated DOM buttons are pointer regions, never the entire court.
   if(e.pointerType!=='touch')menu.hover(null)
   field.style.cursor=match.active?'grab':'default'
 }
 function toss(x,strength){
   if(!match.active||arm||o[8]>=0||!o[0])return
   const slot=2
   const start=arena.slots[slot].getWorldPosition(new V())
   const at=eye.clone().add(new V(.055,.05,-.19))
   arm={time:0,start,at,x,strength}
 }
 field.onpointerup=e=>{
   if(e.pointerId===pendingStart){
     pendingStart=null
     const found=hit(e)
     if(startFromPage(found))begin(found)
     else if(found&&found.p===menu.cards.get('start'))menu.choose(found)
     return
   }
   if(e.pointerId!==drag?.id)return
   const d=(drag.y-e.clientY)/innerHeight
   if(d>.045)toss((e.clientX-drag.x)/innerHeight,clamp(d/.31,.5,1.55))
   drag=null
 }
 field.onpointercancel=()=>{drag=pendingStart=null}
 window.addEventListener('keydown',e=>{
   if(e.repeat||xr.session||xr.pending||e.target.closest('button'))return
   if(e.code==='Space'){
     e.preventDefault()
     const startButton=menu.cards.get('start')
     const found=startButton?.node.visible?{p:startButton}:null
     if(startFromPage(found))begin(found)
     else if(match.active)toss(0,1)
     else if(!menu.sub)menu.press(4)
   }
   if(e.key==='Escape'){if(menu.sub)menu.press('back');else if(o[408]!==0&&o[408]!==5)menu.press(19)}
   if(e.key==='m'||e.key==='M'){chimes.active=!chimes.active;chimes.pause(false)}
 })
 function desktopHand(dt){
   if(!arm)return
   if(!match.active||o[10]&&arm.time>.15){arm=null;return}
   const {time:t,start,at,x,strength}=arm
   const u=clamp((t-.54)*14*strength,0,1)
   const p=start.clone().lerp(at,Math.min(1,t/.44))
   p.addScaledVector(new V(-.01+x*.5,.186,-.262),u)
   proxy(a,1,p,new Q().setFromAxisAngle(new V(1,0,0),-.40-.56*u))
   arm.time+=dt
   if(arm.time>.90){arm=null;a[105]=1}
 }
 document.addEventListener('visibilitychange',()=>{
   last=0;if(!xr.session){a[105]=1;arm=null}
   chimes.pause(document.hidden&&!xr.session)
 })
 // The non-immersive landing camera has a known stable pose.
 for(let i=0;i<54;i++)match.frame(1/72,eye,look)
 renderer.setAnimationLoop((ms,frame)=>{
   const t=ms*.001,dt=last?Math.max(.00001,t-last):1/72;last=t
   if(!frame&&(xr.session||document.hidden))return
   a.fill(0,0,72)
   if(frame){
     if(!xr.update(frame))return
     match.frame(dt,xr.eye,xr.look)
   }else{
     // A mouse swipe emulates the original 72 Hz input clock, independent of monitor refresh.
     // XR hand poses always use their measured frame time.
     desktopTime+=Math.min(.24,dt)
     while(desktopTime>=1/72){
       a.fill(0,0,72);desktopHand(1/72);match.frame(1/72,eye,look);desktopTime-=1/72
     }
     const playing=match.active&&!menu.sub,blend=clamp(dt*9,0,1)
     const fov=playing?Math.max(baseFov,76,2*Math.atan(.60/camera.aspect)*180/Math.PI):baseFov
     camera.rotation.x+=blend*((playing?-.115:0)-camera.rotation.x)
     camera.rotation.y+=blend*((playing?-.09:0)-camera.rotation.y)
     if(camera.fov!==fov){
       camera.fov+=blend*(fov-camera.fov)
       if(Math.abs(camera.fov-fov)<.005)camera.fov=fov
       camera.updateProjectionMatrix()
     }
   }
   arena.render(o,frame?xr.eye:eye,t,!match.active)
   menu.leaveTrial=(xr.session||document.fullscreenElement)?leaveTrial:null
   menu.render()
   document.querySelector('nav').hidden=!!xr.session||!xr.available||o[408]===5
   syncControls(!frame&&!xr.session)
   renderer.render(arena.scene,camera)
   if(first){first=false;$('loading').hidden=true;log('court.frame')}
   if(frame&&xr.first){xr.first=false;log('xr.rendered')}
 })
}
start().catch(e=>{
 console.error(e);log('startup.error '+e.name)
 const detail=e.target?.src?.split('/').pop()||e.message||e.name
 $('loading').textContent='加载中断，点此重试 · '+String(detail).slice(0,75)
 $('loading').onclick=()=>location.reload()
})
