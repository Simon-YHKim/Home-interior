(()=>{
'use strict';
const {keep,el,store}=IW, id=s=>document.getElementById(s);
const phases=[...id('phases').children];
const boxes=[...id('phases').querySelectorAll('input[type=checkbox]')];
const key=b=>'iw-done:'+b.value;
const link=b=>b.closest('tr').querySelector('a');
const undo=id('undo'), next=id('next-item'), history=[], unsaved=new Set();

function warning(){
 id('saved').textContent=unsaved.size?'이 브라우저에 저장하지 못한 기록이 있습니다. 창을 닫기 전에 점검표와 기록을 저장하세요.':'';
}
function write(k,v){
 if(keep.set(k,v))unsaved.delete(k);
 else unsaved.add(k);
 warning();
}
function update(){
 const n=boxes.filter(b=>b.checked).length, first=boxes.find(b=>!b.checked);
 id('progress').textContent=`${boxes.length}개 가운데 ${n}개를 끝냈습니다. `+
  (first?`다음은 ‘${link(first).textContent}’입니다.`:'모든 항목을 끝냈습니다.');
 id('done-bar').value=n;
 next.hidden=!first;
 if(first){
  next.setAttribute('href',link(first).getAttribute('href'));
  next.setAttribute('aria-label','다음 항목으로, '+link(first).textContent);
 }
 undo.disabled=!history.length;
 undo.title=history.length?link(history.at(-1).box).textContent+' 변경 되돌리기':'';
 for(const phase of phases){
  const all=phase.querySelectorAll('input').length, done=phase.querySelectorAll('input:checked').length;
  phase.querySelector('summary small').textContent=`${all}개 중 ${done}개 끝냄`;
 }
}
function restore(){
 for(const box of boxes){
  if(!unsaved.has(key(box)))box.checked=keep.get(key(box))==='1';
 }
 update();
}
for(const box of boxes){
 box.disabled=false;
 box.addEventListener('change',()=>{
  history.push({box,checked:!box.checked});
  write(key(box),box.checked?'1':'');
  update();
 });
}
undo.onclick=()=>{
 const last=history.pop();
 if(!last)return;
 last.box.checked=last.checked;
 write(key(last.box),last.checked?'1':'');
 update();
};
restore();
id('order-progress').hidden=false;

// 주소에 단계가 있으면 저장한 진도보다 그 위치를 먼저 연다.
const addressed=()=>phases.find(p=>'#'+p.id===location.hash);
const initial=addressed()||phases.find(p=>p.querySelector('input:not(:checked)'));
phases.forEach(p=>p.open=p===initial);
function reveal(){
 const p=addressed();
 if(p){p.open=true;p.scrollIntoView({block:'start'})}
}
addEventListener('hashchange',reveal);
const toc=[...document.querySelectorAll('#order .order-toc a[href^="#phase-"]')];
toc.forEach((a,i)=>a.addEventListener('click',()=>{phases[i].open=true}));

// 화면에서 읽는 단계에 맞춰 집 그림과 목차를 함께 바꾼다.
const house=id('order-house'), svg=house.querySelector('svg');
const stages=[1,2,3,3,1,4,5,6];
let current=-1, frame=0;
house.hidden=false;
function draw(){
 frame=0;
 if(!house.offsetWidth)return;
 const line=Math.max(90,innerHeight*.32);
 const rects=phases.map(p=>p.getBoundingClientRect());
 let i=rects.findIndex(r=>r.bottom>line);
 if(i<0)i=phases.length-1;
 if(!phases[i].open){
  const visible=rects.findIndex((r,j)=>phases[j].open&&r.top<innerHeight&&r.bottom>84);
  if(visible>=0)i=visible;
 }
 if(i===current)return;
 current=i;
 house.dataset.s=stages[i];
 if(svg)svg.setAttribute('data-s',stages[i]);
 house.querySelector('figcaption').textContent=toc[i].textContent;
 toc.forEach((a,j)=>{
  if(j===i)a.setAttribute('aria-current','location');
  else a.removeAttribute('aria-current');
 });
}
function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
addEventListener('scroll',schedule,{passive:true});
addEventListener('resize',schedule);
document.addEventListener('iw-way',schedule);
phases.forEach(p=>p.addEventListener('toggle',schedule));
schedule();

// 기존 메모에서 연결하는 점검 기록도 항목 이름으로 표시한다.
const note=id('note'), ticks=id('ticks');
id('log').hidden=false;
document.querySelector('#order .order-toc a[href="#log"]').hidden=false;
note.value=keep.get('iw-note')||'';
note.oninput=()=>write('iw-note',note.value);
function checkedTasks(){
 const groups=new Map();
 try{
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);
   if(!k?.startsWith('iw-todo:'))continue;
   const value=localStorage.getItem(k);
   if(!value)continue;
   const code=k.slice(8), row=store.synthesis.find(r=>code.startsWith(r[1]+'-'));
   const title=row?[IW.pageName(row[4]),row[2]].filter(Boolean).join(' · '):'그 밖의 항목';
   const group=row?.[1]||'';
   if(!groups.has(group))groups.set(group,{title,row,list:[]});
   groups.get(group).list.push(value==='1'?'확인한 항목':value);
  }
 }catch{}
 return [...groups.values()];
}
function showTasks(){
 const groups=checkedTasks(), n=groups.reduce((sum,g)=>sum+g.list.length,0);
 id('tick-count').textContent=n?`의견에서 확인한 일 ${n}개`:'의견에서 확인한 일이 아직 없습니다.';
 ticks.replaceChildren();
 for(const {title,row,list} of groups){
  const p=el(ticks,'p');
  if(row)el(p,'a',title).href=IW.page(row[1],row[4]);
  else el(p,'b',title);
  const ul=el(ticks,'ul');
  list.forEach(text=>el(ul,'li',text));
 }
 return n;
}
let notesLoaded=false;
function refreshTasks(){
 if(!showTasks()||notesLoaded)return;
 notesLoaded=true;
 IW.load('index.js').then(()=>Promise.all((store.meta.notes||[]).map(IW.load)))
  .then(showTasks).catch(()=>{notesLoaded=false;showTasks()});
}
refreshTasks();
id('getNotes').onclick=()=>{
 const items=boxes.map(b=>`- [${b.checked?'x':' '}] ${link(b).textContent}`).join('\n');
 const tasks=checkedTasks().map(g=>'### '+g.title+'\n'+g.list.map(t=>'- [x] '+t).join('\n')).join('\n\n');
 IW.save('InteriorWiki_Checklist.md',`# 전체 순서\n\n${items}\n\n## 의견에서 확인한 일\n\n${tasks||'없음'}\n\n## 현장 기록\n\n${note.value}`);
};

