import {bytes} from './resources.js'
import * as T from './vendor/three.module.min.js'
import {group} from './models.js'
import {relics} from './game.mjs'
import {Pane,ScoreRoll,text,lcd,ice,white,heat,muted,gold} from './panes.js'
const ring=(c,x,y,r,col,filled=false)=>{
 c.beginPath();c.arc(x,y,r,0,Math.PI*2)
 if(filled){c.fillStyle=col;c.fill()}else{c.strokeStyle=col;c.stroke()}
}
const line=(c,x,y,a,b,color,width)=>{
 c.lineWidth=width;c.strokeStyle=color;c.lineCap='round'
 c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
}

// Same 64-unit stamps as the three trial entries in AeroPanels.relicSeal.
const seals={
 1:'M16 30H48L42 47H22ZM22 30L32 46L42 30',
 2:'M22 25H44L40 49H27ZM35 25L38 13H45',
 5:'M29 33C34 18 48 38 33 40C17 42 16 18 33 18C56 18 56 53 30 51C10 50 4 21 25 12'
}
function relicSeal(c,id,x,y,d){
 c.save();c.translate(x-d/2,y-d/2);c.scale(d/64,d/64)
 ring(c,32,32,31,id<=4?'#bf571d':'#19798e',true)
 c.lineWidth=3;c.lineJoin=c.lineCap='round';c.strokeStyle=white
 if(+id===1)ring(c,32,20,7,white)
 if(+id===2){ring(c,16,18,5,white);ring(c,33,36,3,white)}
 c.stroke(new Path2D(seals[id]));c.restore()
}

export async function font(){
 const f=new FontFace('Stratus',await bytes('./assets/AirStratus.ttf'))
 document.fonts.add(await f.load())
}
function star(c,x,y,size){
 c.beginPath()
 for(let i=0;i<10;i++){
   const r=i%2?.47*size:size,a=-Math.PI/2+Math.PI*i/5
   c.lineTo(x+r*Math.cos(a),y+r*Math.sin(a))
 }
 c.closePath();c.fillStyle=gold;c.fill()
}
export class Menu{
 constructor(arena){
   this.match=arena.match;this.home=arena.home
   this.hub=group(this.home);this.score=group(this.home)
   this.roll=new ScoreRoll();this.sub='';this.cards=new Map()
   this.hits=[];this.ray=new T.Raycaster()
   this.confirm=-1;this.focus=null
   this.inverse=new T.Matrix4();this.localRay=new T.Ray();this.localPoint=new T.Vector3()
 }
 card(key,parent,x,y,z,w,h,source,action=null,active=false,draw=null,angle=0,width=0,glass=true){
   let p=this.cards.get(key)
   if(!p){
     p=new Pane(parent,w,h,action,width,glass);this.cards.set(key,p)
   }
   p.action=action;p.node.position.set(x,y,z);p.node.rotation.y=angle;p.node.visible=true
   p.draw(source,active,draw)
   if(action!==null)this.hits.push(p.face)
   return p
 }
 hit(origin,dir,spatial=false){
   this.ray.set(origin,dir)
   const a=this.ray.intersectObjects(this.hits,false)[0]
   if(a)return {p:a.object.userData.pane,point:a.point}
   if(!spatial)return null
   // Small angular tolerance only after all exact hits miss, even on tilted panels.
   let best=null,nearest=Infinity
   for(const face of this.hits){
     const p=face.userData.pane
     const ray=this.localRay.copy(this.ray.ray).applyMatrix4(this.inverse.copy(face.matrixWorld).invert())
     if(ray.direction.z>=-1e-5||ray.origin.z<=0)continue
     const distance=-ray.origin.z/ray.direction.z
     const point=ray.at(distance,this.localPoint)
     const x=T.MathUtils.clamp(point.x,-p.w/2,p.w/2),y=T.MathUtils.clamp(point.y,-p.h/2,p.h/2)
     const error=Math.hypot(x-point.x,y-point.y)/distance
     const limit=p===this.cards.get('exit')?.035:.017
     if(error>limit||error>=nearest)continue
     nearest=error
     best={p,point:new T.Vector3(x*.95,y*.95,0).applyMatrix4(face.matrixWorld)}
   }
   return best
 }
 hover(hit){
   const next=hit?.p||null
   if(this.focus!==next){this.focus?.focus(false,this.match.age);this.match.event('hover',!!next)}
   this.focus=next
   next?.focus(true,this.match.age)
 }
 choose(hit){
   if(!hit)return false
   const p=hit.p
   if(!this.hits.includes(p.face))return false
   p.until=this.match.age+.105
   this.match.event('tap')
   this.press(p.action)
   return true
 }

