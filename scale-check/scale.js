'use strict';
const $ = id => document.getElementById(id);
const points = [
  {id:'voltage',name:'A–N voltage',address:50078,scale:50085,sf:-1,unit:'V',raw:'2305',target:'230.5'},
  {id:'current',name:'Phase A current',address:50073,scale:50076,sf:-1,unit:'A',raw:'125',target:'12.5'},
  {id:'frequency',name:'Frequency',address:50086,scale:50087,sf:-2,unit:'Hz',raw:'5998',target:'59.98'}
];
const fields = ['Address','Raw word','SF address','SF word','Target','Unit'];
for(const p of points){
  const section = document.createElement('section');
  section.className = 'point';
  section.setAttribute('aria-labelledby',p.id);
  section.innerHTML = `<div><h3 id="${p.id}">${p.name}</h3>
    <small>R22A · ${p.address} / ${p.scale} · SF ${p.sf} · ${p.unit}</small></div>
    <div class="fields">${fields.map((label,i)=>`<label>${label}${i===5?
      '<select><option value="">—</option><option>V</option><option>A</option><option>Hz</option></select>':
      `<input autocomplete="off" spellcheck="false" inputmode="${['numeric','text','numeric','text','decimal'][i]}">`}</label>`).join('')}</div>
    <p class="result"></p><p class="record"></p>`;
  $('points').append(section);
  p.inputs = [...section.querySelectorAll('input,select')];
  p.result = section.querySelector('.result');
  p.record = section.querySelector('.record');
}
let sample = true;
function word(s,signed=false){
  if(!/^(?:\d{1,5}|0x[0-9a-f]{1,4})$/i.test(s) && !(signed && /^-\d{1,5}$/.test(s)))return null;
  const n = Number(s);
  if(n>65535 || n< -32768)return null;
  return signed && n>=32768 ? n-65536 : n;
}
function check(p){
  const values = p.inputs.map(input=>input.value.trim());
  const [address,raw,scale,factor,target,unit] = values;
  p.record.textContent = fields.map((field,i)=>field+' '+(values[i] || '—')).join(' · ');
  const value = word(raw), sf = word(factor,true);
  const problems = [];
  function validate(i,ok,reason){
    p.inputs[i].setAttribute('aria-invalid',String(Boolean(values[i]) && !ok));
    if(values[i] && !ok)problems.push(reason);
  }
  validate(0,address===String(p.address),'Expected address '+p.address);
  validate(1,value!==null && value!==65535,value===65535?'Raw unavailable':'Invalid uint16 word');
  validate(2,scale===String(p.scale),'Expected SF address '+p.scale);
  validate(3,sf===p.sf,sf===-32768?'SF unavailable':sf===null || Math.abs(sf)>10?'Invalid SF word':'SF '+sf+' differs from '+p.sf);
  validate(4,/^\d+(?:\.\d+)?$/.test(target),'Use a nonnegative decimal target');
  validate(5,unit===p.unit,'Expected '+p.unit);
  if(problems.length)return problems.join(' · ');
  if(values.includes(''))return 'Missing '+fields.filter((field,i)=>!values[i]).join(', ').toLowerCase();
  // Shift digits exactly. A rounded float could hide a small target discrepancy.
  const digits = String(value).padStart(1-p.sf,'0');
  const scaled = digits.slice(0,p.sf)+'.'+digits.slice(p.sf);
  const normalized = s=>{
    const [integer,fraction=''] = s.split('.');
    return integer.replace(/^0+(?=\d)/,'')+'.'+fraction.replace(/0+$/,'');
  };
  const matched = normalized(scaled)===normalized(target);
  p.result.textContent = (matched?'Match':'Mismatch')+' · '+value+' × 10^'+sf+' = '+scaled+' '+unit+' · Target '+target+' '+unit;
  return matched ? '' : p.result.textContent;
}
function update(){
  const model = $('model').value.trim(), length = $('length').value.trim();
  const valid = /^20[1-4]$/.test(model) && length==='105';
  $('context').textContent = 'ID '+(model||'—')+' · Length '+(length||'—')+' · '+(valid?'AC integer header matches':'Requires model 201–204 and length 105');
  let count = 0;
  for(const p of points){
    const error = check(p);
    if(error)p.result.textContent = error;
    else count++;
    p.result.dataset.state = !error?'match':error.startsWith('Missing')?'missing':'error';
  }
  $('origin').textContent = sample?'Synthetic example · Start blank for your data':'Manual entries · '+($('confirm').checked?'Source confirmed by user · One unscaled capture and independent targets':'Source unconfirmed');
  if(!valid){
    $('status').textContent = 'Check model header · Comparison blocked';
    return;
  }
  const reason = count!==3?'Review readings':sample?'Example only':!$('confirm').checked?'Confirm source below':'Comparison complete';
  $('status').textContent = count+' of 3 pairs match · '+reason;
}
function load(mode){
  sample = mode!=='blank';
  $('model').value = sample?'203':'';
  $('length').value = sample?'105':'';
  for(const p of points){
    const sf = p.sf===-1 || mode==='fault'?'0xFFFF':'0xFFFE';
    const values = [p.address,p.raw,p.scale,sf,p.target,p.unit];
    p.inputs.forEach((input,i)=>input.value=sample?values[i]:'');
  }
  $('confirm').checked = false;
  $('confirm').disabled = sample;
  document.querySelector('.confirmation').hidden = sample;
  update();
}
$('sheet').addEventListener('input',event=>{
  if(event.target!==$('confirm'))$('confirm').checked = false;
  update();
});
$('example').onclick = ()=>load('example');
$('fault').onclick = ()=>load('fault');
$('clear').onclick = ()=>{load('blank');$('model').focus()};
$('print').onclick = ()=>window.print();
window.addEventListener('beforeprint',update);
load('example');
