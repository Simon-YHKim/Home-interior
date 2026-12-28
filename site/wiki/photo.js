/* 사진은 브라우저 안에서만 읽고 줄이고 보관한다. */
(()=>{
'use strict';
const tags=['현장','손메모','자재 견본','가구·가전','기타'];
const types=['image/webp','image/jpeg','image/png'];
const maxFile=300000000;
function fit(w,h,limit){
 const scale=Math.min(1,limit/Math.max(w,h));
 return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))]
}
function validMeta(r){
 const key=s=>typeof s==='string'&&s.trim().length>0;
 return !!r&&typeof r==='object'&&!Array.isArray(r)&&key(r.id)&&key(r.group)&&
  typeof r.name==='string'&&tags.includes(r.tag)&&typeof r.memo==='string'&&r.memo.length<=200&&
  [r.w,r.h].every(n=>Number.isInteger(n)&&n>0&&n<=1280)&&
  typeof r.at==='string'&&Number.isFinite(Date.parse(r.at))&&new Date(r.at).toISOString()===r.at
}
function validRow(r){
 return validMeta(r)&&[r.blob,r.thumb].every(b=>b instanceof Blob&&types.includes(b.type)&&b.size>0&&b.size<=maxFile)
}
function imageType(bytes){
 const at=(i,s)=>[...s].every((c,j)=>bytes[i+j]===c.charCodeAt(0));
 if(at(0,'RIFF')&&at(8,'WEBP'))return 'image/webp';
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if([137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'image/png';
 return ''
}
function validBackup(data){
 return !!data&&data.v===1&&Array.isArray(data.photos)&&data.photos.every(r=>
  validMeta(r)&&typeof r.blob==='string'&&typeof r.thumb==='string')
}
if(typeof module!=='undefined'&&module.exports)module.exports={fit,validMeta,validRow,imageType,validBackup,maxFile};
if(typeof document==='undefined')return;
const {el,keep,save}=window.IW;
const selector='.photos[data-photo]',mounted=new WeakMap();
const style=el(document.head,'style');
style.textContent=`
.photos,.ip-dialog{min-width:0;max-width:100%;color:var(--ink);word-break:keep-all;overflow-wrap:break-word;white-space:normal}
.photos{margin:24px 0;padding:16px 0;border-top:1px solid var(--line)}
.photos:focus-visible,.photos.ip-over,.ip-dialog :focus-visible,.photos :focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.photos p,.ip-dialog p{margin:8px 0}
.ip-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0}
.ip-actions button,.ip-dialog select,.ip-dialog textarea,.ip-undo button{box-sizing:border-box;max-width:100%;min-width:44px;min-height:44px;padding:8px 16px;border:1px solid var(--line);border-radius:var(--r);background:var(--paper);color:var(--ink);font:inherit;white-space:normal;word-break:keep-all;overflow-wrap:break-word}
.ip-actions button:disabled{cursor:default}
.ip-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(144px,100%),1fr));gap:16px;margin-top:16px}
.ip-grid:empty,.ip-msg:empty,.ip-warning:empty,.ip-undo:empty{display:none}
.ip-grid figure{min-width:0;margin:0;break-inside:avoid}
.ip-grid .ip-thumb{display:block;width:100%;min-width:44px;min-height:44px;padding:0;border:0;border-radius:0;background:var(--band);cursor:zoom-in}
.ip-thumb img{display:block;width:100%;height:auto;aspect-ratio:1;object-fit:contain}
.ip-grid figcaption{margin-top:8px;white-space:pre-wrap;word-break:keep-all;overflow-wrap:break-word}
.ip-grid figcaption b{display:block}
.ip-msg,.ip-warning{white-space:pre-line}
.ip-warning{font-weight:650}
.ip-dialog{box-sizing:border-box;width:min(720px,calc(100% - 32px));max-height:calc(100% - 32px);margin:auto;padding:16px;border:1px solid var(--line);background:var(--paper);overflow:auto}
.ip-dialog::backdrop{background:var(--ink);opacity:.48}
.ip-dialog h2{margin:0 0 8px;font-size:1.25rem}
.ip-dialog label{display:block;margin:16px 0 8px}
.ip-dialog select,.ip-dialog textarea{display:block;width:100%;margin-top:8px;padding:8px}
.ip-dialog textarea{resize:vertical;min-height:96px}
.ip-large img{display:block;width:100%;height:auto;max-height:50vh;object-fit:contain}
.ip-undo>div{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0}
@media print{
 .photos{margin:8px 0;padding:8px 0;break-inside:auto}
 .photos .ip-ui,.ip-dialog{display:none!important}
 .photos .ip-grid{display:block;margin:8px 0}
 .photos .ip-grid figure{display:inline-block;vertical-align:top;box-sizing:border-box;width:32%;padding:0 8px 8px 0;break-inside:avoid}
 .photos .ip-grid .ip-thumb{display:block!important;background:var(--paper)}
 .photos .ip-thumb img{height:36mm;max-width:100%;object-fit:contain}
 .photos figcaption{font-size:10pt}
}`;
function button(parent,text,action){
 const b=el(parent,'button',text);b.type='button';b.onclick=action;return b
}
function message(parent,cl='ip-msg'){
 const p=el(parent,'p','',cl);p.setAttribute('role','status');return p
}
function fileButton(parent,text,accept,action,camera=false){
 const input=el(parent,'input');input.type='file';input.accept=accept;input.hidden=true;
 if(camera)input.setAttribute('capture','environment');
 else if(accept==='image/*')input.multiple=true;
 input.onchange=()=>{const files=Array.from(input.files);input.value='';if(files.length)action(files)};
 return button(parent,text,()=>input.click())
}
function picture(parent,blob,alt){
 const img=el(parent,'img'),url=URL.createObjectURL(blob);
 img.alt=alt;
 img.onload=img.onerror=()=>{URL.revokeObjectURL(url);img.onload=img.onerror=null};
 img.src=url;return img
}
function dialog(title){
 const d=el(document.body,'dialog',null,'ip-dialog');
 d.setAttribute('aria-label',title);el(d,'h2',title);
 d.addEventListener('close',()=>d.remove(),{once:true});return d
}
class Notice extends Error{}
async function run(out,fn){
 if(out.getAttribute('aria-busy')==='true')return;
 out.setAttribute('aria-busy','true');out.textContent='처리하고 있습니다.';
 try{await ready;out.textContent=await fn()||''}
 catch(e){out.textContent=e instanceof Notice?e.message:'처리하지 못했습니다. 저장 공간과 브라우저 설정을 확인해 주세요.'}
 finally{out.removeAttribute('aria-busy')}
}

/* 모든 묶음의 사진을 함께 백업한다. 저장소가 막히면 현재 쪽의 메모리에만 둔다. */
let db,ready,temporary=false,damaged=0,persistAsked=false;
let rows=new Map();
function refresh(group){
 for(const root of document.querySelectorAll(selector)){
  const view=mounted.get(root);
  if(!view)continue;
  view.warn();if(group==null||view.group===group)view.draw()
 }
}
function offline(){
 db?.close();db=null;temporary=true;refresh()
}
function openDB(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('iw-photos',1);let blocked=false;
  request.onupgradeneeded=()=>{
   const store=request.result.createObjectStore('photo',{keyPath:'id'});
   store.createIndex('group','group',{unique:false})
  };
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>{blocked=true;reject(new Error())};
  request.onsuccess=()=>{if(blocked)request.result.close();else resolve(request.result)}
 })
}
function transaction(mode,work){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('photo',mode);
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error());
  try{work(tx.objectStore('photo'))}catch(e){tx.abort();reject(e)}
 })
}
async function readAll(){
 let request;
 await transaction('readonly',store=>{request=store.getAll()});
 const next=new Map();let bad=0;
 for(const r of request.result){if(validRow(r))next.set(r.id,r);else bad++}
 rows=next;damaged=bad
}
async function start(){
 try{
  db=await openDB();db.onversionchange=offline;db.onclose=offline;
  await readAll()
 }catch{offline()}
}
function askPersist(){
 if(persistAsked||!navigator.storage?.persist)return;
 persistAsked=true;
 if(keep.get('iw-photos:persist')==='1')return;
 keep.set('iw-photos:persist','1');
 try{navigator.storage.persist().catch(()=>{})}catch{}
}
/* 같은 쪽의 저장 순서를 지킨다. 다른 창의 같은 id도 add에서 걸러진다. */
let queue=Promise.resolve();
function serial(work){
 const next=queue.then(work);queue=next.catch(()=>{});return next
}
function insert(list){
 return serial(async()=>{
  const batch=new Map();
  for(const r of list)if(!batch.has(r.id))batch.set(r.id,r);
  if(db&&batch.size){
   askPersist();
   const duplicates=new Set();
   try{
    await transaction('readwrite',store=>{
     for(const r of batch.values()){
      const req=store.add(r);
      req.onerror=e=>{
       if(req.error.name==='ConstraintError'){e.preventDefault();e.stopPropagation();duplicates.add(r.id)}
      }
     }
    });
    for(const id of duplicates)batch.delete(id)
   }catch{offline()}
  }
  if(!db)for(const id of batch.keys())if(rows.has(id))batch.delete(id);
  for(const r of batch.values())rows.set(r.id,r);
  refresh();return batch.size
 })
}
function change(old,next){
 return serial(async()=>{
  const same=r=>validRow(r)&&r.group===old.group&&r.at===old.at&&r.tag===old.tag&&r.memo===old.memo;
  let matched=false;
  if(db){
   try{
    await transaction('readwrite',store=>{
     const req=store.get(old.id);
     req.onsuccess=()=>{
      if(!same(req.result))return;
      matched=true;
      if(next)store.put({...req.result,tag:next.tag,memo:next.memo});else store.delete(old.id)
     }
    })
   }catch{offline()}
  }
  if(!db)matched=same(rows.get(old.id));
  if(!matched){
   if(db)await readAll();refresh();
   throw new Notice('사진이 바뀌었거나 기록을 읽지 못했습니다. 창을 닫고 다시 확인해 주세요.')
  }
  if(next)rows.set(old.id,next);else rows.delete(old.id);
  refresh(old.group)
 })
}
async function estimate(out){
 try{
  const {quota,usage}=await navigator.storage.estimate();
  if(!Number.isFinite(quota)||!Number.isFinite(usage))throw new Error();
  const mb=Math.floor(Math.max(0,quota-usage)/1000000);
  out.textContent='브라우저에 남은 자리는 약 '+mb.toLocaleString('ko-KR')+'MB입니다.'
 }catch{out.textContent='이 브라우저에서는 남은 자리를 확인할 수 없습니다.'}
}

