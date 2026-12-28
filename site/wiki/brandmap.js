// 전시장 핀 지도. 공개 사이트에서는 OpenStreetMap의 실제 지도를 핀 아래에 깔고, 불러오지 못하거나 인터넷 없이 열면 쪽 안에 그려 둔 바탕을 쓴다.
(()=>{
 'use strict';
 const NS='http://www.w3.org/2000/svg',{el,link}=IW;
 const FAR=5200,NEAR=5; // 보이는 폭의 한계. 한 칸은 100m
 const svg=(parent,tag,attrs)=>{const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);parent.append(e);return e};
 const button=(parent,text,click)=>{const b=el(parent,'button',text);b.type='button';b.onclick=click;return b};
 // 지도 그림 한 장은 256px이다. EDGE는 0단계에서 1px에 드는 칸 수이고, 단계가 하나 오를 때마다 반으로 준다.
 const EDGE=360*897.15/256,toX=lon=>(lon-124.5)*897.15,toY=lat=>(38.7-lat)*1113.2;
 function tiles(frame,changed){
  const url=frame.dataset.tiles;if(!url)return null;
  // 내려받아 파일로 연 쪽은 지도 서버가 요구하는 주소를 보내지 못하므로 그려 둔 지도를 쓴다.
  if(!/^https?:$/.test(location.protocol)){frame.classList.add('drawn');return null}
  const layer=el(null,'div',null,'pm-tiles'),have=new Map(),failed=new Map();layer.setAttribute('aria-hidden','true');frame.querySelector('.pm-view').prepend(layer);
  let now=null,want=new Set(),timer=0,again=0,zoomed=null;
  // 한 번 실패한 그림은 곧 다시 부르고, 두 번 실패하면 못 불러온 것으로 본다.
  const lost=()=>[...want].some(key=>failed.get(key)?.n>1&&!have.has(key));
  const lat=(y,n)=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI,row=(deg,n)=>(1-Math.asinh(Math.tan(deg*Math.PI/180))/Math.PI)/2*n;
  function put(t){
   // 가장자리를 정수 px에 맞춰 그림 사이에 틈이 생기지 않게 한다.
   const px=v=>Math.round((v-now.x)/now.k),py=v=>Math.round((v-now.y)/now.k),l=px(t.l),o=py(t.t);
   Object.assign(t.img.style,{left:l+'px',top:o+'px',width:px(t.r)-l+'px',height:py(t.b)-o+'px'})
  }
  function settle(){
   // 새 그림이 다 올 때까지 앞서 보던 그림을 아래에 남겨 둔다.
   const all=[...want].every(key=>have.get(key)?.done);
   for(const[key,t]of have){t.img.style.zIndex=want.has(key)?1:0;if(!want.has(key)&&(all||have.size>150)){t.img.remove();have.delete(key)}}
   show()
  }
  function show(){
   // 보고 있는 자리의 그림이 빠지면 그려 둔 지도로 돌아간다. 불러오는 동안에는 보던 것을 그대로 둔다.
   if(lost())frame.classList.remove('live');else if([...want].some(key=>have.get(key)?.done))frame.classList.add('live');
   changed()
  }
  function load(){
   const z=Math.max(5,Math.min(19,Math.round(Math.log2(EDGE/now.k)+.15))),n=2**z,col=x=>Math.floor((x/897.15+304.5)/360*n),line=y=>Math.floor(row(38.7-y/1113.2,n));
   zoomed=z;want=new Set();
   for(let x=col(now.x);x<=col(now.x+now.w*now.k);x++)for(let y=line(now.y);y<=line(now.y+now.h*now.k);y++){
    const key=z+'/'+x+'/'+y;want.add(key);
    const f=failed.get(key);
    if(have.has(key)||f&&Date.now()-f.at<(f.n>1?8000:1000))continue;
    const img=new Image(),t={img,done:false,l:toX(x/n*360-180),r:toX((x+1)/n*360-180),t:toY(lat(y,n)),b:toY(lat(y+1,n))};
    img.alt='';img.draggable=false;have.set(key,t);put(t);
    img.onload=()=>{t.done=true;failed.delete(key);settle()};
    img.onerror=()=>{
     const n=(failed.get(key)?.n||0)+1;failed.set(key,{at:Date.now(),n});img.remove();have.delete(key);
     if(n===1){clearTimeout(again);again=setTimeout(load,1200)}
     show()
    };
    img.src=url.replace('{z}',z).replace('{x}',x).replace('{y}',y);layer.append(img)
   }
   settle()
  }
  return{
   draw(x,y,k,w,h){now={x,y,k,w,h};for(const t of have.values())put(t);clearTimeout(timer);timer=setTimeout(load,zoomed===null?0:80)},
   lost,
   // 그림이 흐려지지 않도록 정해진 단계의 크기에 맞춘다.
   level:k=>Math.log2(EDGE/k),size:z=>EDGE/2**z
  }
 }
 IW.pinmap=(box,{jump,toggle,isSaved})=>{
  const map=box.querySelector('svg'),pins=svg(map,'g',{}),card=box.querySelector('.pm-card'),note=box.querySelector('.pm-note');
  // 바탕은 brandbase.js에 담긴 모양이다. 글자는 [이름, 가로, 세로, 단계]로 모아 겹치지 않는 것만 그린다.
  const base=IW.pinbase,back=svg(map,'g',{'aria-hidden':'true',class:'pm-base'}),texts=svg(map,'g',{'aria-hidden':'true',class:'pm-names'});map.append(pins);
  svg(back,'path',{d:base.coast,class:'far'});
  svg(svg(back,'clipPath',{id:'pm-coast'}),'path',{d:base.coast});
  const land=svg(back,'g',{'clip-path':'url(#pm-coast)'});
  for(const[,d]of base.sido)svg(land,'path',{d,class:'land'});
  svg(back,'path',{d:base.coast,class:'shore'});
  for(const[,d]of base.gu)svg(back,'path',{d,class:'gu'});
  svg(back,'path',{d:base.river,class:'river'});
  for(const[,d]of base.road)svg(back,'path',{d,class:'road'});
  const labels=[...base.sido.map(r=>[r[0],r[2],r[3],0]),...base.gu.map(r=>[r[0],r[2],r[3],1]),...base.sta.map(r=>[r[0],r[1],r[2],2]),...base.road.map(r=>[r[0],r[2],r[3],2])];
  const frame=box.querySelector('.pm'),live=tiles(frame,()=>tell()),near=live?1.7:NEAR;
  let view={x:2300,y:3260,w:4900},list=[],lost=0,seen=0,what='',picked=null,size={w:0,h:0},drag=null,touch=null;
  const unit=()=>view.w/size.w;
  const clamp=()=>{view.w=Math.min(FAR,Math.max(near,view.w));view.x=Math.min(5000,Math.max(0,view.x));view.y=Math.min(6300,Math.max(0,view.y))};
  function groups(k){
   // 손가락으로 누를 수 있게 38px 안에 모인 핀은 하나로 묶는다.
   const out=[];
   for(const p of list){
    const g=out.find(g=>Math.hypot(g.x-p.x,g.y-p.y)<38*k);
    if(!g){out.push({x:p.x,y:p.y,all:[p]});continue}
    g.all.push(p);g.x+=(p.x-g.x)/g.all.length;g.y+=(p.y-g.y)/g.all.length
   }
   return out
  }
  function draw(){
   if(!size.w)return;
   clamp();const k=unit(),h=size.h*k,x0=view.x-view.w/2,y0=view.y-h/2;
   map.setAttribute('viewBox',[x0,y0,view.w,h].map(n=>n.toFixed(3)).join(' '));
   const level=view.w>1500?0:view.w>130?1:2;map.dataset.level=level;
   map.style.setProperty('--k',k);live?.draw(x0,y0,k,size.w,size.h);
   const active=pins.contains(document.activeElement)?document.activeElement.dataset.ids:'';
   pins.replaceChildren();let shown=0;const boxes=[];
   for(const g of groups(k)){
    if(g.x<x0-20*k||g.x>x0+view.w+20*k||g.y<y0-20*k||g.y>y0+h+20*k)continue;
    shown+=g.all.length;boxes.push([g.x-15*k,g.y-15*k,g.x+15*k,g.y+15*k]);
    const one=g.all.length===1,saved=g.all.filter(p=>isSaved(p.id)).length,on=picked&&g.all.some(p=>picked.includes(p.id));
    const e=svg(pins,'g',{transform:`translate(${g.x.toFixed(3)} ${g.y.toFixed(3)}) scale(${k})`,role:'button',tabindex:0,class:'pm-pin'+(saved?' saved':'')+(on?' on':'')});
    e.dataset.ids=g.all.map(p=>p.id).join('|');
    e.setAttribute('aria-label',one?g.all[0].name+(saved?', 가 볼 곳에 담음':''):`전시장 ${g.all.length}곳`+(saved?`, 담은 곳 ${saved}곳`:'')+', 크게 보기');
    svg(e,'circle',{r:19,class:'hit'});svg(e,'circle',{r:one?8:Math.min(18,11+Math.sqrt(g.all.length))});
    if(one&&saved)svg(e,'path',{d:'M-3.6 .2L-1 2.8L3.8 -2.6'});
    if(!one)svg(e,'text',{y:4.3}).textContent=g.all.length;
    const open=()=>choose(g);
    e.addEventListener('click',open);
    e.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open()}});
    if(active&&e.dataset.ids===active)e.focus({preventScroll:true})
   }
   texts.replaceChildren();
   for(const[name,x,y,lv]of labels){
    // 멀리서는 시도, 서울 안에서는 구, 가까이서는 역과 길 이름을 쓴다.
    if(level===0?lv!==0:level===1?lv!==1:lv===0||lv===1)continue;
    if(x<x0||x>x0+view.w||y<y0||y>y0+h)continue;
    const w=name.length*6.4*k,b=[x-w,y-9*k,x+w,y+7*k];
    if(boxes.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]))continue;
    boxes.push(b);svg(texts,'text',{x,y:(y+4*k).toFixed(2)}).textContent=name
   }
   seen=shown;tell()
  }
  function tell(){
   const text=`지도에 ${what}${seen}곳이 보입니다.`+(lost?` 자리를 찾지 못한 ${lost}곳은 목록에만 있습니다.`:'')+
    (live?.lost()?' 실제 지도를 불러오지 못해 간단한 지도로 보여 줍니다. 잠시 뒤 지도를 움직이면 다시 불러옵니다.':'');
   if(note.textContent!==text)note.textContent=text
  }
  function fit(points,least=12){
   if(!size.w)return;
   if(!points.length)return draw();
   const xs=points.map(p=>p.x),ys=points.map(p=>p.y),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
   view={x:(a+b)/2,y:(c+d)/2,w:Math.max(least,(b-a)*1.3,(d-c)*1.3*size.w/size.h)};sharp();draw()
  }
  // 실제 지도에서는 고른 자리가 다 들어오는 가장 가까운 단계로 맞춘다.
  function sharp(){if(live)view.w=live.size(Math.floor(live.level(unit())+1e-6))*size.w}
  const nudge=way=>zoom(live?live.size(Math.round(live.level(unit())+way))/unit():way>0?.5:2);
  function choose(g){
   const xs=g.all.map(p=>p.x),ys=g.all.map(p=>p.y),wide=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
   if(g.all.length>1&&wide>(live?.2:.6)&&view.w>near*1.2){
    const before=view.w;fit(g.all,near);
    if(view.w<before*.9){picked=null;card.hidden=true;draw();focusFirst();return}
   }
   picked=g.all.map(p=>p.id);draw();paint(g.all);card.focus({preventScroll:true})
  }
  const focusFirst=()=>pins.querySelector('.pm-pin')?.focus({preventScroll:true});
  let relabel=[];
  function paint(all){
   card.hidden=false;card.replaceChildren();relabel=[];
   for(const p of all){
    const d=el(card,'div');el(d,'b',p.name);el(d,'p',p.addr);
    el(d,'p','시간: '+p.info.시간);el(d,'p','예약: '+p.info.예약+' · 주차: '+p.info.주차);
    if(p.rough)el(d,'p','건물 번호까지는 찾지 못해 길 가운데에 표시했습니다. 찾아갈 때는 주소를 씁니다.','sub');
    const bar=el(d,'div',null,'br-actions');
    const s=button(bar,'',()=>toggle(p.id)),name=()=>{s.textContent=isSaved(p.id)?'가 볼 곳에서 빼기':'가 볼 곳에 담기'};
    name();relabel.push(name);
    button(bar,'목록에서 보기',()=>jump(p.id));
    if(p.map)link(bar,'길 찾기',p.map)
   }
  }
  const zoom=(f,px,py)=>{
   // 손가락이나 마우스가 가리킨 자리를 그대로 두고 크기만 바꾼다.
   const k=unit(),cx=px==null?0:px-size.w/2,cy=py==null?0:py-size.h/2,w=Math.min(FAR,Math.max(near,view.w*f)),r=w/view.w;
   view.x+=cx*k*(1-r);view.y+=cy*k*(1-r);view.w=w;draw()
  };
  const at=e=>{const r=map.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
  map.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button)return;drag={x:e.clientX,y:e.clientY,vx:view.x,vy:view.y,moved:false,id:e.pointerId}});
  map.addEventListener('pointermove',e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<5)return;
   if(!drag.moved){drag.moved=true;try{map.setPointerCapture(e.pointerId)}catch{}}
   view.x=drag.vx-dx*unit();view.y=drag.vy-dy*unit();draw()
  });
  // 끌고 난 뒤 이어서 오는 클릭은 핀을 누른 것이 아니다.
  const stop=e=>{e.stopPropagation();e.preventDefault()};
  const drop=()=>{if(drag?.moved){map.addEventListener('click',stop,{capture:true,once:true});setTimeout(()=>map.removeEventListener('click',stop,true),50)}drag=null};
  map.addEventListener('pointerup',drop);map.addEventListener('pointercancel',()=>{drag=null});
  map.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();zoom(Math.exp(Math.max(-60,Math.min(60,e.deltaY))*.006),...at(e))},{passive:false});
  // 한 손가락은 쪽을 넘기고, 두 손가락은 지도를 움직이고 키운다.
  const two=e=>{const[a,b]=e.touches,r=map.getBoundingClientRect();return{x:(a.clientX+b.clientX)/2-r.left,y:(a.clientY+b.clientY)/2-r.top,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1}};
  map.addEventListener('touchstart',e=>{if(e.touches.length===2){e.preventDefault();touch=two(e)}},{passive:false});
  map.addEventListener('touchmove',e=>{
   if(e.touches.length!==2||!touch)return;
   e.preventDefault();const n=two(e);view.x-=(n.x-touch.x)*unit();view.y-=(n.y-touch.y)*unit();zoom(touch.d/n.d,n.x,n.y);touch=n
  },{passive:false});
  map.addEventListener('touchend',()=>{touch=null});
  map.addEventListener('dblclick',e=>{if(!e.target.closest('.pm-pin'))zoom(.5,...at(e))});
  const act={in:()=>nudge(1),out:()=>nudge(-1),all:()=>{view={x:2300,y:3260,w:4900};draw()},seoul:()=>{view={x:2227,y:1277,w:430};if(size.w)sharp();draw()}};
  for(const b of box.querySelectorAll('[data-pm]'))b.onclick=act[b.dataset.pm];
  map.addEventListener('keydown',e=>{
   const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(step){e.preventDefault();view.x+=step[0]*view.w*.2;view.y+=step[1]*view.w*.2;draw()}
   else if(e.key==='+'||e.key==='='){e.preventDefault();nudge(1)}else if(e.key==='-'){e.preventDefault();nudge(-1)}
  });
  new ResizeObserver(()=>{const w=map.clientWidth,h=map.clientHeight;if(!w||w===size.w&&h===size.h)return;const first=!size.w;size={w,h};if(first&&list.wait){const p=list.wait;list.wait=null;fit(p)}else draw()}).observe(map);
  return {
   show(all,move,kind=''){
    what=kind;const has=all.filter(p=>p.x!=null);lost=all.length-has.length;list=has;
    if(picked&&!has.some(p=>picked.includes(p.id))){picked=null;card.hidden=true}
    if(move==='fit'){if(size.w)fit(has);else list.wait=has}else if(move==='all')act.all();else draw()
   },
   refresh(){for(const name of relabel)name()}
  }
 };
})();
