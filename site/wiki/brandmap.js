// 전시장 핀 지도. 바탕 그림과 핀의 자리는 쪽 안에 있고 바깥 지도를 부르지 않는다.
(()=>{
 'use strict';
 const NS='http://www.w3.org/2000/svg',{el,link}=IW;
 const FAR=5200,NEAR=5; // 보이는 폭의 한계. 한 칸은 100m
 const svg=(parent,tag,attrs)=>{const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);parent.append(e);return e};
 const button=(parent,text,click)=>{const b=el(parent,'button',text);b.type='button';b.onclick=click;return b};
 IW.pinmap=(box,{jump,toggle,isSaved})=>{
  const map=box.querySelector('svg'),pins=svg(map,'g',{}),card=box.querySelector('.pm-card'),note=box.querySelector('.pm-note');
  // 바탕은 brandbase.js에 담긴 모양이다. 글자는 [이름, 가로, 세로, 단계]로 모아 겹치지 않는 것만 그린다.
  const base=IW.pinbase,back=svg(map,'g',{'aria-hidden':'true'}),texts=svg(map,'g',{'aria-hidden':'true',class:'pm-names'});map.append(pins);
  svg(back,'path',{d:base.coast,class:'far'});
  svg(svg(back,'clipPath',{id:'pm-coast'}),'path',{d:base.coast});
  const land=svg(back,'g',{'clip-path':'url(#pm-coast)'});
  for(const[,d]of base.sido)svg(land,'path',{d,class:'land'});
  svg(back,'path',{d:base.coast,class:'shore'});
  for(const[,d]of base.gu)svg(back,'path',{d,class:'gu'});
  svg(back,'path',{d:base.river,class:'river'});
  for(const[,d]of base.road)svg(back,'path',{d,class:'road'});
  const labels=[...base.sido.map(r=>[r[0],r[2],r[3],0]),...base.gu.map(r=>[r[0],r[2],r[3],1]),...base.sta.map(r=>[r[0],r[1],r[2],2]),...base.road.map(r=>[r[0],r[2],r[3],2])];
  let view={x:2300,y:3260,w:4900},list=[],lost=0,picked=null,size={w:0,h:0},drag=null,touch=null;
  const unit=()=>view.w/size.w;
  const clamp=()=>{view.w=Math.min(FAR,Math.max(NEAR,view.w));view.x=Math.min(5000,Math.max(0,view.x));view.y=Math.min(6300,Math.max(0,view.y))};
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
   map.style.setProperty('--k',k);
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
   note.textContent=`지도에 ${shown}곳이 보입니다.`+(lost?` 자리를 찾지 못한 ${lost}곳은 아래 목록에만 있습니다.`:'')
  }
  function fit(points,least=12){
   if(!points.length||!size.w)return;
   const xs=points.map(p=>p.x),ys=points.map(p=>p.y),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
   view={x:(a+b)/2,y:(c+d)/2,w:Math.max(least,(b-a)*1.3,(d-c)*1.3*size.w/size.h)};draw()
  }
  function choose(g){
   const xs=g.all.map(p=>p.x),ys=g.all.map(p=>p.y),wide=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
   if(g.all.length>1&&wide>.6&&view.w>NEAR*1.2){picked=null;card.hidden=true;fit(g.all,NEAR);focusFirst();return}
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
   const k=unit(),cx=px==null?0:px-size.w/2,cy=py==null?0:py-size.h/2,w=Math.min(FAR,Math.max(NEAR,view.w*f)),r=w/view.w;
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
  const act={in:()=>zoom(.5),out:()=>zoom(2),all:()=>{view={x:2300,y:3260,w:4900};draw()},seoul:()=>{view={x:2227,y:1277,w:430};draw()}};
  for(const b of box.querySelectorAll('[data-pm]'))b.onclick=act[b.dataset.pm];
  map.addEventListener('keydown',e=>{
   const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(step){e.preventDefault();view.x+=step[0]*view.w*.2;view.y+=step[1]*view.w*.2;draw()}
   else if(e.key==='+'||e.key==='='){e.preventDefault();zoom(.5)}else if(e.key==='-'){e.preventDefault();zoom(2)}
  });
  new ResizeObserver(()=>{const w=map.clientWidth,h=map.clientHeight;if(!w||w===size.w&&h===size.h)return;const first=!size.w;size={w,h};if(first&&list.wait){const p=list.wait;list.wait=null;fit(p)}else draw()}).observe(map);
  return {
   show(all,move){
    const has=all.filter(p=>p.x!=null);lost=all.length-has.length;list=has;
    if(picked&&!has.some(p=>picked.includes(p.id))){picked=null;card.hidden=true}
    if(move==='fit'){if(size.w)fit(has);else list.wait=has}else if(move==='all')act.all();else draw()
   },
   refresh(){draw();for(const name of relabel)name()}
  }
 };
 const xml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
 // 지도 앱에서 여는 KML. 자리를 찾지 못한 곳은 주소만 적어 지도 앱이 찾게 한다.
 IW.pinfile=(all,title)=>`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(title)}</name>\n`+all.map(p=>
  `<Placemark><name>${xml(p.name)}</name>`+(p.lon==null?`<address>${xml(p.addr)}</address>`:'')+
  `<description>${xml([p.addr,'시간: '+p.info.시간,'예약: '+p.info.예약,'주차: '+p.info.주차,p.rough&&p.lon!=null&&'핀은 대강의 자리입니다. 찾아갈 때는 주소를 씁니다.'].filter(Boolean).join('\n'))}</description>`+
  (p.lon==null?'':`<Point><coordinates>${p.lon},${p.lat},0</coordinates></Point>`)+'</Placemark>').join('\n')+'\n</Document></kml>\n';
})();
