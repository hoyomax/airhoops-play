import {bytes} from './resources.js'
import {restore,key,clamp} from './game.mjs'
const env={asinf:Math.asin,atan2f:Math.atan2,sin:Math.sin,cos:Math.cos,sinf:Math.sin,cosf:Math.cos,powf:Math.pow,tanhf:Math.tanh,expf:Math.exp}
export async function engine(data,seed=Math.floor(Math.random()*2147483500)+1){
 const wasm=await WebAssembly.instantiate(data||await bytes('./airhoops.wasm'),{env})
 const sim=wasm.instance.exports;sim.__wasm_call_ctors();sim.seed(seed)
 return {sim,a:new Float32Array(sim.memory.buffer,sim.inputs(),295),o:new Float32Array(sim.memory.buffer,sim.outputs(),sim.count())}
}
export function load(){
 let w
 try{w=JSON.parse(localStorage.getItem(key))}catch{}
 return restore(w)
}
export class Match{
 constructor(runtime,w){
   Object.assign(this,runtime);this.w=w
   const a=this.a
   a[80]=w.cleared;a[101]=1+Math.floor(Math.random()*16000000);a[294]=w.stage
   this.action=0;this.age=0;this.mr=false;this.event=()=>{}
 }
 get active(){return this.o[408]===1||this.o[408]===2}
 save(){
   try{localStorage.setItem(key,JSON.stringify(this.w))}catch{this.event('storage')}
 }
 frame(dt,eye,look){
   const {a,o,w,sim}=this
   const old=o[408],id=o[449],held=o[8],cmd=this.action
   a[72]=eye.y;a[73]=eye.x;a[74]=eye.z;a[75]=look.x;a[76]=look.z
   a[77]=cmd;this.action=0;a[104]=+!this.mr
   sim.tick(clamp(dt,0,.45));a[105]=0;a[102]=0
   this.age+=dt;this.sound?.frame(o,this.age,cmd)
   const p=o[408]
   if(old!==1&&p===1){this.event('start',o[409]);this.trigger=0}
   if(o[8]>=0&&held<0&&p===1)this.event('pickup',o[449])
   if(o[11]===2||o[11]===3)this.event('throw',o[449]===-1?id:o[449])
   for(let i=0;i<o[707];i++){
     const j=708+7*i
     this.event('swish',o[j+1],{clean:o[j+4],base:o[j+3],bank:o[j+5],combo:o[j+6]})
   }
   if(o[769]){this.trigger=o[769];this.triggerUntil=this.age+1.3}
   if(old!==p){
     if(old===1&&p!==1)this.event('finish',p)
     w.stage=o[771];w.cleared=o[416];this.save()
   }
 }
}
