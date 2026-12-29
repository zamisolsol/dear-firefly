'use strict';
// The analyser uses only the user's masked pixels. Work in source pixels
// during fitting so that the same landmarks drive both levels of detail.
function inspectPortrait(pic){
 const {width:w,height:h,data}=pic;
 const {abs,min,max,round,floor}=Math;
 const clamp=(n,l,r)=>min(r,max(l,n));
 const N=w*h,rows=[],d=new Float32Array(N),grey=new Float32Array(N),runs=[];
 let l=w,r=0,t=h,b=0,area=0;
 for(let y=0;y<h;y++){
  const a=runs[y]=[];let start=-1;
  for(let x=0;x<=w;x++){
   const q=y*w+x,i=q*4;
   if(x<w&&data[i+3]>=112){
    d[q]=1+min(x?d[q-1]:0,y?d[q-w]:0,x&&y?d[q-w-1]+.414:0,y&&x<w-1?d[q-w+1]+.414:0);
    grey[q]=data[i]*.27+data[i+1]*.58+data[i+2]*.15;
    if(start<0)start=x;
    l=min(l,x);r=max(r,x);t=min(t,y);b=max(b,y);area++
   }else if(start>=0){a.push({l:start,r:x-1,x:(start+x-1)*.5,w:x-start});start=-1}
  }
  rows.push(a.reduce((best,row)=>row.w>best.w?row:best,{w:0,x:0}))
 }
 const W=r-l+1,H=b-t+1;
 if(W<16||H<21||area<160)return null;
 for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
  const q=y*w+x;
  if(d[q])d[q]=min(d[q],x<w-1?d[q+1]+1:1,y<h-1?d[q+w]+1:1,x&&y<h-1?d[q+w-1]+1.414:1,x<w-1&&y<h-1?d[q+w+1]+1.414:1)
 }
 // The widest contiguous rows of the upper silhouette are less sensitive
 // to whiskers, loose marks or arms than the full image bounding box.
 const widths=rows.slice(t+round(.13*H),t+round(.65*H)).sort((a,b)=>b.w-a.w);
 const wide=widths[floor(widths.length*.14)].w;
 if(wide<10)return null;
 const centers=widths.filter(q=>q.w>=wide*.95).map(q=>q.x).sort((a,b)=>a-b);
 const mid=centers[floor(centers.length/2)];
 let bridge=t;
 while(bridge<t+.53*H&&rows[bridge].w<wide*.63)bridge++;
 // Look for two protruding peaks, then measure the ear tilt and taper.
 const pairs=[];
 for(let y=t;y<min(bridge,t+.43*H);y++){
  const a=runs[y].filter(k=>k.w>=max(2,wide*.039)&&k.w<.48*wide);
  if(a.length<2)continue;
  let p=a[0],q=a[a.length-1];
  if(q.x-p.x<.117*wide||q.l-p.r<max(2,.018*wide))continue;
  pairs.push({y,p,q})
 }
 const paired=pairs.length>=max(3,.018*H);
 let crown=clamp(round(bridge-.076*wide),t,t+.43*H);
 let kind='none',slope=0,spread=0,ew=.185;
 if(paired){
  let k=pairs[floor(pairs.length*.39)],v=pairs[floor(pairs.length*.84)],u=pairs[floor(pairs.length*.13)];
  const gap=k.q.x-k.p.x;
  spread=gap/wide;
  slope=clamp(((u.q.x+u.p.x)-(v.q.x+v.p.x))*.5/max(2,v.y-u.y),-.5,.5);
  ew=clamp((k.p.w+k.q.w)*.5/wide,.102,.37);
  const long=(spread<.43&&bridge-t>.235*wide)||(pairs.length>.20*wide);
  kind=long?'long':(u.p.w+u.q.w<.59*(v.p.w+v.q.w)&&spread>.46&&bridge-t>.15*wide?'point':'round');
  if(long)crown=clamp(round(bridge-.075*wide),t+.15*wide,t+.46*H);
  else{
   const crowns=[];
   for(let x=round(mid-wide*.13);x<mid+wide*.13;x++){
    let y=t;while(y<bridge&&!d[y*w+x])y++;crowns.push(y)
   }
   crowns.sort((a,b)=>a-b);crown=clamp(crowns[floor(crowns.length*.36)],t,bridge)
  }
 }
 const rest=b-crown+1;
 let height=min(wide*.795,rest*.718);
 // Pick up neck valleys on drawings that already separate head and torso.
 let best=Infinity,neck=crown+height;
 for(let y=round(crown+height*.8);y<min(b-3,crown+height*1.13);y++){
  const width=.2*(rows[y-2].w+rows[y-1].w+rows[y].w+rows[y+1].w+rows[y+2].w);
  const score=width/wide+6.3*((y-crown)/height-1)**2;
  if(score<best){best=score;neck=y}
 }
 height=clamp(neck-crown,wide*.5,min(rest*.76,wide*.88));
 const cy=crown+height*.5;
 // Local modal swatches keep the coat from inheriting the colour of the
 // outlines, eyebrows, or transparent pixels on the back of the model.
 const swatch=(x0,y0,rx,ry,fallback)=>{
  const bins=new Map();let sel=null,peak=0;
  for(let y=max(0,round(y0-ry));y<=min(h-1,y0+ry);y++)for(let x=max(0,round(x0-rx));x<=min(w-1,x0+rx);x++){
   const q=y*w+x,k=q*4,rr=data[k],g=data[k+1],bl=data[k+2];
   if(!d[q]||d[q]<wide*.018)continue;
   const bin=((rr>>4)<<8)|((g>>4)<<4)|(bl>>4);
   let s=bins.get(bin);if(!s){s=[0,0,0,0];bins.set(bin,s)}
   const u=(grey[q]<62?.22:1)*min(1,d[q]/(.07*wide));
   s[0]+=u;s[1]+=rr*u;s[2]+=g*u;s[3]+=bl*u;
   if(s[0]>peak){peak=s[0];sel=s}
  }
  return sel?sel.slice(1).map(c=>c/peak/255):fallback
 };
 const coat=swatch(mid,cy-.16*height,wide*.4,height*.26,[.87,.8,.69]);
 const threshold=clamp((coat[0]+coat[1]+coat[2])*58,37,131);
 const ink=new Uint8Array(N),queue=new Int32Array(N);
 const details=[];
 for(let p=0;p<N;p++){
  if(!d[p]||ink[p]||grey[p]>threshold)continue;
  ink[p]=1;let count=1;queue[0]=p;
  let x0=w,x1=0,y0=h,y1=0,margin=999;
  for(let i=0;i<count;i++){
   const q=queue[i],x=q%w,y=(q-x)/w;
   x0=min(x,x0);x1=max(x,x1);y0=min(y,y0);y1=max(y,y1);margin=min(margin,d[q]);
   for(const next of [q-w,q+w,q+1,q-1]){
    if(d[next]&&!ink[next]&&grey[next]<=threshold&&abs(next%w-x)<2){
     queue[count++]=next;ink[next]=1
    }
   }
  }
  if(margin<=1.5){
   for(let i=0;i<count;i++)ink[queue[i]]=2;
   continue
  }
  const x=(x1+x0)/2,y=(y1+y0)/2;
  if(count>=max(4,.00032*wide*wide)&&x1-x0<wide*.265&&y1-y0<height*.32&&abs(y-cy)<height*.33)
   details.push({x,y,n:count,rx:(x1-x0+1)/2,ry:(y1-y0+1)/2})
 }
 let eyes=null,good=-Infinity;
 for(let A of details)for(let B of details){
  const span=(B.x-A.x)/wide,offset=abs((A.x+B.x)/2-mid)/wide,dy=abs(A.y-B.y)/height;
  const sym=min(A.n/B.n,B.n/A.n),z=((A.y+B.y)/2-cy)/height;
  if(span<.152||span>.65||offset>.13||dy>.133||z>.19||z<-.27||sym<.28)continue;
  const score=1-abs(span-.347)*1.1-offset*2-dy-abs(z)*1.55+sym*.28+min(1,(A.n+B.n)/(.012*wide*wide))*.31;
  if(score>good){good=score;eyes=[A,B]}
 }
 const ratio=W/H,coverage=area/(W*H);
 const auto=!!eyes&&wide/W>.54&&ratio>.34&&ratio<1.48&&coverage>.28&&coverage<.94&&rest>H*.42;
 // Trim antialiased fringes around boundary-connected ink. Leave
 // disconnected facial details intact, even on white-on-white sketches.
 const pad=max(1,round(wide*.009));
 for(let q=0;q<N;q++)if(ink[q]===2){
  for(let i=-pad;i<=pad;i++)for(let j=-pad;j<=pad;j++){
   const p=q+i*w+j;
   if(!ink[p]&&d[p])ink[p]=3
  }
 }
 const body=swatch(mid,crown+height+(b-crown-height)*.42,wide*.263,rest*.084,coat);
 const foot=swatch(mid,b-.062*H,.38*wide,.055*H,coat);
 return {d,ink,grey,coat,body,foot,swatch,crown,height,cy,mid,wide,kind,ew,slope,spread,t,b,l,r,rest,eyes,auto}
}
// The studio creates a new RGBA buffer on brush or matte changes.
// Cache one analysis across ear, size and depth adjustments only.
const photoFits=new WeakMap();
function makePhoto(pic,lite=false){
 let fit=null;
 if(pic.style!=='outline'){
  if(!photoFits.has(pic.data))photoFits.set(pic.data,inspectPortrait(pic));
  fit=photoFits.get(pic.data)
 }
 if(fit&&(fit.auto||pic.style==='figure'))return sculptPortrait(pic,fit,lite);
 const g=makeOutlinePhoto(pic,lite);if(g)g.figure=false;return g
}

