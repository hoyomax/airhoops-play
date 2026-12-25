import {asset,bytes} from './resources.js'
import * as T from './vendor/three.module.min.js'
import {march} from './volume.js'

const vertexShader=`
uniform vec3 bounds;
varying vec3 at;
varying vec3 eyeLocal;
varying vec3 orthoDir;
void main(){
  at=sign(position)*bounds;
  mat4 toLocal=inverse(modelViewMatrix);
  eyeLocal=toLocal[3].xyz;
  orthoDir=-normalize(toLocal[2].xyz);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
}`
const fragmentShader=`
precision highp sampler3D;
uniform sampler3D field, wisps;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform vec3 extent, bounds;
uniform float clockSec;
#ifdef CLOUD_NET
uniform vec4 rows[6];
uniform float drop;
#endif
uniform vec4 ball;
varying vec3 at;
varying vec3 eyeLocal;
varying vec3 orthoDir;
vec3 displace(vec3 p){
  #ifdef CLOUD_NET
  // Invert the live sleeve deformation before sampling the authored volume.
  // The top row is pinned at -.011 m in hoop space, +.189 in volume space.
  p.y-=drop*clamp((.189-p.y)/(.445-drop),0.,1.);
  float row=clamp((.189-p.y)/.089,0.,5.);
  int i=min(4,int(row));
  vec4 shape=mix(rows[i],rows[i+1],row-float(i));
  p.xz=(p.xz-shape.xy)*shape.zw;
  #endif
  return p;
}
void main(){
 vec3 o=eyeLocal,d=normalize(at-o);
 if(isOrthographic){d=orthoDir;o=at-4.*d;}
 vec3 inv=mix(vec3(-1.),vec3(1.),greaterThanEqual(d,vec3(0)))/max(abs(d),vec3(1.e-6));
 vec3 a=(-bounds-o)*inv,b=(bounds-o)*inv;
 vec3 lo=min(a,b),hi=max(a,b);
 float t=max(.015,max(lo.x,max(lo.y,lo.z)));
 float end=min(hi.x,min(hi.y,hi.z));
 if(ball.w>0.){
   vec3 delta=ball.xyz-o;
   float v=dot(delta,d);
   vec3 radial=delta-v*d;
   float disc=ball.w*ball.w-dot(radial,radial);
   if(disc>0. && v>0.)end=min(end,v-sqrt(disc));
 }
 if(end<=t)discard;
 `+march+`
 float alpha=1.-tr;
 if(alpha<.006)discard;
 // The back of the proxy box is behind a ball inside the hoop. Test
 // the first visible cloud against the scene instead, for each XR eye.
 vec4 clip=projectionMatrix*(modelViewMatrix*vec4(o+d*surfaceT,1.));
 gl_FragDepth=.5*(clip.z/clip.w+1.);
 gl_FragColor=vec4(clamp(sum/alpha,0.,1.),alpha);
}`

