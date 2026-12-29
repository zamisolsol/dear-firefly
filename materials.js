'use strict';
// Tiled, 256x256 R8 height/colour fields. The same UVs are used by the
// browser depth rasterizer and the GL reflection, lighting and colour passes.
const Surface=Object.freeze({
 wood:0, fur:1, knit:2, paper:3, brass:4, ceramic:5, braid:6, granite:7,
 moss:8, bark:9, leaves:10, gravel:11, lily:12, ridge:13, caustic:14, current:15
});
const fabric={
 pixels:null,mips:[],atlas:null,
 contrast:[1.17,.32,1.23,.49,.55,.67,1.1,1.10,.96,1.18,1.09,.97,1.16,.42,.61,.72],
 async prepare(){
  const res=await fetch('materials.bin');
  if(!res.ok)throw Error('재질 파일을 불러오지 못했어요.');
  const src=new Uint8Array(await res.arrayBuffer());
  if(src.length!==16*65536)throw Error('재질 데이터 크기를 확인해 주세요.');
  if(!gl){
   this.pixels=src;this.mips=[src];
   for(let size=128;size>=1;size>>=1){
    const last=this.mips.at(-1),next=new Uint8Array(size*size*16);
    for(let y=0;y<16*size;y++){
     let i=y*size,j=i*4;
     for(let x=0;x<size;x++,j+=2)next[i+x]=(last[j]+last[j+1]+last[j+2*size]+last[j+2*size+1]+2)>>2;
    }
    this.mips.push(next)
   }
   return
  }
  // RGBA holds the pigment value, signed normal slopes in U and V, and
  // relief occlusion. Wrap neighbours on each tile before calculating slopes.
  const packed=new Uint8Array(src.length*4);
  for(let i=0,j=0;i<src.length;i++,j+=4){
   const x=i&255,row=i-x,start=i&~65535;
   const l=src[row+((x-1)&255)],r=src[row+((x+1)&255)];
   const lo=src[start+((i-256)&65535)],hi=src[start+((i+256)&65535)];
   packed[j]=src[i];
   packed[j+1]=clamp(128+(l-r)*1.9,0,255);
   packed[j+2]=clamp(128+(lo-hi)*1.9,0,255);
   packed[j+3]=clamp(255-(l+r+lo+hi-4*src[i])*.62,148,255);
  }
  this.atlas=gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  const target=gl.TEXTURE_2D_ARRAY;
  gl.bindTexture(target,this.atlas);
  gl.texImage3D(target,0,gl.RGBA8,256,256,16,0,gl.RGBA,gl.UNSIGNED_BYTE,packed);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.generateMipmap(target);
  gl.activeTexture(gl.TEXTURE0);
 }
};
// The compact mesh format stores the original Blender material swatch. Decode
// those exact swatches once. Eyes and facial details retain their own shading.
const finishes=new Map();
for(const [layer,values] of [
 [0,'46232c 613036 913d2a ae502e 78322a c56132 d5884a eea75c 95502f 82432e 512e35 a63e2a 843d29 b55d35 de8943'],
 [1,'fff1d8 fffaf0 ffebd0 ffab9c f89186 ffcdb4'],
 [2,'ed292a be1730 ff6938 e63829 a71829'],
 [3,'ff8a1d ffb62c ffdd51 fff192 fffaca ec8125 ffe095 fff29c ff923a ea3f22'],
 [4,'c27d36 ffd272 f49423 ffc16a 4d3d40'],
 [5,'27334e 394d67 405773 48677c 23716c 59a98e'],
 [6,'ffe4a0 984126 ffca66'],
 [7,'697588 877777 898786 626373 9d9791']
])for(let col of values.split(' '))finishes.set(parseInt(col,16),layer);
// Fold the UV wrap at the bow and stern for a continuous grain with no
// interpolation across the join. Body coordinates are always pre-animation.
function unwrapAsset(bytes,name){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const uv=new Float32Array(bytes.length/14*3);
 for(let i=0,j=0;i<bytes.length;i+=14,j+=3){
  const x=d.getInt16(i,true)/1900,y=d.getInt16(i+2,true)/1900,z=d.getInt16(i+4,true)/1900;
  const nx=abs(d.getInt8(i+6)),ny=abs(d.getInt8(i+7)),nz=abs(d.getInt8(i+8));
  const col=(bytes[i+10]<<16)|(bytes[i+11]<<8)|bytes[i+12];
  const material=finishes.get(col)??-1;
  let u=x,v=z;
  if(name==='boat'){
   if(material===0){
    if(col===0x95502f||col===0x82432e){
     u=y*.67+.33*Math.round(x/.184);v=x*1.62+z*.81
    }else if(col===0xd5884a){
     u=x*.68+y*.06;v=y*1.37+z*1.68
    }else{
     const r=y*.699,th=atan2(r,abs(x));
     u=th*.83;v=(z-.046*sin(th)**2)*2.31+(x*x+r*r)*.28;
    }
   }else if(material===3){
    u=atan2(x-1.06,abs(y+.4))*.41;v=(z-1.53)*1.48
   }else{
    let scale=material===6?6.5:1.92;
    u=(x+y*.69)*scale;v=(z+.62*y)*scale
   }
  }else if(name==='head'||name==='body'){
   if(material===1){u=x*1.68+y*.56;v=z*1.57+y*.36}
   else if(material===2){
    u=x<-.465?(x+.465)*2.76-1.33:atan2(x+.085,abs(y))*.84;
    v=z*2.95+y*.38
   }else{u=x*4;v=z*4}
  }else{
   // Face projection follows the flat caps, sloped beams and roof tiles.
   if(nz>=nx&&nz>=ny){u=x;v=y}
   else if(ny>=nx){u=x;v=z}
   else{u=y;v=z}
   if(material===0){
    if(name==='house'&&nz<52&&z>1&&col===0xa63e2a){let h=u;u=v;v=h}
    u*=.38;v*=.76
   }else{let k=material===3?1.5:material===4?1.34:material===7?.43:.60;u*=k;v*=k}
  }
  uv[j]=u;uv[j+1]=v;uv[j+2]=material
 }
 return uv
}