// Separate closed surfaces in a seated chibi pose. Front-facing marks are
// projected into the face and have their own relief. No photos are uploaded.
function sculptPortrait(pic,f,lite){
 const {data,width:w,height:h}=pic;
 const {round,abs,sqrt,sin,cos,min,max,floor,PI,exp,hypot}=Math;
 const {mid,cy,wide,coat,swatch,eyes}=f;
 const clamp=(x,a=0,b=1)=>max(a,min(b,x));
 const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
 const mix=(a,b,t)=>a+(b-a)*t;
 const tint=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
 const delta=(a,b)=>max(abs(a[0]-b[0]),abs(a[1]-b[1]),abs(a[2]-b[2]));
 const coatL=.27*coat[0]+.58*coat[1]+.15*coat[2];
 const kind=['none','round','point','long'].includes(pic.ears)?pic.ears:f.kind;
 const long=kind==='long',point=kind==='point',animal=kind!=='none';
 const size=clamp(Number(pic.headSize)||100,85,115)/100;
 const depth=.47+.53*clamp(Number(pic.depth)||100,35,135)/100;
 const faceH=clamp(f.height/wide,.678,.868);
 const faceD=clamp(.665+.28*(faceH-.62),.66,.795)*depth;
 const bodyH=clamp(.49+1.96*(f.rest-f.height)/wide,1.03,1.37);
 const neck=bodyH-.238,headZ=neck+faceH*size;
 const part=cap=>{
  const n=lite?Math.ceil(cap*.36):cap;
  return {v:new Float32Array(11*n),i:new Uint32Array(6*n),n:0,k:0}
 };
 const head=part(56800),body=part(15800);
 // Use non-uniform longitude steps to keep ink detail in the front half.
 // Pole vertices are shared, including the back seam of each submesh.
 function surface(g,U,V,project,focus=.5){
  const v=g.v,i=g.i,start=g.n;
  const u=lite?max(10,round(U*.568)):U,m=lite?max(7,round(V*.553)):V;
  const split=round(u*focus),angles=[];
  for(let j=0;j<u;j++){
   const a=PI*(j<split?j/split:1+(j-split)/(u-split));
   angles.push([cos(a),sin(a)])
  }
  function at(y,x){return y===0?start:y===m?start+1+u*(m-1):start+1+u*(y-1)+x%u}
  function tri(a,b,c){
   i[g.k++]=a;i[g.k++]=b;i[g.k++]=c;
   a*=11;b*=11;c*=11;
   const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2];
   const X=v[c]-v[a],Y=v[c+1]-v[a+1],Z=v[c+2]-v[a+2];
   const nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X;
   for(let k=0;k<3;k++){
    const t=k===0?a:k===1?b:c;
    v[t+3]+=nx;v[t+4]+=ny;v[t+5]+=nz
   }
  }
  for(let y=0;y<=m;y++){
   const z=-cos(PI*y/m),a=y&&y<m?sin(PI*y/m):0;
   for(let j=0;j<(a?u:1);j++){
    const [x1,y1,z1,col,shade=1,metal=0]=project(a*angles[j][0],a*angles[j][1],z);
    const n=11*g.n++;
    v[n]=x1;v[n+1]=y1;v[n+2]=z1;v[n+6]=metal;
    v[n+7]=clamp(shade*col[0]);v[n+8]=clamp(shade*col[1]);v[n+9]=clamp(shade*col[2])
   }
  }
  for(let y=0;y<m;y++)for(let j=0;j<u;j++){
   const a=at(y,j),b=at(y,j+1),c=at(y+1,j),d=at(y+1,j+1);
   if(y)tri(a,b,c);
   if(y<m-1)tri(c,b,d);
  }
  for(let k=start*11;k<11*g.n;k+=11){
   const q=1/(sqrt(v[k+3]**2+v[k+4]**2+v[k+5]**2)||1);
   v[k+3]*=q;v[k+4]*=q;v[k+5]*=q
  }
 }
 const hPoint=(x,y,z,col,ao=1,m=0)=>[x*size,y*size,headZ+z*size,col,ao,m];
 // Sampling the interior instead of the black outer keyline keeps the
 // ink off the sides. Blend out towards the unobserved half of each part.
 function sample(x,y,base,opacity){
  const ix=floor(x),iy=floor(y);
  if(opacity<=.001||ix<0||iy<0||ix>=w-1||iy>=h-1)return base;
  const a=y-iy,b=x-ix;
  let rr=0,gg=0,bl=0,weight=0;
  for(let j=0;j<4;j++){
   const q=(iy+(j>>1))*w+ix+(j&1);
   let fac=(j>1?a:1-a)*(j&1?b:1-b);
   if(!f.d[q])continue;
   // Allow the narrow strokes of whiskers inside the cheeks while
   // removing the thick outer line of the head and ears.
   const whisker=point&&f.d[q]>wide*.048&&abs(y-cy)<.116*sh&&abs(x-mid)>.32*wide;
   if(f.ink[q]>=2&&!whisker&&f.d[q]<wide*.151)continue;
   fac*=smooth(.023,.072,f.d[q]/wide);
   const o=q*4;
   rr+=fac*data[o];gg+=fac*data[o+1];bl+=fac*data[o+2];weight+=fac
  }
  const s=opacity/255,t=1-opacity*weight;
  return [base[0]*t+rr*s,base[1]*t+gg*s,base[2]*t+bl*s]
 }
 // Damped radial features make the cheeks, muzzle and eye stitches project
 // forward without engraving a deep groove around every coloured region.
 const sh=clamp(f.height,.61*wide,.86*wide);
 const eyeY=eyes?(cy-(eyes[0].y+eyes[1].y)*.5)*2/sh:0;
 const cheekY=clamp(eyeY-.20,-.315,-.04);
 const noseY=cheekY+.018;

 const gauss=(x,z)=>exp(-(x*x+z*z));
 const eyeList=(eyes||[]).map(e=>({x:(mid-e.x)*2/wide,z:(cy-e.y)*2/sh,a:e.rx*2/wide,b:e.ry*2/sh}));
 const widthAt=z=>1-.059*z+.045*z*z;
 const snout=animal?.073:.04;
 function relief(x,z){
  return snout*gauss(x/.265,(z-noseY)/.24)+.06*gauss((abs(x)-.495)/.245,(z-cheekY)/.235)
 }
 const front=swatch(mid,cy+.27*sh,wide*.135,.035*sh,coat);
 const headSkin=delta(front,coat)<.17?tint(coat,front,.3):coat;

 surface(head,324,163,(x,y,z)=>{
  const a=x*widthAt(z),p=mid-a*wide*.5,q=cy-z*sh*.5;
  const visible=smooth(point&&abs(z)<.23?.25:.40,.605,y)*smooth(.953,.806,z);
  const col=sample(p,q,headSkin,visible*smooth(-.92,-.56,z));
  const lum=col[0]*.27+col[1]*.58+col[2]*.15;
  const dark=clamp((coatL-lum)*1.65);
  let bump=0,gloss=0;
  if(y>.2){
   for(let i=0;i<eyeList.length;i++){
    const e=eyeList[i],s=gauss((a-e.x)/(e.a*1.08+.009),(z-e.z)/(e.b*1.1+.01));
    bump+=s*(e.b>.7*e.a?.05:.018);gloss+=s*dark
   }
   bump+=dark*.006;
  }
  const Y=faceD*y*(1-.025*z)+visible*(relief(a,z)+bump);
  const shade=.985-.128*smooth(.34,1,-z)-.031*(1-smooth(-1,0,y));
  return hPoint(a,Y,z*faceH,col,shade,.11*gloss)
 },.753);
 // Outer ear lobes grow into the crown, with a shaped, recessed coloured
 // centre and a slightly swept-back tip. Tilt comes from the source peaks.
 const earH=long?clamp((f.crown-f.t)*2/wide,.49,.99):point?.39:.285;
 const earR=long?clamp(f.ew,.114,.165):point?.264:clamp(f.ew*1.05,.149,.245);
 const baseX=long?clamp(f.spread,.151,.285):point?.615:clamp(f.spread,.485,.717);
 const pink=[1,.655,.709],warm=tint(coat,[1,.78,.69],.52);
 const inner=long?tint(pink,coat,.25):point?tint(pink,coat,.19):coatL<.6?warm:tint(coat,pink,.41);
 if(animal)for(const side of [-1,1]){
  const tilt=(long?clamp(-f.slope,-.41,.41):0);
  const dz=long?earH*.5+.121:point?.344:earR*1.16;
  const anchor=faceH*sqrt(1-baseX**2)-.008;
  const z0=anchor+dz*(long?.59:point?.12:.195);
  surface(head,48,38,(x,y,z)=>{
   const u=(z+1)/2;
   const a=baseX+(point?.195:long?.045:.057)*u;
   const taper=point?(1-.71*z)*.87:long?1-.08*z:1;
   const X=side*a+earR*x*taper+tilt*earH*u;
   const Z=z0+z*dz-(long?.10*tilt*x:0);
   const hollow=smooth(.46,.87,y)*smooth(.14,.51,u);
   const Y=-.089-(long?.118:.04)*u*u+earR*y*(long?.83:.74)-.033*hollow;
   const inset=smooth(point?.72:.755,.838,y)*smooth(long?.21:.09,long?.32:.24,u);
   return hPoint(X,Y,Z,tint(coat,inner,inset),.86+.14*u-.11*hollow+.1*inset)
  })
 }

 // The torso is wider at the seated base. Sample the central garment
 // independently of the face; continue its material around to the back.
 const shoulder=swatch(mid+wide*.226,f.crown+f.height+.29*(f.b-f.crown-f.height),.077*wide,.037*wide,f.body);
 const dressed=delta(shoulder,coat)>.19&&delta(f.body,coat)>.2&&delta(shoulder,f.body)<.24;
 const fabric=dressed?shoulder:coat;
 const bellyMark=delta(f.body,fabric)>.135;
 const bw=clamp(.619+(bodyH-1.13)*.208,.595,.755),bd=.523*depth;
 const tailColor=coat;
 const garmentTop=cy+.502*sh,garmentLow=f.b-.125*(f.b-f.t);
 surface(body,112,71,(x,y,z)=>{
  const v=(z+1)*.5;
  const X=x*bw*(1-.19*z),Y=y*bd*(1-.12*z)+.014*z;
  const spot=bellyMark?smooth(.82,.63,hypot(X/.59,(z+.08)/.91))*smooth(.18,.7,y):0;
  const base=tint(fabric,f.body,spot);
  const c=sample(mid-X*wide*.43,mix(garmentLow,garmentTop,v),base,
    smooth(.42,.73,y)*smooth(.20,.42,v)*smooth(.86,.65,v)*smooth(.43,.295,abs(X)));
  const ao=.962-.262*smooth(.50,.87,v)-.14*smooth(.29,0,v)
   -.15*gauss((abs(X)-.49)/.17,(Y-.27)/.19)-.155*gauss((abs(X)-.34)/.18,(v-.21)/.18)*max(0,y);
  return [X,Y,.063+v*(bodyH-.063),c,ao]
 },.65);
 const armScale=clamp(.88+.46*(bodyH-1),.91,1.12);
 const foot=delta(f.foot,coat)<.25||delta(f.foot,f.body)<.14?coat:f.foot;
 const hasPads=animal&&kind!=='long';
 const pad=tint(coat,pink,.56);
 for(const side of [-1,1]){
  const length=.298*armScale;
  // Elbows point out and the paws curl inwards towards the tummy.
  surface(body,40,30,(x,y,z)=>{
   const X=side*(bw*.921+.064*(1-z*z)-.078*(1-z))+.159*x;
   const Y=(.303-.185*z+.16*y+.025*z*z)*depth;
   const Z=bodyH*.50+length*z+.107*y;
   const c=dressed?tint(coat,shoulder,smooth(-.46,-.34,z)):coat;
   return [X,Y,Z,c,1-.21*smooth(.18,.91,z)-.095*smooth(.6,1,-z)]
  });
  const fx=side*.327,fy=.414*depth,fz=.223;
  function footPos(x,y,z,c,s){
   const Y=.267*y*depth,Z=.225*z,X=.201*x;
   return [fx+X*.985+side*Y*.172,fy+.985*Y-side*X*.172,fz+Z,c,s]
  }
  surface(body,42,28,(x,y,z)=>footPos(x,y,z,foot,.92+.079*y-.09*smooth(-.1,-1,z)));
  if(hasPads)for(let p=-2;p<=1;p++){
   const sole=p===-2,rx=sole?.452:.146,rz=sole?.332:.152;
   surface(body,18,11,(x,y,z)=>{
    const a=(sole?0:p*.342)+rx*x,b=(sole?-.15:.316+(p?0:.084))+rz*z;
    const v=sqrt(max(.001,1-a*a-b*b))+.016+y*(sole?.043:.032);
    return footPos(a,v,b,pad,.965+.035*y)
   })
  }
 }
 if(animal){
  surface(body,40,24,(x,y,z)=>{
   const r=.145*(1+.035*cos(7*x)*sin(9*z));
   return [x*r,-.527*depth+y*r,.468+z*r,tailColor,.954-.046*y]
  })
 }
 // Fit all tips to the same seat and lantern clearance as the built-in
 // characters. Rotation uses the actual centre of the overlapping neck.
 let bottom=Infinity,top=-Infinity,span=0;
 for(const {v,n} of [head,body])for(let i=0;i<11*n;i+=11){
  bottom=min(v[i+2],bottom);top=max(v[i+2],top);span=max(span,abs(v[i]))
 }
 const unit=min(1.702/(top-bottom),.716/span),z0=.536-bottom*unit;
 function pack(g){
  if(g.n>g.v.length/11||g.k>g.i.length)throw Error('Figure allocation exceeded');
  const v=g.v.subarray(0,g.n*11);
  for(let k=0;k<v.length;k+=11){
   v[k]=-.085+unit*v[k];v[k+1]*=unit;v[k+2]=z0+unit*v[k+2]
  }
  return {v,i:g.i.subarray(0,g.k)}
 }
 return {head:pack(head),body:pack(body),figure:true,pivot:z0+(neck+.106)*unit,ears:kind}
}
// A closed, rounded shell grown from the cut-out silhouette. The Dirichlet
// problem Δu = -4, u = 0 on the outline gives u = R²-r² for a circular mask.
// Taking ±sqrt(u) thus produces a sphere for a circle and smoothly varying
// thickness for ears, arms, tails and irregular shapes. Y faces the camera.
function makeOutlinePhoto(pic,lite=false){
 const {data,width:w,height:h}=pic,{round,min,max,sqrt,floor}=Math;
 let l=w,t=h,r=-1,b=-1,area=0;
 for(let y=0,k=3;y<h;y++)for(let x=0;x<w;x++,k+=4)if(data[k]>=112){
  l=min(l,x);r=max(r,x);t=min(t,y);b=max(b,y);area++
 }
 if(area<16||r-l<3||b-t<3)return null;
 const cropW=r-l+1,cropH=b-t+1;
 const res=lite?96:178,step=max(cropW,cropH)/res;
 const W=round(cropW/step)+4,H=round(cropH/step)+4,N=W*H;
 const A=new Float32Array(N),C=new Float32Array(N*3),U=new Float32Array(N),inside=new Int32Array(N);
 let count=0;
 // Alpha-weighted supersampling keeps transparent backgrounds out of the fur.
 for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){
  const k=y*W+x;
  let a=0,rr=0,gg=0,bb=0;
  for(const oy of [.23,.77])for(const ox of [.23,.77]){
   const q=(min(b,t+floor((y-2+oy)*step))*w+min(r,l+floor((x-2+ox)*step)))*4,al=data[q+3];
   a+=al;rr+=al*data[q];gg+=al*data[q+1];bb+=al*data[q+2]
  }
  if(!a)continue;
  A[k]=a/1020;
  C[3*k]=rr/(a*255);C[3*k+1]=gg/(a*255);C[3*k+2]=bb/(a*255);
  if(A[k]>=.46)inside[count++]=k
 }
 if(count<10)return null;
 // Successive over-relaxation, followed by a few smoothing sweeps.
 const iters=round(res*.77),omega=2/(1+Math.sin(Math.PI/(res*.82)));
 for(let s=0;s<iters+5;s++){
  const relaxation=s<iters?omega:1;
  for(let a=0;a<count;a++){
   const q=inside[a],avg=1+.25*(U[q+1]+U[q-1]+U[q+W]+U[q-W]);
   U[q]=max(0,U[q]+relaxation*(avg-U[q]))
  }
 }
 // Estimate the hidden surface from locally dominant colours, ignoring small
 // front-facing details (eyes, text, etc.). Interpolate neighbouring swatches.
 const side=10,cell=res/(side-1),palette=new Float32Array(side*side*3);
 const bins=new Float32Array(4096),sums=new Float32Array(12288);
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){
  bins.fill(0);sums.fill(0);
  const x0=2+round(i*cell),y0=2+round(j*cell),rad=round(cell*1.35);
  let best=0,score=0;
  for(let y=max(2,y0-rad);y<=min(H-3,y0+rad);y++)for(let x=max(2,x0-rad);x<=min(W-3,x0+rad);x++){
   const k=y*W+x;if(!U[k])continue;
   const d=((x0-x)**2+(y0-y)**2)/(rad*rad);if(d>=1)continue;
   const red=C[k*3],green=C[k*3+1],blue=C[k*3+2];
   const f=(round(red*15)<<8)+(round(green*15)<<4)+round(blue*15);
   const weight=(1-d)**2*(.7+.3*min(1,U[k]/(res*2)))*(red+green+blue<.35?.24:1);
   sums[f*3]+=red*weight;sums[f*3+1]+=green*weight;sums[f*3+2]+=blue*weight;
   bins[f]+=weight;
   if(bins[f]>score){best=f;score=bins[f]}
  }
  for(let q=0;q<3;q++)palette[(j*side+i)*3+q]=score?sums[3*best+q]/score:.65
 }
 const back=new Float32Array(N*3);
 for(let a=0;a<count;a++){
  const k=inside[a],u=(k%W-2)/cell,p=(floor(k/W)-2)/cell,ix=floor(u),iy=floor(p);
  const du=u-ix,dv=p-iy,off=3*(iy*side+ix);
  for(let c=0;c<3;c++){
   const q=off+c;
   back[3*k+c]=((1-du)*palette[q]+du*palette[q+3])*(1-dv)+((1-du)*palette[q+3*side]+du*palette[q+3*side+3])*dv
  }
 }
 // Measure distance to the outline to blend away the edge ink of stickers.
 const edge=new Float32Array(N);
 for(let a=0;a<count;a++){
  const k=inside[a];edge[k]=min(edge[k-1]+1,edge[k-W]+1,edge[k-W-1]+1.414,edge[k-W+1]+1.414)
 }
 for(let a=count-1;a>=0;a--){
  const k=inside[a];edge[k]=min(edge[k],edge[k+1]+1,edge[k+W]+1,edge[k+W-1]+1.414,edge[k+W+1]+1.414)
 }
 // Trace dark outline ink from the outside before shading. A line curling
 // inwards at a paw or ear should not become a stray black mark on the plush.
 // Disconnected eye, cheek and mouth markings keep their original colours.
 const trim=new Uint8Array(N),work=new Int32Array(count);
 let tail=0;
 function mark(k){
  if(!U[k]||trim[k]||edge[k]>.093*res)return;
  const off=k*3,base=back[off]+back[off+1]+back[off+2],color=C[off]+C[off+1]+C[off+2];
  if(base<1.7||base-color<.67||color>1.64)return;
  trim[k]=1;work[tail++]=k
 }
 for(let a=0;a<count;a++)if(edge[inside[a]]<2.1)mark(inside[a]);
 for(let i=0;i<tail;i++){
  const k=work[i];
  mark(k-1);mark(k+1);mark(k-W);mark(k+W)
 }
 for(let i=0;i<tail;i++){
  const k=work[i];
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   const j=k+a*W+b;if(!U[j]||trim[j])continue;
   const p=j*3;
   if(C[p]+C[p+1]+C[p+2]+.12<back[p]+back[p+1]+back[p+2])trim[j]=1
  }
 }
 // Blur the field used for normals only. The silhouette stays sharp.
 const F=U.slice(),temp=new Float32Array(N);
 for(let pass=0;pass<(lite?3:6);pass++){
  for(let k=W;k<N-W;k++)temp[k]=(F[k-1]+F[k]*2+F[k+1])*.25;
  for(let k=W;k<N-W;k++)F[k]=(temp[k-W]+temp[k]*2+temp[k+W])*.25;
 }
 const thick=min(1.36,max(.35,(pic.depth||100)/100))*.83;
 const unit=min(1.675/(H-4),1.37/(W-4)),map=new Int32Array(N);
 const seam=new Map(),v=[],indices=[];
 function vertex(x,y,depth,nx,ny,nz,k,front){
  const n=1/(Math.hypot(nx,ny,nz)||1);
  // Fade the dark contour of a drawing into the inferred coat along the rim.
  const i=k*3,ink=C[i]+C[i+1]+C[i+2]+.15<back[i]+back[i+1]+back[i+2];
  const u=front&&!trim[k]?min(1,max(0,(edge[k]-.6)/res*(ink?31:68)-(ink?.87:0))):0;
  const blend=u*u*(3-2*u);
  const z=.536+(H-y-1.5)*unit;
  v.push(-.085+((W-1)/2-x)*unit,depth*unit,z,nx*n,ny*n,nz*n,0,
    C[i]*blend+back[i]*(1-blend),C[i+1]*blend+back[i+1]*(1-blend),C[i+2]*blend+back[i+2]*(1-blend),0)
 }
 for(let a=0;a<count;a++){
  const k=inside[a],x=k%W,y=floor(k/W);
  const dx=(F[k+1]-F[k-1])*.5,dy=(F[k+W]-F[k-W])*.5;
  const height=sqrt(U[k]),z=2*height/thick;
  map[k]=v.length/11;
  vertex(x,y,height*thick,dx,z,dy,k,true);
  vertex(x,y,-height*thick,dx,-z,dy,k,false)
 }
 // Clip triangles crossing the outline. Each seam point is shared by both
 // sides, including the interior boundaries of holes.
 function rim(k,out){
  const id=k*N+out;
  if(seam.has(id))return seam.get(id);
  const ratio=min(.95,max(.05,(A[k]-.46)/(A[k]-A[out])));
  const x=k%W,y=floor(k/W),dx=out%W-x,dy=floor(out/W)-y;
  let nx=F[k+1]-F[k-1],nz=F[k+W]-F[k-W];
  if(!nx&&!nz){nx=-dx;nz=-dy}
  const start=v.length/11;
  vertex(x+ratio*dx,y+ratio*dy,0,nx,0,nz,k,false);seam.set(id,start);return start
 }
 function tri(i,j,k){
  if(!U[i]&&!U[j]&&!U[k])return;
  if(!U[i]){if(U[j]){const t=i;i=j;j=k;k=t}else{const t=i;i=k;k=j;j=t}}
  const p=map[i],q=map[j],s=map[k];
  if(U[j]&&U[k])indices.push(p,s,q,p+1,q+1,s+1);
  else if(!U[j]&&!U[k]){
   const a=rim(i,j),b=rim(i,k);
   indices.push(p,b,a,p+1,a,b)
  }else if(U[j]){
   const a=rim(j,k),b=rim(i,k);
   indices.push(p,a,q,p,b,a,p+1,q+1,a,p+1,a,b)
  }else{
   const a=rim(i,j),b=rim(k,j);
   indices.push(p,s,b,p,b,a,p+1,b,s+1,p+1,a,b)
  }
 }
 for(let y=1;y<H-2;y++)for(let x=1;x<W-2;x++){
  const k=y*W+x;
  tri(k,k+1,k+W);tri(k+W+1,k+W,k+1)
 }
 return {head:{v:new Float32Array(v),i:new Uint32Array(indices)},body:{v:[],i:[]}}
}