function texture(bytes,w,h,d,repeat=false){
 const tex=new T.Data3DTexture(bytes,w,h,d)
 tex.format=repeat?T.RedFormat:T.RGFormat
 tex.minFilter=tex.magFilter=T.LinearFilter
 if(repeat)tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping
 tex.needsUpdate=true;return tex
}
let source
async function data(){
 const bin=await bytes(new URL('assets/cloud.mesh',import.meta.url)),n=48*40*24*2,fields=[]
 if(bin.byteLength!==3*(24+n)+64**3)throw Error('bad cloud data')
 let i=0
 for(let j=0;j<3;j++){
   const [x,y,z,w,h,d]=new Float32Array(bin,i,6);i+=24
   fields.push({center:new T.Vector3(x,y,z),ext:new T.Vector3(w,h,d),field:texture(new Uint8Array(bin,i,n),48,40,24)})
   i+=n
 }
 return {fields,wisps:texture(new Uint8Array(bin,i),64,64,64,true)}
}
function cloudMaterial(isNet,field,wisps,ext){
 const uniforms={field:{value:field},wisps:{value:wisps},extent:{value:ext},clockSec:{value:.4},
   bounds:{value:ext.clone()},ball:{value:new T.Vector4(0,0,0,0)}}
 if(isNet){
   uniforms.rows={value:Array.from({length:6},()=>new T.Vector4(0,0,1,1))}
   uniforms.drop={value:0}
 }
 return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:isNet?'#define CLOUD_NET\n'+fragmentShader:fragmentShader,
   transparent:true,depthWrite:false,side:T.BackSide})
}
export function instanceCloud(mesh){
 // Mesh.clone() shares the material. Only textures and extent are immutable.
 const {field,wisps,extent}=mesh.material.uniforms
 mesh.material=cloudMaterial(mesh.name==='cloudNet',field.value,wisps.value,extent.value)
}
async function volume(group,index){
 source??=data().catch(e=>{source=null;throw e})
 const {fields,wisps}=await source,{center,ext,field}=fields[index]
 const m=cloudMaterial(index===2,field,wisps,ext)
 const mesh=new T.Mesh(new T.BoxGeometry(2*ext.x,2*ext.y,2*ext.z),m)
 if(index===2)mesh.frustumCulled=false // The knots can stretch beyond the resting volume.
 mesh.position.copy(center);mesh.name=['cloudFace','cloudRing','cloudNet'][index]
 mesh.renderOrder=[1,4,3][index];group.add(mesh)
}
export async function clouds(board,geometry){
 const g=new T.Group()
 if(!board){await Promise.all([volume(g,1),volume(g,2)]);return g}
 const [_,wire,socket,bulb,target]=await Promise.all([volume(g,0),geometry('garland'),geometry('socket'),geometry('bulb'),
   new T.TextureLoader().loadAsync(asset(new URL('assets/target.png',import.meta.url).href))])
 target.colorSpace=T.SRGBColorSpace
 const mark=new T.Mesh(new T.PlaneGeometry(.7378,.4488),new T.MeshBasicMaterial({map:target,transparent:true,depthWrite:false,side:T.DoubleSide}))
 mark.position.set(0,.1866,-.356);mark.renderOrder=2;g.add(mark)
 // Garland, cable and sockets use the 15 original meshes, tints and offsets from AirArena.
 const cable=new T.Mesh(wire,new T.MeshStandardMaterial({color:new T.Color(.015,.051,.046),metalness:.14,roughness:.58}))
 const base=new T.InstancedMesh(socket,new T.MeshStandardMaterial({color:new T.Color(.86,.51,.16),metalness:.82,roughness:.28,emissive:new T.Color(.12,.052,.008)}),15)
 const lights=new T.InstancedMesh(bulb,new T.MeshBasicMaterial(),15)
 for(let i=0;i<15;i++){
   const u=(i%5+.5)/5,m=new T.Matrix4().makeTranslation((i-7)*.1,.664-.316*u*(1-u),-.29)
   base.setMatrixAt(i,m);lights.setMatrixAt(i,m)
   lights.setColorAt(i,new T.Color([0xff4036,0xffcf66,0x3bedb4,0xffcf66][i%4]))
 }
 base.name='sockets';lights.name='bulbs'
 g.add(cable,base,lights);return g
}
// Pulse after a basket, and let the sockets swing away from a bank shot.
const lamp=new T.Object3D(),ink=new T.Color()
const colors=[0xff4036,0xffcf66,0x3bedb4,0xffcf66]
export function garland(g,o,age){
 const base=g.getObjectByName('sockets'),lights=g.getObjectByName('bulbs')
 if(!base||!lights)return
 const elapsed=o[26],moving=elapsed<=1.46||age<.65
 if(!moving&&!g.userData.active)return
 g.userData.active=moving
 for(let i=0;i<15;i++){
   const u=(age-i*.032)/.16,on=u>0&&u<1,s=on?Math.sin(Math.PI*u):0
   const dx=(i-7)*.1-o[44],t=Math.max(0,elapsed-.105*Math.abs(dx))
   const pulse=elapsed<=1.46?o[33]*Math.exp(-t*3.3)/(1+1.4*Math.abs(dx)):0
   const x=.29*pulse*Math.sin(t*(14.2+.4*(i%3))),z=.22*pulse*Math.sin(t*(12.7+.5*(i%4)))*Math.max(-.56,Math.min(.56,dx))
   const a=(i%5+.5)/5
   lamp.position.set((i-7)*.1,.664-.316*a*(1-a),-.29)
   lamp.rotation.set(2*x,0,2*z,'ZXY');lamp.scale.setScalar(1+.34*s);lamp.updateMatrix()
   base.setMatrixAt(i,lamp.matrix);lights.setMatrixAt(i,lamp.matrix)
   lights.setColorAt(i,ink.set(on?0xffefa7:colors[i%4]))
 }
 base.instanceMatrix.needsUpdate=lights.instanceMatrix.needsUpdate=lights.instanceColor.needsUpdate=true
}