/* 원본의 방향을 반영해 다시 그린다. 원본 파일과 촬영 정보는 저장하지 않는다. */
function scaled(source,limit){
 const canvas=document.createElement('canvas');
 [canvas.width,canvas.height]=fit(source.width,source.height,limit);
 const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0,canvas.width,canvas.height);
 return canvas
}
async function compress(canvas){
 const encode=type=>new Promise(resolve=>canvas.toBlob(resolve,type,.8));
 let blob;
 try{blob=await encode('image/webp')}catch{}
 if(blob?.type!=='image/webp')blob=await encode('image/jpeg');
 if(!blob||!types.includes(blob.type)||!blob.size)throw new Error();
 return blob
}
function newId(){
 return Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('')
}
async function prepare(file,group){
 const name=file.name||'붙여넣은 사진';
 const heic=/\.(heic|heif)$/i.test(name)||/image\/hei[cf]/i.test(file.type);
 if(!file.type.startsWith('image/')&&!heic&&!(file.type===''&&/\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(name)))throw new Notice(name+' 파일은 사진이 아닙니다.');
 let bitmap;
 try{
  bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  const full=scaled(bitmap,1280),small=scaled(full,240);
  const blob=await compress(full),thumb=await compress(small);
  return {id:newId(),group,blob,thumb,w:full.width,h:full.height,tag:'현장',memo:'',at:new Date().toISOString(),name}
 }catch{
  throw new Notice(name+(heic?' 사진을 읽지 못했습니다. JPEG로 바꿔 다시 넣어 주세요.':' 사진을 읽지 못했습니다.'))
 }finally{bitmap?.close()}
}
async function addFiles(files,group){
 if(files.length>20)throw new Notice('한 번에 사진을 20장까지 넣을 수 있습니다. 나누어 넣어 주세요.');
 const list=[],errors=[];
 for(const file of files){
  try{list.push(await prepare(file,group))}
  catch(e){errors.push(e instanceof Notice?e.message:(file.name||'사진')+' 파일을 읽지 못했습니다.')}
 }
 if(list.length){
  const n=await insert(list);
  errors.unshift('사진 '+n+'장을 '+(temporary?'이 쪽에만 넣었습니다.':'저장했습니다.'))
 }
 return errors.join('\n')
}

