'use strict';
const recorded={
 baseline:['12.5','02–03 / CDAB','00 00 41 48','Inlet flow matches the reference.','入口流量与目标相符。'],
 stale:['8.0','02–03 / CDAB','00 00 41 00','Reading the outlet. Expected 12.5 L/min.','误读出口流量，预期值为 12.5 L/min。'],
 offset:['2.34e−41','04–05 / CDAB','41 48 00 00','The address is right, but the words are reversed.','地址正确，两个字的顺序仍然颠倒。'],
 corrected:['12.5','04–05 / ABCD','41 48 00 00','Offset and word order corrected.','地址与字序均已修正。']
};
const controls=[...document.querySelectorAll('[data-case]')];
let state='stale';
function updateCase(){
 const [rate,config,bytes,en,cn]=recorded[state];
 for(const el of controls)el.setAttribute('aria-pressed',String(el.dataset.case===state));
 const read=document.getElementById('reading'),note=document.getElementById('meaning');
 read.textContent=rate;
 read.classList.remove('changed');void read.offsetWidth;read.classList.add('changed');
 document.getElementById('layout').textContent='FC04 / '+config;
 document.getElementById('raw').textContent=bytes;
 note.classList.toggle('warn',(state==='stale'||state==='offset'));
 note.textContent=((state==='stale'||state==='offset')?'⚠  ':'✓  ')+(zh?cn:en);
}
for(const btn of controls)btn.onclick=()=>{state=btn.dataset.case;updateCase()};
document.addEventListener('localechange',updateCase);
updateCase();
