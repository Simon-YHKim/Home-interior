(()=>{
'use strict';
IW.reading(document.querySelector('main'));IW.memo();
const box=document.getElementById('evidence'),n=Number(document.body.dataset.chapter);
if(box)IW.chapter(n).then(rows=>IW.browser(box,rows,false)).catch(()=>{box.querySelector('[data-num]').textContent='근거 파일을 읽지 못했습니다. wiki 폴더를 통째로 옮겼는지 확인하세요.'});
/* 휴대폰에서는 의견 목록을 접어 두고 본문을 먼저 보인다. 위쪽 띠에 지금 읽는 의견을 적고, 누르면 목록으로 간다. */
const list=document.querySelector('.tocbox'),toc=document.getElementById('list'),strip=document.getElementById('now');
if(list&&matchMedia('(max-width:1020px)').matches)list.open=false;
if(toc&&strip){
 const items=[...toc.children],from=toc.start||1,arts=[...document.querySelectorAll('.syn')].map(e=>({e,i:items.findIndex(li=>li.firstChild.hash==='#'+e.id)})).filter(x=>x.i>=0),a=strip.querySelector('a');let at=null,busy=false;
 const look=()=>{busy=false;const line=innerHeight*.4,x=arts.findLast(x=>x.e.getBoundingClientRect().top<line),on=x&&x.e.getBoundingClientRect().bottom>90?x:null;if(on===at)return;at=on;strip.hidden=!on;if(on){a.replaceChildren();IW.el(a,'b',(from+on.i)+' / '+toc.dataset.total);IW.el(a,'span',items[on.i].textContent);a.setAttribute('aria-label',(from+on.i)+'번째 의견을 읽는 중. 의견 목록으로 가기')}};
 a.addEventListener('click',()=>{list.open=true});addEventListener('scroll',()=>{if(!busy){busy=true;requestAnimationFrame(look)}},{passive:true});look()
}
/* 낱말 풀이. 첫소리 단추와 찾기를 함께 쓴다. */
const word=document.getElementById('termq'),rows=[...document.querySelectorAll('.term')];
if(word){
 const keys=[...document.querySelectorAll('#sounds button')];let sound='';
 const show=()=>{const w=IW.norm(word.value);let k=0;rows.forEach(r=>{r.hidden=!IW.norm(r.textContent).includes(w)||!!sound&&r.dataset.s!==sound;if(!r.hidden)k++});document.getElementById('termn').textContent=k?'낱말 '+k+'개':'맞는 낱말이 없습니다. 첫소리를 ‘전체’로 바꾸거나 글자를 줄여 보세요.'};
 word.oninput=show;keys.forEach(b=>b.onclick=()=>{sound=b.dataset.s;keys.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));show()})
}
})();
