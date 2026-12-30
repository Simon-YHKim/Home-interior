/* InteriorWiki 공용 기능. 외부 라이브러리와 네트워크 요청이 없다. 자료는 같은 폴더의 data/*.js를 필요할 때 읽는다. */
window.IW=(()=>{
'use strict';
const base=document.currentScript.dataset.base??(document.currentScript.getAttribute('src')||'').replace(/common\.js.*$/,''),store={ev:{},videos:[],synthesis:[],terms:[],meta:null},asked={};
const norm=s=>String(s??'').toLocaleLowerCase('ko').replace(/\s+/g,'').normalize('NFC');
const clock=s=>s>=3600?Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const el=(parent,tag,content,cl)=>{const e=document.createElement(tag);if(content!=null)e.textContent=content;if(cl)e.className=cl;if(parent)parent.append(e);return e};
const link=(parent,label,url)=>{const e=el(parent,'a',label);e.href=url;e.rel='noopener noreferrer';e.target='_blank';return e};
const watch=()=>'';
const load=name=>asked[name]??=new Promise((ok,no)=>{
 const s=document.createElement('script');s.src=base+'data/'+name;s.async=false;
 const fail=()=>{delete asked[name];no(new Error(name))};
 s.onload=e=>s.iwReady?ok(e):fail();s.onerror=fail;document.head.append(s)
});
/* 0은 2판에서 장에 연결하지 않은 근거다. */
const chapter=async n=>{
 if(!store.meta)await load('index.js');
 const m=store.meta;if(m.release)return [];
 await Promise.all((n?m.chapters[n-1].files:m.loose).map(load));
 return store.ev[n]||[]
};
const register=write=>{
 const s=document.currentScript;if(s)s.iwReady=false;
 write();if(s)s.iwReady=true
};
/* 같은 근거를 한 건으로 보여도 연결된 장은 모두 남긴다. */
const linked=new Map(),chaptersOf=e=>linked.get(e.code)||[e.ch];
const add={
 meta(x){register(()=>{store.meta=x})},
 ev(n,titles,rows){register(()=>{
  const entries=rows.map(r=>({code:r[0],vid:r[1],a:r[2],b:r[3],space:r[4],trade:r[5],kind:r[6],q:r[7],claim:r[8],check:r[9],used:r[10]||[],ch:n,channel:titles[r[1]][0],title:titles[r[1]][1]}));
  (store.ev[n]??=[]).push(...entries);
  for(const e of entries){const ns=linked.get(e.code);if(!ns)linked.set(e.code,[n]);else if(!ns.includes(n))ns.push(n)}
 })},
 videos(rows){register(()=>store.videos.push(...rows))},
 synthesis(rows){register(()=>store.synthesis.push(...rows))},
 terms(rows){register(()=>store.terms.push(...rows))}
};
const page=(id,p)=>base+p+'.html#'+id;
/* 검색 자료를 읽지 않은 쪽에서는 전체 메뉴에서 항목 이름을 찾는다. */
function pageName(p){
 if(p==='cases')return '사례 비교';
 if(p==='gear')return '가전 점검표';
 const key=/^step-([a-z0-9-]+?)(?:-\d+)?$/.exec(p)?.[1];
 if(!key)return '';
 return store.meta?.nodes?.find(n=>n[0]===key)?.[1]||document.querySelector('.tree a[href$="step-'+key+'.html"]')?.textContent||''
}
/* 저장소가 막힌 브라우저에서는 저장하지 못했다고 돌려준다. */
const keep={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{v==null||v===''?localStorage.removeItem(k):localStorage.setItem(k,v);return true}catch{return false}}};
/* 검색. 비슷한 말을 함께 찾고, 붙여 쓴 말은 둘로 나눠 보고, 조사와 묻는 말은 뺀다. */
const alike=['화장실 욕실','덧붙이기 덧방 덧붙임','공사순서 공정순서 시공순서 공정표','발코니 베란다','창호 샤시 새시 섀시','수도꼭지 수전','싱크볼 개수대 설거지통','메지 줄눈','전등 조명','단차 턱','하수구 배수구 유가','외풍 웃풍 틈새바람','곰팡이 결로','옷장 붙박이장','두꺼비집 분전함 분전반','인터폰 월패드','환풍기 환기팬 배기팬 환기','전기레인지 전기쿡탑 인덕션 하이라이트','가스레인지 가스쿡탑 가스화구 화구 가열대','배수로 트렌치','샤워부스 파티션 유리벽','벽지 도배','페인트 도장','코킹 실리콘','문턱 문지방','예산 공사비 견적 비용','엘리베이터 승강기','크기 길이 폭 너비 사이즈 치수','헐기 허물기 허물 헐어 없애기 트기 철거 제거','티비 tv 텔레비전','비데 양변기 변기'].map(g=>g.split(' '));
const forms=w=>[w,...new Set([...alike,...store.terms.filter(t=>t[1].length).map(t=>[t[0],...t[1]].map(norm))].filter(g=>g.includes(w)).flat().filter(x=>x!==w))];
const josa=/(에서|이랑|하고|으로|까지|부터|은|는|이|가|을|를|의|에|로|도|와|과|랑)$/,idle=new Set('어떻게 어떤 어떤게 어느 얼마나 얼마 언제 어디 어디에 어디서 무엇 무엇을 무엇이 뭐 뭐가 뭘 왜 몇 개 몇개 중 중에 중에서 둘 좀 꼭 때 커야 작아야 하면 할 하는 하는게 좋을까 좋은가 좋나 좋은지 좋아 나을까 나은가 나은지 낫나 나아 하나 할까 할지 해야 하나요 해도 되나 되나요 될까 되는지 돼 있나 있나요 있을까 정하나 정할까 정하지 고르나 고를까 고르지 골라야 달까 놓나 놓을까 필요한가 필요할까 필요해 새로 새로할까 붙일까 붙일지 붙여도 붙이기 바꿀까 바꿀지 추천 방법 기준 차이 비교 우리 집 우리집'.split(' '));
/* docs는 [{f:[[무게,다듬은 글],…]},…]. 드문 낱말이 맞을수록, 제목에 맞을수록 위에 둔다. 모두 맞는 것이 없으면 일부만 맞는 것을 돌려주고 loose로 알린다. 모두 맞는 것이 적으면 일부만 맞는 것을 near에 덧붙인다. */
function find(query,docs){
 const has=(d,w)=>d.f.some(x=>x[1].includes(w)),any=w=>docs.some(d=>has(d,w)),known=w=>forms(w).some(any);
 const raw=[...new Set(query.trim().split(/\s+/).map(w=>norm(w).replace(/[?!.,]/g,'').replace(/^덧(붙|시공|대).*/,'덧방')).filter(Boolean))],plain=raw.filter(w=>!idle.has(w));
 /* 붙여 쓴 말을 함께 나오는 의견이 가장 많은 자리에서 둘로 나눈다. */
 const split=w=>{let most=0,parts=null;for(let i=2;i<=w.length-2;i++){const a=forms(w.slice(0,i)),b=forms(w.slice(i)),n=docs.filter(d=>a.some(x=>has(d,x))&&b.some(x=>has(d,x))).length;if(n>most){most=n;parts=[a,b]}}return {most,parts}};
 const words=(plain.length?plain:raw).map(w=>{
  let cut=split(w),same=/[도이]$/.test(w)?w:'';const t=w.replace(josa,''),stem=t===w||forms(w).length>1?[]:forms(t);
  /* 평면도·손잡이처럼 끝 글자까지 한 낱말이면 조사로 보지 않는다. 그 꼴로 자주 나오는지로 가리고, 떼더라도 그 꼴이 있는 의견을 앞에 둔다. */
  if(stem.length>1||stem.length&&t.length>1){const n=docs.filter(d=>stem.some(x=>has(d,x))).length,whole=docs.filter(d=>has(d,w)).length;if(n>cut.most&&!(same&&whole>=n*(/도$/.test(w)?.15:.9))){w=t;cut=split(w)}}
  /* 나눠도 모르는 말이면 뒤쪽 낱말만으로 찾고, 일부만 맞는다고 알린다. */
  if(!cut.parts&&!known(w))for(let i=2;i<=w.length/2;i++){const tail=forms(w.slice(i));if(docs.filter(d=>tail.some(x=>has(d,x))).length>2)return {all:tail,parts:null,less:true}}
  return {all:forms(w),parts:cut.parts,same:same===w?'':same}
 }),less=words.some(w=>w.less);
 if(!words.length)return {rows:docs.map(d=>({d,s:0})),near:[],words,loose:false};
 const worth=(d,list)=>{let top=0;list.forEach((w,i)=>d.f.forEach(([n,t])=>{if(t.includes(w))top=Math.max(top,n*(i?.75:1))}));return top};
 const rows=docs.map((d,i)=>({d,i,v:words.map(w=>{let v=worth(d,w.all);if(w.parts){const a=worth(d,w.parts[0]),b=worth(d,w.parts[1]);if(a&&b)v=Math.max(v,(a+b)*.4)}if(v&&w.same&&has(d,w.same))v+=2;return v})})).filter(r=>r.v.some(Boolean));
 const rare=words.map((w,k)=>{const n=rows.filter(r=>r.v[k]).length;return n?Math.log(1+docs.length/n):0}),all=rare.reduce((a,b)=>a+b,0);
 rows.forEach(r=>{r.s=r.v.reduce((a,b)=>a+b,0);r.part=r.v.reduce((a,v,k)=>a+(v?rare[k]:0),0)/all;r.rank=r.v.reduce((a,v,k)=>a+v*rare[k],0)*r.part});
 const order=a=>a.sort((a,b)=>b.rank-a.rank||a.i-b.i),full=order(rows.filter(r=>r.v.every(Boolean))),some=order(rows.filter(r=>!r.v.every(Boolean))),most=some.reduce((m,r)=>Math.max(m,r.part),0),close=some.filter(r=>r.part>=most*.6);
 return full.length?{rows:full,near:full.length<5?close.slice(0,6):[],words,loose:less}:{rows:close,near:[],words,loose:true}
}
function card(parent,e,weak=false){
 if(store.meta?.release)return null;
 const c=el(parent,'div',null,'cite');c.dataset.memo=e.code;
 el(c,'small',[e.kind,e.space,e.trade].filter(Boolean).join(' · '),'meta');
 el(c,'strong',e.q);el(c,'p',e.claim);el(c,'p','현장 점검　'+e.check,'sub');
 const f=el(c,'small',null,'meta');link(f,store.meta.channels[e.channel]+' '+clock(e.a)+'부터 '+clock(e.b)+'까지',watch(e.vid,e.a));f.append('　'+e.title);
 if(weak)el(c,'small','검색어는 원본 제목에만 있습니다.','meta');
 const uses=e.used.map(([id,p])=>[id,p,store.synthesis.find(x=>x[1]===id)?.[2]||document.querySelector('#side .outline a[href="#'+CSS.escape(id)+'"]')?.textContent]);
 if(uses.length){
  const u=el(c,'small','이 근거를 쓴 의견　','meta');
  for(const [id,p,t] of uses){
   const a=el(u,'a',[pageName(p),t||'의견 보기'].filter(Boolean).join(' · '));
   a.href=page(id,p);u.append('　')
  }
 }
 return c
}
/* 여러 장에 걸친 근거는 한 번만 보이고 연결된 의견은 모두 남긴다. */
async function evidence(ns){
 const rows=await Promise.all([...new Set(ns)].map(chapter)),byCode=new Map();
 for(const e of rows.flat()){
  const prev=byCode.get(e.code);
  if(!prev){byCode.set(e.code,e);continue}
  const used=new Map([...prev.used,...e.used].map(u=>[u[0],u]));
  byCode.set(e.code,{...prev,used:[...used.values()]})
 }
 return [...byCode.values()]
}
const everything=async()=>{
 if(!store.meta)await load('index.js');
 if(store.meta.release)return [];
 return evidence([...store.meta.chapters.map((_,i)=>i+1),0])
};
/* 근거 목록. 검색어가 영상 제목에만 있는 항목은 뒤로 보낸다. */
function browser(root,rows){
 if(store.meta?.release||!root)return;
 const pick=s=>root.querySelector('[data-f='+s+']'),out=root.querySelector('[data-hits]'),num=root.querySelector('[data-num]'),more=root.querySelector('[data-more]');
 const count=Object.create(null),spaces=rows.map(e=>new Set(e.space.split(/[·,\/]/).map(s=>s.trim()).filter(Boolean)));
 spaces.forEach(a=>a.forEach(s=>{count[s]=(count[s]||0)+1}));
 Object.entries(count).sort((a,b)=>b[1]-a[1]).forEach(([s,n])=>pick('space').add(new Option(s+' '+n,s)));
 store.meta.channels.forEach((c,i)=>{const n=rows.filter(e=>e.channel===i).length;if(n)pick('channel').add(new Option(c+' '+n,i))});
 if(pick('chapter'))store.meta.chapters.forEach((c,i)=>pick('chapter').add(new Option(c.title,i+1)));
 const docs=rows.map((e,i)=>({e,i,f:[[4,norm(e.q+'|'+e.claim)],[3,norm([e.check,e.space,e.trade,e.kind,e.code].join('|'))],[.01,norm(e.title)]]}));
 let list=[],shown=0,loose=false;
 const next=e=>{const from=out.children.length;list.slice(shown,shown+40).forEach(r=>card(out,r.d.e,r.s>0&&r.s<.1));shown=Math.min(shown+40,list.length);more.hidden=shown>=list.length;num.textContent=list.length.toLocaleString('ko-KR')+'건 중 '+shown.toLocaleString('ko-KR')+'건 표시'+(loose&&list.length?' · 낱말이 모두 들어간 근거가 없어 일부만 맞는 것을 보입니다.':'');if(e)out.children[from]?.querySelector('a').focus()};
 const run=()=>{
  const sp=pick('space').value,ch=pick('channel').value,kd=pick('kind').value,cp=pick('chapter')?.value;
  const found=find(pick('q').value,docs.filter(({e,i})=>(!sp||spaces[i].has(sp))&&(ch===''||e.channel===Number(ch))&&(!kd||e.kind.includes(kd))&&(!cp||chaptersOf(e).includes(Number(cp)))));
  list=found.rows;loose=found.loose;
  out.replaceChildren();shown=0;next()};
 let timer;root.querySelectorAll('[data-f]').forEach(f=>f.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(run,120)}));
 more.onclick=next;run();return run
}
function save(file,body,type='text/plain;charset=utf-8'){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff',typeof body==='string'?body.replace(/^\ufeff+/,''):body],{type}));a.href=url;a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)
}
/* 메모. 저장과 복사는 막히면 차례로 대체한다. */
function memo(){
 const here=location.pathname.split('/').at(-1)||'index.html',key='iw-memo:'+here;let items=[],last,blocked=false,gone=null;
 const open=document.getElementById('memoOpen')||el(document.body,'button'),side=el(null,'aside'),pop=el(document.body,'button','메모 남기기');
 open.id='memoOpen';side.id='memo';(open.closest('nav')||open).after(side);pop.id='memoAdd';side.hidden=pop.hidden=true;side.setAttribute('aria-label','메모');
 pop.setAttribute('aria-keyshortcuts','Control+Alt+M');
 const hint=(matchMedia('(pointer:coarse)').matches?'글을 길게 눌러 선택한 뒤 ‘메모 남기기’를 누르세요.':'본문을 선택한 뒤 ‘메모 남기기’나 Ctrl+Alt+M을 누르세요.')+' 이 페이지의 메모이고 이 브라우저에만 저장됩니다.',note=el(null,'p',hint,'sub');
 const warn=msg=>{note.setAttribute('role','alert');note.textContent=msg+' 닫기 전에 메모를 복사하세요.'};
 try{last=localStorage.getItem(key)}catch{blocked=true;note.textContent='이 브라우저에는 메모를 저장하지 못합니다. 창을 닫으면 사라지니 필요하면 복사하세요.'}
 if(!blocked)try{
  const saved=JSON.parse(last??'[]');
  if(!Array.isArray(saved)||saved.some(m=>!m||typeof m!=='object'||Array.isArray(m)))throw new Error();
  items=saved
 }catch{blocked=true;warn('기존 메모를 읽지 못해 저장을 중단했습니다.')}
 const badge=open.querySelector('i')||el(open,'i'),count=()=>{badge.textContent=items.length||'';open.setAttribute('aria-label','메모'+(items.length?' '+items.length+'개':''))};
 const write=()=>{
  count();if(blocked)return;
  try{
   const next=JSON.stringify(items);
   /* 두 탭이 동시에 저장하면 비교와 쓰기 사이의 변경은 놓칠 수 있다. */
   if(localStorage.getItem(key)!==last){blocked=true;warn('다른 탭에서 메모가 바뀌어 저장을 중단했습니다.');return}
   localStorage.setItem(key,next);last=next;keep.set('iw-name:'+here,items.length?name():'');
   if(note.hasAttribute('role')){note.removeAttribute('role');note.textContent=hint}
  }catch{warn('메모를 저장하지 못했습니다.')}
 };
 const name=()=>pageName(document.body.dataset.node?'step-'+document.body.dataset.node:here.replace(/\.html$/,''))||(base?'첫 화면':document.title.replace(/ · InteriorWiki$/,''));
 /* 다른 쪽에 남긴 메모. 쪽마다 따로 저장하므로 어디에 남겼는지 함께 보인다. */
 const others=()=>{const out=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k.startsWith('iw-memo:')||k===key)continue;let list;try{list=JSON.parse(localStorage.getItem(k)||'[]')}catch{continue}
  if(!Array.isArray(list))continue;
  list=list.filter(m=>m&&typeof m==='object'&&!Array.isArray(m));
  if(!list.length)continue;
  const file=k.slice(8);const home=/^(index|InteriorWiki)\.html$/.test(file);out.push({list,url:home?(base?'':'../')+file+'#guide':base+file,name:pageName(file.replace(/\.html$/,''))||keep.get('iw-name:'+file)||(home?'첫 화면':file)})}}catch{}return out.sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}))};
 const paint=()=>{
  side.replaceChildren();el(side,'h2','메모');side.append(note);
  const bar=el(side,'div',null,'buttons'),copy=el(bar,'button','메모 모두 복사'),plus=el(bar,'button','새 메모 쓰기'),close=el(bar,'button','닫기');
  close.onclick=shut;plus.onclick=()=>{items.push({quote:'',at:'',text:''});write();paint();side.querySelector('textarea:last-of-type').focus()};
  copy.onclick=async()=>{
   const lines=list=>list.map((m,i)=>(i+1)+'. '+(m.quote?'인용: "'+m.quote+'"\n   위치: '+(m.at||'본문')+'\n   ':'')+'메모: '+m.text).join('\n');
   const body='InteriorWiki에 남긴 메모입니다.\n\n'+[...(items.length?[{name:name(),list:items}]:[]),...others()].map(p=>'['+p.name+']\n'+lines(p.list)).join('\n\n');
   try{await navigator.clipboard.writeText(body);copy.textContent='복사했습니다'}catch{
    const t=el(side,'textarea',null,'fallback');t.value=body;t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}
    copy.textContent=ok?'복사했습니다':'아래 글을 직접 복사하세요';if(ok)t.remove()}
  };
  items.forEach((m,i)=>{if(m.quote)el(side,'blockquote',m.quote);const t=el(side,'textarea');t.value=m.text;t.setAttribute('aria-label','메모 '+(i+1));t.oninput=()=>{m.text=t.value;write()};const d=el(side,'button','삭제');d.setAttribute('aria-label','메모 '+(i+1)+' 삭제');d.onclick=()=>{gone=[i,items.splice(i,1)[0]];write();paint();side.querySelector('.undone button').focus()}});
  const rest=others(),foot=el(side,'div',null,'others');
  if(rest.length){el(foot,'b','다른 페이지에 남긴 메모');const ul=el(foot,'ul');rest.forEach(p=>{const a=el(el(ul,'li'),'a',p.name+' · '+p.list.length+'개');a.href=p.url})}
  const a=el(foot,'a','체크한 항목은 점검 기록에서 보기 →');a.href=(base||'')+'topics.html#log';
  if(gone){const [i,m]=gone,row=el(null,'p','메모를 지웠습니다. ','undone'),back=el(row,'button','되돌리기');row.setAttribute('role','status');back.onclick=()=>{gone=null;const at=Math.min(i,items.length);items.splice(at,0,m);write();paint();side.querySelectorAll('textarea')[at].focus()};bar.after(row)}
 };
 /* 좁은 화면에서는 메모가 화면을 덮는다. 뒤로 가기를 누르면 쪽을 떠나지 않고 메모만 닫게 방문 기록을 하나 더한다. */
 let mark='',undo=false;
 const show=()=>{side.hidden=false;if(matchMedia('(width < 1100px)').matches&&!mark)try{history.pushState({memo:1},'');mark=location.href}catch{}};
 const marked=()=>mark&&history.state?.memo&&location.href===mark;
 const hide=()=>{side.hidden=true;if(marked()){undo=true;history.back()}mark=''},shut=()=>{hide();open.focus()};
 side.addEventListener('click',e=>{
  const a=e.target.closest('a[href]');
  if(!a||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||a.href.split('#')[0]!==location.href.split('#')[0])return;
  if(!marked()||a.href===location.href){hide();return}
  e.preventDefault();mark='';side.hidden=true;location.replace(a.href)
 });
 addEventListener('popstate',e=>{
  if(undo){undo=false;e.stopImmediatePropagation();return}
  if(mark){const same=location.href===mark;mark='';side.hidden=true;if(same)e.stopImmediatePropagation();return}
  if(e.state?.memo){e.stopImmediatePropagation();undo=true;history.back()}
 },true);
 open.onclick=()=>{if(!side.hidden){hide();return}paint();show();(side.querySelector('textarea')||side.querySelectorAll('.buttons button')[1]).focus()};
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!side.hidden&&!document.querySelector('dialog[open]'))shut()});
 const select=ev=>{
  if(ev.target===pop||document.activeElement===pop)return;
  const s=getSelection(),q=String(s).trim();
  if(!s?.rangeCount||s.isCollapsed||q.length<4||side.contains(s.anchorNode)||side.contains(s.focusNode)||document.activeElement?.matches('input,textarea')){pop.hidden=true;return}
  const r=s.getRangeAt(0).getBoundingClientRect(),n=s.anchorNode?.parentElement?.closest('[data-memo],[id]');
  pop.hidden=false;pop.style.left=Math.max(8,Math.min(innerWidth-130,r.left))+'px';pop.style.top=(scrollY+r.bottom+8)+'px';
  pop.onclick=()=>{items.push({quote:q,at:n?.dataset.memo||n?.id||'',text:''});write();pop.hidden=true;paint();show();side.querySelector('textarea:last-of-type')?.focus()}
 };
 pop.onmousedown=ev=>ev.preventDefault();
 document.addEventListener('mouseup',select);
 document.addEventListener('selectionchange',select);
 document.addEventListener('keydown',ev=>{
  if(!pop.hidden&&!ev.repeat&&ev.ctrlKey&&ev.altKey&&ev.code==='KeyM'&&!side.contains(ev.target)){ev.preventDefault();pop.click()}
 });
 count()
}
/* 낱말 풀이는 쪽 끝의 자료를 읽고, 처음 열 때 말풍선을 만든다. */
function glossary(){
 const data=document.getElementById('gloss-data');
 if(!data)return;
 const defs=JSON.parse(data.textContent);
 let tip,name,meaning,active,touch,timer;
 const term=e=>e.target.closest?.('.gloss-term');
 const selecting=()=>getSelection()?.isCollapsed===false;
 function close(){
  clearTimeout(timer);active=null;
  if(tip)tip.hidden=true
 }
 function leave(){clearTimeout(timer);timer=setTimeout(close,100)}
 function show(a,e){
  if(!a||selecting())return;
  const key=a.dataset.gkey;
  if(!Object.hasOwn(defs,key))return;
  const rects=[...a.getClientRects()];
  if(!rects.length)return;
  const r=rects.find(r=>e&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)
       ||rects.find(r=>e&&e.clientY>=r.top&&e.clientY<=r.bottom)||rects[0];
  clearTimeout(timer);
  if(!tip){
   tip=el(document.body,'div',null,'gloss-tip');tip.id='glossTip';tip.setAttribute('role','tooltip');
   name=el(tip,'strong');meaning=el(tip,'span');
   tip.addEventListener('pointerenter',()=>clearTimeout(timer));
   tip.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')leave()})
  }
  active=a;name.textContent=key;meaning.textContent=defs[key];
  tip.hidden=false;tip.style.left='12px';tip.style.top='0';
  const w=tip.offsetWidth,h=tip.offsetHeight,cx=(r.left+r.right)/2;
  const left=Math.max(12,Math.min(document.documentElement.clientWidth-w-12,cx-w/2));
  const ceiling=Math.max(0,topbar?.getBoundingClientRect().bottom||0);
  const below=r.top-ceiling<h+8;
  tip.classList.toggle('below',below);
  tip.style.left=left+'px';
  tip.style.top=(below?r.bottom+8:r.top-h-8)+'px';
  tip.style.setProperty('--ax',Math.max(10,Math.min(w-10,cx-left))+'px')
 }
 document.addEventListener('pointerover',e=>{
  const a=term(e);
  if(a&&e.pointerType!=='touch'&&!e.buttons&&!a.contains(e.relatedTarget))show(a,e)
 });
 document.addEventListener('pointerout',e=>{
  if(e.pointerType!=='touch'&&active&&term(e)===active&&!active.contains(e.relatedTarget))leave()
 });
 document.addEventListener('pointerdown',e=>{
  const a=term(e);touch=e.pointerType==='touch'?a:null;
  if(!a&&!tip?.contains(e.target))close()
 },true);
 document.addEventListener('pointercancel',()=>{touch=null});
 document.addEventListener('focusin',e=>{const a=term(e);if(a&&a!==touch)show(a)});
 document.addEventListener('focusout',e=>{if(term(e)===active&&active)leave()});
 document.addEventListener('click',e=>{
  const a=term(e),tapped=a&&(a===touch||e.pointerType==='touch');touch=null;
  if(!a){if(!tip?.contains(e.target))close();return}
  if(selecting()||tapped&&active===a){close();return}
  show(a,e.detail?e:null)
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){close();return}
  const a=term(e);
  if(a&&(e.key==='Enter'||e.key===' ')){e.preventDefault();touch=null;show(a)}
 });
 document.addEventListener('selectionchange',()=>{if(selecting())close()});
 addEventListener('scroll',close,{capture:true,passive:true});
 addEventListener('resize',close);
 document.addEventListener('iw-way',close);document.addEventListener('iw-need',close)
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',glossary,{once:true});else glossary();

