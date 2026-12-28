/* 자재와 지역으로 목록을 좁힌다 */
(()=>{
 const root=document.getElementById('tool'),all=s=>[...root.querySelectorAll(s)],cats=all('.pick [data-cat]'),areas=all('.br-bars [data-region]');
 let cat=cats.some(b=>b.dataset.cat===location.hash.slice(1))?location.hash.slice(1):'',area='';
 const draw=()=>{
  let shops=0,places=0;
  for(const s of all('.br-cat')){
   s.hidden=!!cat&&s.dataset.cat!==cat;let any=0;
   for(const x of s.querySelectorAll('.br-shop')){
    const rows=[...x.querySelectorAll('.br-place>li')];for(const p of rows)p.hidden=!!area&&p.dataset.region!==area;
    const n=rows.filter(p=>!p.hidden).length;x.hidden=!!area&&!n;if(!x.hidden){any++;if(!s.hidden){shops++;places+=n}}
   }
   if(area&&!any)s.hidden=true
  }
  for(const b of cats)b.setAttribute('aria-pressed',b.dataset.cat===cat);
  for(const b of areas)b.setAttribute('aria-pressed',b.dataset.region===area);
  document.getElementById('br-count').textContent=shops?`업체 ${shops}곳, 전시장 ${places}곳을 보고 있습니다.`:'이 조건에 맞는 전시장이 없습니다. 지역을 다시 누르면 모두 보입니다.'
 };
 for(const b of cats)b.onclick=()=>{cat=b.dataset.cat;draw()};
 for(const b of areas)b.onclick=()=>{area=area===b.dataset.region?'':b.dataset.region;draw()};
 draw()
})();
