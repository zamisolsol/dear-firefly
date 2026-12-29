'use strict';
// Return a matte at source resolution. Never paint into the supplied image.
function photoMask({data,width:w,height:h},mode='auto',tolerance=38){
 const n=w*h,alpha=new Uint8ClampedArray(n);
 let transparent=0;
 for(let p=0;p<n;p++){
  alpha[p]=data[p*4+3];
  if(alpha[p]<64)transparent++;
 }
 // An existing PNG/WebP silhouette is more precise than any colour guess.
 if(mode==='all'||!n||(mode!=='edges'&&transparent>=Math.max(1,n*.003)))return alpha;
 const t=Math.min(100,Math.max(0,Number(tolerance)||0));
 const limit=Math.round(.38*t+.009*t*t);
 const jump=Math.round(Math.max(.48*limit,limit-22));
 const dist=(a,b)=>Math.max(Math.abs(data[a]-data[b]),Math.abs(data[a+1]-data[b+1]),Math.abs(data[a+2]-data[b+2]));
 const rim=[],counts=new Uint16Array(4096);
 let dominant=0,peak=0;
 function edge(p){
  if(alpha[p]<128)return;
  rim.push(p);
  const a=p*4,k=((data[a]>>4)<<8)|((data[a+1]>>4)<<4)|(data[a+2]>>4);
  if(++counts[k]>peak){dominant=a;peak=counts[k]}
 }
 for(let x=0;x<w;x++){edge(x);if(h>1)edge(n-w+x)}
 for(let p=w;p<n-w;p+=w){edge(p);if(w>1)edge(p+w-1)}
 let similar=0;
 for(const p of rim)if(dist(4*p,dominant)<=Math.max(limit,12))similar++;
 const solid=rim.length>0&&similar>=rim.length*.65;
 // Start on the border. Broad gradients follow their nearest seed, while
 // a solid background ignores isolated border UI and cropped foreground.
 const queue=new Int32Array(n),seed=new Int32Array(n);
 let tail=0;
 for(let p=0;p<n;p++)if(alpha[p]<16){alpha[p]=0;seed[p]=-1;queue[tail++]=p}
 for(const p of rim){
  if(!alpha[p]||(solid&&dist(4*p,dominant)>limit))continue;
  queue[tail++]=p;alpha[p]=0;seed[p]=solid?dominant:p*4
 }
 function spread(p,q){
  if(!alpha[q])return;
  const a=seed[p],b=q*4;
  if(a<0){
   if(!solid||dist(dominant,b)>limit)return;
  }else if(dist(a,b)>(solid?limit:limit*1.65)||dist(p*4,b)>jump)return;
  alpha[q]=0;seed[q]=a<0?dominant:a;queue[tail++]=q
 }
 for(let k=0;k<tail;k++){
  const p=queue[k],x=p%w;
  if(x>0)spread(p,p-1);
  if(x+1<w)spread(p,p+1);
  if(p>=w)spread(p,p-w);
  if(p<n-w)spread(p,p+w)
 }
 // Remove the pale antialias fringe on ink outlines. Compare each boundary
 // pixel to both sides of the transition so faint solid colours survive.
 const directions=w===1?[1,-1]:[1,-1,w,-w];
 if(limit>0)for(let p=0;p<n;p++){
  if(!alpha[p])continue;
  const x=p%w;
  let blend=1;
  for(let i=0;i<directions.length;i++){
   const d=directions[i];
   const outside=p+d,inside=p-d;
   if((Math.abs(d)===1&&(x===0||x===w-1))||inside<0||outside<0||inside>=n||outside>=n||alpha[outside]||!alpha[inside]||seed[outside]<0)continue;
   const contrast=dist(outside*4,inside*4);
   if(contrast>36)blend=Math.min(blend,dist(outside*4,p*4)/contrast)
  }
  alpha[p]=Math.max(1,alpha[p]*Math.max(0,Math.min(1,(blend-.34)/.56)))
 }
 if(mode==='edges')return alpha;
 if(mode==='line'||(mode==='auto'&&solid))sealDrawing(alpha,w,h,data,mode==='line');
 // Label connected pieces. Prefer centrally placed, substantial silhouettes
 // over scrollbars, floating buttons and distant objects in screenshots.
 const labels=seed;labels.fill(0);
 const areas=[0];
 let best=0,score=0;
 for(let p=0;p<n;p++){
  if(labels[p]||alpha[p]<16)continue;
  const id=areas.length;
  let sumX=0,sumY=0,edges=0;
  tail=1;queue[0]=p;labels[p]=id;
  for(let k=0;k<tail;k++){
   const q=queue[k],x=q%w,y=(q-x)/w;
   sumX+=x+.5;sumY+=y+.5;
   if(!x||!y||x===w-1||y===h-1)edges++;
   for(let row=Math.max(0,y-1);row<=Math.min(h-1,y+1);row++){
    const end=row*w+Math.min(w-1,x+1);
    for(let j=row*w+Math.max(0,x-1);j<=end;j++)if(alpha[j]>=16&&!labels[j]){
     labels[j]=id;queue[tail++]=j
    }
   }
  }
  areas.push(tail);
  const r2=(sumX/(w*tail)-.5)**2+(sumY/(h*tail)-.5)**2;
  const value=tail/((1+9*r2)*(1+edges/Math.sqrt(tail)));
  if(value>score){best=id;score=value}
 }
 if(areas.length<=2){
  for(let p=0;p<n;p++)if(!labels[p])alpha[p]=0;
  return alpha
 }
 // Measure proximity to the actual silhouette, not just its bounding box.
 // This keeps separate paws and ears, even with a small gap around them.
 const keep=new Uint8Array(areas.length);keep[best]=1;
 const steps=new Uint8Array(n),range=Math.ceil(Math.min(120,Math.sqrt(areas[best])*.18));
 tail=0;
 for(let p=0;p<n;p++)if(labels[p]===best){queue[tail++]=p;steps[p]=1}
 for(let k=0;k<tail;k++){
  const p=queue[k],s=steps[p],x=p%w;
  if(s>range)continue;
  for(let i=0;i<directions.length;i++){
   const d=directions[i];
   const q=p+d;
   if(q<0||q>=n||steps[q]||(w>1&&((d===1&&x===w-1)||(d===-1&&!x))))continue;
   steps[q]=s+1;queue[tail++]=q;
   const id=labels[q];
   if(id&&areas[id]>=Math.max(3,areas[best]*(s<range*.44 ? .003 : .035)))keep[id]=1
  }
 }
 for(let p=0;p<n;p++)if(!keep[labels[p]])alpha[p]=0;
 return alpha
}

