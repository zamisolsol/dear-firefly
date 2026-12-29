'use strict';
// Named models are rebuilt as needed. Photo records are kept separately
// in this browser. The journal and its local storage key remain unchanged.
const crew={
 key:'dear-firefly:crew:1',names:[],current:'토끼',draft:'',base:{},packed:{},actor:null,
 angle:0,preview:null,turnTime:-10,photos:new Map(),
 spec(name){
  const pic=this.photos.get(name);
  if(pic)return {kind:'photo',pic};
  const spec=describeFriend(name);
  // Keep previously saved spirits until their owner deletes them.
  return spec.kind==='spirit'&&!this.names.includes(name)?null:spec
 },
 clean(s){return typeof s==='string'?Array.from(s.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/\s+/g,' ')).slice(0,32).join(''):''},
 restore(){
  try{
   const raw=JSON.parse(localStorage.getItem(this.key)||'{}');
   if(Array.isArray(raw.saved))this.names=[...new Set(raw.saved.map(n=>this.clean(n)).filter(Boolean))];
   this.current=this.clean(raw.current)||'토끼';
   this.wasPhoto=!!raw.isPhoto
  }catch{}
 },
 store(){
  try{localStorage.setItem(this.key,JSON.stringify({saved:this.names.filter(n=>!this.photos.has(n)),current:this.current,isPhoto:this.photos.has(this.current)}));return true}
  catch{return false}
 },
 capture(key,v,idx){
  if(key!=='body'&&key!=='head')return;
  this.base[key]=models[key];this.packed[key]={v,idx};
 },
 geometry(spec,lite){
  if(spec.kind==='whitePlush')return makeWhitePlush(lite);
  if(spec.kind==='photo')return makePhoto(spec.pic,lite);
  if(spec.kind==='rabbit'){
   if(!this.rabbit){
    this.rabbit={};
    for(const key of ['head','body']){
     const part=this.packed[key],m=soft.makeMesh(part.v,part.idx,true);
     this.rabbit[key]={v:m.v,i:m.idx}
    }
   }
   return this.rabbit
  }
  return spec.kind==='usagi'?makeUsagi(lite):makeFriend(spec,lite)
 },
 mesh(g){
  const v=new Float32Array(g.v),idx=new Uint32Array(g.i),uv=new Float32Array(v.length/11*3);
  for(let k=0,j=0;k<v.length;k+=11,j+=3){
   uv[j]=v[k]*1.68+v[k+1]*.56;uv[j+1]=v[k+2]*1.57+v[k+1]*.36;
   uv[j+2]=v[k+10]>.01||v[k+7]+v[k+8]+v[k+9]<.72?-1:1
  }
  // Bypass the software terrain optimizer. Character normals rotate each frame.
  return gl?meshFrom(v,idx,false,uv):{v,idx,uv}
 },
 use(name){
  name=this.clean(name)||'토끼';
  let spec=this.spec(name);
  if(!spec){name='토끼';spec=describeFriend(name)}
  if(!this.base.head)this.base={head:models.head,body:models.body};
  let next=null;
  if(spec.kind!=='rabbit'){
   const g=this.geometry(spec,!gl);
   if(!g)return this.use('토끼');
   // Shells move as a whole. Two-part figures look around from their own neck.
   next={head:this.mesh(g.head),body:this.mesh(g.body),photo:spec.kind==='photo'&&!g.figure};
   if(g.figure&&Number.isFinite(g.pivot))next.pivot=g.pivot
  }
  if(this.actor){freeMesh(this.actor.head);freeMesh(this.actor.body)}
  this.actor=next;
  Object.assign(models,next||this.base);
  this.current=name;
  if(!gl)soft.previous=null;
  view.setAttribute?.('aria-label','등불배에 탄 친구는 '+name+'입니다. 화면을 누르거나 방향키로 배를 움직여 반딧불이를 모으세요.');
  return spec
 },
 // Turn toward the player first so the face is visible from the rear camera.
 greeting(){
  const t=T-this.turnTime;
  if(t<0||t>3.5||bloom.active)return 0;
  return Math.PI*(1-fireEase((t-1.48)/1.96))
 },

};

