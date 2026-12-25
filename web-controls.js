import {Vector3} from './vendor/three.module.min.js'
import {relics} from './game.mjs'

// In the window the button itself owns the visible lettering and icon.
// PICO's compositor can highlight interactive HTML regions before a pinch.
// In immersive mode draw the same canvas on its original 3D pane.
export function webControls(menu,camera,activate){
 const buttons=new Map(),v=new Vector3()
 const labels={range2:'二分',range3:'三分'}
 const fromTouch=e=>e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents
 function make(p){
   const b=document.createElement('button')
   b.type='button';b.className='court-button'
   const ink=p.ctx.canvas
   ink.setAttribute('aria-hidden','true')
   b.append(ink)
   const clear=()=>{if(menu.focus===p)menu.hover(null)}
   const highlight=()=>{if(!b.hidden&&p.node.visible&&menu.focus!==p)menu.hover({p})}
   let touch=false
   b.onpointerenter=b.onpointermove=e=>{
     if(!fromTouch(e)&&e.buttons===0)highlight()
   }
   b.onpointerdown=e=>{touch=!!fromTouch(e)}
   b.onfocus=()=>{if(!touch&&b.matches(':focus-visible'))highlight()}
   b.onblur=b.onpointerleave=clear
   b.onpointercancel=()=>{touch=false;clear()}
   b.onclick=e=>{
     // Touch browsers synthesize mouse hover and focus after a pinch.
     // A selection must not leave a second highlight on the old button.
     if(touch||fromTouch(e)){clear();b.blur()}
     touch=false
     if(!b.hidden&&p.node.visible)activate({p})
   }
   document.body.append(b);buttons.set(p,b);return b
 }
 function bounds(object,p){
   let l=Infinity,t=Infinity,r=-Infinity,d=-Infinity
   for(const x of [-.5,.5])for(const y of [-.5,.5]){
     v.set(x*p.w,y*p.h,0).applyMatrix4(object.matrixWorld).project(camera)
     const px=(v.x+1)*innerWidth*.5,py=(1-v.y)*innerHeight*.5
     l=Math.min(l,px);r=Math.max(r,px);t=Math.min(t,py);d=Math.max(d,py)
   }
   return [l,t,r-l,d-t]
 }
 return showing=>{
   for(const [p,b] of buttons){
     p.caption.visible=!showing
     if((!showing||!p.node.visible)&&!b.hidden)b.hidden=true
   }
   if(!showing)return
   camera.updateMatrixWorld()
   for(const [key,p] of menu.cards){
     if(!p.node.visible||p.action===null||p.action==='move')continue
     const b=buttons.get(p)||make(p)
     p.caption.visible=false
     const [x,y,w,h]=bounds(p.face,p)
     const rect=[x,y,w,h].map(n=>n.toFixed(2))
     if(b.dataset.bounds!==rect.join()){
       b.dataset.bounds=rect.join()
       b.style.cssText='left:'+rect[0]+'px;top:'+rect[1]+'px;width:'+rect[2]+'px;height:'+rect[3]+'px'
     }
     const [u,top,aw,ah]=bounds(p.art,p)
     const transform='translate('+ (u-x).toFixed(2)+'px,'+(top-y).toFixed(2)+'px) scale('+(aw/w).toFixed(4)+','+(ah/h).toFixed(4)+')'
     if(b.dataset.lift!==transform){p.ctx.canvas.style.transform=transform;b.dataset.lift=transform}
     const label=labels[key]||(key.startsWith('relic')?relics[p.source].join(' '):p.source)
     if(b.getAttribute('aria-label')!==label)b.setAttribute('aria-label',label)
     if(labels[key]){
       const value=String(p.active)
       if(b.getAttribute('aria-pressed')!==value)b.setAttribute('aria-pressed',value)
     }
     if(b.hidden)b.hidden=false
   }
 }
}
