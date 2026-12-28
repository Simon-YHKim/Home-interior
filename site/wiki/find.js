(()=>{
'use strict';
const {base,store,el,norm,load,page,find}=IW;
let ready;

/* 첫 화면의 검색 칸에서도 같은 색인을 쓸 수 있다. */
function prepare(){
 return ready??=(async()=>{
  if(!store.meta)await load('index.js');
  const m=store.meta;
  await Promise.all((m.notes||[]).map(load));
  const items=new Map();
  function add(key,name,stage,p){
   items.set(key,{name,stage,page:p,order:items.size,f:[[10,norm(name)],[4,norm(stage)]]})
  }
  for(const [key,name,n,stage] of m.nodes||[])add(key,name,n+'단계 · '+stage,'step-'+key);
  for(const p of ['cases','gear'])add(p,IW.pageName(p),'함께 보기',p);
  const heads=[...items.values()];
  const docs=store.synthesis.map(([,key,title,text,p,ask,also,node,crew])=>{
   const item=items.get(node)||items.get(p)||items.get(p.replace(/^step-/,'').replace(/-\d+$/,''))||{name:IW.pageName(p)||title,stage:'함께 보기',page:p,order:items.size};
   return {key,title,page:p,ask,item,crew:crew===1,f:[[12,norm(title+'|'+(ask||''))],[8,norm(also)],[5,norm(String(text||'').split('. ')[0])],[2,norm(text)],[2,norm(item.name+'|'+item.stage)]]}
  });
  const terms=store.terms.map(([name,also,meaning])=>({name,meaning,f:[[12,norm(name)],[9,norm((also||[]).join('|'))],[2,norm(meaning)]]}));
  const tools=[...document.querySelectorAll('#side section[data-group="도구"] a')].map(a=>({
   name:a.textContent,note:a.dataset.note,url:a.href,f:[[12,norm(a.textContent)],[4,norm(a.dataset.note)]]
  }));
  return {docs,heads,terms,tools}
 })().catch(e=>{ready=null;throw e})
}

const dialog=el(document.body,'dialog',null,'finder');
dialog.setAttribute('aria-label','안내서에서 찾기');
const head=el(dialog,'div',null,'findhead'),q=el(head,'input'),close=el(head,'button','닫기');
q.type='search';q.placeholder='의견, 항목, 낱말, 도구 찾기';q.setAttribute('aria-label','찾을 말');q.autocomplete='off';
close.type='button';close.onclick=()=>dialog.close();
const say=el(dialog,'p',null,'sub'),out=el(dialog,'div',null,'findout');
say.setAttribute('role','status');
let timer,turn=0;
function choices(){
 say.textContent='자주 찾는 말입니다.';
 const row=el(out,'div',null,'buttons');
 for(const name of ['욕실 방수','타일 덧방','콘센트','창호','공사 일정','견적 비교']){
  const b=el(row,'button',name);b.type='button';
  b.onclick=()=>{q.value=name;q.focus();run()}
 }
}
function result(parent,url,title,note){
 const a=el(parent,'a');a.href=url;el(a,'b',title);
 if(note)el(a,'small',note);
 a.addEventListener('click',()=>dialog.close())
}
async function run(){
 clearTimeout(timer);
 const mine=++turn,word=q.value.trim();
 out.replaceChildren();out.scrollTop=0;
 if(!word){choices();return}
 say.textContent='검색 자료를 읽고 있습니다.';
 let data;
 try{data=await prepare()}catch{
  if(mine===turn){
   say.textContent='검색 자료를 읽지 못했습니다. wiki 폴더의 위치를 확인해 주세요.';
   const retry=el(out,'button','다시 읽기');retry.onclick=run
  }
  return
 }
 if(mine!==turn||!dialog.open)return;
 const {docs,heads,terms,tools}=data;
 const groups=[
  ['항목',heads.filter(d=>d.page.startsWith('step-')),(p,d)=>result(p,base+d.page+'.html',d.name,d.stage)],
  ['도구',tools,(p,d)=>result(p,d.url,d.name,d.note)],
  ['낱말',terms,(p,d)=>result(p,base+'terms.html#q='+encodeURIComponent(d.name),d.name,d.meaning)],
  ['의견',docs,(p,d)=>result(p,page(d.key,d.page),d.title,[d.item.name,d.crew?'업체 실무':'',d.ask].filter(Boolean).join(' · '))]
 ];
 const found=find(word,groups.flatMap(([,rows])=>rows));
 const matches=new Map(found.rows.map(({d},i)=>[d,i]));
 let total=0;
 for(const [label,rows,draw] of groups){
  const hits=rows.filter(d=>matches.has(d));
  if(!hits.length)continue;
  hits.sort((a,b)=>(IW.way.get()==='turn'&&Number(!!a.crew)-Number(!!b.crew))||matches.get(a)-matches.get(b));
  total+=hits.length;
  const section=el(out,'section');el(section,'h2',label+' '+hits.length+'개');
  const list=el(section,'div'),more=el(section,'button','더 보기');
  let at=0;
  function next(e){
   const first=at;
   for(const d of hits.slice(at,at+8)){draw(list,d);at++}
   more.hidden=at===hits.length;
   more.textContent='더 보기 ('+(hits.length-at)+'개 남음)';
   if(e)list.children[first]?.focus()
  }
  more.type='button';more.onclick=next;next()
 }
 say.textContent=total?total+'개를 찾았습니다.'+(found.loose?' 검색어가 일부만 맞습니다.':''):'맞는 결과가 없습니다. 검색어를 줄여 주세요.'
}
function open(value=''){
 if(!dialog.open)dialog.showModal();
 q.value=value;q.focus();run();
 prepare().catch(()=>{})
}
q.addEventListener('input',()=>{
 ++turn;clearTimeout(timer);out.replaceChildren();
 timer=setTimeout(run,120)
});
dialog.addEventListener('keydown',e=>{
 if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.key==='Escape'){e.preventDefault();dialog.close();return} // 찾기 칸은 첫 Esc에 글자만 지우므로 직접 닫는다
 const items=[...out.querySelectorAll('a,button:not([hidden])')];
 if(!items.length)return;
 if(e.key==='Enter'&&e.target===q){e.preventDefault();items[0].click();return}
 if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
 e.preventDefault();
 const i=items.indexOf(document.activeElement);
 if(e.key==='ArrowDown')(items[i+1]||q).focus();
 else (i<0?items.at(-1):items[i-1]||q).focus()
});
dialog.addEventListener('click',e=>{
 if(e.target!==dialog)return;
 const r=dialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
});
dialog.addEventListener('close',()=>{++turn;clearTimeout(timer)});
document.addEventListener('iw-way',()=>{if(dialog.open&&q.value.trim())run()});
IW.search={open,prepare}
})();
