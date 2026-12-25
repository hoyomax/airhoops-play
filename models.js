import {clouds} from './cloud.js'
import * as T from './vendor/three.module.min.js'
import {balls} from './game.mjs'
const origin=new URL('./assets/',import.meta.url)
export const catalog=await fetch(new URL('items.json',origin)).then(r=>r.json())
export const texLoader=new T.TextureLoader()
export const mat=(color,opts={})=>new T.MeshStandardMaterial({color,roughness:.43,metalness:.08,...opts})
export function piece(parent,geo,material,x=0,y=0,z=0){
 const node=new T.Mesh(geo,material);parent.add(node);node.position.set(x,y,z);return node
}
export const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);parent?.add(g);return g}
export function lights(scene){
 const top=new T.HemisphereLight(0xfffaff,0xb5dbff,1.85),sun=new T.DirectionalLight(0xfff1d9,2.05),edge=new T.DirectionalLight(0x90e8ff,1.5)
 sun.position.set(-4,6,4);edge.position.set(4,1,-4);scene.add(top,sun,edge)
}
const geomCache=new Map(),texCache=new Map(),modelCache=new Map()
function memo(map,key,create){
 if(!map.has(key))map.set(key,create().catch(e=>{map.delete(key);throw e}))
 return map.get(key)
}
export async function geometry(key){
 return memo(geomCache,key,async()=>{
   const resp=await fetch(new URL(key+'.mesh',origin))
   if(!resp.ok)throw Error(key+' mesh')
   const b=await resp.arrayBuffer(),[n,m]=new Uint32Array(b,0,2)
   if(b.byteLength!==8+n*16+2*m)throw Error('invalid mesh '+key)
   const q=new Int16Array(b,8,n*8),v=new Float32Array(n*8)
   for(let i=0;i<v.length;i++)v[i]=q[i]/(i%8<3?26000:i%8<6?32760:4096)
   const g=new T.BufferGeometry(),attr=new T.InterleavedBuffer(v,8)
   g.setAttribute('position',new T.InterleavedBufferAttribute(attr,3,0))
   g.setAttribute('normal',new T.InterleavedBufferAttribute(attr,3,3))
   g.setAttribute('uv',new T.InterleavedBufferAttribute(attr,2,6))
   g.setIndex(new T.BufferAttribute(new Uint16Array(b,8+16*n,m),1))
   return g
 })
}
async function colorMap(key,linear=false){
 return memo(texCache,key,async()=>{
   const t=await texLoader.loadAsync(new URL(key+'.webp',origin).href)
   t.colorSpace=linear?T.NoColorSpace:T.SRGBColorSpace;t.anisotropy=4
   return t
 })
}
const special={
 vane0:[[.98,.026,.041],[.36,.013,.018]],vane1:[[.012,.56,.96],[.008,.215,.42]],
 vane2:[[1,.57,.016],[.36,.18,.006]],inclusions:[[.79,.97,1],[.32,.62,.72]],
 gemDust:[[.95,.73,.41],[.06,.04,.01]],v09C_beam:[[1,.56,.015],[.96,.44,.01]]
}
async function imported(p){
 const key=p.key
 const [geo,map,normalMap,rm]=await Promise.all([geometry(key),p.texture?colorMap(p.texture):null,
   p.normals?colorMap(p.texture+'N',true):null,p.finish?colorMap(p.texture+'RM',true):null])
 const wall=/_glass|_inner/.test(key),scale=.60
 // Keep diffuse light in passthrough even with no environment reflection probe.
 const m=mat(0xffffff,{map,normalMap,normalScale:new T.Vector2(scale,scale),side:T.DoubleSide,
   roughnessMap:rm,metalnessMap:rm,metalness:rm?.87:0,roughness:rm?1:.43})
 if(map){
   m.emissiveMap=map
   m.emissive.setRGB(.205,.185,.18)
 }
 if(special[key]){
   const [color,light]=special[key];m.color.setRGB(...color);m.emissive.setRGB(...light)
   m.roughness=.12;m.metalness=key==='gemDust'?.74:.025
 }
 if(wall||key==='catGlass'||key.endsWith('beam')){
   m.transparent=true;m.depthWrite=false;m.side=T.FrontSide;m.metalness=0
   if(wall){m.roughness=key.endsWith('_inner')?.145:.095;m.emissive.setRGB(.32,.32,.34)}
   else if(key==='catGlass'){
     m.opacity=.235;m.color.setRGB(.72,.93,1);m.roughness=.86
     m.emissiveMap=null;m.emissive.setRGB(.085,.17,.21)
   }else m.opacity=.23
 }
 if(key==='plush'){
   m.roughness=.76;m.emissiveMap=await texLoader.loadAsync(new URL('plush3SSS.png',origin).href)
   m.emissiveMap.colorSpace=T.SRGBColorSpace;m.emissive.setRGB(.32,.35,.39)
 }
 const mesh=new T.Mesh(geo,m)
 mesh.name=p.key;mesh.position.fromArray(p.pos);mesh.scale.fromArray(p.scale)
 return mesh
}
export function loadModel(part,id,moving=false){
 const zip=part==='ball'&&id===0
 const key=part+id+(zip&&moving?'-live':'')
 return memo(modelCache,key,async()=>{
   if((part==='board'||part==='rim')&&id===0)return clouds(part==='board',geometry)
   if(part!=='ball'||!Object.hasOwn(balls,id))throw Error('Unavailable trial model')
   const g=group(),defs=catalog[balls[id]].parts.slice()
   // zipStill already contains the tab. Only the held version has a separate hinge.
   if(zip&&moving)defs[0]={...defs[0],key:'zip00'}
   const models=await Promise.all(defs.filter(p=>moving||p.key!=='zipTab').map(imported))
   if(id===9){
     const outer=group(g),inside=group(g)
     outer.name='outer';inside.name='inside'
     for(const m of models)(/_glass|_inner/.test(m.name)?outer:inside).add(m)
   }else for(const m of models)g.add(m)
   return g
 })
}
export async function model(part,id){return (await loadModel(part,id)).clone(true)}
