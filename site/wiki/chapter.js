(()=>{
'use strict';
IW.memo();
const main=document.querySelector('main');
const box=document.getElementById('evidence');
const chapters=(document.body.dataset.chapters||'').split(',').map(Number).filter(n=>Number.isInteger(n)&&n>0);
if(box&&chapters.length&&!IW.store.meta?.release){
 IW.evidence(chapters).then(rows=>IW.browser(box,rows)).catch(()=>{
  box.querySelector('[data-num]').textContent='근거 파일을 읽지 못했습니다. wiki 폴더의 위치를 확인해 주세요.'
 })
}

/* 분류가 있는 의견만 거른다. 분류하지 않은 본문은 그대로 둔다. */
const articles=[...document.querySelectorAll('main article:is([data-need="must"],[data-need="good"],[data-need="skip"])')];
if(articles.length){
 const bar=IW.el(null,'div',null,'needs'),status=IW.el(null,'p',null,'sub');
 bar.setAttribute('role','group');bar.setAttribute('aria-label','공사 필요성');
 status.setAttribute('role','status');
 const buttons=[['','전체'],['must','꼭 할 것'],['good','하면 좋은 것'],['skip','빼도 되는 것']].map(([value,label])=>{
  const b=IW.el(bar,'button',label);b.type='button';b.dataset.need=value;
  b.onclick=()=>show(value);return b
 });
 bar.append(status);
 const heading=main.querySelector('h1');
 if(heading)heading.after(bar);else main.prepend(bar);
 function show(value){
  let count=0;
  for(const a of articles){a.hidden=!!value&&a.dataset.need!==value;if(a.hidden)count++}
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.need===value));
  status.textContent=count?'의견 '+count+'개를 숨겼습니다.':'모든 의견을 표시합니다.';
  document.dispatchEvent(new Event('iw-need'))
 }
 function reveal(){
  const target=IW.target(),a=target?.closest('article[data-need]');
  if(a?.hidden&&articles.includes(a)){
   show('');IW.revealCrew();target.scrollIntoView({block:'start'})
  }
 }
 show('');reveal();
 addEventListener('hashchange',reveal);
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href]');
  if(a&&a.href===location.href&&a.hash)reveal()
 })
}

(function () {
  'use strict';

  const { node, works } = document.body.dataset;
  const heading = main?.querySelector('h1');
  if (!node || !works || !heading) return;

  let entries;
  try {
    const mapping = JSON.parse(works);
    if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) return;
    entries = Object.entries(mapping).filter(([key, title]) =>
      key && typeof title === 'string' && title.trim()
    );
  } catch {
    return;
  }
  if (!entries.length) return;

  const note = document.createElement('p');
  const text = document.createElement('span');
  const choose = document.createElement('a');
  note.className = 'fl-chapter-choice';
  note.setAttribute('role', 'status');
  note.hidden = true;
  choose.href = 'start.html#pick';
  choose.textContent = '고르기';
  note.append(text, ' ', choose);

  function draw() {
    let saved;
    try {
      const raw = IW.keep?.get ? IW.keep.get('iw-start') : localStorage.getItem('iw-start');
      saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      note.remove();
      return;
    }
    if (!saved || ![3, 4, 5].includes(saved.v) || !Array.isArray(saved.on) ||
        !saved.on.every(key => typeof key === 'string' && key.trim())) {
      note.remove();
      return;
    }
    const on = new Set(saved.on);
    const names = entries.filter(([key]) => on.has(key)).map(([, title]) => title);
    text.textContent = names.length ?
      `이번에 할 공사: ${names.join(', ')}` : '이번에 제외한 공정이에요';
    note.classList.toggle('fl-not-picked', !names.length);
    note.hidden = false;
    if (!note.isConnected) heading.after(note);
  }

  window.addEventListener('storage', event => {
    if (event.key === null || event.key === 'iw-start' || event.key === 'iw-way') draw();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) draw();
  });
  document.addEventListener('iw-way', draw);
  document.addEventListener('iw-start', draw);
  draw();
})();

/* 낱말 풀이 */
const word=document.getElementById('termq');
if(word){
 const rows=[...document.querySelectorAll('.term')],keys=[...document.querySelectorAll('#sounds button')];
 let sound='';
 function show(){
  const w=IW.norm(word.value);let count=0;
  for(const r of rows){
   r.hidden=!IW.norm(r.textContent).includes(w)||!!sound&&r.dataset.s!==sound;
   if(!r.hidden)count++
  }
  document.getElementById('termn').textContent=count?'낱말 '+count+'개':'맞는 낱말이 없습니다. 첫소리를 전체로 바꾸거나 검색어를 줄여 주세요.'
 }
 function choose(value){
  sound=value;
  keys.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.s===sound)));
  show()
 }
 function restore(){
  const p=new URLSearchParams(location.hash.slice(1));
  if(!p.has('q'))return;
  word.value=p.get('q');choose('');
  const exact=rows.find(r=>IW.norm(r.querySelector('h2')?.textContent)===IW.norm(word.value));
  (exact||rows.find(r=>!r.hidden)||word).scrollIntoView({block:'start'})
 }
 word.oninput=show;
 keys.forEach(b=>b.onclick=()=>choose(b.dataset.s));
 addEventListener('hashchange',restore);restore()
}
})();
