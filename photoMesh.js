'use strict';
// A closed, rounded shell grown from the cut-out silhouette. The Dirichlet
// problem Δu = -4, u = 0 on the outline gives u = R²-r² for a circular mask.
// Taking ±sqrt(u) thus produces a sphere for a circle and smoothly varying
// thickness for ears, arms, tails and irregular shapes. Y faces the camera.
function makePhoto(pic,lite=false){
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
