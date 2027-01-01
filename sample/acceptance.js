'use strict';
(() => {
 const panel = document.querySelector('#acceptance');
 const buttons = panel.querySelectorAll('[data-run]');
 const headers = panel.querySelectorAll('th');
 const labels = {'Inlet flow':'入口流量','Tank level':'储罐液位','Target level':'目标液位'};
 let selected = 'reference';

 function draw() {
  const local = (en,zh) => document.documentElement.lang === 'en' ? en : zh;
  const rows = tankRuns[selected];
  const body = panel.querySelector('tbody');
  body.replaceChildren();
  let passed = 0;
  for (const signal of rows) {
   const {name,range:[min,max],rows:[r1,r2],prediction,value,words,required} = signal;
   const unit = name === 'Inlet flow' ? ' L/min' : '%';
   const within = value >= min && value <= max;
   const same = words.join(' ') === required.join(' ');
   const ok = within && same;
   if (ok) passed++;
   const row = body.insertRow();
   function cell(text,sub) {
    const td = row.insertCell();
    td.dataset.label = headers[td.cellIndex].textContent;
    td.append(text);
    if (sub) {
     const small = document.createElement('small');
     small.textContent = sub;
     td.append(small);
    }
    return td;
   }
   cell(local(name,labels[name]),'R1 · '+r1+' / R2 · '+r2);
   cell(prediction+unit);
   const reading = cell(value+unit,words.join(' '));
   if (!within) reading.className = 'flag';
   if (!same) reading.lastChild.className = 'flag';
   cell((min === max ? min : min+'–'+max)+unit,required.join(' '));
   cell(ok ? local('Pass','通过') : local('Fail','未通过')).className = ok ? 'good' : 'flag';
  }
  const pass = passed === rows.length;
  const status = panel.querySelector('.outcome strong');
  status.className = pass ? 'good' : 'flag';
  status.textContent = (pass ? local('PASS','通过') : local('FAIL','未通过'))+' · '+passed+'/'+rows.length;
  panel.querySelector('.outcome span').textContent = pass
   ? local('All three readings and their raw words meet the requirements.','三个读数和原始字均符合验收要求。')
   : local('Flow matches the map prediction but exceeds the limit. The first word changed from 4148 to 4158.','入口流量符合点表预测，但超出验收范围。第一个字从 4148 变为 4158。');
  for (const button of buttons) button.setAttribute('aria-pressed',button.dataset.run === selected);
 }
 for (const button of buttons) button.addEventListener('click',() => {
  selected = button.dataset.run;
  draw();
 });
 document.addEventListener('localechange',draw);
 draw();
 panel.hidden = false;
})();