 press(act){
   const {age,active,o}=this.match
   if(act==='leaveTrial'&&o[408]===0){this.leaveTrial?.();return}
   if(act==='guide'&&o[408]===5){this.sub='guide';return}
   if(act==='back'){this.sub='';return}
   if(this.sub||typeof act!=='number')return
   if(act===19&&active&&this.confirm<=age){this.confirm=age+2;return}
   this.confirm=-1;this.match.action=act
 }
 render(){
   const {o,age,active}=this.match
   this.hits.length=0
   for(const p of this.cards.values())p.node.visible=false
   if(!active)this.confirm=-1
   if(!o[0])return
   this.roll.update(o[24],o[409],active,age)
   this.hub.position.set(0,o[419]-.018,-.96)
   if(active)this.play()
   else if(o[408]===0)this.lobby()
   else if(o[408]===5)this.complete()
   else this.result(o[408]===3)
   if(this.focus&&!this.focus.node.visible)this.hover(null)
   for(const p of this.cards.values())if(p.node.visible)p.focus(this.focus===p,age)
   this.home.updateMatrixWorld(true)
 }
 lobby(){
   const {o}=this.match,hub=this.hub,stage=o[409]
   this.card('trial',hub,0,.214,0,.82,.209,stage,null,false,(c,b,h)=>{
     text(c,'空气投篮',b*.5,h*.32,h*.33)
     text(c,'三关试玩    ·    第 '+stage+' 关    ·    目标 '+o[411]+' 分',b/2,h*.72,h*.195,ice)
   })
   for(const n of [2,3]){
     const on=o[406]===n
     this.card('range'+n,hub,n===2?-.387:.387,-.006,.021,.242,.103,String(on),n,on,c=>{
       c.lineWidth=5;ring(c,122,101,on?29:23,on?ice:muted,on)
       if(on){line(c,109,101,119,112,'#073861',7);line(c,119,112,136,91,'#073861',7)}
       text(c,n===2?'二分':'三分',274,102,78,on?white:muted,218)
     },n===2?.31:-.31,480)
   }
   const label=stage>1?'继续第 '+stage+' 关':'开始游戏'
   this.card('start',hub,0,-.006,.042,.455,.127,label,4,true,(c,b,h)=>{
     c.fillStyle=ice;c.beginPath()
     c.moveTo(b*.124,h*.32);c.lineTo(b*.195,h*.5);c.lineTo(b*.124,h*.68);c.fill()
     text(c,label,b*.56,h*.5,h*.41,white,b*.66)
   })
   const tip='开始游戏后,就不要使用手柄了哦'
   this.card('tip',hub,0,-.19,.02,1.02,.088,tip,null,false,(c,b,h)=>{
     c.fillStyle='#102c49a8';c.beginPath();c.roundRect(3,4,b-6,h-8,h*.49);c.fill()
     text(c,'投篮贴士',b*.119,h*.5,h*.30,ice,b*.18)
     line(c,b*.219,h*.25,b*.219,h*.75,'#95ebff66',2)
     text(c,tip,b*.604,h*.5,h*.33,white,b*.718)
   },0,1440,false)
   if(this.leaveTrial)this.card('leaveTrial',hub,0,-.339,.02,.354,.102,'退出试玩','leaveTrial',false,(c,w,h)=>{
     const x=w*.162,y=h*.5,s=h*.181
     c.strokeStyle=ice;c.lineWidth=h*.035;c.lineCap='round';c.lineJoin='round'
     c.beginPath();c.moveTo(x,y-s);c.lineTo(x-s,y-s);c.lineTo(x-s,y+s);c.lineTo(x,y+s);c.stroke()
     line(c,x-s*.32,y,x+s,y,ice,c.lineWidth)
     line(c,x+s*.53,y-s*.46,x+s,y,ice,c.lineWidth)
     line(c,x+s*.53,y+s*.46,x+s,y,ice,c.lineWidth)
     text(c,'退出试玩',w*.57,y,h*.405,white,w*.66)
   })
 }
 play(){
   const {o,age,trigger,triggerUntil}=this.match,h=this.score
   h.position.set(o[400],o[401]+.705,o[402]-.35)
   h.scale.setScalar(o[406]===3?1.58:1)
     this.card('lcd',h,0,.132,0,.86,.244,[this.roll.value,this.roll.frame,o[411]].join(),null,false,c=>{
       text(c,'当前分数',215,55,44,ice);text(c,'目标分数',645,55,44,muted)
       line(c,430,48,430,196,'#d9f1ff66',2.8);lcd(c,this.roll.value,215,164,136,ice,this.roll.frame);lcd(c,o[411],645,164,136,white)
     },0,860)
     this.card('clock',h,0,.339,0,.395,.132,o[410],null,false,c=>{
       c.lineWidth=9;ring(c,176,132,46,muted);line(c,176,105,176,132,muted,9);line(c,176,132,197,143,muted,9)
       text(c,'秒',614,132,86,muted);lcd(c,o[410],395,132,204,o[410]<=10?heat:white)
     },0,790)

   if(trigger&&age<triggerUntil){
     const label=Object.entries(relics).filter(([id])=>trigger&(1<<(id-1)))
       .map(([id,[name]])=>name+(id==='5'?' +3 秒':' +1 分')).join('   ')
     if(label)this.card('bonus',this.hub,0,-.316,-.39,.59,.083,label,null,false,(c,b,k)=>text(c,label,b*.5,k*.5,k*.44,gold))
   }
   if(o[768]){
     this.card('equipped',this.hub,-.67,-.228,-.28,.32,.106,o[768],null,false,(c,b,k)=>{
       const ids=Object.keys(relics).filter(id=>o[768]&(1<<(id-1)))
       ids.forEach((id,i)=>relicSeal(c,id,b/2+(i-(ids.length-1)/2)*k*1.11,k/2,k*.96))
     },.34,512,false)
   }
   // Do not remove the exit control while holding, shooting or replaying.
   this.card('exit',this.hub,-.67,-.36,-.28,.33,.12,age<this.confirm?'确认退出':'退出本局',19,age<this.confirm,null,.34)
   if(o[22]<0&&!o[84]){
     this.card('move',h,.966,-1.069,.06,.161,.161,'move','move',false,(c,w,b)=>{
       ring(c,w/2,b/2,w*.078,white,true)
       for(let i=0;i<4;i++){c.save();c.translate(w/2,b/2);c.rotate(i*Math.PI/2);line(c,-w*.095,-b*.204,0,-b*.302,ice,9);line(c,0,-b*.302,w*.095,-b*.204,ice,9);c.restore()}
     })
   }
 }

