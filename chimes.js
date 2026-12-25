import {json} from './resources.js'
// Uses only the build 171 recordings. Event numbers follow Chimes.kt and StageAudio.kt.
import {balls,clamp} from './game.mjs'
const base='./assets/audio/'
const voices=await json('./assets/sounds.json')
const two=n=>String(n).padStart(2,'0')
function file(n){
 if(typeof n==='string')return n
 if(n>=86)return 'win'+two(n-85)+'.wav'
 return (n>73?'core'+two(n-73):'fx'+two(n))+'.wav'
}
export class Chimes{
 constructor(){
   this.buffers=new Map();this.variation=new Uint32Array(97);this.active=true
   this.delayed=[];this.t=0;this.rim=this.floor=this.hover=this.press=-2;this.phase=0
   const open=()=>{
     if(!window.AudioContext)return
     if(!this.ctx){
       this.ctx=new AudioContext({latencyHint:'interactive'})
       this.master=this.ctx.createGain();this.master.connect(this.ctx.destination)
       this.master.gain.value=+this.active
       for(const k of [2,4,5,6,13,18,19,24,29,30,32,33,51])this.asset(k)
     }
     if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
   }
   for(const name of ['pointerdown','keydown'])window.addEventListener(name,open,true)
 }
 asset(id){
   const name=file(id)
   if(!this.buffers.has(name)){
     const load=fetch(base+name).then(r=>r.arrayBuffer()).then(b=>this.ctx.decodeAudioData(b))
     this.buffers.set(name,load.catch(()=>null))
   }
   return this.buffers.get(name)
 }
 async play(id,volume,rate=1,pan=0){
   const c=this.ctx
   if(!this.active||!c||!id)return
   const played=this.t,buf=await this.asset(id)
   if(!buf||this.t-played>.55||!this.active)return
   const src=c.createBufferSource(),gain=c.createGain()
   src.buffer=buf;src.playbackRate.value=rate;gain.gain.value=volume
   src.connect(gain)
   if(pan&&c.createStereoPanner){
     const channel=c.createStereoPanner();channel.pan.value=clamp(pan,-.28,.28)
     gain.connect(channel);channel.connect(this.master)
   }else gain.connect(this.master)
   src.start()
 }
 pause(value){
   if(this.master)this.master.gain.value=+(!value&&this.active)
   if(this.music){
     if(value||!this.active)this.music.pause()
     else this.music.play().catch(()=>{})
   }
 }
 alt(id,n){return this.variation[id]++%2===0?id:73+n}
 after(delay,id,level){this.delayed.push({t:this.t+delay,id,level})}
 voice(id,name){
   const key=balls[id]
   if(voices[key]?.includes(name))this.play(key+'-'+name+'.ogg',.41)
 }
 event(name,id,data){
   if(name==='tap'){this.press=this.t;this.play(this.alt(4,2),.22)}
   if(name==='confirm')this.play(this.alt(5,3),.135)
   if(name==='hover'&&this.t-this.hover>.24&&this.t-this.press>.35){
     this.hover=this.t;this.play(id?2:3,id?.098:.042)
   }
   if(name==='pickup'){this.hit=false;this.play(13,.42);this.voice(id,name)}
   if(name==='throw')this.voice(id,name)
   if(name==='swish'){
     if(data.clean)this.voice(id,name)
     this.play(this.alt(33,9),.45);this.after(.12,34,.082)
     this.after(.29,this.seconds<=1?43:data.clean?this.alt(39,10):data.base===3||data.bank||data.combo>=2?38:37,.32)
     this.after(.65,data.combo>=3?42:data.base===3?41:40,.125)
   }
 }
 frame(o,t,cmd){
   this.t=t
   if(!o[0])return
   const phase=o[408],level=o[409],age=o[84],sec=o[410],id=o[449],event=o[83]
   if(phase!==this.phase){
     this.delayed.length=0
     if(phase!==2){this.music?.pause();this.music=null}
     if(phase===1){
       this.play(this.phase===3?10:[4,5].includes(this.phase)?11:this.alt(6,4),.32)
       this.music=new Audio(base+'bgm'+two(level)+'.ogg')
       this.music.loop=true;this.music.volume=.285;this.pause(false)
       this.after(.38,51,.15)
       if(level>1)this.after(.61,level%2===0?71:73,.072)
       this.replay=0;this.seconds=60;this.board=this.tear=10
     }else if(phase===3||phase===5){
       this.play(85+level,.34);this.after(.22,61,.115)
       this.after(.79,level>this.record?69:66,.075)
     }else if(phase===4){this.play(this.alt(54,12),.235);this.after(.5,70,.22)}
     else if(phase===0)this.play(1,.12)
     this.phase=phase
   }
   if(!phase)this.record=o[416]
   if(cmd===2||cmd===3)this.play(cmd===2?7:8,.25)
   for(let i=this.delayed.length-1;i>=0;i--){
     const d=this.delayed[i]
     if(t>=d.t){this.play(d.id,d.level);this.delayed.splice(i,1)}
   }
   if(phase!==1&&phase!==2)return
   if(this.music)this.music.volume=age>0||phase===2?.135:.285
   if(sec!==this.seconds&&sec>0&&sec<=10)this.play(sec<=3?53:52,sec<=3?.138:.082)
   this.seconds=sec
   if(age>0&&(!this.replay||age<this.replay))this.play(55,.13)
   if(age>=.88&&this.replay<.88){this.play(56,.056);this.play(o[461]>=3?59:58,.135)}
   if(!age&&this.replay)this.play(57,.076)
   this.replay=age
   const glass=id===9||id===20||id===22,pitch=glass?1.24:([1,1.04,.94,1.02,.89,.76,1.19,1.1,.96,1,.81][id]||1)
   const impact=glass?1.1:id===4?.76:id===5?.84:id===10?.58:1
   if(o[26]<this.board&&o[26]<.08){
     this.play(this.alt(32,8),(.22+.3*o[33])*impact,.96*pitch,o[44]);this.voice(o[444],'board')
   }
   this.board=o[26]
   if(o[286]<this.tear&&o[286]<.10)this.play(35,.16)
   if(this.tear<1.22&&o[286]>=1.22&&o[286]<1.36)this.play(36,.083)
   this.tear=o[286]
   if(event===3){
     this.play(o[443]===10?21:o[443]===7?20:o[446]>18?22:o[406]===3||o[82]>7.6?this.alt(19,6):this.alt(18,5),.28)
     if(o[406]===3)this.after(.19,23,.067)
   }else if(event===5&&t-this.rim>.095){
     this.play(this.hit&&t-this.rim<.3?31:o[43]<.25?29:this.alt(30,7),(.19+.34*o[43])*impact,.98*pitch,o[30])
     if(glass)this.play(26,.09+.15*o[43],1.42,o[30])
     if(id===10)this.play(25,.12,.87,o[30])
     this.hit=true;this.rim=t
   }else if(event===9&&t-this.floor>.087&&o[81]<5){
     this.play(glass?26:id===4||id===5||id===10?25:24,.36*impact/Math.max(o[81],1),pitch+.04*o[81])
     this.floor=t
   }
 }
}
