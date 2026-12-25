import * as T from './vendor/three.module.min.js'
const V=T.Vector3,Q=T.Quaternion
const offsets=[1,4,7,18,21,24,27,30,33]
// The APK uses a palm joint, unavailable in XRHand. Derive its rigid basis from
// the three proximal joints and wrist. No derivative is taken over a missing pose.
export function writeHand(a,side,v){
 const i=side*36
 if(v.length!==9||v.some(p=>!p||!Number.isFinite(p.x+p.y+p.z)))return false
 const [thumb,index,middle,wrist,base,inside,outside]=v
 const z=new V().subVectors(base,wrist)
 const x=new V().subVectors(outside,inside).multiplyScalar(side?1:-1)
 const y=new V().crossVectors(z,x)
 if(z.length()<.03||y.length()<.0006)return false
 z.normalize();y.normalize();x.crossVectors(y,z)
 const q=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
 const palm=wrist.clone().lerp(base,.50)
 q.toArray(a,i+10);palm.toArray(a,i+14)
 for(let j=0;j<9;j++)v[j].toArray(a,i+offsets[j])
 a[i]=a[i+17]=1
 return {q,palm,gap:thumb.distanceTo(index),up:y.y}
}
// Desktop mouse and tracked controllers have no fingers. Their synthetic poses
// still go through Round, grip, ShotIntent and the same fixed-step solver.
export function proxy(a,side,p,q){
 const f=side?1:-1
 const local=(x,y,z)=>new V(x*f,y,z).applyQuaternion(q).add(p)
 return writeHand(a,side,[local(-.055,.006,.045),local(-.032,.006,.119),local(0,.006,.115),
   local(0,0,-.04),local(0,0,.04),local(-.032,0,.04),local(.032,0,.04),local(.016,.006,.105),local(.032,.006,.092)])
}