// A small Z-buffer uses the actor's real vertices and normals, including the
// packed rabbit. The game renderer may sleep while the player turns the model.
function paintFriend(canvas,g,angle=0){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const im=ctx.createImageData(w,h),rgba=im.data,depth=new Float32Array(w*h).fill(-1e4);
 const sn=sin(angle),cs=cos(angle),tip=.095;
 const parts=[g.body,g.head];
 let low=Infinity,high=-Infinity,span=0;
 for(const {v} of parts)for(let i=0;i<v.length;i+=11){
  low=min(low,v[i+2]);high=max(high,v[i+2]);span=max(span,Math.hypot(v[i]+.085,v[i+1]))
 }
 const scale=min(h*.898/(high-low),w*.473/span),z0=(high+low)*.5;
 for(const {v,i:indices} of parts){
  const point=new Float32Array(6*v.length/11);
  for(let k=0,j=0;k<v.length;k+=11,j+=6){
   const x=v[k]+.085,y=v[k+1],z=v[k+2]-z0,a=x*sn+y*cs;
   const nx=-cs*v[k+3]+sn*v[k+4],ny=sn*v[k+3]+cs*v[k+4],nz=v[k+5];
   const top=clamp(.42*ny+.77*nz-.46*nx,-1,1);
   const rim=(1-min(1,abs(ny+tip*nz)))**3;
   const light=(g.figure ? .826+.213*top+.086*rim:.815+.257*top+.137*rim)+v[k+10]*.65;
   const gleam=(g.figure?4:10)*max(0,ny*.93+nz*.28-nx*.23)**25;
   point[j]=w*.5+(-cs*x+sn*y)*scale;
   point[j+1]=h*.494+(-z+a*tip)*scale;
   point[j+2]=a+z*tip;
   point[j+3]=v[k+7]*light*260+gleam;
   point[j+4]=v[k+8]*light*254+gleam;
   point[j+5]=v[k+9]*light*250+gleam+rim*9+max(0,-top)*11
  }
  for(let k=0;k<indices.length;k+=3){
   const a=indices[k]*6,b=indices[k+1]*6,c=indices[k+2]*6;
   const ax=point[a],ay=point[a+1],bx=point[b],by=point[b+1],cx=point[c],cy=point[c+1];
   const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,d=dx*ey-ex*dy;
   if(abs(d)<.0001)continue;
   const x0=max(0,Math.ceil(min(ax,bx,cx))),x1=min(w-1,Math.floor(max(ax,bx,cx)));
   const y0=max(0,Math.ceil(min(ay,by,cy))),y1=min(h-1,Math.floor(max(ay,by,cy)));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const u=((x-ax)*ey-(y-ay)*ex)/d, t=((y-ay)*dx-(x-ax)*dy)/d,l=1-u-t;
    if(l<0||u<0||t<0)continue;
    const q=y*w+x,z=l*point[a+2]+u*point[b+2]+t*point[c+2];
    if(depth[q]>z)continue;
    depth[q]=z;
    for(let m=0;m<3;m++)rgba[q*4+m]=l*point[a+3+m]+u*point[b+3+m]+t*point[c+3+m];
    rgba[q*4+3]=255
   }
  }
 }
 ctx.putImageData(im,0,0)
}
Object.assign(crew,{
 message(txt){$('crewHelp').textContent=txt},
 displayName(){
  $('chooseCrew').title='현재 캐릭터 · '+this.current;
  $('crewBtn').title='캐릭터 변경 (K) · '+this.current;
 },
 open(){
  if(!loaded||tab||bloom.active)return;
  closeSky();keys.clear();pointer=null;
  tab='crew';this.angle=0;
  $('rideWith').querySelector('span').textContent=titleVisible?'함께 출발':'배에 태우기';
  this.select(this.current);
  $('crewDialog').showModal();
  $('crewDialog').scrollTop=0;
  $('friendView').focus({preventScroll:true})
 },
 close(){
  if(typeof photoLab!=='undefined'){
   if(photoLab.busy)return;
   if(photoLab.source){photoLab.leave();return}
   photoLab.sequence++;
  }
  clearTimeout(this.timer);cancelAnimationFrame(this.spin);
  this.pointer=null;this.preview=null;
  $('crewDialog').close();tab='';prev=performance.now()
 },
 syncButtons(){
  const name=this.clean($('who').value);
  const saved=this.names.includes(name);
  const known=!!name&&!!this.spec(name);
  $('saveCrew').disabled=!known||saved;$('rideWith').disabled=!known;
  $('saveCrew').classList.toggle('kept',saved);
  $('saveCrew').querySelector('span').textContent=saved?'저장됨':'저장';
  $('trash').hidden=!saved;
  $('reshape').hidden=!saved||!this.photos.has(name);
  $('clearWho').hidden=!name;
  for(const a of document.querySelectorAll('#crewExamples button,#savedCrew button')){
   a.setAttribute('aria-pressed',String((a.dataset.who||a.textContent)===name))
  }
 },
 select(name){
  $('who').value=name;
  this.change(true)
 },
 change(now=false){
  clearTimeout(this.timer);cancelAnimationFrame(this.spin);
  $('eraseAsk').hidden=true;$('savedCrew').hidden=false;
  const name=this.clean($('who').value);
  this.syncButtons();
  const draw=()=>{
   const spec=this.spec(name||this.current);
   this.draft=name;
   this.message(!name?'동물 이름을 적거나 사진을 올려 보세요.':!spec?'이 친구의 정면 사진을 올려서 만들어 보세요.':spec.kind==='photo'?'사진으로 만든 친구예요. 돌려서 살펴보세요.':spec.kind==='spirit'?'이전에 저장한 친구예요.':'단색 배경의 정면 사진이나 투명 PNG가 좋아요.');
   const geo=spec?this.geometry(spec,false):null;
   this.showPreview(geo,geo?.figure ? .235 : 0)
  };
  if(now)draw();else this.timer=setTimeout(draw,155)
 },
 showPreview(g,a=0){
  this.preview=g;this.angle=a;
  $('emptyFriend').hidden=!!g;$('friendView').hidden=$('turnBack').hidden=!g;
  if(g)paintFriend($('friendView'),g,a);
 },
 savedList(){
  const tray=$('savedCrew');
  tray.replaceChildren();tray.hidden=false;$('eraseAsk').hidden=true;
  if(!this.names.length){
   const msg=document.createElement('span');msg.textContent='저장하면 이 브라우저에서 다시 만날 수 있어요.';tray.append(msg)
  }
  for(const name of this.names){
   const btn=document.createElement('button');
   btn.dataset.who=name;btn.title=name;
   if(this.photos.has(name))photoLab.chip(btn,name,this.photos.get(name));
   else btn.textContent=name;
   btn.onclick=()=>this.select(name);
   tray.append(btn)
  }
  this.syncButtons()
 },
 save(){
  const s=this.clean($('who').value);
  if(!s||this.names.includes(s)||!this.spec(s))return;
  this.select(s);this.names.unshift(s);const ok=this.store();
  this.savedList();$('savedCrew').scrollLeft=0;
  this.message(ok?'저장했어요. 다음에도 이곳에서 만나요.':'브라우저 저장이 차단되어 이번에만 유지돼요.')
 },
 async remove(){
  const s=this.clean($('who').value);
  if(!this.names.includes(s))return;
  if(this.photos.has(s)){
   if(!await photoLab.erase(s))return;
   this.photos.delete(s)
  }
  this.names=this.names.filter(v=>v!==s);
  if(s===this.current){this.use('토끼');this.turnTime=-10;this.displayName();if(!titleVisible)paint()}
  const ok=this.store();
  this.select(this.current);this.savedList();
  this.message(ok?'저장한 친구에서 삭제했어요.':'브라우저 저장이 차단되어 이번에만 삭제돼요.')
 },
 ride(){
  const s=this.clean($('who').value);if(!s||!this.spec(s))return;
  this.use(s);this.close();this.displayName();
  const ok=this.store();
  if(titleVisible)depart();
  else{
   if(night.target){night.tilt=night.target=0;syncNight()}
   this.turnTime=cos(orbit)>.2?T:-10;paint()
  }
  if(!ok)notice('이번 여행에만 적용돼요.')
 },
 rotate(a){
  if(!this.preview)return;
  this.angle=a;
  cancelAnimationFrame(this.spin);
  this.spin=requestAnimationFrame(()=>{if(this.preview)paintFriend($('friendView'),this.preview,this.angle)})
 },
 init(){
  this.restore();
  $('crewClose').onclick=()=>this.close();
  $('crewDialog').addEventListener('cancel',e=>{e.preventDefault();this.close()});
  $('crewDialog').onclick=e=>{if(e.target===$('crewDialog'))this.close()};
  $('who').oninput=()=>this.change();
  $('who').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();this.change(true);$('who').blur()}};
  $('clearWho').onclick=()=>{this.select('');$('who').focus()};
  $('who').onfocus=()=>{if($('who').value===this.current)$('who').select()};
  $('saveCrew').onclick=()=>this.save();
  $('rideWith').onclick=()=>this.ride();
  $('trash').onclick=()=>{
   this.change(true);$('trash').hidden=$('reshape').hidden=true;$('savedCrew').hidden=true;$('eraseAsk').hidden=false;
   $('erasePrompt').textContent='‘'+this.draft+'’ 삭제할까요?';$('keep').focus()
  };
  $('keep').onclick=()=>{$('eraseAsk').hidden=true;$('savedCrew').hidden=false;this.syncButtons();$('trash').focus()};
  $('eraseYes').onclick=()=>this.remove();
  $('crewBtn').onclick=$('chooseCrew').onclick=()=>this.open();
  for(const b of document.querySelectorAll('#crewExamples button'))b.onclick=()=>this.select(b.textContent);
  const c=$('friendView');
  c.onpointerdown=e=>{
   if(e.button!==0)return;
   this.pointer={x:e.clientX,a:this.angle,id:e.pointerId};c.setPointerCapture(e.pointerId);
  };
  c.onpointermove=e=>{
   if(this.pointer?.id===e.pointerId)this.rotate(this.pointer.a+(e.clientX-this.pointer.x)*5/c.clientWidth)
  };
  c.onlostpointercapture=()=>this.pointer=null;
  c.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();this.rotate(this.angle+(e.key==='ArrowRight'?1:-1)*PI/8)}};
  $('turnBack').onclick=()=>this.rotate(this.angle+PI/2);
  $('savedCrew').onwheel=e=>{if(abs(e.deltaY)>abs(e.deltaX)&&e.currentTarget.scrollWidth>e.currentTarget.clientWidth){e.preventDefault();e.currentTarget.scrollLeft+=e.deltaY}};
  this.savedList();this.displayName();
  if(typeof photoLab!=='undefined')photoLab.init()
 }
});