/* 백업은 v와 photos를 담은 JSON이다. 두 그림 모두 종류가 적힌 base64로 바꾼다. */
function dataURL(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);
  reader.onerror=reader.onabort=()=>reject(new Error());reader.readAsDataURL(blob)
 })
}
async function backup(){
 const list=await serial(async()=>{
  if(db)await readAll();
  refresh();return [...rows.values()]
 });
 if(!list.length)throw new Notice('내보낼 사진이 없습니다.');
 const photos=[];let size=0;
 for(const r of list){
  size+=4*Math.ceil(r.blob.size/3)+4*Math.ceil(r.thumb.size/3);
  if(size>maxFile)throw new Notice('백업이 300MB를 넘습니다. 한 파일로 내보낼 수 없습니다.');
  const {id,group,w,h,tag,memo,at,name}=r;
  photos.push({id,group,w,h,tag,memo,at,name,blob:await dataURL(r.blob),thumb:await dataURL(r.thumb)})
 }
 const text=JSON.stringify({v:1,photos});
 if(new Blob([text]).size+3>maxFile)throw new Notice('백업이 300MB를 넘습니다. 한 파일로 내보낼 수 없습니다.');
 save('iw-photos-'+new Date().toISOString().slice(0,10)+'.json',text,'application/json;charset=utf-8');
 return '사진 '+photos.length+'장의 백업 파일을 만들었습니다.'+(damaged?' 읽지 못한 기록 '+damaged+'건은 제외했습니다.':'')
}
async function decode(data,w,h){
 const comma=data.indexOf(',');
 if(comma<0||comma>32)throw new Error();
 const type=types.find(t=>data.slice(0,comma)==='data:'+t+';base64');
 if(!type)throw new Error();
 const code=data.slice(comma+1);
 if(!code||code.length%4||/[^A-Za-z0-9+/=]/.test(code))throw new Error();
 const raw=atob(code);
 if(btoa(raw)!==code)throw new Error();
 const bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 if(imageType(bytes)!==type)throw new Error();
 const blob=new Blob([bytes],{type});
 const bitmap=await createImageBitmap(blob,{imageOrientation:'from-image'});
 try{if(bitmap.width!==w||bitmap.height!==h)throw new Error()}
 finally{bitmap.close()}
 return blob
}
async function restore(file){
 if(file.size>maxFile)throw new Notice('300MB 이하의 백업 파일을 골라 주세요.');
 let data;
 try{data=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch{}
 if(!validBackup(data))throw new Notice('사진 백업의 형식이 맞지 않습니다. 기존 사진은 그대로 두었습니다.');
 const list=[];
 for(const r of data.photos){
  try{
   const {id,group,w,h,tag,memo,at,name}=r;
   const blob=await decode(r.blob,w,h),thumb=await decode(r.thumb,...fit(w,h,240));
   list.push({id,group,w,h,tag,memo,at,name,blob,thumb})
  }catch{throw new Notice((r.name||'사진')+' 파일의 종류나 크기가 맞지 않습니다. 기존 사진은 그대로 두었습니다.')}
 }
 const n=await insert(list);
 return '사진 '+n+'장을 불러왔습니다. 같은 사진 '+(list.length-n)+'장은 건너뛰었습니다.'+(temporary?' 이 쪽을 닫으면 새로 불러온 사진이 사라집니다.':'')
}
function backupDialog(){
 const d=dialog('모든 사진 백업과 복원');
 el(d,'p','브라우저 자료를 지우면 사진도 사라집니다. 필요한 사진은 파일로 보관합니다.');
 el(d,'p','모든 묶음의 사진과 꼬리표, 메모를 JSON 파일 하나에 담습니다. 불러올 때 같은 사진은 건너뜁니다.');
 el(d,'p','불러올 수 있는 파일은 300MB 이하입니다.');
 const space=el(d,'p'),bar=el(d,'div',null,'ip-actions'),out=message(d);
 estimate(space);
 button(bar,'모두 내보내기',()=>run(out,backup));
 fileButton(bar,'백업 불러오기','.json,application/json',files=>run(out,async()=>{
  const result=await restore(files[0]);estimate(space);return result
 }));
 button(bar,'닫기',()=>d.close());d.showModal()
}

function groupRows(group){
 return [...rows.values()].filter(r=>r.group===group).sort((a,b)=>b.at.localeCompare(a.at))
}
function offerUndo(parent,r,out){
 const line=el(parent,'div'),until=Date.now()+10000;
 el(line,'span','사진을 지웠습니다. 10초 안에 되돌릴 수 있습니다.');
 const back=button(line,'되돌리기',async()=>{
  if(Date.now()>=until)return;
  back.disabled=true;clearTimeout(timer);
  try{
   const n=await insert([r]);
   out.textContent=n?'사진을 되돌렸습니다.':'이미 같은 사진이 있습니다.'
  }catch{out.textContent='사진을 되돌리지 못했습니다.'}
  line.remove()
 });
 const timer=setTimeout(()=>line.remove(),10000);back.focus()
}
function viewer(view,first){
 const {group,title,undo,out}=view;
 const d=dialog(title),nav=el(d,'div',null,'ip-actions');
 const prev=button(nav,'이전',()=>move(-1)),next=button(nav,'다음',()=>move(1));
 const position=message(d),large=el(d,'div',null,'ip-large');
 const tag=el(el(d,'label','꼬리표'),'select');
 for(const t of tags)tag.add(new Option(t,t));
 const memo=el(el(d,'label','메모 200자까지'),'textarea');memo.maxLength=200;memo.rows=3;
 const bar=el(d,'div',null,'ip-actions'),status=message(d);
 const done=button(bar,'저장하고 닫기',()=>move(0));
 const cancel=button(bar,'취소',()=>d.close());
 const remove=button(bar,'지우기',()=>move(null));
 let current=first,busy=false;
 function show(r){
  current=r;const list=groupRows(group),index=list.findIndex(x=>x.id===r.id);
  position.textContent=(index+1)+' / '+list.length+' · '+r.name;
  prev.disabled=index<=0;next.disabled=index<0||index===list.length-1;
  large.replaceChildren();picture(large,r.blob,r.name||r.tag);
  tag.value=r.tag;memo.value=r.memo;status.textContent='';d.scrollTop=0
 }
 async function move(step){
  if(busy)return;
  const list=groupRows(group),index=list.findIndex(r=>r.id===current.id);
  const dest=step?list[index+step]:null;
  if(step&&!dest)return;
  busy=true;
  for(const b of [done,cancel,remove,tag,memo])b.disabled=true;
  try{
   if(step===null){
    await change(current,null);d.close();offerUndo(undo,current,out);return
   }
   if(tag.value!==current.tag||memo.value!==current.memo){
    const updated={...current,tag:tag.value,memo:memo.value};
    await change(current,updated);current=updated;
    out.textContent=temporary?'바꾼 내용은 이 쪽에만 남습니다.':'꼬리표와 메모를 저장했습니다.'
   }
   if(dest)show(dest);else d.close()
  }catch(e){status.textContent=e instanceof Notice?e.message:'바꾼 내용을 저장하지 못했습니다.'}
  finally{busy=false;for(const b of [done,cancel,remove,tag,memo])b.disabled=false}
 }
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 d.addEventListener('keydown',e=>{
  if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target.matches('textarea,select,input'))return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1)}
 });
 show(first);d.showModal()
}
function mount(root){
 if(!root?.matches?.(selector))return;
 const group=root.dataset.photo.trim(),title=root.dataset.title?.trim()||'사진';
 if(!group)return;
 const old=mounted.get(root);
 if(old&&old.group===group&&old.title===title&&root.contains(old.grid))return;
 root.replaceChildren();root.tabIndex=0;root.setAttribute('role','group');root.setAttribute('aria-label',title);
 el(root,'strong',title);
 const ui=el(root,'div',null,'ip-ui'),bar=el(ui,'div',null,'ip-actions');
 const add=files=>run(out,()=>addFiles(files,group));
 fileButton(bar,'사진 고르기','image/*',add);
 fileButton(bar,'바로 찍기','image/*',add,true);
 button(bar,'모든 사진 백업과 복원',backupDialog);
 el(ui,'p','사진을 끌어 놓거나 이 칸에 초점을 두고 붙여넣습니다. 한 번에 20장까지 넣습니다.');
 el(ui,'p','사진을 줄여 다시 그리므로 촬영 위치 같은 사진 정보는 지워집니다.');
 const warning=message(ui,'ip-warning'),out=message(ui),undo=el(ui,'div',null,'ip-undo');
 const grid=el(root,'div',null,'ip-grid');
 const view={group,title,grid,undo,out,warn,draw};mounted.set(root,view);
 function warn(){
  const lines=[];
  if(temporary)lines.push('사진 저장소를 쓸 수 없습니다. 새 사진과 변경은 이 쪽에서만 보이며 저장되지 않습니다. 닫기 전에 백업해 주세요.');
  if(damaged)lines.push('읽지 못한 사진 기록 '+damaged+'건은 지우지 않고 그대로 두었습니다.');
  warning.textContent=lines.join('\n')
 }
 function draw(){
  const fragment=document.createDocumentFragment();
  for(const r of groupRows(group)){
   const figure=el(fragment,'figure'),b=button(figure,'',()=>viewer(view,r));
   b.className='ip-thumb';b.setAttribute('aria-label',r.tag+' 사진 크게 보기 '+r.name);
   picture(b,r.thumb,r.name||r.tag);
   const caption=el(figure,'figcaption');el(caption,'b',r.tag);
   if(r.memo)caption.append(document.createTextNode(r.memo))
  }
  grid.replaceChildren(fragment)
 }
 root.ondragover=e=>{
  if(!Array.from(e.dataTransfer.types).includes('Files'))return;
  e.preventDefault();e.dataTransfer.dropEffect='copy';root.classList.add('ip-over')
 };
 root.ondragleave=e=>{if(!root.contains(e.relatedTarget))root.classList.remove('ip-over')};
 root.ondrop=e=>{
  e.preventDefault();root.classList.remove('ip-over');
  const files=Array.from(e.dataTransfer.files);if(files.length)add(files)
 };
 root.onpaste=e=>{
  if(!root.contains(document.activeElement)||e.target.matches('textarea,input')||e.target.isContentEditable)return;
  const files=Array.from(e.clipboardData?.files||[]);
  if(files.length){e.preventDefault();add(files)}
 };
 ready??=start();ready.then(()=>{warn();draw()})
}
window.IW.photo={mount};
const init=()=>document.querySelectorAll(selector).forEach(mount);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init()
})();