 result(won){
   const {o}=this.match,h=this.hub,stage=o[409]
   this.card('result',h,0,won?.225:.105,0,.963,.212,[won,stage,o[24]].join(),null,false,(c,w,b)=>{
     text(c,'第 '+stage+' 关'+(won?'挑战成功':'挑战失败'),w*.5,b*.33,b*.31,won?ice:white)
     text(c,'得分 '+o[24]+'    ·    目标 '+o[411]+'    ·    进球 '+o[413],w*.5,b*.72,b*.193,muted)
   })
   if(won){
     this.card('instruction',h,0,.038,.01,.754,.082,'选一件遗物进入第 '+(stage+1)+' 关，每关触发一次')
     for(let i=0;i<2;i++){
       const id=o[766+i],[name,effect]=relics[id]
       this.card('relic'+i,h,i?.26:-.26,-.108,.033,.49,.139,id,22+i,false,c=>{
         const color=id<=4?'#ffcc70':ice
         relicSeal(c,id,103,113,128)
         text(c,id<=4?'得分':'时间',694,75,31,color,126)
         text(c,name,402,74,62,color,410)
         text(c,effect,475,160,45,white,594)
       },i?-.14:.14,806)
     }
     this.card('next',h,.149,-.277,.027,.412,.097,'跳过遗物，进入下一关',4)
   }else{
     this.card('retry',h,.149,-.118,.027,.412,.107,'重打第 '+(o[771]+1)+' 关',4,true)
   }
   this.card('home',h,-.223,won?-.277:-.118,.027,.262,.097,'主菜单',19)
 }
 complete(){
   const hub=this.hub,{o}=this.match
   if(this.sub==='guide'){
     this.card('guideText',hub,0,.084,0,1.04,.41,'guide',null,false,(c,b,h)=>{
       text(c,'下载完整版',b/2,h*.177,h*.161,ice)
       text(c,'戴上 PICO 头显，打开 VibeLab',b/2,h*.416,h*.105)
       text(c,'搜索「空气投篮」',b/2,h*.634,h*.141,gold)
       text(c,'进入同名作品详情页，选择下载',b/2,h*.83,h*.098,muted)
     })
     this.card('back',hub,0,-.226,.037,.397,.111,'返回通关页','back',true)
     return
   }
   this.card('complete',hub,0,.105,0,1.015,.34,String(o[24]),null,false,(c,b,h)=>{
     star(c,b*.408,h*.227,h*.075);star(c,b*.5,h*.18,h*.101);star(c,b*.592,h*.227,h*.075)
     text(c,'三关挑战成功！',b*.51,h*.504,h*.219)
     text(c,'第 3 关    ·    得分 '+o[24]+'    ·    命中 '+o[413]+' 球',b*.5,h*.803,h*.122,ice)
   })
   this.card('restart',hub,-.329,-.186,.035,.356,.122,'从头试玩',4,false)
   this.card('download',hub,.194,-.186,.035,.623,.122,'前往VibeLab下载完整版','guide',true)
 }
}
