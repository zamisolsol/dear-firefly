'use strict';
// Water and opaque geometry have already populated the CPU color and
// reciprocal-depth buffers. Paint into the same image before its one upload.
const fireProfiles=(()=>{
 const glow=new Float32Array(1024),core=new Float32Array(1024),
       streak=new Float32Array(1024),mist=new Float32Array(1024);
 for(let i=0;i<1024;i++){
  const q=i/1024,k=(1-q)*(1-q);
  glow[i]=(.11*k+.41*exp(-14*q)+.48*exp(-47*q))*k;
  core[i]=.94*exp(-82*q);
  streak[i]=.92*exp(-11*q)+.16*k;
  mist[i]=(.73*k+.27*exp(-14*q))*k;
 }
 return {glow,core,streak,mist}
})();
function drawFireSoft(show){
 const {w,h,c,z}=soft.main,{glow,core,streak,mist}=fireProfiles;
 const f=.5*h*cam.sy,t=show.time,noise=soft.turbulence;
 const floorY=max(0,Math.round(soft.hor));
 // Apply the same exposure envelope as the sky and surface shaders.
 // Work on the composited frame so a cached bank never bakes in a fade.
 const level=show.exposure,day=scene===1?1:scene===0?.78:.14;
 if(level>0){
  const sky=1-level*(scene===1?.434:scene===0?.315:.185);
  const ground=1-level*(scene===1?.32:scene===0?.235:.09);
  for(let i=0;i<c.length;i++){
   const pixel=c[i],gain=z[i]===0?sky:ground;
   c[i]=0xff000000|(((pixel>>>16&255)*gain)<<16)|(((pixel>>>8&255)*gain)<<8)|((pixel&255)*gain)
  }
 }
 // Depth from the same horizontal plane as soft.water(). This prevents
 // streaks on the river from leaking over the boat, bridge, or trees.
 const depth0=-(cam.f[2]+cam.u[2]/cam.sy)/cam.eye[2];
 const depthStep=2*cam.u[2]/(cam.sy*h*cam.eye[2]);
 function light(i,r,g,b){
  const q=c[i],x=q&255,y=(q>>8)&255,v=(q>>16)&255;
  const loss=day*.44*min(1,max(r,g,b));
  const keep=1-loss;
  const boost=1+.20*day;r*=boost;g*=boost;b*=boost;
  c[i]=0xff000000|(min(255,v*keep+(255-.86*v+loss*v)*b)<<16)|(min(255,y*keep+(255-.86*y+loss*y)*g)<<8)|min(255,x*keep+(255-.86*x+loss*x)*r)
 }
 function dotGlow(x,y,iz,r,col,alpha,hot,glint){
  const lo=max(0,Math.floor(x-r)),hi=min(w-1,Math.ceil(x+r)),k=1024/(r*r);
  const red=col[0]**2*alpha,green=col[1]**2*alpha,blue=col[2]**2*alpha;
  for(let j=max(0,Math.floor(y-r)),end=min(h-1,Math.ceil(y+r));j<=end;j++){
   let dy=j-y,b=dy*dy;
   for(let u=lo,i=j*w+u;u<=hi;u++,i++){
    const dx=u-x,key=((b+dx*dx)*k)|0;
    if(key>1023||z[i]>iz+.001)continue;
    const body=glow[key];
    let spot=core[key]*hot;
    if(glint){
     // Slightly skewed diffraction spikes at the brightest tips only.
     const star=max(0,1-min(abs(dx+.16*dy),abs(dy-.16*dx))*1.37);
     spot+=glint*star*(1-key/1024)**3
    }
    light(i,body*red+spot,body*green+spot,body*blue+spot*.86)
   }
  }
 }
 // A low-frequency scattering lobe, modulated by the mist, and a broken
 // column of reflections whose axis passes through the virtual light.
 for(const l of show.lamps){
  const a=l.power;
  if(!(a>.004))continue;
  const p=l.p,src=toScreen(p),col=l.color;
  if(src[2]<.12)continue;
  const x=src[0]*w,y=src[1]*h,iz=1/src[2],r=min(.54*h,f*iz*9);
  const red=col[0]**2*a,green=col[1]**2*a,blue=col[2]**2*a;
  if(fx.volume){
   const k=1024/(r*r);
   for(let j=max(0,(y-r)|0),end=min(h-1,(y+r)|0);j<=end;j++){
    const dy=j-y,q=dy*dy,row=(((j*.43-t*1.7)|0)&127)*128;
    for(let u=max(0,(x-r)|0),i=j*w+u,hi=min(w-1,(x+r)|0);u<=hi;u++,i++){
     let dx=u-x,key=((dx*dx+q)*k)|0;
     if(key>1023)continue;
     const turb=fx.noise?noise[row+(((u*.43+t*2.5)|0)&127)]:0;
     const bloom=mist[key]*(.54+.29*turb)*(z[i]>iz?min(1,.52*iz/z[i]):1);
     light(i,red*bloom,green*bloom,blue*bloom)
    }
   }
  }
  const surface=toScreen([p[0],p[1],0]),reflection=toScreen([p[0],p[1],-p[2]]);
  if(surface[2]<.1)continue;
  let ax=surface[0]*w,ay=surface[1]*h,by=reflection[2]>.15?reflection[1]*h:ay+h;
  const slope=by>ay+.5&&reflection[2]>.15?(reflection[0]*w-ax)/(by-ay):0;
  for(let j=floorY;j<h;j++){
   const water=depth0+j*depthStep,d=j-ay,u=abs(j-by)/max(.22*h,by-ay);
   const shimmer=sin(j*1.071+t*2.71)+.68*sin(j*2.91-t*4.42);
   const half=.083*h+.19*max(0,d);
   const centre=ax+d*slope+half*.17*shimmer;
   const gain=(.37+.86/(1+u*u))*fade(1+d/(h*.15));
   for(let m=max(0,(centre-half)|0),i=j*w+m,hi=min(w-1,(centre+half)|0);m<=hi;m++,i++){
    if(abs(z[i]-water)>.00001)continue;
    const dx=(m-centre)/half;
    const gleam=max(0,.54+.34*shimmer+noise[(j&127)*128+(((m*1.21+t*4)|0)&127)]);
    const v=gain*max(0,1-abs(dx))**2*(.21+gleam*gleam);
    light(i,v*red,v*green,v*blue)
   }
  }
 }
 // Analytic coverage of projected trail segments. Clip against solid
 // geometry and interpolate inverse depth along each segment.
 for(const l of show.lines){
  if(!(l.alpha>.004))continue;
  const a=toScreen(l.a),b=toScreen(l.b);
  if(a[2]<.12||b[2]<.12)continue;
  const x=a[0]*w,y=a[1]*h,ex=b[0]*w,ey=b[1]*h,dx=ex-x,dy=ey-y;
  const dd=dx*dx+dy*dy;
  if(dd<.0025)continue;
  const len=sqrt(dd),id=1/dd,z0=1/a[2],dz=1/b[2]-z0;
  const rr=f*(z0+dz*.5)*l.radius,r=clamp(rr*4.25,2.89,12),k=1024/(r*r);
  const alpha=1.21*l.alpha*min(1.13,.60+rr*1.2);
  const col=l.color,red=col[0]**2*alpha,green=col[1]**2*alpha,blue=col[2]**2*alpha;
  let left=max(0,(min(x,ex)-r)|0),right=min(w-1,Math.ceil(max(x,ex)+r));
  for(let j=max(0,(min(y,ey)-r)|0),end=min(h-1,Math.ceil(max(y,ey)+r));j<=end;j++){
   let yy=j-y;
   for(let u=left,i=j*w+u;u<=right;u++,i++){
    const xx=u-x,frac=(xx*dx+yy*dy)*id;
    const cap=min(1,.5+len*min(frac,1-frac));
    if(cap<=0||z[i]>z0+dz*frac+.001)continue;
    const dist=dx*yy-dy*xx,key=dist*dist*id*k;
    if(key>=1024)continue;
    const gain=streak[key|0]*cap;
    light(i,gain*red,gain*green,gain*blue)
   }
  }
 }
 let index=0;
 for(const a of show.flares){
  ++index;
  if(!(a.alpha>.002))continue;
  const q=toScreen(a.p);
  if(q[2]<=.12)continue;
  const iz=1/q[2],x=q[0]*w,y=q[1]*h,alpha=a.alpha,col=a.color;
  const r=clamp(a.radius*f*iz,2.7,h*.36);
  const spike=alpha>.55&&index%7===1&&a.radius<.8&&a.p[2]>.4;
  const hot=a.radius>.84?.08:a.p[2]<.17?.18:.7;
  dotGlow(x,y,iz,r*(spike?1.97:a.radius<.77&&a.p[2]>.25?1.48:1),col,alpha,hot*alpha,spike?.75*alpha:0);
  // Individual flickers reflected into the river in a short train of
  // horizontal flecks, rather than a duplicate in the sky.
  if(alpha<.08||a.p[2]<.015)continue;
  const ref=toScreen([a.p[0],a.p[1],-a.p[2]]);
  if(ref[2]<=.2)continue;
  let mx=ref[0]*w,my=ref[1]*h,wide=clamp(.72*r,2.4,14),mh=wide*1.6;
  if(my-mh>=h||my+mh<floorY)continue;
  for(let j=max(floorY,(my-mh)|0),end=min(h-1,(my+mh)|0);j<=end;j++){
   const water=depth0+j*depthStep;
   const groove=sin(j*2.76+t*3.08)+.65*sin(j*1.31-t*2.57+mx*.031);
   const amp=alpha*(1-abs(j-my)/mh)*(.115+.13*groove);
   if(amp<.008)continue;
   const cx=mx+groove*wide*.64;
   for(let u=max(0,(cx-wide)|0),i=j*w+u,hi=min(w-1,(cx+wide)|0);u<=hi;u++,i++){
    if(abs(z[i]-water)>.00001)continue;
    const v=amp*max(0,1-abs(u-cx)/wide);
    light(i,col[0]*v,col[1]*v,col[2]*v)
   }
  }
 }
 // The splash ring uses the actual water impact site and event age.
 for(const a of show.rings){
  const o=toScreen([a.x,a.y,0]);
  if(o[2]<.1)continue;
  const rx=(.12+1.48*a.age)*f/o[2],ry=rx*clamp(cam.eye[2]/o[2],.13,.79);
  const steps=Math.ceil(5.75*rx);
  for(let i=0;i<steps;i++){
   const s=TAU*i/steps,x=Math.round(o[0]*w+rx*cos(s)),y=Math.round(o[1]*h+ry*sin(s));
   if(x<0||x>=w||y<floorY||y>=h)continue;
   const id=y*w+x;
   if(abs(z[id]-depth0-y*depthStep)>.00001)continue;
   const gain=.23*fade(1-a.age*.77)*(.73+.27*cos(3*s+t*1.4));
   light(id,gain,gain*.89,gain*.65)
  }
 }
 let chip=0;
 for(const a of show.chips){
  const pt=a.p,q=toScreen(pt),col=a.color;
  if(q[2]<.1||a.alpha<=0)continue;
  const x=q[0]*w,y=q[1]*h,iz=1/q[2],r=clamp(f*iz*a.radius,1.65,36);
  const turn=a.angle,tilt=a.tilt,cs=cos(turn),sn=sin(turn);
  const atWater=pt[2]<.23,phase=(t*.91+chip++*.618)%1;
  const alpha=a.alpha*fade(1+pt[2]*5),depth=iz+(atWater?.009:.001);
  if(!alpha)continue;
  if(atWater){
   const root=toScreen([pt[0],pt[1],0]),extent=r*(1.45+phase*3.8);
   const ry=max(1,extent*clamp(cam.eye[2]*iz,.12,.68));
   for(let j=0,n=12+Math.ceil(5.5*extent);j<n;j++){
    const v=j*TAU/n;
    const u=Math.round(root[0]*w+extent*cos(v)),row=Math.round(root[1]*h+ry*sin(v));
    if(u<0||u>=w||row<floorY||row>=h)continue;
    const i=row*w+u;
    if(abs(z[i]-depth0-row*depthStep)>.00001)continue;
    let b=.17*alpha*(1-phase)*(.6+.4*sin(3*v+t));
    light(i,b*col[0],b*col[1],b*col[2])
   }
  }
  dotGlow(x,y,depth,r*3.9,col,.24*alpha,.07*alpha,0);
  // Two foil facets reflect a narrow moving highlight across the crease.
  const thin=max(.85,r*(.29+.32*abs(cos(tilt))));
  const glint=fx.pbr?(.5+.5*cos(tilt*2.3+turn-1.1))**9:0;
  for(let j=max(0,(y-r-1)|0),end=min(h-1,Math.ceil(y+r+1));j<=end;j++){
   for(let u=max(0,(x-r-1)|0),i=j*w+u,hi=min(w-1,Math.ceil(x+r+1));u<=hi;u++,i++){
    if(z[i]>depth)continue;
    let dx=u-x,dy=j-y,along=(cs*dx+sn*dy)/r,across=cs*dy-sn*dx;
    let edge=fade(.55+thin*(1-along*along)-abs(across));
    if(!edge)continue;
    const energy=alpha*edge;
    const spec=energy*(.24*max(0,1-abs(across))+.47*glint*(across<0?.66:1));
    let v=energy*(across<0?.88:.49);
    light(i,col[0]**2*v+spec,col[1]**2*v+spec,col[2]**2*v+spec*.76)
   }
  }
 }
}