/* 인쇄할 때만 접힌 설명을 펼친다. */
let shut=[];
addEventListener('beforeprint',()=>{
 shut=[...document.querySelectorAll('main details.why:not([open]),main details.bycrew:not([open])')];
 shut.forEach(d=>d.open=true)
});
addEventListener('afterprint',()=>shut.forEach(d=>d.open=false));

/* 계단식 메뉴와 서랍은 같은 nav를 쓴다. */
const side=document.getElementById('side'),topbar=document.querySelector('.top');
const hideIf=(node,value)=>{if(node.hidden!==value)node.hidden=value};
const drawer=el(document.body,'dialog',null,'drawer');
drawer.setAttribute('aria-label','메뉴');
if(side&&topbar){
 const wide=matchMedia('(min-width:1100px)');
 const input=document.getElementById('sideQuery'),count=document.getElementById('sideCount');
 /* 목차를 넣기 전에 메뉴 링크를 확정한다. 검색 건수에는 목차가 들어가지 않는다. */
 const groups=[...side.querySelectorAll(':scope>details,:scope>section')].map(g=>({g,label:norm(g.querySelector('summary,h2').textContent),links:[...g.querySelectorAll('a')]}));
 const single=side.querySelector(':scope>a'),homeLinks=[...side.querySelectorAll('a[href^="#"]')];
 let opener,saved,manualUntil=0,aligned=0,dragging=false;
 const pause=()=>{manualUntil=performance.now()+1200};
 side.addEventListener('wheel',pause,{passive:true});
 side.addEventListener('touchmove',pause,{passive:true});
 side.addEventListener('pointerdown',()=>{dragging=true});
 for(const event of ['pointerup','pointercancel'])addEventListener(event,()=>{dragging=false});
 side.addEventListener('scroll',()=>{if(Math.abs(side.scrollTop-aligned)>1)pause()},{passive:true});
 side.addEventListener('keydown',e=>{if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown'].includes(e.key))pause()});
 function locate(){
  if(dragging||performance.now()<manualUntil||norm(input.value))return;
  const a=[...side.querySelectorAll('[aria-current="location"],[aria-current="page"]')]
   .filter(a=>a.getClientRects().length).sort((a,b)=>(b.getAttribute('aria-current')==='location')-(a.getAttribute('aria-current')==='location'))[0];
  if(!a)return;
  const r=a.getBoundingClientRect(),s=side.getBoundingClientRect();
  if(r.top<input.parentElement.getBoundingClientRect().bottom+4||r.bottom>s.bottom-16){
   side.scrollTop+=r.top-s.top-side.clientHeight/3;aligned=side.scrollTop
  }
 }
 const views=[...document.querySelectorAll('main .view,main.view')];
 const outlines=[];
 if(!document.querySelector('.order-toc'))for(const main of views.length?views:document.querySelectorAll('main'))contents(main,locate,input,outlines);
 const triggers=[...document.querySelectorAll('[data-side-open]')];
 function filter(){
  const w=norm(input.value);let n=0;
  if(w&&!saved)saved=groups.map(({g})=>g.open);
  outlines.forEach(sync=>sync());
  groups.forEach(({g,label,links},i)=>{
   for(const a of links){
    hideIf(a,!!w&&!label.includes(w)&&!norm(a.textContent).includes(w));
    if(!a.hidden)n++
   }
   hideIf(g,links.every(a=>a.hidden));
   if(g.tagName==='DETAILS'&&(w||saved))g.open=w?!g.hidden:saved[i]
  });
  if(single){hideIf(single,!!w&&!norm(single.textContent).includes(w));if(!single.hidden)n++}
  count.textContent=w?(n?n+'개를 찾았습니다.':'맞는 메뉴가 없습니다.'):'';
  if(!w)saved=null
 }
 function dock(){
  const pinned=wide.matches&&!topbar.matches('[data-home],[data-setup]');
  if(drawer.open)drawer.close();
  if(pinned)topbar.after(side);else drawer.append(side);
  triggers.forEach(a=>{
   if(pinned)a.removeAttribute('aria-expanded');else a.setAttribute('aria-expanded','false')
  });
  if(pinned)requestAnimationFrame(locate)
 }
 function current(){
  if(!topbar.hasAttribute('data-home'))return;
  const hash=location.hash.slice(1),view=new URLSearchParams(hash).get('v')||hash;
  for(const a of homeLinks){
   if(a.hash==='#'+view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
  }
 }
 input.addEventListener('input',filter);
 triggers.forEach(a=>a.addEventListener('click',e=>{
  if(!drawer.contains(side)||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();opener=a;current();manualUntil=0;
  const outline=a.classList.contains('outline-open');
  if(outline&&input.value){input.value='';filter()}
  if(outline){const group=side.querySelector('[aria-current="page"]')?.closest('details');if(group)group.open=true}
  drawer.showModal();triggers.forEach(b=>b.setAttribute('aria-expanded','true'));
  requestAnimationFrame(()=>{
   const links=outline?[...side.querySelectorAll('.outline a')].filter(b=>b.getClientRects().length):[];
   (links.find(b=>b.getAttribute('aria-current')==='location')||links[0]||input).focus({preventScroll:true});locate()
  })
 }));
 document.getElementById('sideClose').onclick=()=>drawer.close();
 drawer.addEventListener('click',e=>{
  if(e.target===drawer||e.target.closest('a[href]'))drawer.close()
 });
 drawer.addEventListener('close',()=>{
  if(drawer.contains(side))triggers.forEach(a=>a.setAttribute('aria-expanded','false'));
  if(opener?.getClientRects().length&&!document.querySelector('dialog[open]'))opener.focus({preventScroll:true});
  opener=null
 });
 wide.addEventListener('change',dock);addEventListener('hashchange',current);
 current();dock()
}

/* 찾기 창을 처음 열 때만 코드를 읽는다. */
let finder;
function loadFind(){
 return finder??=new Promise((resolve,reject)=>{
  const s=el(null,'script');s.src=base+'find.js';
  const fail=()=>{finder=null;s.remove();reject(new Error('find.js'))};
  s.onload=()=>window.IW.search?resolve(window.IW.search):fail();s.onerror=fail;
  document.head.append(s)
 })
}
async function openFind(value=''){
 if(drawer.open)drawer.close();
 try{(await loadFind()).open(value)}catch{
  let msg=document.getElementById('findError');
  if(!msg){msg=el(null,'p',null,'notice');msg.id='findError';msg.setAttribute('role','alert');topbar?.after(msg)}
  msg.textContent='찾기 창을 열지 못했습니다. wiki 폴더의 위치를 확인해 주세요.';
  msg.scrollIntoView({block:'nearest'});
  finder=null
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-find-open]');
 if(b){e.preventDefault();openFind(b.dataset.findOpen||'')}
});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.repeat||e.altKey)return;
 const typing=e.target.matches?.('input,textarea,select')||e.target.isContentEditable;
 const shortcut=(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k';
 if(!shortcut&&(e.key!=='/'||typing||e.ctrlKey||e.metaKey||e.shiftKey))return;
 e.preventDefault();
 const q=document.querySelector('.finder[open] input');
 if(q){q.focus();q.select()}else openFind()
});
/* 밝은 화면으로 시작하고, 고른 화면은 이 브라우저에 남긴다. */
const root=document.documentElement,lamp=document.getElementById('look'),lit=dark=>{if(dark)root.dataset.look='dark';else delete root.dataset.look;lamp.setAttribute('aria-pressed',String(dark));lamp.title=dark?'밝은 화면으로':'어두운 화면으로'};
if(lamp){lit(root.dataset.look==='dark');lamp.onclick=()=>{const dark=root.dataset.look!=='dark';lit(dark);keep.set('iw-look',dark?'dark':'')}}
/* 공사 방식은 저장소를 쓸 수 없어도 현재 쪽에 적용한다. */
const chooser=document.getElementById('wayPick'),choices=document.querySelectorAll('button[data-way-set]');
function target(){
 if(!location.hash)return null;
 try{return document.getElementById(decodeURIComponent(location.hash.slice(1)))}catch{return null}
}
function revealCrew(){
 const dest=target();
 let box=dest?.closest('details.bycrew'),opened=false;
 while(box){
  if(!box.open){box.open=true;opened=true}
  box=box.parentElement?.closest('details.bycrew')
 }
 if(opened)dest.scrollIntoView({block:'start'})
}
function applyWay(value,write=false){
 const v=value==='turn'||value==='self'?value:'',before=root.dataset.way||'';
 if(v)root.dataset.way=v;else delete root.dataset.way;
 if(write)keep.set('iw-way',v);
 if(chooser)chooser.value=v;
 choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.waySet===v)));
 document.querySelectorAll('details.bycrew').forEach(d=>d.open=v!=='turn');
 revealCrew();
 if(before!==v)document.dispatchEvent(new CustomEvent('iw-way',{detail:v}))
}
const way={get:()=>root.dataset.way||'',set:v=>applyWay(v,true)};
if(chooser)chooser.addEventListener('change',()=>way.set(chooser.value));
choices.forEach(b=>b.addEventListener('click',()=>way.set(b.dataset.waySet)));
addEventListener('storage',e=>{if(e.key==='iw-way'||e.key===null)applyWay(e.key===null?'':e.newValue)});
addEventListener('pageshow',e=>{if(e.persisted)applyWay(keep.get('iw-way'))});
addEventListener('hashchange',revealCrew);
document.addEventListener('click',e=>{
 const a=e.target.closest?.('a[href]');
 if(a?.hash&&a.href===location.href)revealCrew()
});
applyWay(keep.get('iw-way'));

