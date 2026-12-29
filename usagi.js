'use strict';
// The supplied sketch is 419 units high. Sculpt in the local frame of its
// tilted face, with +X towards the viewer's left and +Y facing the viewer.
function makeUsagi(lite=false){
 const head=new Geo(),body=new Geo();
 const {sin,cos,sqrt,PI}=Math;
 const cream='ffefbe',belly='ffebae',ink='21131b',blush='ff9faf';
 const unit=.00405;
 const toBoat=([x,y,z])=>[-.085+x*unit,y*unit,.535+z*unit];
 const toHead=([x,y,z])=>toBoat([6+.995*x+.1*z,2+y,193+.995*z-.1*x]);
 // Use a shared pole at each end. Normals are area-weighted, including
 // the seam, so grazing highlights remain continuous along the ears.
 function lathe(g,fn,col,n,h,m=0,e=0){
  const base=g.v.length/11;
  n=lite?Math.max(6,Math.round(n*.51)):n;
  h=lite?Math.max(4,Math.round(h*.54)):h;
  const index=(i,j)=>i===0?base:i===h?base+1+(h-1)*n:base+1+(i-1)*n+(j%n);
  const paint=typeof col==='function'?col:()=>col;
  for(let i=0;i<=h;i++){
   const t=i/h;
   for(let j=0;j<(i===0||i===h?1:n);j++){
    const a=2*PI*j/n;
    g.vertex(fn(t,a),[0,0,0],paint(t,a),m,e)
   }
  }
  const v=g.v;
  function tri(a,b,c){
   g.i.push(a,b,c);
   a*=11;b*=11;c*=11;
   const x1=v[b]-v[a],y1=v[b+1]-v[a+1],z1=v[b+2]-v[a+2];
   const x2=v[c]-v[a],y2=v[c+1]-v[a+1],z2=v[c+2]-v[a+2];
   const x=y1*z2-y2*z1,y=z1*x2-z2*x1,z=x1*y2-x2*y1;
   for(let k of [a,b,c]){v[k+3]+=x;v[k+4]+=y;v[k+5]+=z}
  }
  for(let i=0;i<h;i++)for(let j=0;j<n;j++){
   const a=index(i,j),b=index(i,j+1),c=index(i+1,j),d=index(i+1,j+1);
   if(i)tri(a,b,c);
   if(i+1<h)tri(c,b,d)
  }
  for(let i=base*11+3;i<v.length;i+=11){
   const size=Math.hypot(v[i],v[i+1],v[i+2])||1;
   v[i]/=size;v[i+1]/=size;v[i+2]/=size
  }
 }
 function oval(g,fn,col,n=26,h=16,m=0,e=0){
  lathe(g,(t,a)=>fn(sin(PI*t)*cos(a),sin(PI*t)*sin(a),-cos(PI*t)),col,n,h,m,e)
 }
 function ball(g,f,p,r,c,n=22,h=14,m=0,e=0){
  oval(g,(x,y,z)=>f([p[0]+r[0]*x,p[1]+r[1]*y,p[2]+r[2]*z]),c,n,h,m,e)
 }
 function ramp(lo,hi,t){
  const a=rgb(lo),b=rgb(hi);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
 }
 // Round-ended 3D strokes. The frame follows each curve and the radius
 // varies smoothly across both end caps.
 function stroke(g,path,radius,col,n=12,h=18){
  lathe(g,(t,a)=>{
   const u=Math.max(0,Math.min(1,(t-.16)/.68)),p=path(u);
   const axis=norm(sub(path(u+.0005),path(u-.0005)));
   const x=norm(cross([0,1,0],axis)),y=cross(axis,x);
   const angle=(t-.16-u*.68)*PI/.32;
   const r=(typeof radius==='function'?radius(u):radius)*unit;
   const offset=add(mul(axis,r*sin(angle)),add(mul(x,r*cos(angle)*cos(a)),mul(y,r*cos(angle)*sin(a))));
   return add(p,offset)
  },col,n,h)
 }
 // Lower cheek fullness and a slightly flattened crown.
 const widthAt=z=>139.8*(1-.081*z+.062*z*z);
 function skin(x,z){
  const u=z/110;
  return 109*sqrt(Math.max(0,1-u*u-(x/widthAt(u))**2))*(1-.024*u)
 }
 oval(head,(x,y,z)=>toHead([x*widthAt(z),109*y*(1-.024*z),110*z]),
   t=>ramp('f5d48d','fff1c2',Math.min(1,t*1.9)),84,48);
 for(const side of [-1,1]){
  // Narrow bases, paired ears swept towards one side, recessed pink inlays.
  const ear=(x,y,z)=>{
   const t=(z+1)*.5;
   return toHead([12+side*(18+t*5)+27*t*t+22*x*(1-.10*z),-4-16*t*t+17.5*y,151+66*z-5*x])
  };
  oval(head,ear,cream,38,34);
  oval(head,(x,y,z)=>{
   const u=x*.62,v=.115+z*.768;
   return ear(u,sqrt(1-u*u-v*v)+.03+.066*y,v)
  },t=>ramp('f48c9f','ffbbbe',t),28,24);
  const cx=-6+side*84;
  oval(head,(x,y,z)=>{
   const u=cx+29*x,v=-15+22*z;
   return toHead([u,skin(u,v)+1.6+3.1*y,v])
  },blush,40,24);
  for(let i=-1;i<=1;i++)stroke(head,t=>{
   const u=cx+14*i+.61*t+1.04*sin(t*PI),v=-20+10.8*t-i*.72;
   return toHead([u,skin(u,v)+5.3,v])
  },3.25,ink,10,12);
  const ex=-6+side*42;
  // Glossy eyes with two physical glints, each following the face surface.
  const eye=(x,y,z)=>toHead([ex+x,skin(ex+x,13+z)+y+1.7,13+z]);
  oval(head,(x,y,z)=>eye(x*16.7,y*9,z*15.8),'150e18',30,18,.055);
  for(const [x,z,r] of [[4.8,6.6,4.4],[-4.6,-3.8,3]]){
   const offset=9*sqrt(1-(x/16.7)**2-(z/15.8)**2);
   oval(head,(i,j,k)=>eye(x+i*r,offset+j*2.5,z+k*r),'fffef3',14,10,0,.24)
  }
  stroke(head,t=>{
   const x=side*(33+79*t-23*t*t),z=81-7*t-46*t*t;
   return toHead([x,skin(x,z)+2,z])
  },t=>3.8+sin(PI*t)*.66,ink,12,28)
 }
 // Hand-shaped little smile and tongue.
 function mouth(a,b,c,r){
  stroke(head,t=>{
   const u=1-t,x=-7+u*u*a[0]+2*u*t*b[0]+t*t*c[0],z=u*u*a[1]+2*u*t*b[1]+t*t*c[1];
   return toHead([x,skin(x,z)+3,z])
  },r,ink,12,18)
 }
 mouth([20,-17],[9,-32],[0,-15],3.68);
 mouth([0,-15],[-10,-30],[-20,-16],3.68);
 ball(head,toHead,[-7,skin(-7,-13)+3,-13],[4.65,4.4,5.3],ink,16,12);
 mouth([-4,-20],[-14,-29],[0,-33],3.38);
 oval(body,(x,y,z)=>toBoat([97*x*(1+.009*z)-3,84*y,101+89*z]),
   t=>ramp('f7d38a',cream,Math.min(1,1.8*t)),62,36);
 for(const d of [-1,1]){
  // Plump arms and the little turn in each paw.
  stroke(body,t=>toBoat([d*(83+52*t-37*t*t)-3,14+24*t+12*t*t,132-51*t-11*t*t-d*5]),
    t=>16+2*sin(PI*t),belly,22,28);
  ball(body,toBoat,[d*94-3,48,72-d*6],[18.5,16.5,16.8],cream,24,16);
  ball(body,toBoat,[d*84-3,57,74-d*6],[10.4,12,10.7],cream,20,12);
  oval(body,(x,y,z)=>toBoat([-9+d*14+13*x-6*z,12+23*y+5*d,17+17*z]),belly,26,16);
 }
 // Small warm white cotton tail visible from the default chase camera.
 oval(body,(x,y,z)=>{
  const k=1+.025*cos(8*x+2*y)*sin(8*z-y);
  return toBoat([-5+30*x*k,-81+29*y*k,74+29*z*k])
 },t=>ramp('ffdc9f','fff7d9',t),36,26);
 return {head,body}
}
