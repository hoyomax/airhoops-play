// Original PICO volume integration from Art/Cloud/cloud.glsl
export const march=` float dt=(end-t)/36.;
 // Only samples in front of the ball contribute to the cloud.
 float surfaceT=end;
 int steps=36;

 t+=dt*.5;
 float tr=1.;
 vec3 sum=vec3(0);
 vec3 offset=vec3(-.019,.011,.004)*clockSec;
 for(int i=0;i<steps;i++,t+=dt){
  vec3 p=o+d*t;
  vec3 st=displace(p)/(extent*2.)+.5;
  vec2 v=textureLod(field,st*vec3(47./48.,39./40.,23./24.)+vec3(.5/48.,.5/40.,.5/24.),0.).rg;
  if(v.r<.012)continue;
  float n=textureLod(wisps,p*5.8+offset,0.).r-.5;
  float fine=textureLod(wisps,p.zxy*17.4-offset*.63,0.).r-.5;
  float vapor=smoothstep(.012,.64,v.r*(1.+n*1.18+fine*.68)+.16*n+.075*fine);
  float alpha=1.-exp2(-dt*99.*vapor);
  float light=clamp(v.g+.18*n+.12*fine+.085,0.,1.);
  vec3 shade=mix(vec3(.49,.59,.72),vec3(.975,.976,.976),smoothstep(.04,.79,light));
  shade=mix(shade,vec3(1.,.931,.795),smoothstep(.76,.99,light));
  sum+=tr*alpha*shade;
  // Use the same opacity cutoff as the final fragment discard.
  if(tr>.994)surfaceT=t;
  tr*=1.-alpha;
  if(tr<.006)break;
 }
`
