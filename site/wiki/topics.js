(()=>{
'use strict';
const {el,store,keep}=IW,id=s=>document.getElementById(s);IW.memo();
/* 점검 체크와 현장 기록은 이 브라우저에 저장한다. */
const done=[...document.querySelectorAll('.finish input')],name=e=>e.closest('li').querySelector('a').textContent,pass=e=>e.closest('li').querySelector('.pass').lastChild.textContent.trim();
const parts=[...document.querySelectorAll('.phase')],mine=id('mine');let picked=0;
const count=()=>{const n=done.filter(x=>x.checked).length;id('progress').textContent='완료 '+n+' / '+done.length;mine.textContent=n||picked?'끝낸 주제 '+n+'개 · 체크한 할 일 '+picked+'개 모아 보기 ↓':'점검 기록 보기 ↓';
 /* 단계 줄에 끝낸 수를 적는다. */
 parts.forEach(p=>{const all=[...p.querySelectorAll('.finish input')],k=all.filter(x=>x.checked).length,a=document.querySelector('.rail a[href="#'+p.id+'"]'),s=a.querySelector('small')||el(a,'small');s.textContent=k?k+'/'+all.length:''})},told=ok=>{if(!ok)id('saved').textContent='이 브라우저에는 저장하지 못했습니다. 닫기 전에 파일로 저장하세요.'};
done.forEach(e=>{const k='iw-done:'+e.value;e.checked=keep.get(k)==='1';e.onchange=()=>{told(keep.set(k,e.checked?'1':''));count()}});count();
id('note').value=keep.get('iw-note')||'';id('note').oninput=()=>told(keep.set('iw-note',id('note').value));
/* 의견마다 체크한 '현장에서 확인할 일'. figures.js가 체크한 글을 그대로 저장해 둔다. */
const label=n=>n===91?'사례 비교':n===92?'가전 점검표':n+'장';
const ticked=()=>{const out=new Map();try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k.startsWith('iw-todo:'))continue;const code=k.slice(8),s=store.synthesis.find(x=>code.startsWith(x[1]+'-')),v=localStorage.getItem(k),t=s?label(s[0])+' · '+s[2]:'그 밖의 항목';if(!out.has(t))out.set(t,{s,list:[]});out.get(t).list.push(v==='1'?'체크한 항목':v)}}catch{}return new Map([...out].sort((a,b)=>(a[1].s?.[0]||99)-(b[1].s?.[0]||99)))};
const tray=el(null,'details',null,'ticked'),top=el(tray,'summary');id('progress').after(tray);
const show=()=>{const all=ticked(),n=[...all.values()].reduce((a,x)=>a+x.list.length,0);picked=n;count();document.querySelectorAll('.lines [data-ticks]').forEach(s=>s.textContent='');all.forEach(({s,list})=>{const at=s&&document.querySelector('#m'+s[0]+' [data-ticks]');if(at)at.dataset.sum=(Number(at.dataset.sum)||0)+list.length});document.querySelectorAll('.lines [data-ticks]').forEach(s=>{if(s.dataset.sum)s.textContent=' · 체크한 할 일 '+s.dataset.sum+'개';delete s.dataset.sum});top.textContent=n?'의견에서 체크한 항목 '+n+'개':'의견에서 체크한 항목이 아직 없습니다.';while(top.nextSibling)top.nextSibling.remove();all.forEach(({s,list},t)=>{const p=el(tray,'p');if(s){const a=el(p,'a',t);a.href=IW.page(s[1],s[4])}else el(p,'b',t);const ul=el(tray,'ul');list.forEach(x=>el(ul,'li',x))})};
show();IW.load('index.js').then(()=>Promise.all((store.meta.notes||[]).map(IW.load))).then(show).catch(()=>{});addEventListener('storage',show);addEventListener('pageshow',show);
id('getNotes').onclick=()=>IW.save('InteriorWiki_Checklist.md','# 현장 점검표\n\n'+done.map(e=>'- ['+(e.checked?'x':' ')+'] '+e.value+'. '+name(e)+'\n  - '+pass(e)).join('\n')+'\n\n## 의견에서 체크한 항목\n\n'+([...ticked()].map(([t,{list}])=>'### '+t+'\n'+list.map(x=>'- [x] '+x).join('\n')).join('\n\n')||'없음')+'\n\n## 현장 기록\n\n'+id('note').value);
id('print').onclick=()=>window.print()
})();
