(()=>{
 'use strict';
 const {el,link,norm,keep}=IW;
 const root=document.getElementById('tool');
 if(!root||!root.querySelector('#br-filter'))return;
 const get=id=>document.getElementById('br-'+id);
 const all=(selector,parent=root)=>[...parent.querySelectorAll(selector)];
 const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
 function button(parent,text,click){
  const b=el(parent,'button',text);b.type='button';b.onclick=click;return b
 }

 const chips=all('.pick [data-cat]'),query=get('q'),free=get('free'),park=get('park');
 const country=get('country'),submap=get('submap'),districts=submap.querySelector('div');
 const fold=get('fold'),summary=fold.querySelector('summary'),wide=matchMedia('(min-width:800px)');
 const provinces='인천 서울 경기 강원 충남 세종 충북 경북 전북 대전 대구 울산 광주·전남 . 경남 부산 제주'.split(' ');
 const seoul=('. . . 강북구 도봉구 노원구 . '+
  '. 은평구 종로구 성북구 동대문구 중랑구 . '+
  '마포구 서대문구 중구 용산구 성동구 광진구 강동구 '+
  '강서구 양천구 영등포구 동작구 서초구 강남구 송파구 '+
  '. 구로구 금천구 관악구').split(' ');
 const catalog=new Map(),places=[];
 const hashCat=()=>chips.find(b=>b.dataset.cat===location.hash.slice(1))?.dataset.cat||'';
 let cat=hashCat(),area='',district='';

 // 주소와 안내는 본문에서 한 번만 읽는다.
 function mapAddress(addr){
  return addr.split(/[,，]/)[0].replace(/\s*\(?\s*(?:지하\s*|지상\s*|B\s*)?\d+\s*층.*$/i,'').trim()
 }
 const categories=all('.br-cat').map(section=>{
  const title=section.querySelector('h2'),key=title.id;
  const shops=all('.br-list>li',section).map(node=>{
   const heading=node.querySelector('h3'),shop=heading.textContent;
   const words=norm([shop,node.querySelector('p').textContent,title.textContent].join('|'));
   const rows=all('li[data-i]',node).map(row=>{
    const id=row.dataset.i,group=row.dataset.a,[region,city='']=group.split(' ');
    const branch=row.querySelector('b')?.textContent||shop;
    const name=norm(branch).includes(norm(shop).slice(0,3))?branch:shop+' '+branch;
    const addr=row.querySelector('span').textContent;
    const info=Object.fromEntries(all('dd',row).map(dd=>[dd.previousElementSibling.textContent,dd.textContent]));
    const address=mapAddress(addr);
    const route=address&&'https://map.naver.com/p/search/'+encodeURIComponent(address);
    if(route)link(row,'지도에서 보기',route);
    const save=button(row,'가 볼 곳에 담기',()=>toggle(id));
    save.setAttribute('aria-label',name+' 가 볼 곳에 담기');
    const p={id,key,row,group,region,city,name,addr,info,save,
     text:words+'|'+norm([branch,group,addr].join('|')),
     free:norm(info.예약)==='예약없이',parking:row.hasAttribute('data-p'),map:route,rough:row.dataset.g?.endsWith('~')};
    if(row.dataset.g){
     [p.lon,p.lat]=row.dataset.g.replace('~','').split(',').map(Number);
     p.x=(p.lon-124.5)*897.15;p.y=(38.7-p.lat)*1113.2
    }
    places.push(p);if(!catalog.has(id))catalog.set(id,p);
    return p
   });
   return {node,heading,words,rows}
  });
  const more=button(null,'',()=>{
   const first=shops.find(s=>s.node.hidden&&s.match);
   entry.expanded=true;draw();
   if(first){first.heading.tabIndex=-1;first.heading.focus()}
  });
  section.querySelector('.br-list').after(more);
  const entry={section,key,shops,more,expanded:false};
  return entry
 });

 function layout(){
  const active=document.activeElement;
  if(wide.matches){
   fold.open=true;summary.hidden=true;
   if(active===summary)country.querySelector('button:not(:disabled)')?.focus()
  }else{
   summary.hidden=false;
   if(fold.contains(active)&&active!==summary)summary.focus();
   fold.open=false
  }
 }
 wide.addEventListener('change',layout);

 // 한 전시장을 여러 종류에 실은 경우가 있어 번호로 한 번만 센다.
 function countBy(rows,field){
  const counts=new Map();
  const seen=new Set();
  for(const p of rows)if(p[field]&&!seen.has(p.id)){seen.add(p.id);counts.set(p[field],(counts.get(p[field])||0)+1)}
  return counts
 }
 function cells(parent,names,counts,cols,selected,choose){
  const active=parent.contains(document.activeElement)?document.activeElement.value:null;
  const max=Math.max(1,...counts.values());
  parent.replaceChildren();
  names.forEach((name,i)=>{
   if(name==='.')return;
   const n=counts.get(name)||0;
   const label=cols===7&&name!=='중구'?name.replace(/구$/,''):name;
   const b=button(parent,null,()=>choose(name));b.value=name;
   el(b,'span',label);el(b,'b',n+'곳');
   b.setAttribute('aria-label',name+' '+n+'곳');
   b.disabled=!n;press(b,selected===name);
   if(cols){
    b.style.gridColumn=String(i%cols+1);b.style.gridRow=String(Math.floor(i/cols)+1);
    if(n)b.dataset.level=String(Math.ceil(n/max*4))
   }
   if(active===name&&!b.disabled)b.focus({preventScroll:true})
  })
 }
 // 핀 지도는 지금 고른 조건에 맞는 전시장만 보여 준다. 지역을 고르면 그 지역으로 옮긴다.
 // '가 볼 곳만'을 켜면 조건과 상관없이 담은 곳만 보여 주고, 조건을 바꾸면 끈다.
 let shownArea='',matched=[],mine=false,asked='',hold=false;
 function drawPins(matches=matched){
  matched=matches;const seen=new Set(),saved=list.map(id=>catalog.get(id)).filter(Boolean);
  mine=mine&&saved.length>0;press(get('mine'),mine);get('mine').hidden=!saved.length;
  const visible=mine?saved:matches.filter(p=>(!area||p.region===area)&&(!district||p.city===district)&&!seen.has(p.id)&&seen.add(p.id));
  const now=mine?'mine':area+'|'+district,move=now===shownArea?'':mine||area?'fit':'all';
  shownArea=now;pinmap.show(visible,move,mine?'가 볼 곳 ':'')
 }
 function drawMap(matches){
  const counts=countBy(matches,'region');
  const names=provinces.concat([...counts.keys()].filter(k=>!provinces.includes(k)));
  cells(country,names,counts,4,area,name=>{
   area=area===name?'':name;district='';draw()
  });
  const cities=countBy(matches.filter(p=>p.region===area),'city');
  if(district&&!cities.has(district))cities.set(district,0);
  submap.hidden=!area||(!cities.size&&area!=='서울');
  if(submap.hidden){districts.replaceChildren();return}
  submap.querySelector('h3').textContent=area+(area==='서울'?' 구 고르기':' 시군구 고르기');
  const isSeoul=area==='서울';
  districts.className=isSeoul?'br-map br-seoul':'br-areas';
  const namesInArea=isSeoul?seoul:[...cities.keys()].sort((a,b)=>cities.get(b)-cities.get(a)||a.localeCompare(b,'ko'));
  cells(districts,namesInArea,cities,isSeoul?7:0,district,name=>{
   district=district===name?'':name;draw()
  })
 }
 function draw(){
  const q=norm(query.value),matches=[];
  const shopNames=new Set(),placeIds=new Set(),ask=[cat,q,free.checked,park.checked,area,district].join('|');
  if(ask!==asked){asked=ask;mine=mine&&hold}
  for(const b of chips)press(b,b.dataset.cat===cat);
  for(const c of categories){
   const selected=!cat||cat===c.key;
   let n=0;
   for(const s of c.shops){
    let found=0;
    for(const p of s.rows){
     const match=selected&&(!q||p.text.includes(q))&&(!free.checked||p.free)&&(!park.checked||p.parking);
     if(match)matches.push(p);
     p.row.hidden=!match||!!area&&p.region!==area||!!district&&p.city!==district;
     if(!p.row.hidden){found++;placeIds.add(p.id)}
    }
    s.match=found>0||selected&&!s.rows.length&&!area&&!free.checked&&!park.checked&&(!q||s.words.includes(q));
    if(s.match){n++;shopNames.add(s.heading.textContent)}
    s.node.hidden=!s.match||!area&&!q&&!c.expanded&&n>8
   }
   c.section.hidden=!selected||!n;
   c.more.hidden=!!area||!!q||c.expanded||n<=8;
   if(!c.more.hidden)c.more.textContent=`나머지 ${n-8}곳 보기`
  }
  drawMap(matches);drawPins(matches);
  const shopCount=shopNames.size,placeCount=placeIds.size;
  const chosen=[cat&&chips.find(b=>b.dataset.cat===cat).textContent,area,district,
   q&&'검색어 '+query.value.trim(),free.checked&&'예약 없이',park.checked&&'주차할 수 있는 곳'].filter(Boolean);
  get('chosen').textContent=chosen.join(' · ')||'모든 업체와 전시장을 봅니다.';
  get('any').hidden=!area;
  let result=`업체 ${shopCount}곳, 전시장 ${placeCount}곳을 찾았습니다.`;
  if(!placeCount){
   const hint=area&&matches.length?'지역 선택을 풀어 봅니다.':q?'검색어를 줄이거나 지워 봅니다.':
    free.checked||park.checked?'예약이나 주차 조건을 풀어 봅니다.':cat?'종류에서 전체를 고릅니다.':'다른 지역을 고릅니다.';
   result=(shopCount?`업체 ${shopCount}곳의 전시장 주소를 확인하지 못했습니다. `:'조건에 맞는 전시장이 없습니다. ')+hint
  }
  get('count').textContent=result
 }
 function selectCategory(key){
  cat=key;
  if(hashCat()&&hashCat()!==cat){
   try{history.replaceState(history.state,'',location.href.split('#')[0]+(cat?'#'+cat:''))}catch{}
  }
  draw()
 }
 for(const b of chips)b.onclick=()=>selectCategory(b.dataset.cat);
 query.oninput=draw;free.onchange=park.onchange=draw;
 get('any').onclick=()=>{area=district='';draw();get('reset').focus()};

 function clearAll(){
  query.value=area=district='';free.checked=park.checked=false;
  for(const c of categories)c.expanded=false;
  selectCategory('')
 }
 get('reset').onclick=clearAll;
 addEventListener('hashchange',()=>{
  const key=hashCat();
  if(key||!location.hash){
   cat=key;draw();
   if(key)document.getElementById(key).scrollIntoView({block:'start'})
  }
 });

 // 저장에 실패한 변경은 화면에 남기고, 다음 저장 때 최신 기록에 다시 적용한다.
 const storageKey='iw-visit',visit=get('visit'),route=get('route'),back=get('back');
 const warn=get('warn'),msg=get('msg'),copy=get('copy'),text=get('text');
 let list=[],pending=[],recent=[],undo=null;
 const unavailable='가 볼 곳을 저장하지 못했습니다. 이 창에서는 계속 쓸 수 있습니다.';
 function read(){
  let raw;
  try{raw=localStorage.getItem(storageKey)}catch{warn.textContent=unavailable;return null}
  if(raw===null)return [];
  try{
   const value=JSON.parse(raw);
   if(value?.v!==1||!Array.isArray(value.list)||value.list.some(id=>typeof id!=='string'||!id.trim())||new Set(value.list).size!==value.list.length)throw new Error();
   return value.list
  }catch{
   warn.textContent='가 볼 곳의 기록을 읽지 못했습니다. 기존 기록을 그대로 두고 이 창에서만 변경합니다.';
   return null
  }
 }
 function latest(){
  const saved=read();
  if(saved===null)return false;
  list=pending.reduce((ids,op)=>op(ids),saved);
  warn.textContent=pending.length?unavailable:'';
  return true
 }
 function change(op,removing=false){
  const writable=latest(),before=list;
  list=op(before);
  if(removing){
   const removed=before.filter(id=>!list.includes(id));
   if(removed.length)undo=ids=>{
    const next=ids.slice();
    for(let i=before.length-1;i>=0;i--){
     const id=before[i];
     if(!removed.includes(id)||next.includes(id))continue;
     const after=before.slice(i+1).find(k=>next.includes(k));
     next.splice(after===undefined?next.length:next.indexOf(after),0,id)
    }
    return next
   }
  }
  pending.push(op);
  recent.push({at:Date.now(),put:list.filter(id=>!before.includes(id)),cut:before.filter(id=>!list.includes(id))});recent=recent.slice(-200);
  if(writable){
   if(keep.set(storageKey,JSON.stringify({v:1,list}))){pending=[];warn.textContent=''}
   else warn.textContent=unavailable
  }
  paint()
 }
 function remove(ids){
  const drop=new Set(ids);
  change(current=>current.filter(id=>!drop.has(id)),true);
  msg.textContent=ids.length===1?'한 곳을 뺐습니다.':'담은 곳을 비웠습니다.'
 }
 function toggle(id){
  if(list.includes(id))remove([id]);
  else{
   change(ids=>ids.includes(id)?ids:[...ids,id]);
   msg.textContent='가 볼 곳에 담았습니다: '+catalog.get(id).name
  }
 }
 function groups(ids){
  const result=new Map();
  for(const id of ids){
   const p=catalog.get(id);if(!p)continue;
   if(!result.has(p.group))result.set(p.group,[]);
   result.get(p.group).push(id)
  }
  return result
 }
 // 지역 안에서는 두 곳의 차례만 바꾼다. 지역을 옮길 때도 자료에 없는 번호는 그대로 둔다.
 function move(group,id,step){
  change(ids=>{
   const byArea=groups(ids),order=id===null?[...byArea.keys()]:byArea.get(group);
   if(!order)return ids;
   const i=order.indexOf(id??group),j=i+step;
   if(i<0||j<0||j>=order.length)return ids;
   if(id!==null){
    const other=order[j];
    return ids.map(k=>k===id?other:k===other?id:k)
   }
   [order[i],order[j]]=[order[j],order[i]];
   const sorted=order.flatMap(k=>byArea.get(k));let at=0;
   return ids.map(k=>catalog.has(k)?sorted[at++]:k)
  });
  msg.textContent='가는 차례를 바꿨습니다.'
 }
 function details(p){
  const info=p.info;
  return [p.addr,'시간: '+info.시간,'예약: '+info.예약+' · 주차: '+info.주차,
   info['가서 볼 것']&&'가서 볼 것: '+info['가서 볼 것'],info['갈 때']&&'갈 때: '+info['갈 때']].filter(Boolean)
 }
 function paint(){
  const old=document.activeElement,focusKey=old?.dataset?.focus;
  const wasInside=visit.contains(old)||old===back;
  const byArea=groups(list),saved=new Set(list),targets=new Map();
  for(const p of places){
   const on=saved.has(p.id);
   press(p.save,on);p.save.textContent=on?'가 볼 곳에서 빼기':'가 볼 곳에 담기';
   p.save.setAttribute('aria-label',p.name+' '+p.save.textContent)
  }
  visit.hidden=!byArea.size;back.hidden=!undo;text.hidden=true;drawPins();pinmap.refresh();
  route.replaceChildren();
  function action(parent,label,key,run,disabled=false){
   const b=button(parent,label,()=>{if(!disabled)run()});
   b.dataset.focus=JSON.stringify(key);targets.set(b.dataset.focus,b);
   b.setAttribute('aria-disabled',String(disabled));return b
  }
  function arrows(parent,group,id,name,i,n){
   for(const step of [-1,1]){
    const label=step<0?'위로':'아래로';
    const b=action(parent,label,[group,id,step],()=>move(group,id,step),i+step<0||i+step>=n);
    b.setAttribute('aria-label',name+' '+label)
   }
  }
  let g=0;
  for(const [group,ids] of byArea){
   el(route,'h3',group+' '+ids.length+'곳');
   if(byArea.size>1)arrows(el(route,'div',null,'br-actions'),group,null,group+' 지역',g,byArea.size);
   const ol=el(route,'ol');
   ids.forEach((id,i)=>{
    const p=catalog.get(id),li=el(ol,'li');
    el(li,'b',(i+1)+'. '+p.name);
    for(const line of details(p))el(li,'p',line);
    const bar=el(li,'div',null,'br-actions');
    arrows(bar,group,id,p.name,i,ids.length);
    action(bar,'빼기',[group,id,'remove'],()=>remove([id])).setAttribute('aria-label',p.name+' 빼기')
   });
   g++
  }
  if(focusKey||wasInside&&(old.closest('[hidden]')||!old.isConnected)){
   (targets.get(focusKey)||(!back.hidden?back:!visit.hidden?copy:query)).focus()
  }
 }
 get('clear').onclick=()=>remove(list.filter(id=>catalog.has(id)));
 back.onclick=()=>{
  if(!undo)return;
  const restore=undo;undo=null;change(restore);
  msg.textContent='뺀 곳을 다시 담았습니다.'
 };
 function visitText(){
  return [...groups(list)].map(([group,ids])=>group+'\n'+ids.map((id,i)=>{
   const p=catalog.get(id);
   return [(i+1)+'. '+p.name,...details(p)].join('\n')
  }).join('\n\n')).join('\n\n')
 }
 copy.onclick=async()=>{
  const body=visitText();
  try{await navigator.clipboard.writeText(body)}catch{
   text.value=body;text.hidden=false;text.focus();text.select();
   let ok=false;try{ok=document.execCommand('copy')}catch{}
   if(!ok){msg.textContent='아래 글을 선택해 직접 복사합니다.';return}
   text.hidden=true;copy.focus()
  }
  msg.textContent='가 볼 곳을 복사했습니다.'
 };
 function endPrint(){
  document.body.classList.remove('br-print');get('paper')?.remove()
 }
 get('print').onclick=()=>{
  endPrint();
  const paper=el(document.body,'section');paper.id='br-paper';el(paper,'h1','가 볼 곳');
  for(const [group,ids] of groups(list)){
   el(paper,'h2',group);
   ids.forEach((id,i)=>{
    const p=catalog.get(id);
    el(paper,'p',[(i+1)+'. '+p.name,...details(p)].join('\n'))
   })
  }
  document.body.classList.add('br-print');
  try{window.print()}catch{endPrint();msg.textContent='인쇄 창을 열지 못했습니다.'}
 };
 addEventListener('afterprint',endPrint);
 addEventListener('storage',e=>{
  if(e.key!==storageKey&&e.key!==null)return;
  // 두 창이 같은 순간에 저장하면 나중 것이 앞의 것을 덮는다. 방금 이 창에서 담거나 뺀 것이 되돌아갔으면 그것만 다시 맞춘다.
  if(latest()&&e.key){
   const kept=recent.filter(r=>Date.now()-r.at<1500).reduce((ids,r)=>[...ids.filter(id=>!r.cut.includes(id)),...r.put.filter(id=>!ids.includes(id))],list);
   if(kept.join('|')!==list.join('|')&&keep.set(storageKey,JSON.stringify({v:1,list:kept})))list=kept
  }
  paint();msg.textContent='다른 창에서 바꾼 기록을 확인했습니다.'
 });

 function showRow(id){
  const seen=()=>places.find(p=>p.id===id&&!p.row.hidden);
  if(!seen()){
   // 담은 곳이 지금 조건에 걸러져 있으면 조건을 지워 목록에 나오게 한다. 지도는 담은 곳만 보던 그대로 둔다.
   hold=true;clearAll();hold=false;msg.textContent='조건을 모두 지우고 목록에서 찾았습니다.'
  }
  const p=seen()||catalog.get(id),c=categories.find(c=>c.key===p.key);
  if(p.row.closest('.br-list>li').hidden){c.expanded=true;draw()}
  p.save.focus({preventScroll:true});p.row.scrollIntoView({block:'center'})
 }
 const pinmap=IW.pinmap(get('pins'),{jump:showRow,toggle,isSaved:id=>list.includes(id)});
 get('mine').onclick=()=>{mine=!mine;drawPins()};
 get('onmap').onclick=()=>{
  mine=true;fold.open=true;drawPins();
  get('pins').scrollIntoView({block:'start'});get('pins').querySelector('svg').focus({preventScroll:true})
 };
 get('filter').hidden=get('map').hidden=false;
 draw();layout();latest();paint()
})();
