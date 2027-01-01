'use strict';
const $=id=>document.getElementById(id);
const metrics=['Energy · kWh','System power · kW','Power factor · ratio','Phase A · kW','Phase B · kW','Phase C · kW'];
const fields=['Meter','Radio','Tolerance'];
const groups=metrics.map((name,i)=>{
 const row=document.createElement('div');
 row.className='columns';
 const slot=document.createElement('small'), metric=document.createElement('span'), result=document.createElement('strong');
 slot.textContent=(i<3?'System':'Phase')+' · '+(1+i%3);
 metric.textContent=name;metric.className='metric';
 row.append(slot,metric);
 const inputs=fields.map((title,j)=>{
  const label=document.createElement('label'), span=document.createElement('span'), input=document.createElement('input');
  input.id='x'+i+j;input.inputMode='decimal';
  input.setAttribute('aria-label',name+' '+title);
  span.textContent=title;label.append(span,input);row.append(label);return input;
 });
 row.append(result);$('channels').append(row);
 return {inputs,result};
});
const ids=['label','system','phase'].map($);
let report=null;
let synthetic=true;
function reset(){
 report=null;
 $('export').disabled=$('print').disabled=true;
 $('status').textContent='Not checked';
 $('reason').textContent='Check the identifiers and all six readings together.';
 $('result').dataset.state='';
 for(const {result} of groups){result.textContent='—';result.dataset.state=''}
}
function sample(mode){
 reset();synthetic=mode!=='new';
 $('origin').textContent=synthetic?'Synthetic example':'Local input';
 ids.forEach((input,i)=>input.value=synthetic?['001ACB40','001ACB40','001ACB41'][i]:'');
 const demo=['4518.61','6.60','0.94','1.20','2.30','3.10'];
 groups.forEach(({inputs},i)=>{
  inputs[0].value=synthetic?demo[i]:'';
  inputs[1].value=synthetic?demo[mode==='swap'&&i>=3&&i<5?7-i:i]:'';
  inputs[2].value=synthetic?'0.01':'';
 });
 $('sync').checked=synthetic;
 if(synthetic)check();
 else $('label').focus();
}
function parse(input){
 const str=input.value.trim();
 if(!/^-?\d{1,9}(?:\.\d{1,6})?$/.test(str))return null;
 const [whole,dec='']=str.replace('-','').split('.');
 return (str.startsWith('-')?-1:1)*Number(whole+dec.padEnd(6,'0'));
}
function finish(title,reason,state,rows){
 $('status').textContent=title;$('reason').textContent=reason;$('result').dataset.state=state;
 report={version:1,source:$('origin').textContent,checkedAt:new Date().toISOString(),verdict:title,reason,
  sameIntervalAndUnitsConfirmed:$('sync').checked,checks:rows.map((status,i)=>({channel:metrics[i],status}))};
 $('export').disabled=$('print').disabled=false;
}
function check(){
 reset();
 const [base,sys,phase]=ids.map(el=>el.value.trim().toUpperCase());
 if(!/^[A-F0-9]{7}0$/.test(base)||![sys,phase].every(x=>/^[A-F0-9]{8}$/.test(x)))
  return finish('Unverified','Enter all three eight-digit hexadecimal IDs. The label must end in 0.','bad',[]);
 if(sys!==base||phase!==base.slice(0,7)+'1')
  return finish('ID mismatch','Check the physical label against both records before comparing any readings.','bad',[]);
 if(!$('sync').checked)return finish('Unverified','Confirm both records use the same interval and units as the meter snapshot.','',[]);
 const data=groups.map(g=>g.inputs.map(parse));
 const rows=data.map(([a,b,t],i)=>{
  if([a,b,t].includes(null)||t<0||i===2&&[a,b].some(n=>Math.abs(n)>1000000)||i===0&&Math.min(a,b)<0)return 'Invalid';
  return Math.abs(a-b)<=t?'Within':'Outside';
 });
 const phases=[3,4,5];
 const ambiguous=rows.every(x=>x==='Within')&&phases.some(i=>phases.some(j=>j>i&&Math.abs(data[i][0]-data[j][0])<=data[i][2]+data[j][2]));
 groups.forEach(({result},i)=>{
  result.textContent=rows[i];result.dataset.state=rows[i]==='Within'?'ok':'bad';
 });
 if(rows.includes('Invalid'))return finish('Unverified','Correct the flagged entries. Check decimal precision, nonnegative energy and tolerances, and the power factor range.','bad',rows);
 if(rows.includes('Outside')){
  const swaps=phases.flatMap(i=>phases.filter(j=>j>i&&[i,j].every(k=>rows[k]==='Outside')&&
   Math.abs(data[i][0]-data[j][1])<=data[i][2]&&Math.abs(data[j][0]-data[i][1])<=data[j][2]).map(j=>'ABC'[i-3]+' / '+'ABC'[j-3]));
  return finish('Mismatch',swaps.length===1?'Possible '+swaps[0]+' phase swap. Confirm the channel mapping and recheck all flagged values.':'Review channel assignments, units and scaling for each flagged value.','bad',rows);
 }
 if(ambiguous)return finish('Phase order unverified','All six values are within tolerance, but phase reference ranges overlap. Use a snapshot with distinct phase loads.','',rows);
 return finish('Six readings within tolerance','Both IDs match the label pattern. The phase reference ranges are distinct. This check cannot establish wiring, radio performance or device identity.','ok',rows);
}
$('sheet').oninput=e=>{
 if(e.target!==$('sync'))$('sync').checked=false;
 if(synthetic)$('origin').textContent='Edited example';
 reset();
};
$('sheet').onsubmit=e=>{e.preventDefault();check()};
for(const name of ['demo','swap','new'])$(name).onclick=()=>sample(name);
$('print').onclick=()=>{if(report)window.print()};
$('export').onclick=()=>{
 if(!report)return;
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
 a.download='six-channel-check.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
sample('demo');
