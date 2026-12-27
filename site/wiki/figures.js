/* 그림의 움직임과 조작. 외부 라이브러리가 없다. 이 파일이 없어도 그림과 글은 모두 보인다. */
window.IWFig=(()=>{
'use strict';
const still=matchMedia('(prefers-reduced-motion:reduce)');let calm=still.matches;
const el=(parent,tag,text,cl)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cl)e.className=cl;if(parent)parent.append(e);return e};
/* 단계 그림. n은 1부터 센다. */
function step(fig,n,quiet){
 fig.now=n;
 fig.querySelectorAll('[data-in],[data-out]').forEach(g=>g.classList.toggle('off',n<Number(g.dataset.in||0)||n>=Number(g.dataset.out||Infinity)));
 fig.querySelectorAll('[data-mv]').forEach(g=>{const m=JSON.parse(g.dataset.mv).filter(x=>x[0]<=n).at(-1);g.style.transform=m?`translate(${m[1]}px,${m[2]}px)`:''});
 fig.querySelectorAll('.steps li').forEach((li,i)=>{li.classList.toggle('now',i===n-1);li.setAttribute('aria-current',i===n-1?'step':'false')});
 const pan=fig.querySelector('.pan');
 if(pan&&!quiet&&pan.scrollWidth>pan.clientWidth+4){
  /* 움직이는 조각은 아직 떠나지 않았으므로 도착할 자리만큼 더해 잰다. */
  const land=g=>{const r=g.getBoundingClientRect(),to=g.dataset.mv&&/translate\((-?[\d.]+)px/.exec(g.style.transform);if(!to)return r;const d=(Number(to[1])-new DOMMatrix(getComputedStyle(g).transform).m41)*(g.parentNode.getScreenCTM?.()?.a||1);return {left:r.left+d,right:r.right+d,width:r.width}};
  const fresh=[...pan.querySelectorAll('[data-in],[data-mv]')].filter(g=>Number(g.dataset.in)===n||g.dataset.mv&&JSON.parse(g.dataset.mv).some(m=>m[0]===n)).map(land).filter(r=>r.width);
  if(fresh.length&&n>1){const a=Math.min(...fresh.map(r=>r.left)),b=Math.max(...fresh.map(r=>r.right));pan.scrollBy({left:(a+b)/2-pan.getBoundingClientRect().left-pan.clientWidth/2,behavior:calm?'instant':'smooth'})}
  else if(n===1)pan.scrollTo({left:0,behavior:calm?'instant':'smooth'})
 }
}
function steps(fig){
 /* 글을 다 읽을 만큼 머문다. */
 const total=Number(fig.dataset.steps),read=[...fig.querySelectorAll('.steps li')].map((li,i,a)=>Math.min(12000,Math.max(4000,1600+li.textContent.length*130))+(i===a.length-1?1500:0));
 const move=n=>{step(fig,n);clearTimeout(fig.timer);if(!calm&&fig.classList.contains('live')&&!fig.classList.contains('stop'))fig.timer=setTimeout(()=>move(n%total+1),read[n-1])};
 fig.querySelectorAll('.steps li').forEach((li,i)=>{const b=document.createElement('button');b.type='button';b.append(...li.childNodes);li.append(b);li.onclick=()=>{halt(fig,true);step(fig,i+1)}});
 fig.go=()=>move(fig.now||1);step(fig,calm?total:1)
}
function halt(fig,on){
 fig.classList.toggle('stop',on);clearTimeout(fig.timer);name(fig.querySelector('.stopper'),on);
 if(!on&&fig.go)fig.go()
}
/* 폭을 직접 바꿔 보는 막대. 한 칸을 늘리면 정한 칸이 그만큼 줄어든다. */
function play(box){
 const d=JSON.parse(box.dataset.play),v=d.parts.map(p=>p[1]),i=d.move,j=d.take,sum=v[i]+v[j];
 const id='p'+Math.random().toString(36).slice(2),lab=el(box,'label',`직접 바꿔 보기 · ${d.parts[i][0]}`),r=el(box,'input'),bar=el(box,'div',null,'split'),out=el(box,'output');
 lab.htmlFor=r.id=id;Object.assign(r,{type:'range',min:d.min,max:Math.min(d.max,sum),step:d.step||((v[i]-d.min)%10?1:10),value:v[i]});
 const cells=d.parts.map(p=>{const c=el(bar,'div',null,'seg '+(p[2]||'k'));el(c,'span',p[0]);c.b=el(c,'b');return c});
 const draw=()=>{v[i]=Number(r.value);v[j]=sum-v[i];cells.forEach((c,k)=>{c.style.flex=v[k]+' 1 0';c.b.textContent=v[k].toLocaleString('ko-KR')});
  const bad=d.least!=null&&v[j]<d.least;cells[j].className='seg '+(bad?'w':d.parts[j][2]||'k');out.className=bad?'bad':'';
  out.textContent=`${d.parts[i][0]} ${v[i].toLocaleString('ko-KR')}${d.unit} → ${d.parts[j][0]} ${v[j].toLocaleString('ko-KR')}${d.unit}`+(bad?` · ${d.warn||'좁습니다'}`:'')};
 r.oninput=draw;draw()
}
function reelKeys(r){
 const imgs=r.querySelectorAll('img');
 (calm?[r]:imgs).forEach(x=>{x.removeAttribute('tabindex');x.removeAttribute('role');x.removeAttribute('aria-label')});
 (calm?imgs:[r]).forEach((x,i)=>{x.tabIndex=0;x.setAttribute('role','button');x.setAttribute('aria-label',[calm?x.alt:r.querySelector('img')?.alt,'크게 보기'].filter(Boolean).join(' · '))})
}
function reel(r){
 const a=[...r.querySelectorAll('img')],s=r.closest('.shot');if(a.length<2)return;let i=0;
 stopper(s,()=>name(s.querySelector('.stopper'),s.classList.toggle('stop')));
 setInterval(()=>{if(calm||!s.classList.contains('live')||s.classList.contains('stop'))return;const back=a[i];i=(i+1)%a.length;a[i].loading='eager';a.forEach((x,k)=>{x.classList.toggle('on',k===i);x.classList.toggle('hid',k===0&&i!==0)});back.classList.remove('on')},1900)
}
/* 움직임을 끄고 켜는 단추. 글자가 그림 제목을 덮지 않게 그림표만 보이고 이름은 따로 단다. */
function name(b,on){if(b)b.title=on?'움직임 켜기':'움직임 끄기',b.setAttribute('aria-label',b.title)}
function stopper(box,flip){const b=el(box,'button',null,'stopper');b.type='button';b.hidden=calm;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="hold" d="M6 4h4v16H6zM14 4h4v16h-4z"/><path class="go" d="M7 4l13 8-13 8z"/></svg>';name(b,false);b.onclick=flip}
let zoom;
function enlarge(node,title){
 if(!zoom){zoom=el(document.body,'dialog');zoom.id='zoom';zoom.addEventListener('click',e=>{if(e.target===zoom)zoom.close()});zoom.addEventListener('close',()=>{if(pushed)unmark()})}
 zoom.replaceChildren();const b=el(zoom,'button','닫기','shut');b.onclick=()=>zoom.close();zoom.setAttribute('aria-label',title||'크게 보기');zoom.append(node);if(title)el(zoom,'p',title);zoom.showModal();
 mark()
}
/* 휴대폰의 뒤로 가기가 창만 닫게 방문 기록을 하나 더한다. 앞 창의 기록을 되돌리는 중이면 끝난 뒤에 더한다. */
let pushed=false,undoing=false;
function mark(){if(undoing||pushed)return;try{history.pushState({zoom:1},'');pushed=true}catch{}}
function unmark(){pushed=false;undoing=true;history.back()}
addEventListener('popstate',e=>{
 if(undoing){undoing=false;e.stopImmediatePropagation();if(zoom?.open)mark();return}
 if(pushed){pushed=false;e.stopImmediatePropagation();zoom.close();return}
 /* 앞으로 가기로 이미 닫은 창의 기록에 오면 제자리로 돌린다. */
 if(e.state?.zoom){e.stopImmediatePropagation();unmark()}
},true);
/* 좁은 화면에서는 그림을 창으로 옮긴다. 글자가 읽히는 크기로 열고, 한눈에 보기로 폭에 맞출 수 있다. 닫으면 제자리로 돌아온다. */
function lift(fig){
 /* 옆으로 더 있는지 알리고, 밀 것이 없는 폭이면 안내를 감춘다. */
 const edge=()=>{const wide=pan.scrollWidth>pan.clientWidth+6;pan.classList.toggle('more',wide&&pan.scrollLeft+pan.clientWidth<pan.scrollWidth-6);bar.hidden=!wide&&!zoom.classList.contains('whole')};
 const pan=fig.querySelector('.pan'),bar=el(null,'p',null,'panbar'),hint=el(bar,'span','← 옆으로 밀어 보세요 →'),fit=el(bar,'button','한눈에 보기');
 fit.type='button';fit.onclick=()=>{const on=zoom.classList.toggle('whole');fit.textContent=on?'글자 크게 보기':'한눈에 보기';hint.hidden=on;edge()};
 pan.before(bar);pan.tabIndex=0;pan.setAttribute('role','group');pan.setAttribute('aria-label','옆으로 밀어 보는 그림');
 const hold=document.createComment(''),b=fig.querySelector('.bigger');fig.replaceWith(hold);enlarge(fig);zoom.classList.add('wide');zoom.setAttribute('aria-label',fig.querySelector('.figtop b')?.textContent||'그림 크게 보기');
 edge();pan.onscroll=edge;addEventListener('resize',edge);
 zoom.addEventListener('close',()=>{zoom.classList.remove('wide','whole');bar.remove();pan.onscroll=null;removeEventListener('resize',edge);pan.classList.remove('more');for(const k of ['tabindex','role','aria-label'])pan.removeAttribute(k);hold.replaceWith(fig);b.focus();if(document.activeElement!==b){fig.tabIndex=-1;fig.focus({preventScroll:true})}},{once:true})
}
const eye='IntersectionObserver'in window?new IntersectionObserver(es=>es.forEach(e=>{const f=e.target;f.classList.toggle('live',e.isIntersecting);if(f.go&&!f.classList.contains('stop'))e.isIntersecting?f.go():clearTimeout(f.timer)}),{rootMargin:'-12% 0px -12% 0px'}):null;
function start(root=document){
 /* 그림마다 옆으로 밀리는 틀을 씌운다. 2판 도식에도 같은 단추를 붙인다. */
 root.querySelectorAll('.fig>svg.fg,.see>figure:not(.fig):not(.shot)>svg').forEach(s=>{const p=el(null,'div',null,'pan');s.replaceWith(p);p.append(s)});
 root.querySelectorAll('.see>figure:not(.fig):not(.shot)>.pan').forEach(p=>{const f=p.parentElement;if(f.ready)return;f.ready=true;const b=el(null,'button','그림 크게 보기','bigger');b.type='button';b.onclick=()=>lift(f);p.after(b)});
 root.querySelectorAll('.fig').forEach(f=>{if(f.ready)return;f.ready=true;
  if(f.dataset.steps)steps(f);
  const p=f.querySelector(':scope>.pan');if(p){const b=el(null,'button','그림 크게 보기','bigger');b.type='button';b.onclick=()=>lift(f);p.after(b)}
  if('moving'in f.dataset)stopper(f,()=>{halt(f,!f.classList.contains('stop'))});
  eye?eye.observe(f):f.classList.add('live');f.querySelectorAll('.play').forEach(p=>{try{play(p)}catch(e){p.remove();console.error(e)}})});
 root.querySelectorAll('.shot').forEach(s=>{if(s.ready)return;s.ready=true;eye?eye.observe(s):s.classList.add('live');
  const r=s.querySelector('.reel');if(!r?.querySelector('img'))return;reel(r);reelKeys(r);
  const big=e=>{const im=(calm&&e.target.closest&&e.target.closest('img'))||r.querySelector('img.on')||r.querySelector('img'),c=new Image(),title=s.querySelector('figcaption span')?.textContent||'';c.src=im.src;c.alt=im.alt||title;enlarge(c,title)};
  r.onclick=big;r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();big(e)}}});
 root.querySelectorAll('.todo input').forEach(c=>{const k='iw-todo:'+c.id;const say=c.nextElementSibling?.textContent.trim()||'1';try{const v=localStorage.getItem(k);c.checked=v!==null;if(v==='1'&&say!=='1')localStorage.setItem(k,say)}catch{}c.onchange=()=>{try{c.checked?localStorage.setItem(k,say):localStorage.removeItem(k)}catch{const box=c.closest('.todo');if(!box.nextElementSibling?.matches('.unsaved'))box.after(el(null,'p','이 브라우저에는 체크한 것을 저장하지 못합니다. 창을 닫으면 사라집니다.','sub unsaved'))}}})
}
/* 움직임 설정을 도중에 바꿔도 따라간다 */
still.addEventListener('change',()=>{
 calm=still.matches;
 document.querySelectorAll('.shot .reel').forEach(reelKeys);
 document.querySelectorAll('.stopper').forEach(b=>b.hidden=calm);
 document.querySelectorAll('.fig[data-steps]').forEach(f=>{clearTimeout(f.timer);if(calm)step(f,Number(f.dataset.steps));else if(f.go)f.go()})
});
/* 종이에는 마지막 단계를 찍는다 */
addEventListener('beforeprint',()=>document.querySelectorAll('.fig[data-steps]').forEach(f=>{f.prior=f.now;clearTimeout(f.timer);step(f,Number(f.dataset.steps),true)}));
addEventListener('afterprint',()=>document.querySelectorAll('.fig[data-steps]').forEach(f=>{f.now=f.prior||1;f.go()}));
return {start,step}
})();
document.documentElement.classList.add('js');IWFig.start();
