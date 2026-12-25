import {json} from './resources.js'

import * as T from './vendor/three.module.min.js'
import {piece,group,texLoader} from './models.js'
import {clamp} from './game.mjs'
function dome(parent,i){
 const pts=[],uv=[],ids=[],n=72
 for(let row=0;row<=64;row++){
   const lat=(row/64-.5)*Math.PI,j=Math.abs(row-32),r=Math.cos(lat)
   const y=j<=6?64*j:j<=12?384+(j-6)*40:j<=20?624+(j-12)*16:752+(j-20)*6
   for(let x=0;x<=n;x++){
     const a=(i+x/n-1)*Math.PI,k=pts.length/3
     pts.push(r*Math.sin(a),Math.sin(lat),-r*Math.cos(a));uv.push((4+x/n*4088)/4096,.5+Math.sign(row-32)*y/1664)
     if(x<n&&row<64)ids.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1)
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ids)
 const tex=texLoader.load('assets/CloudSea'+(i?'East':'')+'.jpg');tex.colorSpace=T.SRGBColorSpace
 const m=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,depthWrite:false})
 const sky=piece(parent,geo,m);sky.scale.setScalar(40);sky.renderOrder=-9
}

export const layout=await json('./assets/court.json')
function deck(root,top,texture){
 const positions=[],uv=[],index=[]
 for(const [k,left,right,first,end] of layout.deck){
   if(k!==top)continue
   const base=positions.length/3
   for(let i=0;i<4;i++){
     const x=(i%2?right:left)/64,z=(i<2?first:end)/64
     positions.push(x*16-8,k?-.51:-1.02,z*16-8)
     uv.push((k*896+x*895+.5)/1792,1-(z*895+.5)/896)
   }
   index.push(base,base+2,base+1,base+1,base+2,base+3)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index)
 const node=piece(root,geo,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}))
 node.renderOrder=-15+top
 return node
}
function markings(root){
 const vertices=[],rgba=[],normals=[],index=[]
 for(const [kind,x,z,u,v] of layout.lines){
   const line=kind==='L',len=Math.hypot(u-x,v-z)
   const count=line?1:Math.ceil((v-u)*Math.PI/180*Math.sqrt(z/.005))
   for(const sign of [-1,1]){
     for(let i=0;i<=count;i++){
       const f=i/count,a=(u+(v-u)*f)*Math.PI/180
       const nx=line?(z-v)/len:Math.sin(a),nz=line?(u-x)/len:Math.cos(a)
       const px=line?x+(u-x)*f:z*nx,pz=line?z+(v-z)*f:x+z*nz
       const l=clamp(.5+sign*(.47*nx+.167*nz),0,1)
       let j=0
       for(const [w,h,s,opacity,r,g,b,R,G,B] of layout.glass){
         const o=vertices.length/3,n=layout.glass.length
         vertices.push(px+sign*w*nx,h,pz+sign*w*nz)
         normals.push(sign*nx*Math.sin(s),Math.cos(s),sign*nz*Math.sin(s))
         rgba.push(r+l*(R-r),g+l*(G-g),b+l*(B-b),opacity)
         if(i&&j)index.push(o-1,o,o-n-1,o-n-1,o,o-n)
         j++
       }
     }
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4));geo.setIndex(index)
 const glass=new T.MeshStandardMaterial({vertexColors:true,transparent:true,roughness:.15,metalness:.065,side:T.DoubleSide,depthWrite:false})
 const floor=piece(root,geo,glass);floor.renderOrder=-10
 return floor
}
export class Clouds{
 constructor(scene,home){
   this.sky=group(scene);dome(this.sky,0);dome(this.sky,1)
   this.surface=group(home)
   const t=texLoader.load('./assets/CloudDeck.webp');t.colorSpace=T.SRGBColorSpace
   this.lower=deck(this.surface,0,t);this.upper=deck(this.surface,1,t)
   this.floor=markings(this.surface)
 }
 update(o,eye,t,mr){
   this.sky.visible=this.surface.visible=!mr
   if(mr)return
   this.sky.position.copy(eye);this.sky.quaternion.copy(this.surface.parent.quaternion)
   this.surface.position.y=o[465]
   const time=t*2.5,x=Math.sin(time*.041),z=Math.sin(time*.029),s=Math.sin(time*.154)
   this.lower.position.set(.31*x,.018*s,.48+.105*z)
   this.upper.position.set(.53*x,.056*Math.sin(time*.154-.58)+.021*Math.sin(time*.237+.7),.48+.19*z)
   this.floor.position.set(o[400],.002,o[402])
   const u=o[28]<.65?Math.sin(Math.PI*o[28]/.65):0
   this.floor.material.emissive.setRGB(.012+.16*u,.019+.24*u,.026+.28*u)
 }
}

