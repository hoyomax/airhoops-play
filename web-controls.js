import {Vector3} from './vendor/three.module.min.js'
import {relics} from './game.mjs'

// Give the browser one accessible target per projected button. Headset browsers
// may route system hover/click to a DOM control without moving a canvas pointer.
export function webControls(menu,camera,activate){
 const root=document.createElement('div')
 root.id='targets';document.body.append(root)
 const buttons=new Map(),v=new Vector3()
 const labels={range2:'二分',range3:'三分'}
 function make(p){
   const b=document.createElement('button')
   b.type='button'
   b.onfocus=b.onpointerenter=()=>{if(p.node.visible)menu.hover({p})}
   b.onblur=b.onpointerleave=()=>{if(menu.focus===p)menu.hover(null)}
   b.onclick=()=>{if(p.node.visible)activate({p})}
   root.append(b);buttons.set(p,b);return b
 }
 return showing=>{
   root.hidden=!showing
   if(!showing)return
   camera.updateMatrixWorld()
   for(const [p,b] of buttons)if(!p.node.visible)b.hidden=true
   for(const [key,p] of menu.cards){
     if(!p.node.visible||p.action===null||p.action==='move')continue
     const b=buttons.get(p)||make(p)
     let l=Infinity,t=Infinity,r=-Infinity,d=-Infinity
     for(const x of [-.5,.5])for(const y of [-.5,.5]){
       v.set(x*p.w,y*p.h,0).applyMatrix4(p.face.matrixWorld).project(camera)
       const px=(v.x+1)*innerWidth*.5,py=(1-v.y)*innerHeight*.5
       l=Math.min(l,px);r=Math.max(r,px);t=Math.min(t,py);d=Math.max(d,py)
     }
     const rect=[l,t,r-l,d-t].map(Math.round)
     const bounds=rect.join()
     if(b.dataset.bounds!==bounds){
       b.dataset.bounds=bounds
       b.style.cssText='left:'+rect[0]+'px;top:'+rect[1]+'px;width:'+rect[2]+'px;height:'+rect[3]+'px'
     }
     const label=labels[key]||(key.startsWith('relic')?relics[p.source].join(' '):p.source)
     if(b.ariaLabel!==label)b.setAttribute('aria-label',label)
     b.hidden=false
   }
 }
}
