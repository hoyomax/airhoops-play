import * as T from './vendor/three.module.min.js'
import {piece,group} from './models.js'
import {clamp} from './game.mjs'

export const ice='#95ebff',white='#ffffff',muted='#d4eaff',gold='#ffe5a1',heat='#ffad87'
const geometry=new Map()
// Cross sections from CrystalPane.kt, one tinted lens and one curved clear lip.
function crystal(w,h){
 const key=w+'/'+h
 if(geometry.has(key))return geometry.get(key)
 const radius=(w/h>2.45||w===h)&&h<=.18?h*.488:Math.min(h*.315,w*.115),lip=Math.min(.014,h*.082)
 function build(face){
   const xyz=[],normals=[],rgba=[],index=[],count=52
   function band(inset,z,angle,light,alpha){
     const first=xyz.length/3
     for(let c=0;c<4;c++)for(let j=0;j<=12;j++){
       const a=(c+j/12)*Math.PI*.5,x=Math.cos(a),y=Math.sin(a)
       const px=(c===0||c===3?w*.5-radius:radius-w*.5)+x*(radius-inset)
       const py=(c<2?h*.5-radius:radius-h*.5)+y*(radius-inset)
       const sky=clamp(.50+py/h-.14*px/w,0,1),k=light*(face?.34+.66*sky:.65+.35*sky)
       xyz.push(px,py,z);normals.push(x*Math.sin(angle),y*Math.sin(angle),Math.cos(angle))
       rgba.push(k*(.58+.42*sky),k*(.85+.15*sky),k,alpha)
     }
     if(first>=count)for(let j=0;j<count;j++){
       const a=first+j,b=first+(j+1)%count
       index.push(a-count,a,b,a-count,b,b-count)
     }
   }
   if(face){
     xyz.push(0,0,-.0035);normals.push(0,0,1);rgba.push(.33,.45,.59,1)
     band(2.1*lip,-.005,.065,.79,.99)
     for(let j=0;j<count;j++)index.push(0,j+1,(j+1)%count+1)
     band(1.28*lip,-.0058,.13,1,.86);band(lip,-.006,.18,.6,.96)
   }else{
     const strength=[.13,.85,.31,.19,.67,1,.78],alpha=[.72,.61,.47,.44,.65,1,.86]
     for(let j=0;j<=6;j++){
       const a=j*Math.PI/12
       band(lip*(1-Math.sin(a)),-.006-lip*(1-Math.cos(a)),a+.18*(1-j/6),strength[j],alpha[j])
     }
     band(.0006,-.012-lip,1.72,.17,.74)
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
   g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(index)
   return g
 }
 const pair=[build(true),build(false)];geometry.set(key,pair);return pair
}
export function text(c,msg,x,y,size,color=white,max=c.canvas.width*.86){
 c.save();c.textAlign='center';c.textBaseline='middle';c.shadowColor='#05163199';c.shadowOffsetY=2;c.shadowBlur=2.8
 c.fillStyle=color;c.font=size+'px Stratus, "Microsoft YaHei", sans-serif'
 const n=c.measureText(msg).width
 if(n>max)c.font=(size*max/n)+'px Stratus, "Microsoft YaHei", sans-serif'
 c.fillText(msg,x,y);c.restore()
}
// Build 171 uses a ten-frame counter with a delayed carry into the tens digit.
export class ScoreRoll{
 update(points,level,active,now){
   if(!active||level!==this.level||points<this.goal||points-this.goal>4){
     this.goal=this.value=points;this.frame=0;this.level=level;return
   }
   if(points>this.goal){
     if(this.value===this.goal)this.start=now
     this.goal=points
   }
   if(this.value===this.goal)return
   while(this.value<this.goal&&now-this.start>=.195){this.value++;this.start+=.195}
   const t=clamp((now-this.start)/.135,0,1)
   this.frame=this.value===this.goal?0:Math.round(t*t*(3-2*t)*10)
   if(this.frame===10){this.value++;this.start+=.195;this.frame=0}
 }
}
export function lcd(c,n,x,y,h,color,frame=0){
 const w=h*.651,bits=[63,6,91,79,102,109,125,7,127,111],v=clamp(n,0,99)
 c.save();c.translate(x-w,y-h*.5);c.scale(w/112,h/172)
 const draw=digit=>{
   const lit=bits[digit]
   ;[[56,22,0],[92,54,1],[92,118,1],[56,150,0],[20,118,1],[20,54,1],[56,86,0]].forEach(([x,y,vertical],i)=>{
     const a=vertical?30:34,b=a-8.5
     c.save();c.translate(x,y);if(vertical)c.rotate(Math.PI/2)
     c.fillStyle=lit&(1<<i)?color:'#80b4de18'
     c.beginPath();c.moveTo(-a,0);c.lineTo(-b,-8.5);c.lineTo(b,-8.5);c.lineTo(a,0);c.lineTo(b,8.5);c.lineTo(-b,8.5);c.fill();c.restore()
   })
 }
 for(let i=0;i<2;i++){
   const digit=i?v%10:Math.floor(v/10),f=i||v%10===9?frame:0
   c.save();c.beginPath();c.rect(0,0,112,172);c.clip();c.translate(0,-172*f/10)
   draw(digit)
   if(f){c.translate(0,172);draw((digit+1)%10)}
   c.restore();c.translate(112,0)
 }
 c.restore()
}
export class Pane{
 constructor(parent,w,h,action,width=0,glass=true){
   this.node=group(parent);this.art=group(this.node);this.action=action;this.lift=0;this.w=w;this.h=h
   const canvas=document.createElement('canvas');canvas.width=width||Math.round(Math.min(1450,w*1850));canvas.height=Math.round(canvas.width*h/w)
   this.ctx=canvas.getContext('2d')
   this.tex=new T.CanvasTexture(canvas);this.tex.colorSpace=T.SRGBColorSpace;this.tex.anisotropy=4
   const flags={transparent:true,depthWrite:false}
   if(glass){
     const [lens,bevel]=crystal(w,h)
     const p={...flags,vertexColors:true,roughness:.29,metalness:.035}
     this.lens=piece(this.art,lens,new T.MeshStandardMaterial(p));this.lens.renderOrder=10
     this.edge=piece(this.art,bevel,new T.MeshStandardMaterial({...p,color:new T.Color(.69,.88,1),emissive:new T.Color(.018,.035,.055),opacity:.78}));this.edge.renderOrder=11
   }
   // Keep hit testing on the original plane while the glass moves towards the player.
   const plane=new T.PlaneGeometry(w,h)
   const caption=piece(this.art,plane,new T.MeshBasicMaterial({...flags,map:this.tex}))
   this.caption=caption;caption.renderOrder=12
   this.face=piece(this.node,plane,caption.material)
   this.face.visible=false;this.face.userData.pane=this;this.node.visible=false
 }
 draw(source,active,draw){
   this.active=active
   if(this.source===source)return
   this.source=source
   const c=this.ctx,{width:w,height:h}=c.canvas
   c.clearRect(0,0,w,h)
   if(draw)draw(c,w,h)
   else text(c,source,w*.5,h*.5,h*.40)
   this.tex.needsUpdate=true
 }
 focus(on,now){
   if(!this.lens)return
   const lit=this.active||on
   const m=this.lens.material
   m.color.setRGB(...(lit?[.036,.255,.5]:[.025,.072,.156]))
   m.emissive.setRGB(...(lit?[.006,.049,.112]:[.003,.015,.042]))
   this.edge.material.emissive.setRGB(...(on?[.09,.55,.77]:[.018,.035,.055]))
   m.opacity=lit?.785:.735;this.edge.material.opacity=on?1:.78
   const dt=this.last===undefined?1/72:clamp(now-this.last,0,.1)
   this.last=now
   const down=now<this.until
   this.lift=T.MathUtils.damp(this.lift,down?-.36:on?1:0,down?42:26,dt)
   this.art.scale.setScalar(1+this.lift*.09)
   this.art.position.z=this.lift*.032
   m.emissive.g+=.054*Math.max(0,this.lift)
   m.emissive.b+=.095*Math.max(0,this.lift)
 }
}
