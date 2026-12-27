/* InteriorWiki 공용 기능. 외부 라이브러리와 네트워크 요청이 없다. 자료는 같은 폴더의 data/*.js를 필요할 때 읽는다. */
window.IW=(()=>{
'use strict';
const base=document.currentScript.dataset.base??(document.currentScript.getAttribute('src')||'').replace(/common\.js.*$/,''),store={ev:{},videos:[],synthesis:[],terms:[],meta:null},asked={};
const norm=s=>String(s??'').toLocaleLowerCase('ko').replace(/\s+/g,'').normalize('NFC');
const clock=s=>s>=3600?Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const el=(parent,tag,content,cl)=>{const e=document.createElement(tag);if(content!=null)e.textContent=content;if(cl)e.className=cl;if(parent)parent.append(e);return e};
const link=(parent,label,url)=>{const e=el(parent,'a',label);e.href=url;e.rel='noopener noreferrer';e.target='_blank';return e};
const watch=(v,s)=>'https://www.youtube.com/watch?v='+v+(s==null?'':'&t='+s+'s');
const load=name=>asked[name]??=new Promise((ok,no)=>{
 const s=document.createElement('script');s.src=base+'data/'+name;s.async=false;
 const fail=()=>{delete asked[name];no(new Error(name))};
 s.onload=e=>s.iwReady?ok(e):fail();s.onerror=fail;document.head.append(s)
});
/* 0은 2판에서 장에 연결하지 않은 근거다. */
const chapter=n=>Promise.all((n?store.meta.chapters[n-1].files:store.meta.loose).map(load)).then(()=>store.ev[n]||[]);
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
const page=(id,p)=>base+(id.startsWith('ch91')?'cases':id.startsWith('ch92')?'gear':id.slice(0,4))+(p>1?'-'+p:'')+'.html#'+id;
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
function card(parent,e,showChapter,weak){
 const c=el(parent,'div',null,'cite');c.dataset.memo=e.code;
 el(c,'small',[e.kind,e.space,e.trade].filter(Boolean).join(' · '),'meta');
 el(c,'strong',e.q);el(c,'p',e.claim);el(c,'p','현장 점검　'+e.check,'sub');
 const f=el(c,'small',null,'meta');link(f,store.meta.channels[e.channel]+' '+clock(e.a)+'–'+clock(e.b)+' ↗',watch(e.vid,e.a));f.append('　'+e.title);
 if(weak)el(c,'small','검색어는 영상 제목에만 있습니다.','meta');
 const uses=e.used.map(([id,p])=>[id,p,store.synthesis.find(x=>x[1]===id)?.[2]||document.querySelector('.toc a[href$="#'+id+'"]')?.textContent]);
 if(uses.length){const u=el(c,'small','이 근거를 쓴 의견　','meta');for(const [id,p,t] of uses){const a=el(u,'a',Number(id.slice(2,4))+'장 '+(t||'의견 보기'));a.href=page(id,p);u.append('　')}}
 else if(showChapter)for(const n of chaptersOf(e))if(n){f.append('　');const a=el(f,'a',n+'장');a.href=base+'ch'+String(n).padStart(2,'0')+'.html'}
 return c
}
const everything=async()=>Promise.all([...store.meta.chapters.map((c,i)=>chapter(i+1)),chapter(0)]).then(all=>[...new Map(all.flat().map(e=>[e.code,e])).values()]);
/* 근거 목록. 검색어가 영상 제목에만 있는 항목은 뒤로 보낸다. */
function browser(root,rows,showChapter){
 const pick=s=>root.querySelector('[data-f='+s+']'),out=root.querySelector('[data-hits]'),num=root.querySelector('[data-num]'),more=root.querySelector('[data-more]');
 const count=Object.create(null),spaces=rows.map(e=>new Set(e.space.split(/[·,\/]/).map(s=>s.trim()).filter(Boolean)));
 spaces.forEach(a=>a.forEach(s=>{count[s]=(count[s]||0)+1}));
 Object.entries(count).sort((a,b)=>b[1]-a[1]).forEach(([s,n])=>pick('space').add(new Option(s+' '+n,s)));
 store.meta.channels.forEach((c,i)=>{const n=rows.filter(e=>e.channel===i).length;if(n)pick('channel').add(new Option(c+' '+n,i))});
 if(pick('chapter'))store.meta.chapters.forEach((c,i)=>pick('chapter').add(new Option((i+1)+'. '+c.title,i+1)));
 const docs=rows.map((e,i)=>({e,i,f:[[4,norm(e.q+'|'+e.claim)],[3,norm([e.check,e.space,e.trade,e.kind,e.code].join('|'))],[.01,norm(e.title)]]}));
 let list=[],shown=0,loose=false;
 const next=e=>{const from=out.children.length;list.slice(shown,shown+40).forEach(r=>card(out,r.d.e,showChapter,r.s>0&&r.s<.1));shown=Math.min(shown+40,list.length);more.hidden=shown>=list.length;num.textContent=list.length.toLocaleString('ko-KR')+'건 중 '+shown.toLocaleString('ko-KR')+'건 표시'+(loose&&list.length?' · 낱말이 모두 들어간 근거가 없어 일부만 맞는 것을 보입니다.':'');if(e)out.children[from]?.querySelector('a').focus()};
 const run=()=>{
  const sp=pick('space').value,ch=pick('channel').value,kd=pick('kind').value,cp=pick('chapter')?.value;
  const found=find(pick('q').value,docs.filter(({e,i})=>(!sp||spaces[i].has(sp))&&(ch===''||e.channel===Number(ch))&&(!kd||e.kind.includes(kd))&&(!cp||chaptersOf(e).includes(Number(cp)))));
  list=found.rows;loose=found.loose;
  out.replaceChildren();shown=0;next()};
 let timer;root.querySelectorAll('[data-f]').forEach(f=>f.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(run,120)}));
 more.onclick=next;run();return run
}
function save(file,body,type='text/plain;charset=utf-8'){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff',body],{type}));a.href=url;a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)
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
 const name=()=>base?'첫 화면':document.title.replace(/ · InteriorWiki$/,'');
 /* 다른 쪽에 남긴 메모. 쪽마다 따로 저장하므로 어디에 남겼는지 함께 보인다. */
 const others=()=>{const out=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k.startsWith('iw-memo:')||k===key)continue;const file=k.slice(8),list=JSON.parse(localStorage.getItem(k)||'[]');if(!Array.isArray(list)||!list.length)continue;const home=/^(index|InteriorWiki)\.html$/.test(file);out.push({list,url:home?(base?'':'../')+file:base+file,name:keep.get('iw-name:'+file)||(home?'첫 화면':file)})}}catch{}return out.sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}))};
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
 const show=()=>{side.hidden=false;if(narrow.matches&&!mark)try{history.pushState({memo:1},'');mark=location.href}catch{}};
 const hide=()=>{side.hidden=true;if(mark){mark='';undo=true;history.back()}},shut=()=>{hide();open.focus()};
 addEventListener('popstate',e=>{
  if(undo){undo=false;e.stopImmediatePropagation();return}
  if(mark){const same=location.href===mark;mark='';side.hidden=true;if(same)e.stopImmediatePropagation();return}
  if(e.state?.memo){e.stopImmediatePropagation();undo=true;history.back()}
 },true);
 open.onclick=()=>{if(!side.hidden){hide();return}paint();show();(side.querySelector('textarea')||side.querySelectorAll('.buttons button')[1]).focus()};
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!side.hidden)shut()});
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
/* 쉬운 설명은 결론, 할 일, 낱말 풀이를 먼저 보이고 전문가 설명은 이유와 사례까지 펼친다. 고른 방식은 모든 장에 이어진다. */
const reading=root=>{
 const a=document.getElementById('simple'),b=document.getElementById('expert');if(!a||!b)return;
 const set=(x,open=true)=>{root.classList.toggle('advanced',x);a.setAttribute('aria-pressed',String(!x));b.setAttribute('aria-pressed',String(x));if(open)root.querySelectorAll('details.why').forEach(d=>d.open=x);const f=document.getElementById('flip');if(f)f.textContent=x?'이유 접기':'이유까지 펼치기';const h=document.getElementById('modehint');if(h)h.textContent=x?'이유와 사례, 도면·기록과 대조할 항목까지 봅니다.':'결론, 할 일, 낱말 풀이를 먼저 봅니다.'};
 const flip=document.getElementById('flip');
 /* 설명을 펼치거나 접어도 읽던 자리는 그대로 둔다. */
 const turn=x=>{const at=[...root.querySelectorAll('.two,.entry[open]')].find(e=>e.getBoundingClientRect().bottom>innerHeight*.35),y=at?.getBoundingClientRect().top;set(x);keep.set('iw-mode',x?'expert':'');if(at)scrollBy({top:at.getBoundingClientRect().top-y,behavior:'instant'})};
 a.onclick=()=>turn(false);b.onclick=()=>turn(true);if(flip)flip.onclick=()=>turn(!root.classList.contains('advanced'));
 const x=keep.get('iw-mode')==='expert';set(x,x);
 let shut=[];addEventListener('beforeprint',()=>{shut=[...root.querySelectorAll('details.why:not([open])')];shut.forEach(d=>d.open=true)});addEventListener('afterprint',()=>shut.forEach(d=>d.open=false))
};
/* 좁은 화면에서는 그림이 결론 바로 뒤에 온다. 키보드와 화면 읽기 프로그램도 같은 순서로 읽게 자리를 옮긴다. */
const narrow=matchMedia('(max-width:1020px)'),flow=()=>document.querySelectorAll('.two').forEach(t=>{const see=t.querySelector('.see'),lead=t.querySelector(':scope>.say>.lead');if(see&&lead)narrow.matches?lead.after(see):t.append(see)});
flow();narrow.addEventListener('change',flow);
/* 밝은 화면으로 시작하고, 고른 화면은 이 브라우저에 남긴다. */
const root=document.documentElement,lamp=document.getElementById('look'),lit=dark=>{if(dark)root.dataset.look='dark';else delete root.dataset.look;lamp.setAttribute('aria-pressed',String(dark));lamp.title=dark?'밝은 화면으로':'어두운 화면으로'};
if(lamp){lit(root.dataset.look==='dark');lamp.onclick=()=>{const dark=root.dataset.look!=='dark';lit(dark);keep.set('iw-look',dark?'dark':'')}}
/* 좁은 화면에서 아래로 읽는 동안에는 위쪽 막대를 감춘다. */
let seen=0;addEventListener('scroll',()=>{const y=scrollY;if(Math.abs(y-seen)<12)return;document.body.classList.toggle('away',y>seen&&y>200);document.body.classList.toggle('deep',y>500);seen=y},{passive:true});
/* 마감한 집과 벽 속을 밀어서 비교한다. 처음 한 번만 짧게 열어 보이고, 손을 대면 바로 멈춘다. */
const peel=document.getElementById('peel'),knob=document.getElementById('peeler');
if(peel&&knob){
 const put=v=>{peel.style.setProperty('--v',v/100);knob.setAttribute('aria-valuetext','벽 속 '+Math.round(v)+'%')},rest=Number(knob.value);let run=0;
 const stop=()=>{cancelAnimationFrame(run);run=0};knob.oninput=()=>{stop();moved=down;put(Number(knob.value))};put(rest);
 let down=false,moved=false;const seam=peel.querySelector('.seam');
 const drag=e=>{const r=knob.getBoundingClientRect(),half=(innerWidth<=640?48:56)/2,v=Math.min(100,Math.max(0,(e.clientX-r.left-half)/(r.width-half*2)*100));moved=true;knob.value=v;put(v)};
 peel.addEventListener('pointerdown',e=>{moved=false;down=e.target===knob||e.target===seam;if(down)stop()},true);
 if(seam){seam.onpointerdown=e=>{if(e.button)return;e.preventDefault();seam.setPointerCapture(e.pointerId)};seam.onpointermove=e=>{if(seam.hasPointerCapture(e.pointerId))drag(e)}}
 peel.addEventListener('click',e=>{if(moved&&e.detail){e.preventDefault();e.stopPropagation()}},true);
 let shown=false;try{shown=!!sessionStorage.getItem('iw-peel');sessionStorage.setItem('iw-peel','1')}catch{}
 if(!shown&&!matchMedia('(prefers-reduced-motion:reduce)').matches){const from=6;put(from);let t0=0;const go=t=>{t0||=t;const k=Math.min(1,Math.max(0,(t-t0-250)/1100)),v=from+(rest-from)*(1-(1-k)**4);knob.value=v;put(v);if(k<1)run=requestAnimationFrame(go)};run=requestAnimationFrame(go)}
 const warm=k=>peel.querySelectorAll('.pin').forEach(a=>a.classList.toggle('hot',a.dataset.room===k));
 peel.addEventListener('pointerover',e=>warm(e.target.closest('[data-room]')?.dataset.room));peel.addEventListener('pointerleave',()=>warm())
}
return {store,norm,find,page,keep,clock,el,link,watch,load,chapter,everything,add,card,browser,save,memo,reading}
})();
