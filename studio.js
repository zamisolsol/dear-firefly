'use strict';
// Only the low-resolution masked colours and the chosen shape settings are persisted.
// No object URLs, original files, upload endpoints, or EXIF data are retained.
const photoLab={
 source:null,sequence:0,busy:false,queue:[],brush:'erase',drawID:0,
 basic:new Set(['토끼','고양이','수달','판다','우사기','곰','너구리','다람쥐','햄스터','코알라','여우','호랑이','강아지','펭귄','오리','병아리','개구리','사슴','돼지','생쥐','양','공룡']),
 prefix:'dear-firefly:photo:1:',
 transaction(mode,act){
  return new Promise((resolve,reject)=>{
   const tx=this.db.transaction('portraits',mode),result=act(tx.objectStore('portraits'));
   tx.oncomplete=()=>resolve(result.result);
   tx.onabort=()=>reject(tx.error||new Error('aborted'))
  })
 },
 async connect(){
  if(typeof indexedDB==='undefined')return;
  this.db=await new Promise((resolve,reject)=>{
   const open=indexedDB.open('dear-firefly-photo-album',1);
   let waiting=true;
   open.onupgradeneeded=()=>open.result.createObjectStore('portraits',{keyPath:'name'});
   open.onblocked=open.onerror=()=>{waiting=false;reject(new Error('storage'))};
   open.onsuccess=()=>{
    if(!waiting){open.result.close();return}
    open.result.onversionchange=()=>open.result.close();resolve(open.result)
   }
  })
 },
 // Some browser profiles disable IndexedDB but still allow local storage.
 local(pic){
  let small='';
  for(let i=0;i<pic.data.length;i+=12288)small+=String.fromCharCode(...pic.data.subarray(i,i+12288));
  localStorage.setItem(this.prefix+pic.name,JSON.stringify({...pic,data:btoa(small)}))
 },
 async hydrate(){
  const rows=[];
  try{await this.connect();if(this.db)rows.push(...await this.transaction('readonly',s=>s.getAll()))}catch{this.db=null}
  try{
   for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key?.startsWith(this.prefix))continue;
    try{
     const pic=JSON.parse(localStorage.getItem(key));
     if(key!==this.prefix+pic.name||pic.data.length>800000)continue;
     pic.data=Uint8ClampedArray.from(atob(pic.data),x=>x.charCodeAt(0));
     pic.local=true;rows.push(pic)
    }catch{}
   }
  }catch{}
  rows.sort((a,b)=>(a.date||0)-(b.date||0));
  for(const pic of rows){
   const {name,width:w,height:h,data}=pic;
   if(!name||name!==crew.clean(name)||this.basic.has(name)||!(data instanceof Uint8ClampedArray)||!Number.isInteger(w)||!Number.isInteger(h)||w<4||h<4||w>384||h>384||data.length!==4*w*h||!Number.isFinite(pic.depth))continue;
   // Older portraits have neither a style nor proportions. Rebuild them on
   // demand in automatic mode, without rewriting the stored photo.
   if(!['auto','figure','outline'].includes(pic.style))pic.style='auto';
   if(!['auto','round','long','point','none'].includes(pic.ears))pic.ears='auto';
   pic.headSize=Math.max(85,Math.min(115,Math.round(Number(pic.headSize)||100)));
   if(!crew.photos.has(name)){
    crew.photos.set(name,pic);
    crew.names=crew.names.filter(n=>n!==name);crew.names.unshift(name)
   }
  }
  if(crew.wasPhoto&&!crew.photos.has(crew.current))crew.current='토끼';
  crew.savedList();crew.displayName()
 },
 chip(btn,name,pic){
  const tiny=document.createElement('canvas'),label=document.createElement('span'),copy=document.createElement('canvas');
  tiny.width=tiny.height=64;copy.width=pic.width;copy.height=pic.height;
  const ct=copy.getContext('2d'),im=ct.createImageData(pic.width,pic.height);
  im.data.set(pic.data);ct.putImageData(im,0,0);
  const scale=62/Math.max(pic.width,pic.height),w=scale*pic.width,h=scale*pic.height;
  tiny.getContext('2d').drawImage(copy,32-w/2,32-h/2,w,h);copy.width=1;
  label.textContent=name;btn.classList.add('photoChip');btn.append(tiny,label)
 },
 async erase(name){
  if(this.busy)return false;
  this.busy=true;$('eraseYes').disabled=$('keep').disabled=true;
  try{
   const pic=crew.photos.get(name);
   if(pic.local)localStorage.removeItem(this.prefix+name);
   else await this.transaction('readwrite',s=>s.delete(name));
   return true
  }catch{
   crew.message('삭제하지 못했어요. 브라우저의 사이트 저장 권한을 확인해 주세요.');return false
  }finally{
   this.busy=false;$('eraseYes').disabled=$('keep').disabled=false
  }
 },
 async save(){
  if(this.busy||this.pending||!this.valid())return;
  const name=crew.clean($('palName').value);
  const pic={name,date:Date.now(),...this.draft,data:this.draft.data.slice()};
  // Discard colour behind fully erased pixels as well as the source.
  for(let k=3;k<pic.data.length;k+=4)if(!pic.data[k])pic.data[k-1]=pic.data[k-2]=pic.data[k-3]=0;
  this.busy=true;$('photoTools').inert=$('modelTools').inert=true;
  try{
   if(this.db)await this.transaction('readwrite',s=>s.add(pic));
   else{pic.local=true;this.local(pic)}
   crew.photos.set(name,pic);crew.names.unshift(name);
   crew.savedList();$('savedCrew').scrollLeft=0;
   this.leave(name);crew.message('이 브라우저에 저장했어요. 이제 함께 탈 수 있어요.')
  }catch(e){
   this.hint(e.name==='ConstraintError'?'이미 있는 이름이에요. 다른 이름으로 저장해 주세요.':'저장하지 못했어요. 브라우저의 저장 공간과 사이트 권한을 확인해 주세요.',true)
  }finally{this.busy=false;$('photoTools').inert=$('modelTools').inert=false}
 },
 hint(txt,warning=false){
  if(!this.source){crew.message(txt);return}
  $('cutInfo').textContent=txt;$('cutInfo').classList.toggle('warning',warning)
 },
 reserved(name){return this.basic.has(name)||crew.names.includes(name)},
 valid(){
  const name=crew.clean($('palName').value);
  let error=!name?'친구에게 이름을 지어 주세요.':this.reserved(name)?'이미 있는 이름이에요. 다른 이름을 지어 주세요.':this.pending?'3D로 만드는 중이에요…':!this.draft?'캐릭터가 너무 작아요. 복원하거나 배경 제거를 줄여 보세요.':'';
  $('keepPhoto').disabled=!!error;
  const thin=!error&&this.thin;
  const advice=this.lineMode==='line'?'윤곽만 남았다면 복원 도구로 몸을 칠해 주세요.':'윤곽만 남았다면 끊긴 선 연결을 강하게로 바꿔 보세요.';
  this.hint(error||(thin?advice:'사진은 전송하지 않아요. 만든 친구는 이 브라우저에만 저장돼요.'),thin||!!error&&!this.pending);
  return !error
 },
 async read(file){
  if(!file||this.busy)return;
  const seq=++this.sequence;
  if(!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)||!file.size||file.size>24*1024*1024){
   this.hint('24MB 이하의 PNG, JPG, WebP, AVIF 사진을 골라 주세요.',true);return
  }
  clearTimeout(crew.timer);
  this.hint('사진을 열고 있어요…');
  const img=new Image(),url=URL.createObjectURL(file);
  let info;
  try{
   img.src=url;await img.decode();
   if(seq!==this.sequence||tab!=='crew'||this.busy)return;
   const scale=Math.min(1,384/Math.max(img.naturalWidth,img.naturalHeight));
   const c=document.createElement('canvas'),w=c.width=Math.round(img.naturalWidth*scale),h=c.height=Math.round(img.naturalHeight*scale);
   if(w<6||h<6)throw Error('too small');
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w,h);
   info=ctx.getImageData(0,0,w,h);c.width=1
  }catch{
   if(seq===this.sequence)this.hint('이 사진을 읽지 못했어요. 다른 PNG나 JPG로 다시 해 보세요.',true);
   return
  }finally{URL.revokeObjectURL(url)}
  this.begin(info)
 },
 begin(info){
  clearTimeout(crew.timer);cancelAnimationFrame(crew.spin);crew.pointer=null;
  $('emptyFriend').querySelector('span').textContent='3D로 만드는 중이에요…';
  if(!this.source){
   this.origin=crew.clean($('who').value);
   const base=this.origin&&!crew.spec(this.origin)?this.origin:'새 친구';
   let name=base,n=2;while(this.reserved(name))name=base.slice(0,24)+' '+n++;
   $('palName').value=name
  }
  this.source=info;
  $('friendShelf').hidden=true;$('photoTools').hidden=$('modelTools').hidden=false;
  $('crewDialog').classList.add('editing');$('crewDialog').setAttribute('aria-labelledby','studioTitle');
  $('crewClose').setAttribute('aria-label','사진 편집 취소');
  const c=$('cutView');
  c.width=info.width;c.height=info.height;
  c.style.width=info.width>=info.height?'100%':'auto';
  c.style.height=info.height>info.width?'100%':'auto';
  $('crewDialog').scrollTop=0;
  this.reset();$('palName').onfocus=()=>$('palName').select()
 },
 leave(name){
  clearTimeout(this.maskTimer);clearTimeout(this.job);cancelAnimationFrame(crew.spin);
  $('emptyFriend').querySelector('span').textContent='사진을 올려 주세요';
  this.sequence++;this.source=this.draft=this.alpha=this.overrides=this.stroke=this.masked=null;
  this.queue=[];$('cutView').width=1;$('cutView').height=1;
  $('crewDialog').classList.remove('editing');$('crewDialog').setAttribute('aria-labelledby','crewTitle');
  $('crewClose').setAttribute('aria-label','캐릭터 선택 닫기');
  $('photoTools').hidden=$('modelTools').hidden=true;$('friendShelf').hidden=false;
  $('penRing').hidden=true;$('palName').value='';
  crew.select(name||this.origin);$('crewDialog').scrollTop=0;
  $(name?'rideWith':'uploadPhoto').focus({preventScroll:true})
 },
 reset(){
  this.queue=[];this.stroke=null;$('cutUndo').disabled=true;
  $('cutAmount').value=38;$('plushDepth').value=100;$('brushWidth').value=10;
  $('headSize').value=100;$('styleStatus').textContent='';$('bodyTuning').hidden=true;
  this.setStyle('auto',false);this.setEars('auto',false);
  this.setLines('auto',false);
  this.setBrush('erase');this.overrides=new Int8Array(this.source.width*this.source.height);
  crew.showPreview(null);this.previewAngle=null;this.remask()
 },
 setStyle(style,redraw=true){
  this.style=style;
  for(const value of ['auto','figure','outline']){
   $('style'+value[0].toUpperCase()+value.slice(1)).setAttribute('aria-pressed',String(value===style))
  }
  if(redraw)this.schedule()
 },
 setEars(ears,redraw=true){
  this.ears=ears;
  for(const value of ['auto','round','long','point','none']){
   $('ears'+value[0].toUpperCase()+value.slice(1)).setAttribute('aria-pressed',String(value===ears))
  }
  if(redraw)this.schedule()
 },
 setLines(mode,redraw=true){
  this.lineMode=mode;
  for(const [id,value] of [['lineNo','plain'],['lineAuto','auto'],['lineStrong','line']]){
   $(id).setAttribute('aria-pressed',String(value===mode))
  }
  if(redraw)this.remask()
 },
 remask(){
  clearTimeout(this.maskTimer);
  const amount=Number($('cutAmount').value);
  this.alpha=photoMask(this.source,amount?this.lineMode:'all',amount);
  $('cutValue').textContent=amount||'끔';
  // The saved alpha in a transparent PNG is authoritative.
  $('lineTools').hidden=!amount||this.alpha.every((a,i)=>this.source.data[i*4+3]===a)&&this.source.data.some((a,i)=>i%4===3&&a<64);
  this.redraw();this.schedule()
 },
 mask(i){
  return this.overrides[i]===1?this.source.data[i*4+3]:this.overrides[i]===-1?0:this.alpha[i]
 },
 redraw(){
  this.masked=null;
  const {width:w,height:h,data}=this.source;
  const ctx=$('cutView').getContext('2d'),out=ctx.createImageData(w,h);
  out.data.set(data);
  for(let i=0;i<this.alpha.length;i++)out.data[i*4+3]=Math.min(data[i*4+3],Math.round(22+.92*this.mask(i)));
  ctx.putImageData(out,0,0)
 },
 schedule(){
  this.pending=true;this.valid();clearTimeout(this.job);
  $('depthValue').textContent=$('plushDepth').value;
  $('headValue').textContent=$('headSize').value+'%';
  this.job=setTimeout(()=>this.build(),80)
 },
 build(){
  if(!this.source)return;
  const {width,height}=this.source,data=this.masked||this.source.data.slice();
  if(!this.masked){
   let left=width,top=height,right=-1,bottom=-1,area=0;
   for(let i=0;i<this.alpha.length;i++){
    data[i*4+3]=this.mask(i);
    if(data[i*4+3]<112)continue;
    const x=i%width,y=Math.floor(i/width);
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);area++
   }
   this.thin=!$('lineTools').hidden&&area<.16*(right-left+1)*(bottom-top+1);
   this.masked=data
  }
  const pic={data,width,height,depth:Number($('plushDepth').value),
    style:this.style,ears:this.ears,headSize:Number($('headSize').value)};
  let g=null;
  try{g=makePhoto(pic)}catch{}
  this.draft=g?pic:null;this.pending=false;
  $('bodyTuning').hidden=!(g?.figure||this.style==='figure');
  const active=g?.figure?'피규어':'원본 윤곽';
  $('styleStatus').textContent=!g?'':active+' 적용 중';
  if(!g)$('emptyFriend').querySelector('span').textContent='윤곽을 다시 맞춰 주세요';
  const angle=this.previewAngle==null && g?.figure ? .245 : crew.angle;
  if(g)this.previewAngle=angle;
  crew.showPreview(g,angle);this.valid()
 },
 setBrush(mode){
  this.brush=mode;
  $('cutErase').setAttribute('aria-pressed',String(mode==='erase'));
  $('cutRestore').setAttribute('aria-pressed',String(mode==='restore'))
 },
 strokePoint(e){
  const c=$('cutView'),rect=c.getBoundingClientRect(),ring=$('penRing'),p=$('cutPaper').getBoundingClientRect();
  const size=Math.max(c.width,c.height)*Number($('brushWidth').value)/100;
  const diameter=size*rect.width/c.width;
  ring.hidden=false;ring.style.width=ring.style.height=diameter+'px';ring.style.left=e.clientX-p.left-1+'px';ring.style.top=e.clientY-p.top-1+'px';
  const x=(e.clientX-rect.left)*c.width/rect.width,y=(e.clientY-rect.top)*c.height/rect.height;
  if(this.stroke?.id!==e.pointerId)return;
  const cx=this.stroke.x??x,cy=this.stroke.y??y,r=Math.max(1,size/2);
  const steps=Math.ceil(Math.hypot(x-cx,y-cy)/(.48*r))||1;
  for(let i=1;i<=steps;i++){
   const a=cx+(x-cx)*i/steps,b=cy+(y-cy)*i/steps;
   for(let yy=Math.max(0,Math.floor(b-r));yy<=Math.min(c.height-1,b+r);yy++)
    for(let xx=Math.max(0,Math.floor(a-r));xx<=Math.min(c.width-1,a+r);xx++)
     if((xx-a)**2+(yy-b)**2<=r*r)this.overrides[yy*c.width+xx]=this.brush==='erase'?-1:1
  }
  this.stroke.x=x;this.stroke.y=y;this.redraw()
 },
 init(){
  if(typeof window.document!=='undefined'){
   this.loading=this.hydrate().catch(()=>{}).finally(()=>{this.loading=null})
  }
  const pick=$('choosePicture'),wrap=$('crewWrap'),c=$('cutView');
  pick.onchange=()=>{const f=pick.files?.[0];pick.value='';this.read(f)};
  $('uploadPhoto').onclick=$('swapPhoto').onclick=()=>pick.click();
  wrap.ondragover=e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();wrap.classList.add('dragFile')}};
  wrap.ondragleave=e=>{if(!wrap.contains(e.relatedTarget))wrap.classList.remove('dragFile')};
  wrap.ondrop=e=>{e.preventDefault();wrap.classList.remove('dragFile');this.read(e.dataTransfer?.files[0])};
  $('crewDialog').addEventListener('paste',e=>{
   const f=e.clipboardData?.files[0];if(f){e.preventDefault();this.read(f)}
  });
  $('reshape').onclick=()=>{
   const pic=crew.photos.get(crew.clean($('who').value));
   if(!pic||this.busy)return;
   // The saved cutout is immutable. Work on a named copy so the
   // previous figure can still be selected or deleted separately.
   this.sequence++;
   this.begin({width:pic.width,height:pic.height,data:pic.data.slice()});
   let i=2,copy;
   do{copy=Array.from(pic.name).slice(0,24).join('').trimEnd()+' '+i++}while(this.reserved(copy));
   $('palName').value=copy;
   $('cutAmount').value=0;
   this.setStyle(pic.style||'auto',false);this.setEars(pic.ears||'auto',false);
   $('headSize').value=pic.headSize||100;$('plushDepth').value=pic.depth||100;
   this.remask()
  };
  $('palName').oninput=()=>this.valid();
  $('cutCancel').onclick=()=>this.leave();
  $('keepPhoto').onclick=()=>this.save();
  $('cutReset').onclick=()=>this.reset();
  for(const value of ['auto','figure','outline']){
   $('style'+value[0].toUpperCase()+value.slice(1)).onclick=()=>this.setStyle(value)
  }
  for(const value of ['auto','round','long','point','none']){
   $('ears'+value[0].toUpperCase()+value.slice(1)).onclick=()=>this.setEars(value)
  }
  $('headSize').oninput=()=>this.schedule();
  $('lineNo').onclick=()=>this.setLines('plain');
  $('lineAuto').onclick=()=>this.setLines('auto');
  $('lineStrong').onclick=()=>this.setLines('line');
  $('cutAmount').oninput=()=>{
   clearTimeout(this.maskTimer);clearTimeout(this.job);
   $('cutValue').textContent=Number($('cutAmount').value)||'끔';
   this.pending=true;this.valid();
   this.maskTimer=setTimeout(()=>this.remask(),55)
  };
  $('plushDepth').oninput=()=>this.schedule();
  $('cutErase').onclick=()=>this.setBrush('erase');
  $('cutRestore').onclick=()=>this.setBrush('restore');
  $('cutUndo').onclick=()=>{
   if(!this.queue.length)return;
   this.overrides=this.queue.pop();$('cutUndo').disabled=!this.queue.length;this.redraw();this.schedule()
  };
  c.onpointerdown=e=>{
   if(e.button!==0||this.stroke)return;
   e.preventDefault();c.setPointerCapture(e.pointerId);
   this.queue.push(this.overrides.slice());if(this.queue.length>15)this.queue.shift();
   $('cutUndo').disabled=false;this.stroke={id:e.pointerId};this.pending=true;
   clearTimeout(this.job);this.valid();this.strokePoint(e)
  };
  c.onpointermove=e=>{if(this.source)this.strokePoint(e)};
  c.onpointerleave=()=>{$('penRing').hidden=true};
  c.onlostpointercapture=e=>{
   if(this.stroke?.id!==e.pointerId)return;
   this.stroke=null;$('penRing').hidden=true;this.schedule()
  }
 }
};