addEventListener('storage',e=>{
 if(e.key===null||boxes.some(b=>key(b)===e.key)){
  history.length=0;
  restore();
 }
 if(e.key===null||e.key.startsWith('iw-todo:'))refreshTasks();
 if((e.key===null||e.key==='iw-note')&&!unsaved.has('iw-note')&&document.activeElement!==note)note.value=keep.get('iw-note')||'';
});
addEventListener('pageshow',e=>{
 if(!e.persisted)return;
 history.length=0;
 restore();
 refreshTasks();
 if(!unsaved.has('iw-note'))note.value=keep.get('iw-note')||'';
 schedule();
});

// 인쇄할 때만 접힌 단계를 모두 펴고 인쇄 뒤에는 원래대로 돌린다.
let folded=[];
addEventListener('beforeprint',()=>{
 folded=[...phases,id('tick-count').parentElement].filter(p=>!p.open);
 folded.forEach(p=>p.open=true);
 id('print-note').textContent=note.value;
});
addEventListener('afterprint',()=>{folded.forEach(p=>p.open=false);folded=[];schedule()});
id('print').onclick=()=>window.print();
if(!id('memo'))IW.memo();
if(addressed())reveal();
else if(location.hash==='#log')id('log').scrollIntoView({block:'start'});
})();