// Repair leaks through deliberately unconnected cartoon strokes BEFORE the
// component filter can discard the second half of a face. Sweep a small disk
// around the outside. A disk cannot enter the character through a narrow gap.
// Use the smallest effective radius and restore original colours under it.
function sealDrawing(alpha,w,h,data,force=false){
 const short=Math.min(w,h),n=w*h;
 if(short<12)return false;
 let ink=0;
 for(let i=0;i<n;i++)if(alpha[i]>=112)ink++;
 if(ink<Math.max(8,n*.0007)||(!force&&ink>n*.72))return false;
 const R=Math.max(2,Math.round(short*(force?.09:.061)));
 const pad=R+2,W=w+pad*2,H=h+pad*2,N=W*H;
 const d=new Float32Array(N).fill(1e5);
 // A padded frame also lets the disk pass outside a drawing cropped to its edges.
 for(let y=0,i=0;y<h;y++)for(let x=0,p=(y+pad)*W+pad;x<w;x++,i++,p++)if(alpha[i]>=112)d[p]=0;
 function distance(f){
  const s=Math.SQRT2;
  for(let p=W+1;p<N-W-1;p++)f[p]=Math.min(f[p],1+f[p-1],1+f[p-W],s+f[p-W-1],s+f[p-W+1]);
  for(let p=N-W-2;p>=W+1;p--)f[p]=Math.min(f[p],1+f[p+1],1+f[p+W],s+f[p+W-1],s+f[p+W+1])
 }
 distance(d);
 const outside=new Uint8Array(N),fifo=new Int32Array(N);
 const radii=[...new Set([.22,.41,.65,1].map(f=>Math.max(1,Math.round(R*f))))];
 let success=false,radius;
 for(const r of radii){
  outside.fill(0);let end=1;fifo[0]=W+1;outside[W+1]=1;
  function add(k){
   if(!outside[k]&&d[k]>r){outside[k]=1;fifo[end++]=k}
  }
  for(let k=0;k<end;k++){
   const p=fifo[k];
   if(p>=W)add(p-W);if(p<N-W)add(p+W);
   if(p%W)add(p-1);if(p%W!==W-1)add(p+1)
  }
  // Genuine interiors have a broad core, unlike the slivers between lines.
  let trapped=0,deep=0;
  for(let p=0;p<N;p++)if(!outside[p]&&d[p]>r){
   trapped++;if(d[p]>r*1.6)deep++
  }
  if(trapped>=Math.max(8,n*(force?.0009:.004))&&deep>=Math.max(3,n*(force?.0001:.00085))){
   radius=r;success=true;break
  }
 }
 if(!success)return false;
 // Restore only the interior and bridges. Undo the exact expansion around
 // the exterior to avoid leaving a white halo or rounding off the ears.
 for(let i=0;i<N;i++)d[i]=outside[i]?0:1e5;
 distance(d);
 for(let y=0,i=0;y<h;y++)for(let x=0,p=(y+pad)*W+pad;x<w;x++,i++,p++){
  if(d[p]>radius+.001)alpha[i]=data[i*4+3]
 }
 return true
}
