'use strict';
// CPU fallback for machines without WebGL. Both renderers share the camera,
// model transforms, world geometry, depth, animation clock and interaction.
const soft={
 wave:Float32Array.from({length:4096},(_,i)=>sin(i*TAU/4096)),
 // Tileable five-octave value noise shared by ripples and aerial mist.
 turbulence:(()=>{
  const values=new Float32Array(128*128),random=seed(152);
  for(let n=4;n<=64;n*=2){
   const grid=Float32Array.from({length:n*n},()=>random(-1,1)),mask=n-1;
   for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const tx=x*n/128,ty=y*n/128,i=tx|0,j=ty|0,ip=(i+1)&mask,jp=(j+1)&mask;
    let a=tx-i,b=ty-j;a=a*a*(3-2*a);b=b*b*(3-2*b);
    const top=mix(grid[j*n+i],grid[j*n+ip],a),bot=mix(grid[jp*n+i],grid[jp*n+ip],a);
    values[128*y+x]+=mix(top,bot,b)*2.1/n
   }
  }
  return values
 })(),
 ctx:null,main:null,reflection:null,buffer:null,mirror:1,
 coords:new Float32Array(0),w:0,h:0,sz:0,
 make(w,h){
  const img=new ImageData(w,h);
  return {w,h,img,c:new Uint32Array(img.data.buffer),z:new Float32Array(w*h)}
 },
 resize(){
  if(!this.ctx)this.ctx=view.getContext('2d',{alpha:false});
  let scale=min(1.45,Math.sqrt(880000/(W*H)))*max(.66,quality);
  let w=Math.round(W*scale),h=Math.round(H*scale);
  if(w===this.w&&h===this.h)return;
  this.w=w;this.h=h;view.width=w;view.height=h;
  this.previous=null;this.main=this.make(w,h);this.reflection=this.make(Math.ceil(w*.45),Math.ceil(h*.45));
 },
 makeMesh(v,idx,packed){
  if(packed){
   let q=new Float32Array(v.length/14*11),d=new DataView(v.buffer,v.byteOffset,v.byteLength);
   for(let i=0,k=0;i<v.length;i+=14,k+=11){
    for(let j=0;j<3;j++)q[k+j]=d.getInt16(i+2*j,true)/1900;
    for(let j=0;j<4;j++){q[k+3+j]=d.getInt8(i+6+j)/127;q[k+7+j]=v[i+10+j]/255}
   }
   v=q
  }
  if(!packed&&idx.length>4200){
   for(let k=0;k<v.length;k+=11){
    const f=clamp(.42*v[k+5]+.25*v[k+4]+.2*v[k+3]+.5,0,1);
    const a=.42+.51*f+.19*v[k+5];
    v[k+3]=v[k+7]*a*(scene===2?.52:scene===0?1.19:1.01);
    v[k+4]=v[k+8]*a*(scene===2?.74:scene===0?.928:1.07);
    v[k+5]=v[k+9]*a*(scene===2?1.04:scene===0?.948:1.1);
    v[k+6]=.77+.23*f
   }
   // Terrain triangles are stored in spatial order. Each batch can be culled at once.
   const clusters=[];
   for(let i=0;i<idx.length;i+=384){
    let lo=0x7fffffff,hi=0,x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    const end=min(idx.length,i+384);
    for(let j=i;j<end;j++){let t=idx[j]*11;lo=min(lo,t);hi=max(hi,t);
     x0=min(x0,v[t]);x1=max(x1,v[t]);y0=min(y0,v[t+1]);y1=max(y1,v[t+1]);z0=min(z0,v[t+2]);z1=max(z1,v[t+2])}
    clusters.push({i,end,lo,hi:hi+11,x:(x0+x1)*.5,y:(y0+y1)*.5,z:(z0+z1)*.5,rx:(x1-x0)*.5,ry:(y1-y0)*.5,rz:(z1-z0)*.5})
   }
   return {v,idx,baked:true,clusters}
  }
  return {v,idx}
 },
 sky(pass){
  let B=this.buffer=pass<0?this.reflection:this.main;this.mirror=pass;
  const {c,z,w,h}=B;z.fill(0);let sun=this.sun=lightDir();
  this.envGain=night.active?pow(night.gain,.24):1;
  let scr=toScreen(add(cam.eye,mul([sun[0],sun[1],sun[2]*pass],90)));
  let sx=scr[0]*w,sy=scr[1]*h,sr=h*(scene===2?.043:.038),hor=.5*h*(1+cam.f[2]*cam.sy/cam.u[2]);
  this.sx=sx;this.sy=sy;this.hor=hor;this.visible=scr[2]>0;
  if(night.active){night.skyCPU(B,pass,hor);return}
  const top=[[92,84,164],[46,160,219],[7,14,54]][scene],mid=[[250,113,112],[99,200,239],[31,61,131]][scene],low=[[255,206,130],[215,242,234],[83,147,197]][scene];
  let sunlit=scr[2]>0&&sx>-h*.7&&sx<w+h*.7;
  for(let y=0;y<h;y++){
   const a=(hor-y)/h*pass,u=fade(a/.23),v=fade((a-.12)/.26);
   let r=mix(mix(low[0],mid[0],u),top[0],v),g=mix(mix(low[1],mid[1],u),top[1],v),b=mix(mix(low[2],mid[2],u),top[2],v);
   const col=0xff000000|(b<<16)|(g<<8)|r;
   c.fill(col,y*w,(y+1)*w);
   if(!sunlit||abs(y-sy)>sr*10)continue;
   const dy=(y-sy)/sr;
   for(let x=max(0,Math.floor(sx-10*sr));x<min(w,sx+10*sr);x++){
    let dx=(x-sx)/sr,d=dx*dx+dy*dy;
    if(d<1){c[y*w+x]=scene===2?0xfffffff8:0xffb7fcff;continue}
    let a=max(0,1/(1+d*.23)-.041);
    c[y*w+x]=0xff000000|(min(255,b+a*(scene===2?159:51))<<16)|(min(255,g+a*110)<<8)|min(255,r+a*98)
   }
  }
  if(scene===2)for(let j=0;j<900;j++){
   let az=TAU*j*.61803,hgt=.06+.62*abs(sin(j*28.81));
   let pt=toScreen(add(cam.eye,[sin(az)*60,cos(az)*60,hgt*60*pass]));
   if(pt[2]>0&&pt[0]>0&&pt[0]<1&&pt[1]>=0&&pt[1]<1)c[Math.floor(pt[1]*h)*w+Math.floor(pt[0]*w)]=j%3?0xffccb990:0xfffcfbee;
  }
 },
 draw(m,kind,pos,basis){
  const B=this.buffer,w=B.w,h=B.h,dir=this.mirror;
  let {v,idx}=m,N=v.length/11;
  if(this.coords.length<N*6)this.coords=new Float32Array(N*6+512);
  const out=this.coords,ex=cam.eye[0],ey=cam.eye[1],ez=cam.eye[2],sx=w*.5*cam.sx,sy=-h*.5*cam.sy,F=cam.f,U=cam.u,R=cam.r;
  let X=basis[0],Y=basis[1],Z=basis[2];
  let night=scene===2,warm=scene===0,near=kind===3,landmark=kind===0;
  let fogR=warm?225:night?66:170,fogG=warm?137:night?100:218,fogB=warm?153:night?170:223;
  const sun=this.sun,ambientGain=this.envGain,scattering=fx.scattering,pbr=fx.pbr;
  const batches=(kind===1&&m.clusters)||[{lo:0,hi:v.length,i:0,end:idx.length}];

  for(let batch of batches){
   if(kind===1&&m.clusters){
    const dx=batch.x+pos[0]-ex,dy=batch.y+pos[1]-ey,dz=batch.z*dir+pos[2]*dir-ez;
    const far=dx*F[0]+dy*F[1]+dz*F[2]+abs(F[0])*batch.rx+abs(F[1])*batch.ry+abs(F[2])*batch.rz;
    if(far<=0||abs(dx*R[0]+dy*R[1])>far/cam.sx+abs(R[0])*batch.rx+abs(R[1])*batch.ry||abs(dx*U[0]+dy*U[1]+dz*U[2])>far/cam.sy+abs(U[0])*batch.rx+abs(U[1])*batch.ry+abs(U[2])*batch.rz)continue;
   }
   const start=batch.lo;

   for(let i=start,k=start/11*6;i<batch.hi;i+=11,k+=6){
   let x=v[i],y=v[i+1],z=v[i+2],xx=X[0]*x+Y[0]*y+Z[0]*z+pos[0],yy=X[1]*x+Y[1]*y+Z[1]*z+pos[1],zz=X[2]*x+Y[2]*y+Z[2]*z+pos[2];
   x=xx-ex;y=yy-ey;z=zz*dir-ez;
   let d=x*F[0]+y*F[1]+z*F[2];
   if(d<.19||(dir<0&&zz<-.3)){out[k+2]=-1;continue}
   const iz=1/d;
   out[k]=w*.5+sx*(x*R[0]+y*R[1])*iz;
   out[k+1]=h*.5+sy*(x*U[0]+y*U[1]+z*U[2])*iz;
   out[k+2]=iz;
   if(m.baked&&(kind===1||kind===2)){

    const mt=kind===2,lum=mt?v[i+6]:1;
    let r=mt?v[i+7]*lum*(night?.52:warm?1.19:1.01):v[i+3],g=mt?v[i+8]*lum*(night?.74:warm?.928:1.07):v[i+4],b=mt?v[i+9]*lum*(night?1.04:warm?.948:1.1):v[i+5];
    if(scattering&&!mt&&m.uv&&m.uv[k/2+2]===10){
     // Thin leaves transmit some backlight toward the camera.
     const through=clamp((x*sun[0]+y*sun[1]+z*sun[2])*iz-.42,0,.82)*ambientGain;
     r+=through*(night?.018:warm?.20:.111);g+=through*(night?.049:warm?.061:.152);b+=through*(night?.088:.025)
    }
    let e=v[i+10];
    if(e>0){r=mix(r,v[i+7]*1.15+.18,e);g=mix(g,v[i+8]*1.06+.11,e);b=mix(b,v[i+9]*.79+.073,e)}
    let fog=max(0,(d-6)/(d+28))*(mt?.82:1);
    out[k+3]=mix(min(255,r*255),fogR,fog);out[k+4]=mix(min(255,g*255),fogG,fog);out[k+5]=mix(min(255,b*255),fogB,fog);
    continue
   }
   let nx=v[i+3]*X[0]+v[i+4]*Y[0]+v[i+5]*Z[0],ny=v[i+3]*X[1]+v[i+4]*Y[1]+v[i+5]*Z[1],nz=v[i+3]*X[2]+v[i+4]*Y[2]+v[i+5]*Z[2];
   let f=clamp(.42*nz+.25*ny+.2*nx+.5,0,1);
   let cr=v[i+7],cg=v[i+8],cb=v[i+9],e=v[i+10];
   let r,g,b,shade;
   if(near){
    let llx=bLamp[0]-xx,lly=bLamp[1]-yy,llz=bLamp[2]-zz;
    let dd=llx*llx+lly*lly+llz*llz,atten=(.25+max(0,llx*nx+lly*ny+llz*nz)/(.26+sqrt(dd)))/(.56+dd*1.7);
    let rim=1-min(1,abs((x*nx+y*ny+z*nz)*iz)),shine=rim*rim*rim*.49;
    let ambient=.65+.39*f+.16*nz-.13*ny-.14*nx;
    r=cr*ambient*(night?.63:1.12)+atten*.92+shine;
    g=cg*ambient*(night?.74:.987)+atten*.54+shine*.81;
    b=cb*ambient*(night?.99:.91)+atten*.23+shine*.59;
    if(zz<.36){r*=.78;g*=.78;b*=.78}
   }else{
    shade=.42+.51*f+.19*nz;
    if(kind===2)shade=.77+.23*f;
    r=cr*shade*(night?.52:warm?1.19:1.01);
    g=cg*shade*(night?.74:warm?.928:1.07);
    b=cb*shade*(night?1.04:warm?.948:1.1);
    if(kind===5){f=.5+.5*sin(zz*3.5+T*6+yy*8);r=.47+.29*f;g=.83+.11*f;b=.92+.08*f}
   }
   if((near||landmark)&&m.uv&&dir===1){
    const material=m.uv[k/2+2];
    if((pbr&&(material===4||material===5||material===0))||(scattering&&material===1)){
     const nL=nx*sun[0]+ny*sun[1]+nz*sun[2];
     const inv=1/sqrt(x*x+y*y+z*z),nV=clamp(-(nx*x+ny*y+nz*z)*inv,.01,1);
     const lv=clamp(-(x*sun[0]+y*sun[1]+z*sun[2])*inv,-.999,1);
     if(material===1){
      // Approximate transmission through the thinner tips of the ears.
      const thin=fade((v[i+2]-1.55)*6),light=fade(-nL*.66+.34);
      const trans=thin*light*ambientGain*(.4-.26*lv);
      r+=trans*.34;g*=1-trans*.18;b*=1-trans*.26
     }else{
      // GGX distribution and Schlick Fresnel, evaluated per vertex.
      const metal=material===4,alpha2=metal?.016:material===5?.055:.23;
      const lh=sqrt(.5+.5*lv),nh=clamp((nV+nL)/max(.002,2*lh),0,1);
      const den=nh*nh*(alpha2-1)+1,spec=alpha2/(den*den+.0005);
      const f0=metal?.68:.04,edge=1-lh,q=edge*edge;
      const fres=f0+(1-f0)*q*q*edge;
      const glint=ambientGain*min(.74,spec*fres*max(0,nL)*.26)*(night?.6:1);
      const rim=1-nV,margin=rim*rim*(metal?.28:.043)*ambientGain;
      const diffuse=metal?.79:1;
      r=r*diffuse+glint+margin*(night?.52:1);g=g*diffuse+glint*(metal?.77:.93)+margin*.81;
      b=b*diffuse+glint*(metal?.38:.89)+margin*(night?.95:.57)
     }
    }
   }
   if(e>0){r=mix(r,cr*1.15+.18,e);g=mix(g,cg*1.06+.11,e);b=mix(b,cb*.79+.073,e)}
   let fog=near?0:fade((d-6)/(d+28))*(kind===2?.82:1);
   out[k+3]=mix(min(255,r*255),fogR,fog);
   out[k+4]=mix(min(255,g*255),fogG,fog);
   out[k+5]=mix(min(255,b*255),fogB,fog);
  }
  const C=B.c,D=B.z,uvs=m.uv;
  const textured=dir>0&&uvs&&fabric.mips.length>0&&kind!==2;
  for(let k=batch.i;k<batch.end;k+=3){
   let a=idx[k]*6,b=idx[k+1]*6,c=idx[k+2]*6;
   const za=out[a+2],zb=out[b+2],zc=out[c+2];
   if(za<=0||zb<=0||zc<=0)continue;
   let ax=out[a],ay=out[a+1],bx=out[b],by=out[b+1],cx=out[c],cy=out[c+1];
   let x0=Math.ceil(min(ax,bx,cx)),x1=Math.floor(max(ax,bx,cx)),y0=Math.ceil(min(ay,by,cy)),y1=Math.floor(max(ay,by,cy));
   if(x1<0||x0>=w||y1<0||y0>=h||x0>x1||y0>y1)continue;
   x0=max(0,x0);x1=min(w-1,x1);y0=max(0,y0);y1=min(h-1,y1);
   const ar=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
   if(abs(ar)<.015)continue;
   const p=(by-cy)/ar,q=(cx-bx)/ar,s=(cy-ay)/ar,t=(ax-cx)/ar;
   let u0=p*(x0-cx)+q*(y0-cy),v0=s*(x0-cx)+t*(y0-cy);
   const ra=out[a+3],ga=out[a+4],ba=out[a+5],rb=out[b+3],gb=out[b+4],bb=out[b+5],rc=out[c+3],gc=out[c+4],bc=out[c+5];
   // Gradients select the nearest mip. Interpolate (u/z, v/z, 1/z)
   // across each triangle so the design remains fixed on curved surfaces.
   let level=0,tex=null,dim=0,offset=0,mask=0,amp=0,baseTone=1;
   let us=0,ut=0,uc=0,vs=0,vt=0,vc=0;
   if(textured&&(za>.027||zb>.027||zc>.027)){
    const aa=a>>1,bb=b>>1,cc=c>>1,id=uvs[aa+2];
    if(id>=0){
     const du=uvs[aa]-uvs[cc],dv=uvs[aa+1]-uvs[cc+1],du2=uvs[bb]-uvs[cc],dv2=uvs[bb+1]-uvs[cc+1];
     const rate=max(abs(du*p+du2*s),abs(dv*p+dv2*s),abs(du*q+du2*t),abs(dv*q+dv2*t));
     level=min(8,31-Math.clz32(max(1,rate*318)));
     if(level<8){
      tex=fabric.mips[level];dim=256>>level;offset=id*dim*dim;mask=dim-1;
      amp=fabric.contrast[id]*(id===13?.48:.94)/255;
      baseTone=id===1?.982:id===0||id===2?.951:1;
      us=uvs[aa]*za;ut=uvs[bb]*zb;uc=uvs[cc]*zc;
      vs=uvs[aa+1]*za;vt=uvs[bb+1]*zb;vc=uvs[cc+1]*zc;
     }
    }
   }
   for(let y=y0;y<=y1;y++,u0+=q,v0+=t){
    let u=u0,v=v0,o=y*w+x0;
    for(let x=x0;x<=x1;x++,o++,u+=p,v+=s){
     let w2=1-u-v;
     if(u<-.00001||v<-.00001||w2<-.00001)continue;
     let iz=u*za+v*zb+w2*zc;
     if(iz<=D[o])continue;
     D[o]=iz;
     let gain=1;
     if(tex){
      const inv=dim/iz;
      const s0=Math.floor((us*u+ut*v+uc*w2)*inv)&mask,t0=Math.floor((vs*u+vt*v+vc*w2)*inv)&mask;
      gain=baseTone+(tex[offset+s0+dim*t0]-128)*amp;
     }
     C[o]=0xff000000|(min(255,(ba*u+bb*v+bc*w2)*gain)<<16)|(min(255,(ga*u+gb*v+gc*w2)*gain)<<8)|min(255,(ra*u+rb*v+rc*w2)*gain);
    }
   }
  }
  }
 },
 water(){
  const B=this.main,ref=this.reflection,{w,h,c,z}=B,W2=ref.w,H2=ref.h;
  const F=cam.f,U=cam.u,R=cam.r,eye=cam.eye;
  const domeLight=globalNightLight();
  const sun=domeLight;
  const flow=fabric.pixels,noise=fx.noise?this.turbulence:null,shadows=fx.shadows;
  const wave=this.wave,unit=4096/TAU,night=scene===2,green=scene===1;
  const rr=night?4:green?8:10,gg=night?34:green?133:72,bb=night?79:green?140:96;
  let boat=toScreen(boatOffset),lx=toScreen(bLamp)[0]*w;
  for(let y=max(0,Math.round(this.hor));y<h;y++){
   let v=(1-2*y/h)/cam.sy,den=-(F[2]+v*U[2]);
   if(den<.0001)continue;
   let d=eye[2]/den,id=1/d,step=2*d/(cam.sx*w),dx=(F[0]+v*U[0])*d-R[0]*step*w*.5,dy=(F[1]+v*U[1])*d-R[1]*step*w*.5;
   let scale=min(1.4,10/d),luma=clamp(.89-.79*den,.24,.93);
   let phase=5.4*dy+T*1.97,dy2=sin(phase)*.64+.36*sin(phase*2.58+dy*.8);
   let stepX=R[0]*step,stepY=R[1]*step;
   const off=y*w,rat=y/h;
   for(let x=0;x<w;x++,dx+=stepX,dy+=stepY){
    let i=off+x;if(z[i]>id)continue;
    const px=eye[0]+dx,py=eye[1]+dy;
    let a=wave[((px*2.13+py*6.3+T*2.13)*unit)&4095]+wave[((py*16.2-px*4.4+T*.67)*unit)&4095]*.54+wave[((px*9.93+py*29.33+T*1.4)*unit)&4095]*.24;
    let b=wave[((px*3.49+py*24.48+T*3.14)*unit)&4095]*.5+dy2*.64+wave[((px*1.3+py*16.66-T)*unit)&4095]*.5;
    if(noise){
     const v=noise[(((py*17+T*6)|0)&127)*128+(((px*15+T)|0)&127)];
     a+=v*.61;b+=v*.41
    }
    let caustic=0;
    if(flow&&d<26){
     const crest=flow[(15<<16)+((Math.floor(py*47-T*21.5)&255)<<8)+(Math.floor(px*28+T*3.6)&255)]-128;
     a+=crest*.005;b+=crest*.007;
     const ray=flow[(14<<16)+((Math.floor(py*44+5*b-T*12.5)&255)<<8)+(Math.floor(px*44+5*a+T*5.89)&255)];
     caustic=max(0,ray-135)*(night?.037:.118)*min(1,(26-d)*.1);
    }
    let rx=clamp((x/w*W2+scale*a*.006*W2)|0,0,W2-1),ry=clamp((rat*H2+b*scale*.016*H2)|0,0,H2-1);
    let q=ref.c[rx+ry*W2];
    let fres=min(1,luma+.043*a);
    let r=rr+((q&255)-rr)*fres,g=gg+(((q>>8)&255)-gg)*fres,bl=bb+(((q>>16)&255)-bb)*fres;
    let brightness=max(0,1-abs(dx*sun[1]-dy*sun[0])/(d*.17))*max(.0,a+.48*b)*.59;
    if(dx*sun[0]+dy*sun[1]<0)brightness=0;
    else brightness*=domeLight[2];
    let spot=max(0,1-abs(px-boatOffset[0])*.86)*max(0,1-abs(py-boatOffset[1])*.56);
    let glow=max(0,1-abs(x-lx+a*7)/(w*.035))*max(0,1-abs(rat-boat[1]-.094)*9);
    r+=caustic*.64;g+=caustic;bl+=caustic*.8;
    let shade=1-spot*.6;
    if(shadows&&abs(py-boatOffset[1])<4.6){
     let ax=px-boatOffset[0],ay=py-boatOffset[1],side=ax*sun[1]-ay*sun[0],along=ax*sun[0]+ay*sun[1]+1.15;
     const penumbra=max(0,1-side*side*.64-along*along*.14);
     shade*=1-penumbra*penumbra*.36;brightness*=1-penumbra*.7
    }
    c[i]=0xff000000|(min(255,bl*shade+brightness*(night?113:58)+glow*19)<<16)|(min(255,g*shade+brightness*94+glow*53)<<8)|min(255,r*shade+brightness*(night?81:138)+glow*88);
    z[i]=id;
   }
  }
  if(fx.volume||fx.shadows)this.air(B);
  if(bloom.active)drawFireSoft(bloom);
  this.ctx.putImageData(B.img,0,0);
 },
 // March low-resolution screen rays to estimate visibility. Depth blocks
 // light shafts and determines where occluders can cast contact shadows.
 air({c,z,w,h}){
  const sx=this.sx,sy=this.sy;
  if(!this.visible||sx<-.6*w||sx>w*1.6||sy<-.83*h||sy>1.6*h)return;
  const step=7,W=Math.ceil(w/step)+1,H=Math.ceil(h/step)+1;
  if(!this.lightGrid||this.lightGrid.length<W*H*2)this.lightGrid=new Float32Array(W*H*2);
  const grid=this.lightGrid,shadows=fx.shadows,noise=fx.noise,field=this.turbulence;
  const strength=fx.volume?this.envGain*[42,39,21][scene]:0;
  const cr=[1,.98,.52][scene],cg=[.64,.94,.72][scene],cb=[.37,.69,1][scene];
  for(let j=0,m=0;j<H;j++)for(let i=0;i<W;i++,m+=2){
   const x=min(w-1,i*step),y=min(h-1,j*step),dx=sx-x,dy=sy-y;
   const d=z[y*w+x],atten=1/(1+1.97*(dx*dx+dy*dy)/(h*h));
   let gain=0,block=0;
   for(let t=1;t<=11;t++){
    const offset=t*(t+2)/144,px=(x+dx*offset)|0,py=(y+dy*offset)|0;
    const outside=px<0||py<0||px>=w||py>=h;
    const q=outside?0:z[py*w+px];
    gain+=max(0,1-q*27)*(1-.043*t);
    if(shadows&&t<6&&d>.021&&q>d*(1.07-offset))block+=6-t
   }
   // Vary the scattering by the direction of a ray from the disk. The
   // background map has its own glow, so leave the disk and sky intact.
   let mist=1;
   if(noise){
    const u=x/(w*.28)+T*.117,v=y/(h*.41)+T*.047;
    const a=dx/sqrt(dx*dx+dy*dy+16);
    mist+=field[(((v*18)|0)&127)*128+(((u*18)|0)&127)]*.32
         +field[(((T*.74)|0)&127)*128+(((a*155)|0)&127)]*.83
   }
   grid[m]=d===0?0:gain*.123*strength*max(0,mist)*atten*clamp(1.23-d*5,.09,1);
   grid[m+1]=1-.009*block
  }
  for(let y=0;y<h;y++){
   const row=(y/step)|0,t=y/step-row;
   let a=2*row*W,b=a+2*W,lo=mix(grid[a],grid[b],t),shade=mix(grid[a+1],grid[b+1],t);
   for(let x0=0,o=y*w;x0<w;x0+=step){
    a+=2;b+=2;
    const hi=mix(grid[a],grid[b],t),shade2=mix(grid[a+1],grid[b+1],t);
    const dl=(hi-lo)/step,ds=(shade2-shade)/step;
    if(hi+lo<.35&&shade+shade2>1.999){o+=step}
    else for(let x=x0;x<min(x0+step,w);x++,o++,lo+=dl,shade+=ds){
     const v=c[o];
     c[o]=0xff000000|(min(255,((v>>16)&255)*shade+lo*cb)<<16)|(min(255,((v>>8)&255)*shade+lo*cg)<<8)|min(255,(v&255)*shade+lo*cr)
    }
    lo=hi;shade=shade2
   }
  }
 },
 finish(){
  const c=this.ctx,w=this.w,h=this.h;
  c.save();
  for(let a of ripples){
   let p=toScreen([a.x,a.y,.04]);
   if(p[2]<.2)continue;
   for(let k=0;k<3;k++){
    let t=a.t-k*.2;if(t<=0)continue;
    const r=t*1.55*h/p[2];
    c.strokeStyle='rgba(255,248,218,'+(.69*fade(1-t*.57)*a.s)+')';c.lineWidth=1.65;
    c.beginPath();c.ellipse(p[0]*w,p[1]*h,r,r*min(.92,cam.eye[2]/p[2]),0,0,TAU);c.stroke()
   }
  }
  for(let i=0;i<120;i++){
   let t=((i*.073+T*.43)%1),s=i%2===0?1:-1;
   let q=apply(boatM,[s*(.85+t*1.12+.066*sin(T*5+i*1.7)),-.26-3.65*t,.035]);
   let p=toScreen(add(q,boatOffset)),x=p[0]*w,y=p[1]*h;
   if(p[2]<=0||x<0||y<0||x>=w||y>=h||this.main.z[(x|0)+w*(y|0)]>1/p[2]+.006)continue;
   c.fillStyle='rgba(232,248,255,'+(.43*(1-t))+')';c.beginPath();c.ellipse(x,y,w*.004,1.23,s*.49,0,TAU);c.fill();
  }
  c.globalCompositeOperation='lighter';
  for(let i=0;i<glowing.length;i+=8){
    let p=toScreen([glowing[i],glowing[i+1],glowing[i+2]]);
    const x=p[0]*w,y=p[1]*h;if(x<0||y<0||x>=w||y>=h||p[2]<.1||this.main.z[(x|0)+w*(y|0)]>1/p[2]+.014)continue;
    let r=clamp(glowing[i+6]*.42*h/p[2],1,95),a=glowing[i+7],g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba(255,235,104,'+a+')');g.addColorStop(.124,'rgba(255,176,35,'+a*.62+')');g.addColorStop(.46,'rgba(255,119,16,'+a*.24+')');g.addColorStop(1,'rgba(255,110,10,0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  c.restore();
 }
};
