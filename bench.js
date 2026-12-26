'use strict';
const toggle=document.getElementById('language');
const messages=[...document.querySelectorAll('[data-zh]')].map(el=>[el,el.textContent]);
let zh=false;
try{zh=localStorage.getItem('opc-language')==='zh'}catch{}
function renderLanguage(){
 document.documentElement.lang=zh?'zh-Hans':'en';
 for(const [el,en] of messages) el.textContent=zh?el.dataset.zh:en;
 toggle.textContent=zh?'English':'中文';
 document.dispatchEvent(new Event('localechange'));
}
toggle.addEventListener('click',()=>{
 zh=!zh;
 try{localStorage.setItem('opc-language',zh?'zh':'en')}catch{}
 renderLanguage();
});
renderLanguage();
// Some browsers open file:// Python links as text. Save the displayed source locally.
if(location.protocol==='file:' && document.getElementById('runnerSource')){
 const file=document.querySelector('a[download][href="retest.py"]');
 file.addEventListener('click',event=>{
  event.preventDefault();
  const a=document.createElement('a');
  a.download='retest.py';
  a.href=URL.createObjectURL(new Blob([document.getElementById('runnerSource').textContent],{type:'text/plain'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 });
}
