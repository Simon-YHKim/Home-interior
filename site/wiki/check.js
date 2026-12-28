/* 잔금 전 확인표. 적은 것은 이 브라우저에만 저장한다. 업체와 주고받는 목록은 주소의 # 뒤에 담으며 서버로 보내지 않는다.
   링크 모양: #q1… 은 업체에 보내는 목록, #a1… 은 업체의 답. 뒤는 줄인 글과 검사값 3바이트를 base64url로 적은 것이다. */
(()=>{
'use strict';
const {el,keep}=IW,id=s=>document.getElementById(s),all=(s,r=document)=>[...r.querySelectorAll(s)],root=document.documentElement;
const SITE='https://simon-yhkim.github.io/Home-interior/wiki/check.html',page=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?location.href.split('#')[0]:SITE;
const KEY='iw-check',MOST=60,HOW=['','고치겠습니다','고쳤습니다','보러 가겠습니다','상의가 필요합니다'];
const rooms=Object.create(null),item=Object.create(null);
all('.rm[data-r]').forEach(s=>{const r=Number(s.dataset.r);rooms[r]={sec:s,name:s.querySelector('h2').textContent};all('.ck',s).forEach(li=>{item[li.dataset.c]={li,room:r,name:li.querySelector('b').textContent}})});

/* 글과 날짜 */
const two=n=>String(n).padStart(2,'0'),dayOf=d=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()),today=()=>dayOf(new Date());
const isDay=s=>{if(typeof s!=='string'||!/^20\d\d-\d\d-\d\d$/.test(s))return false;const d=new Date(s+'T00:00:00');return !isNaN(d)&&dayOf(d)===s};
const say=s=>{const d=new Date(s+'T00:00:00');return (d.getMonth()+1)+'월 '+d.getDate()+'일('+'일월화수목금토'[d.getDay()]+')'};
const short=s=>s?s.slice(2).replace(/-/g,''):'',long=s=>{const t=/^\d{6}/.test(s||'')?'20'+s.slice(0,2)+'-'+s.slice(2,4)+'-'+s.slice(4,6):'';return isDay(t)?t:''};
const stamp=()=>{const d=new Date();return short(dayOf(d))+two(d.getHours())+two(d.getMinutes())};
const won=n=>(n<0?'-':'')+Math.abs(n).toLocaleString('ko-KR')+'원';

/* 링크에 담기. 한글은 2바이트, 영문과 숫자는 1바이트, 나머지는 3바이트로 줄인다. 오래된 브라우저에서도 풀리게 압축 기능은 쓰지 않는다. */
const pack=s=>{const b=[];for(let i=0;i<s.length;i++){const u=s.charCodeAt(i),k=u-0xAC00;if(u<128)b.push(u);else if(k>=0&&k<11172)b.push(128|k>>8,k&255);else b.push(255,u>>8,u&255)}return b};
const unpack=b=>{let s='';for(let i=0;i<b.length;i++){const x=b[i];if(x<128)s+=String.fromCharCode(x);else if(x<255)s+=String.fromCharCode(0xAC00+((x&127)<<8|b[++i]));else{s+=String.fromCharCode(b[i+1]<<8|b[i+2]);i+=2}}return s};
const sum=b=>{let x=2166136261;for(const v of b)x=Math.imul(x^v,16777619);return x>>>0};
const seal=(kind,data)=>{const b=pack(JSON.stringify(data)),c=sum(b);b.push(c&255,c>>8&255,c>>16&255);let s='';for(const v of b)s+=String.fromCharCode(v);return page+'#'+kind+'1'+btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
/* 붙여 넣은 글 어디에 있든 링크를 찾는다. 대화를 통째로 붙이면 여러 개일 수 있어 뒤에서부터 보고, 업체의 답을 먼저 고른다.
   ‘#a101호’처럼 링크가 아닌 글도 걸리므로 풀리는 것만 쓴다. 끝이 잘렸거나 글자가 바뀌면 검사값이 맞지 않아 bad가 된다. */
const unseal=text=>{const got=[...text.matchAll(/#([qa])1([\w-]*)/g)].reverse().map(open);return got.find(x=>!x.bad&&x.kind==='a')||got.find(x=>!x.bad)||got[0]||null};
const open=m=>{
 try{
  const b=[...atob(m[2].replace(/-/g,'+').replace(/_/g,'/'))].map(x=>x.charCodeAt(0)),t=b.splice(-3),c=sum(b);
  if(t.length<3||t[0]!==(c&255)||t[1]!==(c>>8&255)||t[2]!==(c>>16&255))throw 0;
  const data=m[1]==='q'?readList(JSON.parse(unpack(b))):readAnswer(JSON.parse(unpack(b)));
  return data&&data.items.length?{kind:m[1],data}:{kind:m[1],bad:true}
 }catch{return {kind:m[1],bad:true}}
};
/* 링크와 파일에서 온 값은 믿지 않는다. 모양과 길이를 확인하고, 화면에는 글자로만 넣는다. */
const str=(v,n)=>typeof v==='string'?v.slice(0,n):'',rows=(v,n)=>Array.isArray(v)?v.slice(0,n).filter(x=>x&&typeof x==='object'):[],whole=v=>Number.isInteger(v)&&v>0&&v<100000;
const isId=v=>typeof v==='string'&&/^[a-z0-9]{6}$/.test(v);
const cash=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.min(Math.round(v),1e12):null;
const place=(c,room,title)=>item[c]?{c:Number(c),room:item[c].room,title:''}:{c:0,room:rooms[room]?Number(room):0,title:str(title,40)};
const mark=f=>(sum(pack([f.c,f.room,f.title,f.note.trim(),f.photo.trim()].join('|')))&0xffffff).toString(36);
const nameOf=f=>rooms[f.room].name+' · '+(f.c?item[f.c].name:f.title||'그 밖의 곳');
const readList=d=>Array.isArray(d)&&isId(d[1])?{name:str(d[0],40),id:d[1],at:str(d[2],10),due:long(str(d[3],6)),
 items:rows(d[4],MOST).filter(r=>whole(r[0])).map(r=>({n:r[0],...place(r[1],r[4],r[5]),note:str(r[2],300),photo:str(r[3],40)}))}:null;
const readAnswer=d=>Array.isArray(d)&&isId(d[1])?{name:str(d[0],40),id:d[1],at:str(d[2],10),
 items:rows(d[3],MOST).filter(r=>whole(r[0])&&whole(r[1])&&HOW[r[1]]).map(r=>({n:r[0],how:r[1],date:long(str(r[2],6)),word:str(r[3],200),mark:str(r[4],8),...place(r[5],r[6],r[7])}))}:null;

/* 저장 */
const code=()=>{let s='';while(s.length<6)s+=Math.random().toString(36).slice(2);return s.slice(0,6)};
const fresh=()=>({v:1,id:code(),name:'',due:'',marks:{},fix:[],next:1,top:0,deal:null,paid:[{name:'계약금',won:null},{name:'중도금',won:null}],more:[],asked:null,docs:{},later:[],end:''});
const clean=x=>{
 if(!x||typeof x!=='object'||x.v!==1)return null;
 const o=fresh(),seen=new Set();
 if(isId(x.id))o.id=x.id;
 o.name=str(x.name,40);o.due=isDay(x.due)?x.due:'';o.end=isDay(x.end)?x.end:'';o.deal=cash(x.deal);o.asked=cash(x.asked);
 for(const c in item){const m=x.marks?.[c];if(['ok','bad','na'].includes(m))o.marks[c]=m}
 o.fix=rows(x.fix,300).filter(f=>whole(f.n)&&!seen.has(f.n)&&seen.add(f.n)).map(f=>({n:f.n,...place(f.c,f.room,f.title),note:str(f.note,300),photo:str(f.photo,40),cost:cash(f.cost),sent:str(f.sent,8),done:f.done===true,
  ans:f.ans&&whole(f.ans.how)&&HOW[f.ans.how]?{how:f.ans.how,date:isDay(f.ans.date)?f.ans.date:'',word:str(f.ans.word,200),mark:str(f.ans.mark,8),at:str(f.ans.at,10)}:null}));
 o.top=whole(x.top)?x.top:0;
 o.next=Math.max(o.top+1,whole(x.next)?x.next:1,1,...o.fix.map(f=>f.n+1));
 if(Array.isArray(x.paid))o.paid=rows(x.paid).map(p=>({name:str(p.name,40),won:cash(p.won)}));
 o.more=rows(x.more).map(p=>({name:str(p.name,60),cut:p.cut===true,said:cash(p.said),bill:cash(p.bill)}));
 all('.docs input').forEach(b=>{if(x.docs?.[b.value])o.docs[b.value]=1});
 o.later=rows(x.later,100).map(p=>({text:str(p.text,80),done:p.done===true}));
 return o
};
const told=ok=>{id('saved').textContent=ok?'적은 내용은 이 브라우저에만 저장됩니다.':'이 브라우저에는 저장하지 못했습니다. 창을 닫기 전에 ‘서류·기간’에서 내보내세요.';id('saved').classList.toggle('stop',!ok)};
const read=()=>{const raw=keep.get(KEY);if(!raw)return fresh();let o=null;try{o=clean(JSON.parse(raw))}catch{}if(o)return o;keep.set(KEY+'-old',raw);return fresh()};
let my=read(),view='0';
/* 한 번 되돌리기. 그 뒤에 무엇이든 새로 적으면 단추를 거둔다. 되돌리면서 새로 적은 글까지 지우지 않기 위해서다. */
let timer=0;
const write=()=>{id('toast').replaceChildren();told(keep.set(KEY,JSON.stringify(my)))};
const toast=(msg,back)=>{const t=id('toast');clearTimeout(timer);t.replaceChildren();el(t,'span',msg);if(back){const b=el(t,'button','되돌리기');b.type='button';b.onclick=()=>{t.replaceChildren();back()}}timer=setTimeout(()=>t.replaceChildren(),12000)};
const change=(msg,act)=>{const was=JSON.stringify(my);act();write();paint();if(msg)toast(msg,()=>{my=clean(JSON.parse(was));write();paint()})};

/* 1. 돌아보기 */
const fixOf=c=>my.fix.find(f=>f.c===Number(c)),drop=f=>{my.fix=my.fix.filter(x=>x!==f);if(f.n===my.next-1&&f.n>my.top)my.next--},plain=f=>!f.note.trim()&&!f.photo.trim()&&!f.sent&&!f.ans&&f.cost==null;
const answer=(c,v)=>{
 const was=my.marks[c],f=fixOf(c),now=was===v?'':v;
 if(now==='bad')change('',()=>{my.marks[c]='bad';if(f)f.done=false;else my.fix.push({n:my.next++,...place(c),note:'',photo:'',cost:null,sent:'',done:false,ans:null})});
 else if(was==='bad'&&f&&!plain(f)&&now==='ok')change('고친 것을 확인했다고 적었습니다.',()=>{my.marks[c]='ok';f.done=true});
 else change(f&&!plain(f)?'고칠 곳에서 '+f.n+'번을 뺐습니다.':'',()=>{if(now)my.marks[c]=now;else delete my.marks[c];if(f)drop(f)})
};
const grow=t=>{if(!t.offsetParent)return;t.style.height='auto';t.style.height=t.scrollHeight+2+'px'};
/* 고칠 곳은 번호로 다시 찾아 적는다. 다른 탭에서 기록이 바뀌면 처음에 잡은 값은 쓸모없어지기 때문이다. */
const now=n=>my.fix.find(x=>x.n===n);
const field=(box,label,f,k,type,hint)=>{const l=el(box,'label',label),i=el(l,type==='text'?'textarea':'input');if(type==='text'){i.rows=2;i.maxLength=300}else i.maxLength=40;i.value=f[k];if(hint)i.placeholder=hint;i.oninput=()=>{const g=now(f.n);if(g)g[k]=i.value;if(type==='text')grow(i);write();tally()};if(type==='text')requestAnimationFrame(()=>i.offsetParent&&grow(i));return i};
const jot=(box,f)=>{field(box,'어디가 어떤가요',f,'note','text','예) 왼쪽 아래 모서리가 2cm 벌어짐');field(box,'사진',f,'photo','','예) 싱크대 아래 2장')};
const paintWalk=()=>{
 for(const c in item){
  const {li}=item[c],m=my.marks[c]||'',f=m==='bad'?fixOf(c):null;li.dataset.m=m;
  all('.ans button',li).forEach(b=>b.setAttribute('aria-pressed',String(b.value===m)));
  all('.mk[data-c="'+c+'"]').forEach(p=>p.dataset.m=m);
  const old=li.querySelector('.jot');if(old&&!(f&&old.dataset.n===String(f.n)&&old.contains(document.activeElement)))old.remove();
  if(f&&!li.querySelector('.jot')){const box=el(null,'div',null,'jot');box.dataset.n=f.n;li.querySelector('.ans').after(box);el(box,'b','고칠 곳 '+f.n+'번');jot(box,f)}
 }
};
const night=c=>item[c].li.dataset.when==='밤',left=list=>list.filter(c=>!my.marks[c]).length;
const showRoom=(v,go)=>{
 view=v;try{sessionStorage.setItem('iw-room',v)}catch{}
 id('walk').classList.toggle('night',v==='night');
 all('.pick8 button').forEach(b=>b.setAttribute('aria-pressed',String(b.value===v)));
 for(const r in rooms)rooms[r].sec.hidden=v==='night'?!all('.ck',rooms[r].sec).some(li=>night(li.dataset.c)):r!==v;
 all('.jot textarea').forEach(t=>t.offsetParent&&grow(t));
 if(go){const y=document.querySelector('.pick8').getBoundingClientRect().top;if(y<0||go==='top')document.querySelector('.pick8').scrollIntoView({block:'start'})}
};
all('.pick8 button').forEach(b=>b.onclick=()=>showRoom(b.value));
all('.ck').forEach(li=>all('.ans button',li).forEach(b=>b.onclick=()=>answer(li.dataset.c,b.value)));
const order=Object.keys(rooms).sort((a,b)=>a-b);
order.forEach((r,i)=>{const b=rooms[r].sec.querySelector('.next'),n=order[i+1];b.textContent=n?rooms[n].name+' 보기 →':'고칠 곳 정리하기 →';b.onclick=()=>n?showRoom(n,'top'):go('fix')});

/* 2. 고칠 곳 */
const state=f=>f.done?['고친 것 확인함','done']:!f.sent?['아직 안 보냄','new']:f.sent!==mark(f)?['보낸 뒤 내용을 바꿈','late']:!f.ans?['답 기다리는 중','wait']:f.ans.mark!==f.sent?['바꾸기 전 내용에 온 답','late']:f.ans.date&&f.ans.date<today()&&f.ans.how!==2?['약속한 날이 지남','late']:[HOW[f.ans.how],f.ans.how===4?'late':'ans'];
const tally=()=>{
 const list=my.fix,n={all:list.length,sent:list.filter(f=>f.sent).length,ans:list.filter(f=>f.ans).length,done:list.filter(f=>f.done).length};
 all('.flow li').forEach(li=>{li.querySelector('span').textContent=n[li.dataset.k];li.classList.toggle('on',n[li.dataset.k]>0)});
 all('.fixes .fx').forEach(li=>{const f=list.find(x=>x.n===Number(li.dataset.n));if(!f)return;const [t,k]=state(f),s=li.querySelector('.st');s.textContent=t;s.className='st '+k});
 id('none').hidden=list.length>0;id('goSend').disabled=!list.some(f=>!f.done);
 const cs=Object.keys(item),note={walk:(cs.length-left(cs))+'/'+cs.length,fix:list.length?(n.done?n.done+'/'+n.all+' 고침':n.all+'곳'):'',pay:'',keep:Object.keys(my.docs).length+'/'+all('.docs input').length};
 all('.tab4 a').forEach(a=>a.querySelector('small').textContent=note[a.hash.slice(1)]);
 all('.pick8 button').forEach(b=>{const own=cs.filter(c=>b.value==='night'?night(c):item[c].room===Number(b.value)),l=left(own),bad=own.filter(c=>my.marks[c]==='bad').length;b.querySelector('small').textContent=(own.length-l)+'/'+own.length;b.classList.toggle('full',!l);b.classList.toggle('has',bad>0)})
};
const paintFix=()=>{
 const box=id('fixes'),map=id('spots');box.replaceChildren();
 /* 집 그림에 고칠 자리를 모아 보인다. 직접 더한 곳은 방 가운데에 차례로 놓는다. */
 if(!map.firstChild)map.append(rooms[0].sec.querySelector('.map svg').cloneNode(true));
 all('.mk',map).forEach(p=>p.remove());map.hidden=!my.fix.length;
 const {width:w,height:h}=map.querySelector('svg').viewBox.baseVal,spots=my.fix.map(f=>{const p=el(map,'span',f.n,'mk');p.style.cssText=f.c?document.querySelector('.mk[data-c="'+f.c+'"]').dataset.home:rooms[f.room].sec.dataset.home;p.dataset.m=f.done?'ok':'bad';return {p,x:parseFloat(p.style.left),y:parseFloat(p.style.top)*h/w}});
 /* 번호가 겹치면 조금씩 밀어낸다. 휴대폰 폭에서도 떨어져 보이는 간격이 그림 폭의 8%다. */
 for(let k=0;k<40;k++)spots.forEach((a,i)=>spots.slice(i+1).forEach(b=>{let dx=b.x-a.x,dy=b.y-a.y;const d=Math.hypot(dx,dy);if(d>=8)return;if(d<.1){dx=1;dy=.3}const m=(8-d)/2/(Math.hypot(dx,dy));a.x-=dx*m;a.y-=dy*m;b.x+=dx*m;b.y+=dy*m}));
 spots.forEach(({p,x,y})=>{p.style.left=Math.min(96,Math.max(4,x)).toFixed(1)+'%';p.style.top=Math.min(96,Math.max(4,y*w/h)).toFixed(1)+'%'});
 [...my.fix].sort((a,b)=>a.done-b.done||a.n-b.n).forEach(f=>{
  const li=el(box,'li',null,'fx'+(f.done?' off':''));li.dataset.n=f.n;
  const top=el(li,'div',null,'nm');el(top,'i',f.n);el(top,'b',nameOf(f));el(top,'small','','st');
  const grid=el(li,'div',null,'jot');jot(grid,f);
  const cost=el(el(grid,'label','예상 수리비 (나만 보기)'),'input');money(cost,f.cost,v=>{const g=now(f.n);if(g)g.cost=v;write();paintPay()});
  if(f.ans){const a=el(li,'div',null,'reply');el(a,'b','업체 답');el(a,'span',HOW[f.ans.how]+(f.ans.date?' · '+say(f.ans.date):''));if(f.ans.word)el(a,'p',f.ans.word)}
  const bar=el(li,'div',null,'buttons'),ok=el(bar,'button',f.done?'다시 고칠 곳으로':'고친 것 확인함'),out=el(bar,'button','빼기');ok.type=out.type='button';
  ok.onclick=()=>change(f.done?'':f.n+'번을 고쳤다고 적었습니다.',()=>{f.done=!f.done;if(f.c)my.marks[f.c]=f.done?'ok':'bad'});
  out.onclick=()=>change(f.n+'번을 뺐습니다.',()=>{drop(f);if(f.c)delete my.marks[f.c]});
  out.setAttribute('aria-label',f.n+'번 빼기')
 })
};
id('addFix').onclick=()=>{const name=id('addName').value.trim();if(!name){id('addName').focus();return}change('',()=>my.fix.push({n:my.next++,c:0,room:Number(id('addRoom').value),title:name,note:'',photo:'',cost:null,sent:'',done:false,ans:null}));id('addName').value='';all('.fx:not(.off) textarea').at(-1)?.focus()};

/* 3. 돈 맞추기 */
const digits=s=>{const d=s.replace(/\D/g,'').slice(0,12);return d?Number(d):null};
function money(i,v,set){i.inputMode='numeric';i.autocomplete='off';i.placeholder='원';i.value=v==null?'':v.toLocaleString('ko-KR');let was=v;i.oninput=e=>{let s=i.value,at=i.selectionEnd;/* 쉼표만 지웠으면 그 앞의 숫자를 지운다 */if(e.inputType==='deleteContentBackward'&&at&&digits(s)===was){s=s.slice(0,at-1)+s.slice(at);at--}const n=was=digits(s),tail=s.length-at;i.value=n==null?'':n.toLocaleString('ko-KR');at=Math.max(0,i.value.length-tail);i.setSelectionRange(at,at);set(n)}}
const count=()=>{
 const real=m=>{const v=m.bill??m.said;return v==null?null:m.cut?-v:v},paid=my.paid.reduce((a,p)=>a+(p.won||0),0),extra=my.more.reduce((a,m)=>a+(real(m)||0),0),open=my.fix.filter(f=>!f.done);
 const rest=(my.deal||0)+extra-paid,cost=open.reduce((a,f)=>a+(f.cost||0),0);
 return {paid,extra,rest,cost,hold:Math.min(cost,Math.max(rest,0)),free:open.filter(f=>f.cost==null).length,odd:my.more.filter(m=>m.said!=null&&m.bill!=null&&m.said!==m.bill),blank:my.more.filter(m=>m.said==null&&m.bill==null)}
};
const label=m=>m.name.trim()||'이름을 안 적은 항목';
const paintPay=()=>{
 const s=count(),box=id('sums'),out=id('gaps'),whole=s.paid+Math.max(s.rest,0),part=v=>whole?v/whole*100:0,line=(k,v,cl)=>{const d=el(box,'div',null,cl);el(d,'dt',k);el(d,'dd',v)};
 const [p,n,h]=all('#bar1 i');p.style.width=part(s.paid)+'%';h.style.width=part(s.hold)+'%';n.style.width=whole?Math.max(0,100-part(s.paid)-part(s.hold)).toFixed(3)+'%':'0%';
 box.replaceChildren();out.replaceChildren();id('bar1').hidden=!whole;
 const tell=(t,cl)=>el(out,'p',t,cl);
 if(my.deal==null){tell('계약 금액을 적으면 잔금을 계산합니다.');id('askPay').hidden=!s.odd.length&&!s.blank.length;return}
 line('계약 금액',won(my.deal));if(s.extra)line('바뀐 금액',(s.extra>0?'+':'')+won(s.extra));line('이미 낸 돈',won(s.paid),'p');line('계산한 잔금',won(s.rest),'big');
 if(s.cost){line('이 가운데 고칠 곳의 예상 수리비',won(s.cost),'h')}
 if(s.rest<0)tell('낸 돈이 계약 금액과 바뀐 금액을 더한 것보다 많습니다. 적은 내용을 다시 확인하세요.','warn');
 if(my.asked!=null){const g=my.asked-s.rest;tell(g?'업체가 말한 잔금이 '+won(Math.abs(g))+(g>0?' 더 많습니다. 어떤 항목인지 물어보세요.':' 더 적습니다. 빠진 항목이 있는지 확인하세요.'):'업체가 말한 잔금과 같습니다.',g?'warn':'good')}
 s.odd.forEach(m=>tell(label(m)+': 정산내역서가 들은 금액보다 '+won(Math.abs(m.bill-m.said))+(m.bill>m.said?' 많습니다.':' 적습니다.'),'warn'));
 if(s.blank.length)tell('금액을 모르는 항목이 '+s.blank.length+'개 있습니다. 계산에는 넣지 않았습니다.','warn');
 if(s.cost>s.rest&&s.rest>0)tell('예상 수리비가 계산한 잔금보다 큽니다.','warn');
 if(s.free&&s.cost)tell('수리비를 적지 않은 고칠 곳이 '+s.free+'곳 있습니다.');
 id('askPay').hidden=!s.odd.length&&!s.blank.length
};
const paintRows=()=>{
 const line=(box,list,m,hint)=>{const li=el(box,'li'),name=el(li,'input',null,'name');name.maxLength=60;name.value=m.name;name.placeholder=hint;name.setAttribute('aria-label',hint);name.oninput=()=>{m.name=name.value;write();paintPay()};const x=el(null,'button','빼기','x');x.type='button';x.onclick=()=>change('항목을 뺐습니다.',()=>list.splice(list.indexOf(m),1));return {li,x}};
 const paid=id('paid'),more=id('more');paid.replaceChildren();more.replaceChildren();
 my.paid.forEach(p=>{const {li,x}=line(paid,my.paid,p,'낸 돈 이름'),i=el(li,'input');i.setAttribute('aria-label',(p.name||'낸 돈')+' 금액');money(i,p.won,v=>{p.won=v;write();paintPay()});li.append(x)});
 my.more.forEach(m=>{const {li,x}=line(more,my.more,m,'바뀐 것'),k=el(li,'select');li.className='wide';k.setAttribute('aria-label','더할지 뺄지');k.add(new Option('늘어난 금액','0'));k.add(new Option('줄어든 금액','1'));k.value=m.cut?'1':'0';k.onchange=()=>{m.cut=k.value==='1';write();paintPay()};
  [['들은 금액','said'],['정산내역서 금액','bill']].forEach(([t,f])=>{const i=el(el(li,'label',t),'input');money(i,m[f],v=>{m[f]=v;write();paintPay()})});li.append(x)});
 money(id('deal'),my.deal,v=>{my.deal=v;write();paintPay()});money(id('asked'),my.asked,v=>{my.asked=v;write();paintPay()})
};
id('addPaid').onclick=()=>{change('',()=>my.paid.push({name:'',won:null}));all('#paid .name').at(-1).focus()};
id('addMore').onclick=()=>{change('',()=>my.more.push({name:'',cut:false,said:null,bill:null}));all('#more .name').at(-1).focus()};
id('askPay').onclick=async()=>{const s=count();openSend('정산 내용 물어보기','복사해서 업체 대화방에 붙여 넣으세요.',['잔금을 내기 전에 확인하고 싶은 항목입니다.',...s.odd.map(m=>'- '+label(m)+': '+won(m.said)+'으로 들었는데 정산내역서에는 '+won(m.bill)+'으로 적혀 있습니다. 차이가 나는 이유를 알려 주세요.'),...s.blank.map(m=>'- '+label(m)+': 금액을 아직 듣지 못했습니다. 얼마인지 알려 주세요.')].join('\n'))};

/* 4. 서류와 기간 */
const paintKeep=()=>{
 all('.docs input').forEach(b=>b.checked=!!my.docs[b.value]);id('end').value=my.end;
 all('.terms3 li').forEach(li=>{const s=li.querySelector('small');if(!my.end){s.textContent='';return}const [y,m,d]=my.end.split('-').map(Number);const to=y+Number(li.dataset.y);s.textContent=to+'년 '+m+'월 '+Math.min(d,new Date(to,m,0).getDate())+'일 전에 알리세요'});
 const box=id('later');box.replaceChildren();my.later.forEach(p=>{const li=el(box,'li'),l=el(li,'label',null,'finish'),b=el(l,'input'),x=el(li,'button','빼기','x');b.type='checkbox';b.checked=p.done;el(l,'span',p.text);x.type='button';x.setAttribute('aria-label',p.text+' 빼기');b.onchange=()=>{p.done=b.checked;write()};x.onclick=()=>change('할 일을 뺐습니다.',()=>my.later.splice(my.later.indexOf(p),1))})
};
all('.docs input').forEach(b=>b.onchange=()=>{if(b.checked)my.docs[b.value]=1;else delete my.docs[b.value];write();tally()});
id('end').onchange=()=>{my.end=isDay(id('end').value)?id('end').value:'';write();paintKeep()};
id('goLater').onclick=()=>{const t=id('addLater').value.trim();if(t)change('',()=>my.later.push({text:t,done:false}));id('addLater').value='';id('addLater').focus()};
[['addName','addFix'],['addLater','goLater']].forEach(([a,b])=>id(a).addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();id(b).click()}}));
id('out').onclick=()=>IW.save('InteriorWiki_Check_'+short(today())+'.json',JSON.stringify(my,null,1),'application/json');
id('cprint').onclick=()=>print();
id('wipe').onclick=()=>{const b=id('wipe');if(b.dataset.sure){delete b.dataset.sure;b.textContent='모두 비우기';change('모두 비웠습니다.',()=>{my=fresh()})}else{b.dataset.sure=1;b.textContent='한 번 더 누르면 비웁니다';setTimeout(()=>{delete b.dataset.sure;b.textContent='모두 비우기'},5000)}};

/* 보내기 창. 공유 창을 열 수 없으면 복사하고, 복사도 막히면 글을 직접 고르게 한다. */
let sent=null;
const openSend=(title,hint,text,opt={})=>{const d=id('send');sent=opt.done||null;id('sendT').textContent=title;id('sendP').textContent=hint;id('sendTo').hidden=!opt.form;id('sendText').value=text;id('sendMsg').textContent='';id('share').hidden=!navigator.share;id('copy').classList.toggle('major',!navigator.share);if(!d.open)d.showModal()};
const gone=msg=>{id('sendMsg').textContent=msg;sent?.()};
id('share').onclick=async()=>{try{await navigator.share({text:id('sendText').value});gone('보냈으면 이 창을 닫으세요.')}catch(e){if(e.name!=='AbortError')id('sendMsg').textContent='공유 창을 열지 못했습니다. ‘메시지 복사’를 누르세요.'}};
id('copy').onclick=async()=>{const t=id('sendText');let ok=false;try{await navigator.clipboard.writeText(t.value);ok=true}catch{t.focus();t.select();try{ok=document.execCommand('copy')}catch{}}ok?gone('복사했습니다. 대화방에 붙여 넣으세요.'):id('sendMsg').textContent='복사하지 못했습니다. 위 글을 길게 눌러 직접 복사하세요.'};
id('shut').onclick=()=>id('send').close();
/* 60곳이 넘으면 아직 안 보낸 곳부터 담는다. */
const toSend=()=>{const l=my.fix.filter(f=>!f.done);return l.length>MOST?l.sort((a,b)=>(a.sent===mark(a))-(b.sent===mark(b))||a.n-b.n).slice(0,MOST).sort((a,b)=>a.n-b.n):l};
const listText=l=>{const url=seal('q',[my.name,my.id,stamp(),short(my.due),l.map(f=>f.c?[f.n,f.c,f.note.trim(),f.photo.trim()]:[f.n,0,f.note.trim(),f.photo.trim(),f.room,f.title])]);
 return '안녕하세요. '+(my.name?my.name+' ':'')+'고칠 곳 '+l.length+'곳을 보냅니다.'+(my.due?' '+say(my.due)+'까지 답 부탁드립니다.':'')+'\n\n'+l.map(f=>f.n+'. '+nameOf(f)+(f.note.trim()?': '+f.note.trim():'')+(f.photo.trim()?' (사진: '+f.photo.trim()+')':'')).join('\n')+'\n\n아래 링크에서 항목마다 답을 골라 주세요. 앱이나 로그인은 필요 없습니다. 답을 고른 뒤 만들어지는 메시지를 이 대화방에 보내 주시면 됩니다.\n'+url};
id('goSend').onclick=()=>{const n=my.fix.filter(f=>!f.done).length,l=toSend(),bare=l.filter(f=>!f.note.trim()).map(f=>f.n+'번');id('sendName').value=my.name;id('sendDue').value=my.due;my.top=Math.max(my.top,...l.map(f=>f.n));write();
 /* 보낸 번호와 그때의 내용을 기억한다. 같은 창에서 두 번 복사해도 한 번만 적는다. */
 const key=my.id,batch=l.map(f=>[f.n,mark(f)]);
 const done=()=>{if(my.id!==key||!batch.length)return;batch.forEach(([n,m])=>{const f=now(n);if(f)f.sent=m});batch.length=0;write();tally()};
 openSend('고칠 곳 '+Math.min(n,MOST)+'곳 보내기',(n>MOST?'한 번에 '+MOST+'곳까지 보냅니다. 보낸 뒤 이 단추를 다시 누르면 나머지가 나옵니다. ':'')+(bare.length?'어디가 어떤지 적지 않은 곳이 있습니다('+bare.join(', ')+'). 적어 두면 업체가 다시 묻지 않습니다. ':'')+'업체 대화방에 이 메시지를 보낸 뒤, 사진은 ‘3번’처럼 항목 번호와 함께 따로 보내세요.',listText(l),{form:true,done});
['sendName','sendDue'].forEach(k=>id(k).oninput=()=>{my.name=id('sendName').value.trim();my.due=isDay(id('sendDue').value)?id('sendDue').value:'';write();id('sendText').value=listText(l)})
};

/* 받기 창. 업체 답과 내보낸 기록을 같은 칸에서 받는다. */
let ready=null;
const openTake=(back,text='')=>{const d=id('take');id('takeT').textContent=back?'기록 가져오기':'업체 답 링크 넣기';id('takeP').textContent=back?'내보낸 기록 파일을 고르거나 그 내용을 붙여 넣으세요.':'업체가 보낸 메시지를 통째로 붙여 넣으세요.';id('takeF').hidden=!back;id('takeText').value=text;id('takeFile').value='';look();if(!d.open)d.showModal()};
const look=()=>{
 const text=id('takeText').value.replace(/^\ufeff/,'').trim(),list=id('takeList'),ok=id('takeOk'),tell=t=>{id('takeMsg').textContent=t};list.replaceChildren();ok.hidden=true;ready=null;tell('');if(!text)return;
 let o=null;try{o=clean(JSON.parse(text))}catch{}
 const link=o?null:unseal(text);
 if(!link){
  if(!o){tell('업체 답이나 내보낸 기록을 찾지 못했습니다. 링크가 들어 있는 메시지를 통째로 복사했는지 확인하세요.');return}
  tell('방에서 확인한 항목 '+Object.keys(o.marks).length+'개, 고칠 곳 '+o.fix.length+'곳이 들어 있습니다. 지금 적힌 내용은 이 기록으로 바뀝니다.');ok.textContent='이 기록으로 바꾸기';ok.hidden=false;ready=()=>change('기록을 가져왔습니다.',()=>{my=o});return
 }
 if(link.bad){tell('링크가 중간에 잘렸거나 글자가 바뀌었습니다. 메시지를 통째로 다시 복사하거나 업체에 다시 보내 달라고 하세요.');return}
 if(link.kind==='q'){tell('이 링크는 업체에 보내는 목록입니다. 업체가 돌려보낸 답을 붙여 넣으세요.');return}
 const a=link.data;if(a.id!==my.id){tell('다른 확인표에 온 답입니다. 이 확인표에는 넣을 수 없습니다.');return}
 const use=[];a.items.forEach(r=>{const f=my.fix.find(x=>x.n===r.n),li=el(list,'li');el(li,'b',r.n+'번 '+nameOf(f||r));el(li,'span',HOW[r.how]+(r.date?' · '+say(r.date):'')+(r.word?' · '+r.word:''));
  const no=!f?'목록에서 뺀 곳이라 넣지 않습니다.':f.c!==r.c||!f.c&&(f.room!==r.room||f.title!==r.title)?'지금 이 번호는 다른 고칠 곳입니다. 넣지 않습니다.':f.ans&&f.ans.at>a.at?'더 나중에 온 답이 이미 있어 넣지 않습니다.':'';if(no)el(li,'small',no);else{use.push([f,r]);if(r.mark!==mark(f))el(li,'small','보낸 뒤 적은 내용이 바뀌었습니다. 답을 넣은 다음 다시 물어보세요.')}});
 if(!use.length){tell('새로 넣을 답이 없습니다.');return}
 tell('업체 답 '+use.length+'개를 넣을 수 있습니다.');ok.textContent='답 '+use.length+'개 넣기';ok.hidden=false;ready=()=>change('업체 답 '+use.length+'개를 넣었습니다.',()=>use.forEach(([was,r])=>{const f=now(was.n);if(!f)return;f.ans={how:r.how,date:r.date,word:r.word,mark:r.mark,at:a.at};if(!f.sent||r.mark===mark(f))f.sent=r.mark}))
};
id('goTake').onclick=()=>openTake(false);id('goIn').onclick=()=>openTake(true);id('takeText').oninput=look;id('takeShut').onclick=()=>id('take').close();
id('takeOk').onclick=()=>{const act=ready;id('take').close();act?.()};
id('takeFile').onchange=async()=>{const f=id('takeFile').files[0];if(!f)return;if(f.size>1e6){id('takeMsg').textContent='파일이 너무 큽니다. 이 확인표에서 내보낸 파일인지 확인하세요.';return}id('takeText').value=await f.text();look()};

/* 업체 화면. 같은 방 그림 위에 고칠 곳의 번호를 놓고 바로 아래에서 답을 받는다. */
const box=id('guest'),back=()=>{const a=el(null,'a','확인표로 돌아가기');a.href='#fix';return a};
const broken=()=>{box.replaceChildren();el(box,'h1','링크가 잘렸습니다');el(box,'p','메시지를 길게 눌러 통째로 복사한 뒤 브라우저 주소창에 링크를 붙여 넣으세요. 그래도 열리지 않으면 보낸 사람에게 링크를 다시 달라고 하세요.','lede');el(box,'p').append(back())};
const kakao=/KAKAOTALK/i.test(navigator.userAgent);
let syncAnswer=null;
const guestList=d=>{
 const key='iw-answer:'+d.id,draw=[];
 const load=()=>{try{const o=JSON.parse(keep.get(key));if(o&&typeof o==='object'&&!Array.isArray(o))return o}catch{}return null};
 let draft=load()||{};
 const mine=f=>{const x=draft[f.n];return x&&x.mark===mark(f)?x:null},got=()=>d.items.filter(f=>mine(f)?.how);
 box.replaceChildren();el(box,'h1','고칠 곳 '+d.items.length+'곳');
 el(box,'p',[d.name,long(d.at)&&say(long(d.at))+'에 보냄',d.due&&say(d.due)+'까지 답해 주세요'].filter(Boolean).join(' · '),'from');
 el(box,'p','그림에서 자리를 보고 항목마다 답을 고르세요. 다 고르면 아래의 ‘답 메시지 만들기’를 누르고, 나온 메시지를 고객 대화방에 보내 주세요.','lede');
 if(d.id===my.id&&my.fix.length)el(box,'p','업체가 볼 화면을 미리 보고 있습니다. ','sub').append(back());
 const bar=el(null,'div',null,'sendbar'),num=el(bar,'span'),go=el(bar,'button','답 메시지 만들기','major');go.type='button';num.setAttribute('role','status');
 const refresh=()=>{const n=got().length;num.textContent=d.items.length+'곳 중 '+n+'곳 답함';go.disabled=!n};
 order.map(Number).forEach(r=>{
  const own=d.items.filter(f=>f.room===r);if(!own.length)return;
  const sec=el(box,'section',null,'rm'),see=el(sec,'div',null,'see'),map=el(see,'div',null,'map'),right=el(sec,'div',null,'say');map.append(rooms[r].sec.querySelector('.map svg').cloneNode(true));
  el(right,'h2',rooms[r].name);const ol=el(right,'ol',null,'cks');
  own.forEach(f=>{
   const pin=f.c&&rooms[r].sec.querySelector('.mk[data-c="'+f.c+'"]'),li=el(ol,'li',null,'ck'),top=el(li,'div',null,'nm'),current=()=>mine(f)||{how:0,date:'',word:'',mark:mark(f)};li.id='q'+f.n;
   let dot=null;if(pin){dot=el(map,'span',f.n,'mk');dot.style.cssText=pin.style.cssText}
   el(top,'i',f.n);el(top,'b',f.c?item[f.c].name:f.title||'그 밖의 곳');if(f.note)el(li,'p',f.note,'memo');if(f.photo)el(li,'p','사진: '+f.photo,'fine');if(f.c)el(li,'p','확인한 기준: '+item[f.c].li.querySelector('.judge .ok dd').textContent,'fine');
   const four=el(li,'div',null,'ans four'),more=el(li,'div',null,'jot');four.setAttribute('role','group');four.setAttribute('aria-label',f.n+'번 답');
   const dl=el(more,'label'),dt=el(dl,'span'),di=el(dl,'input');di.type='date';const wl=el(more,'label',null,'full'),wt=el(wl,'span'),wi=el(wl,'input');wi.maxLength=200;
   /* 다른 탭에서 적은 답을 덮어쓰지 않게 최신 기록에서 바뀐 칸만 고친다. */
   const put=(k,v)=>{draft=load()||draft;const x=current();x[k]=k==='how'&&x.how===v?0:v;draft[f.n]=x;keep.set(key,JSON.stringify(draft));show();refresh()};
   const show=()=>{const x=current(),a=document.activeElement;
    /* 쓰고 있는 칸은 그대로 두고 초점을 옮기면 다시 맞춘다. */
    if(a!==di)di.value=x.date;if(a!==wi)wi.value=x.word;
    all('button',four).forEach((b,i)=>b.setAttribute('aria-pressed',String(x.how===i+1)));more.hidden=!x.how&&a!==di&&a!==wi;dl.hidden=x.how===4&&a!==di;dt.textContent=x.how===2?'고친 날':x.how===3?'가는 날':'고칠 날';wt.textContent=x.how===4?'상의할 내용':'덧붙일 말';wi.placeholder=x.how===4?'':'따로 드는 비용이 있으면 금액도 적어 주세요';if(dot)dot.dataset.m=x.how?'ok':''};
   HOW.slice(1).forEach((t,i)=>{const b=el(four,'button',t);b.type='button';b.onclick=()=>put('how',i+1)});
   di.onchange=()=>put('date',isDay(di.value)?di.value:'');wi.oninput=()=>put('word',wi.value);
   di.onblur=wi.onblur=show;draw.push(show);show()
  })
 });
 box.append(bar);refresh();
 syncAnswer=k=>{if(k!==key&&k!==null)return;draft=load()||{};draw.forEach(show=>show());refresh()};
 go.onclick=()=>{const l=got(),url=seal('a',[d.name,d.id,stamp(),l.map(f=>{const x=mine(f),r=[f.n,x.how,x.how===4?'':short(x.date),x.word.trim(),x.mark,f.c];return f.c?r:[...r,f.room,f.title]})]),miss=d.items.length-l.length;
  openSend('답 보내기',(miss?'아직 답하지 않은 곳이 '+miss+'곳 있습니다. 지금 보내고 나중에 다시 보내도 됩니다. ':'')+'이 메시지를 고객에게 보내야 답이 전달됩니다.',
   (d.name?d.name+' ':'')+'고칠 곳 답입니다.\n\n'+l.map(f=>{const x=mine(f);return f.n+'. '+nameOf(f)+': '+HOW[x.how]+(x.date&&x.how!==4?' '+say(x.date):'')+(x.word.trim()?' ('+x.word.trim()+')':'')}).join('\n')+'\n\n확인표를 적은 브라우저에서 아래 링크를 열거나, 이 메시지를 통째로 ‘업체 답 링크 넣기’에 붙여 넣으세요.\n'+url)}
};
/* 답 링크를 열었는데 이 브라우저에 확인표가 없을 때. 카톡 안의 브라우저는 크롬이나 사파리와 저장소가 다르다. */
const guestAnswer=(d,raw)=>{
 box.replaceChildren();el(box,'h1','업체 답 '+d.items.length+'개');el(box,'p',[d.name,long(d.at)&&say(long(d.at))+'에 보냄'].filter(Boolean).join(' · '),'from');
 const n=el(box,'div',null,'gate');el(n,'b','이 브라우저에는 이 답을 넣을 확인표가 없습니다');el(n,'p','카톡 안에서 열었거나 다른 기기에서 확인표를 적었을 수 있습니다. 답을 복사한 뒤 확인표를 적은 브라우저에서 ‘고칠 곳’의 ‘업체 답 링크 넣기’에 붙여 넣으세요.');
 const bar=el(n,'div',null,'buttons'),c=el(bar,'button','답 복사','major');c.type='button';c.onclick=()=>openSend('답 복사','확인표를 적은 브라우저의 ‘업체 답 링크 넣기’에 붙여 넣으세요.',page+raw);
 if(kakao){const o=el(bar,'a','기본 브라우저로 열기','golink');o.href='kakaotalk://web/openExternal?url='+encodeURIComponent(page+raw)}
 const ul=el(box,'ul',null,'lines got');d.items.forEach(r=>{const li=el(ul,'li');el(li,'b',r.n+'번 '+nameOf(r));el(li,'span',HOW[r.how]+(r.date?' · '+say(r.date):''));if(r.word)el(li,'p',r.word)});
 el(box,'p').append(back())
};

/* 주소에 맞는 화면 */
const PANES=['walk','fix','pay','keep'];let memo=false;
const paint=()=>{paintWalk();paintFix();paintRows();paintPay();paintKeep();tally()};
const route=()=>{
 syncAnswer=null;
 const h=location.hash,link=/^#[qa]1/.test(h)?unseal(h):null;
 if(link&&!link.bad&&link.kind==='a'&&link.data.id===my.id&&my.fix.length){root.classList.remove('guest');history.replaceState(null,'','#fix');route();openTake(false,page+h);return}
 root.classList.toggle('guest',!!link);document.title=(link?link.bad?'링크가 잘렸습니다':link.kind==='q'?'고칠 곳':'업체 답':'잔금 전 확인표')+' · InteriorWiki';
 if(link){link.bad?broken():link.kind==='q'?guestList(link.data):guestAnswer(link.data,h);scrollTo(0,0);return}
 box.replaceChildren();if(!memo){memo=true;IW.memo()}
 const li=/^#c\d+$/.test(h)?id(h.slice(1)):null,pane=PANES.includes(h.slice(1))?h.slice(1):'walk';
 paint();PANES.forEach(p=>id(p).classList.toggle('on',p===pane));all('.tab4 a').forEach(a=>a.hash.slice(1)===pane?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 all('.pane.on textarea').forEach(grow);
 if(li){const r=String(item[li.dataset.c].room);if(view!=='night'||!night(li.dataset.c))showRoom(r);li.scrollIntoView({block:'center'});li.classList.remove('here');void li.offsetWidth;li.classList.add('here')}
};
const go=p=>{history.pushState(null,'','#'+p);route();const t=document.querySelector('.tab4');if(t.getBoundingClientRect().top<0)t.scrollIntoView({block:'start'})};
all('.tab4 a').forEach(a=>a.onclick=e=>{e.preventDefault();go(a.hash.slice(1))});
addEventListener('hashchange',route);addEventListener('popstate',route);
/* 다른 탭에서 바꾼 것을 따라간다. 오래된 화면이 새 기록을 덮어쓰지 않게 한다. */
const sync=()=>{id('toast').replaceChildren();my=read();paint();if(id('take').open)look()};
addEventListener('storage',e=>{if(e.key===KEY||e.key===null)sync();syncAnswer?.(e.key)});addEventListener('pageshow',e=>{if(e.persisted){sync();syncAnswer?.(null)}});
addEventListener('beforeprint',()=>{id('own').classList.add('every');all('.jot textarea').forEach(grow)});addEventListener('afterprint',()=>id('own').classList.remove('every'));
id('own').classList.add('live');
try{const v=sessionStorage.getItem('iw-room');if(v==='night'||rooms[v])view=v}catch{}
showRoom(view);route();if(!keep.set('iw-try','1'))told(false);else keep.set('iw-try','')
})();