/* 지금 항목 아래에 이 쪽의 제목을 모은다. */
function contents(main,locate,input,outlines){
 const title=main.querySelector('h1');
 const headings=[...main.querySelectorAll('h2,h3')].filter(h=>!h.closest('nav,.needs,[data-nolist]')&&h.textContent.trim());
 if(!title||!headings.length)return;
 const here=document.getElementById('sideHere'),tree=el(null,'div',null,'outline');
 tree.setAttribute('role','group');tree.setAttribute('aria-label','이 쪽의 목차');tree.hidden=true;
 const list=el(tree,'ul'),open=el(null,'button','이 쪽의 목차','outline-open');
 open.type='button';open.dataset.sideOpen='';open.setAttribute('aria-controls','side');open.setAttribute('aria-haspopup','dialog');open.hidden=true;
 title.after(open);
 function sync(){
  hideIf(tree,open.hidden||!!norm(input.value));
  hideIf(here,!here.querySelector('.outline:not([hidden])'))
 }
 outlines.push(sync);
 let serial=0,parent,expanded,active,busy=false;
 const used=new Set(),branches=[];
 function expand(branch){
  if(expanded===branch)return;
  if(expanded){hideIf(expanded.list,true);expanded.button.setAttribute('aria-expanded','false')}
  expanded=branch;
  if(branch){hideIf(branch.list,false);branch.button.setAttribute('aria-expanded','true')}
 }
 const rows=headings.map(h=>{
  const sub=h.tagName==='H3',article=h.closest('article.syn');
  const dest=sub&&article?.id&&!used.has(article)?article:h;
  used.add(dest);
  if(!dest.id){let id;do{id='iw-heading-'+(++serial)}while(document.getElementById(id));dest.id=id}
  if(!sub)parent=null;
  if(parent&&!parent.list){
   const branch=parent;
   branch.button=el(branch.line,'button');branch.button.type='button';
   branch.button.setAttribute('aria-label',branch.a.textContent+' 하위 목차');
   branch.button.setAttribute('aria-expanded','false');
   branch.list=el(branch.item,'ul');branch.list.hidden=true;
   branch.button.onclick=()=>expand(expanded===branch?null:branch);
   branches.push(branch)
  }
  const item=el(parent?.list||list,'li'),line=el(item,'div'),a=el(line,'a',h.textContent.trim());
  a.href='#'+encodeURIComponent(dest.id);
  const row={h,dest,item,line,a,parent};
  if(!sub)parent=row;
  a.addEventListener('click',e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   for(let d=dest.closest('details');d;d=d.parentElement?.closest('details'))if(!d.open)d.open=true;
   expand(row.parent||(row.list?row:null));
   if(topbar.hasAttribute('data-home')){e.preventDefault();requestAnimationFrame(()=>dest.scrollIntoView({block:'start'}))}
   update()
  });
  return row
 });
 function look(){
  busy=false;
  const visible=title.getClientRects().length>0;
  const page=side.querySelector('a[aria-current="page"]');
  if(visible){
   if(page){if(page.nextElementSibling!==tree)page.after(tree)}
   else if(tree.parentElement!==here)here.append(tree)
  }
  let current,first,last,count=0;
  const line=Math.max(96,innerHeight*.28);
  const end=scrollY>0&&scrollY+innerHeight>=document.documentElement.scrollHeight-2;
  const hash=target();
  let atHash;
  for(const r of rows){
   const hidden=!!r.h.closest('[hidden],html[data-way=turn] .for-self,html[data-way=self] .for-turn');
   hideIf(r.item,hidden);
   if(hidden||!visible)continue;
   count++;
   if(!r.dest.getClientRects().length)continue;
   const top=r.dest.getBoundingClientRect().top;
   first??=r;last=r;
   if(top<=line)current=r;
   if(r.dest===hash&&top>=0&&top<innerHeight)atHash=r
  }
  for(const b of branches){
   const empty=![...b.list.children].some(li=>!li.hidden);
   hideIf(b.button,empty);
   if(empty&&expanded===b)expand(null)
  }
  const none=!visible||!count;
  hideIf(open,none);sync();
  current=end?(atHash||last):(current||first);
  if(current===active)return;
  active?.a.removeAttribute('aria-current');active=current;
  if(!active){expand(null);return}
  active.a.setAttribute('aria-current','location');
  const branch=active.parent||(active.list?active:null);
  expand(branch&&!branch.button.hidden?branch:null);
  locate()
 }
 function update(){if(!busy){busy=true;requestAnimationFrame(look)}}
 addEventListener('scroll',update,{passive:true});addEventListener('resize',update);addEventListener('hashchange',update);
 document.addEventListener('iw-way',update);document.addEventListener('iw-need',update);
 main.addEventListener('toggle',update,true);
 new ResizeObserver(update).observe(main);
 new MutationObserver(update).observe(main,{subtree:true,attributes:true,attributeFilter:['hidden']});
 update()
}
/* 뒤로 가기로 돌아온 쪽은 그 사이 다른 쪽에서 바꾼 기록을 모른다. 바뀌었으면 다시 연다. */
let leaving='';const records=()=>{try{return JSON.stringify(Object.entries(localStorage).filter(([k])=>k.startsWith('iw-')).sort())}catch{return ''}};
addEventListener('pagehide',()=>{leaving=records()});addEventListener('pageshow',e=>{if(e.persisted&&leaving!==records())location.reload()});
/* 좁은 화면에서 아래로 읽는 동안에는 위쪽 막대를 감춘다. */
let seen=0;addEventListener('scroll',()=>{const y=scrollY;if(Math.abs(y-seen)<12)return;document.body.classList.toggle('away',y>seen&&y>200);document.body.classList.toggle('deep',y>500);seen=y},{passive:true});
/* 마감한 집과 벽 속을 밀어서 비교한다. 처음 한 번만 짧게 열어 보이고, 손을 대면 바로 멈춘다. */
for(const peel of document.querySelectorAll('.peel')){
 const knob=peel.querySelector('input[type=range]');
 if(!knob)continue;
 const put=v=>{peel.style.setProperty('--v',v/100);knob.setAttribute('aria-valuetext','벽 속 '+Math.round(v)+'%')},rest=Number(knob.value);let run=0;
 const stop=()=>{cancelAnimationFrame(run);run=0};knob.oninput=()=>{stop();moved=down;put(Number(knob.value))};put(rest);
 let down=false,moved=false;const seam=peel.querySelector('.seam');
 const drag=e=>{const r=knob.getBoundingClientRect(),half=peel.id==='hello-peel'?22:(innerWidth<=640?48:56)/2,v=Math.min(100,Math.max(0,(e.clientX-r.left-half)/(r.width-half*2)*100));moved=true;knob.value=v;put(v)};
 peel.addEventListener('pointerdown',e=>{moved=false;down=e.target===knob||e.target===seam;if(down)stop()},true);
 if(seam){seam.onpointerdown=e=>{if(e.button)return;e.preventDefault();seam.setPointerCapture(e.pointerId)};seam.onpointermove=e=>{if(seam.hasPointerCapture(e.pointerId))drag(e)}}
 peel.addEventListener('click',e=>{if(moved&&e.detail){e.preventDefault();e.stopPropagation()}},true);
 if(peel.getClientRects().length&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
  let shown=false;try{shown=!!sessionStorage.getItem('iw-peel');sessionStorage.setItem('iw-peel','1')}catch{}
  if(!shown){
   const from=6;let t0=0;put(from);
   const go=t=>{
    if(!peel.getClientRects().length){knob.value=rest;put(rest);run=0;return}
    t0||=t;const k=Math.min(1,Math.max(0,(t-t0-250)/1100)),v=from+(rest-from)*(1-(1-k)**4);
    knob.value=v;put(v);if(k<1)run=requestAnimationFrame(go)
   };
   run=requestAnimationFrame(go)
  }
 }
 const warm=k=>peel.querySelectorAll('.pin').forEach(a=>a.classList.toggle('hot',a.dataset.room===k));
 peel.addEventListener('pointerover',e=>warm(e.target.closest('[data-room]')?.dataset.room));peel.addEventListener('pointerleave',()=>warm())
}
return {base,store,norm,find,page,pageName,way,keep,clock,el,link,watch,load,loadFind,openFind,target,revealCrew,chapter,evidence,everything,add,card,browser,save,memo}
})();
