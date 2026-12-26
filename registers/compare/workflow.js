'use strict';
function sourceLabel(p){
 const {line,address,range}=p.source;
 return [t('Row ','第 ')+line+t('',' 行'),t('addr ','地址 ')+(range?range[6]+' → ':'')+address,
  p.unitId!==null?'ID '+p.unitId:''].filter(Boolean).join(' · ')
}
function sourceOptions(side){
 return {name:sources[side]?.name,format:$(side+'Format').value,unitId:$(side+'Unit').value,
  mapping:sources[side]?.mapping}
}
function mappingPreview(side){
 const src=sources[side],{format}=sourceOptions(side),range=format==='ignition81',custom=format==='custom';
 const preview=$(side+'Preview'),columns=$(side+'Columns'),unit=$(side+'Unit'),hint=$(side+'Hint');
 const basis=$(side+'Basis');
 basis.querySelector('[value="reference"]').disabled=range;
 columns.replaceChildren();
 hint.textContent=range?t('Radix 10 · Step false · Coil, DiscreteInput or HoldingRegisterUInt16.','十进制 · Step 为 false · Coil、DiscreteInput 或 HoldingRegisterUInt16。'):
  custom?t('Map the required fields (*). Use Studio values.','请映射必填列（*）。值的格式与模板一致。'):
  t('Decimal addresses · One device per file.','十进制地址 · 每份表限一台设备。');
 preview.textContent='';
 unit.closest('label').hidden=range;
 if(!src?.text)return;
 if(custom){
  let header;
  try{header=csv(src.text,32)[0].row}catch{return}
  if(!src.mapping){
   src.mapping={};
   header.forEach((h,i)=>{
    const k=mapColumns.find(k=>k.toLowerCase()===h.toLowerCase());
    if(k&&header.filter(v=>v.toLowerCase()===h.toLowerCase()).length===1)src.mapping[k]=i
   })
  }
  for(const key of mapColumns){
   const label=element('label',(key==='address'?t('Address','地址'):word(key))+(fields.slice(0,3).includes(key)?' *':'')),select=element('select');
   select.id=side+'-'+key;
   select.append(new Option('—',''),...header.map((h,i)=>new Option((i+1)+' · '+h.slice(0,80),i)));
   select.value=src.mapping[key]??'';
   select.onchange=()=>{
    if(select.value==='')delete src.mapping[key];else src.mapping[key]=Number(select.value);
    resetFilter();update();$(select.id)?.focus()
   };
   label.append(select);columns.append(label)
  }
  unit.closest('label').hidden=Object.hasOwn(src.mapping,'unitId')
 }
 preview.textContent=src.text.slice(0,1500).split(/\r\n?|\n/).slice(0,3).join('\n');
 try{
  const {points}=mapSource(src.text,basis.value,side,sourceOptions(side));
  preview.textContent+='\n\n'+Array.from(points.values(),p=>sourceLabel(p)+' → '+span(p)+' · '+p.name+
   (p.source.missing.length?' · '+missingSettings(p):'')).join('\n')
 }catch(err){preview.textContent+='\n\n'+issue(err)}
}
for(const side of sides){
 $(side+'Format').onchange=()=>{
  $(side+'Basis').value='';
  resetFilter();update()
 };
 $(side+'Unit').oninput=()=>{
  delete $(side+'Unit').dataset.sample;
  resetFilter();update()
 }
}

let plan=null,review=null,readToken=0,readError=null,reading=false;
function resetRehearsal(){
 plan=review=readError=null;readToken++;reading=false;
 $('signal').replaceChildren();$('predictions').replaceChildren();
 $('review').hidden=true
}
const scenarios={
 baseline:['Original client · Before','原客户端 · 旧版'],legacy:['Old client · After','旧客户端 · 新版'],
 addressOnly:['Offset only · After','只改地址 · 新版'],corrected:['Updated client · After','更新客户端 · 新版']
};
function showPredictions(){
 const items=(review||plan).vectors.filter(v=>v.signal===$('signal').value);
 const el=$('predictions');
 el.replaceChildren();
 if(!items.length){
  el.append(element('p',t('No predictable reads. Check changes, required settings and initial values.','无可计算的读数。请核对变更项、必要字段和初始值。')));
  return
 }
 const hasLegacy=items.some(v=>v.scenario==='legacy');
 if(items.some(v=>v.scenario==='baseline')&&!hasLegacy){
  el.append(element('div',t('Old read unavailable on the new map.','新版点表无法预测旧配置的读数。'),'unavailable'))
 }
 for(const v of items){
  const div=element('div'),{value,words}=v.expected;
  const goal=plan.points.find(p=>p.name===v.signal)[v.map];
  const differences=layoutDifferences(v,goal);
  const wrong=!!differences.length||!matchesValue(value,v.target);
  div.dataset.scenario=v.scenario;div.dataset.wrong=wrong;
  const exact=String(value),compact=Number.isInteger(value)||exact.length<=10?exact:String(Number(value.toPrecision(6)));
  const read=element('strong',(compact===exact?'':'≈ ')+compact+' '+v.unit);
  read.title=exact;
  div.append(element('span',t(...scenarios[v.scenario])),read);
  if(compact!==exact)div.append(element('div',exact,'meta'));
  div.append(element('div','FC0'+v.fc+' @'+v.offset+' × '+v.width+' · '+v.type+' · '+v.order+' · ×'+v.scale,'meta'),
   element('code',words.join(' ')),element('div',v.reads.join(' + '),'origin'));
  if(differences.length)div.append(element('p',t('Target settings differ · ','与目标配置不符 · ')+differences.map(word).join(t(', ','、')),'warning'));
  if(wrong)div.append(element('p',t('Check target · ','核对目标值 · ')+v.target+' '+goal.unit,'warning'));
  if(v.observed){
   const ok=v.status==='match';
   const simulation=v.evidence==='simulation';
   div.append(element('p',(simulation?t('Simulated ','模拟读数 '):t('Reported ','导入读数 '))+v.observed.value+' · '+v.observed.words.join(' ')+
    ' · '+(ok?t('As predicted','符合预测'):t('Differs from prediction','与预测不符')),ok?'observed':'warning'),
    element('div',v.observed.client+' · '+v.observed.at,'meta'))
   if(v.targetValueStatus==='mismatch')div.append(element('p',t('Value differs from target','与目标值不符'),'warning'))
  }else if(review)div.append(element('p',t('Untested','待测')));
  el.append(div)
 }
}
function renderRehearsal(){
 plan??=makeRetest(result,result.sources,!!sources.before.sample);
 const names=[...new Set(plan.vectors.map(v=>v.signal))];
 const current=$('signal').value;
 const mismatches=new Set(review?.vectors.filter(v=>v.status==='mismatch'||v.targetLayoutStatus==='mismatch'||v.targetValueStatus==='mismatch').map(v=>v.signal));
 $('signal').replaceChildren(...names.map(n=>new Option(n+(mismatches.has(n)?t(' · Differs',' · 不符'):''),n)));
 $('signal').value=names.includes(current)?current:(result.rows.find(r=>r.reusedBy.length&&names.includes(r.name))?.name||names[0]||'');
 $('signal').hidden=!names.length;
 $('signal').setAttribute('aria-label',t('Preview signal','预演信号'));
 $('observations').setAttribute('aria-label',t('Import results','导入读回结果'));
 $('observations').closest('label').hidden=!names.length;
 $('vectors').textContent=names.length?t('Export vectors','导出向量'):t('Export map review data','导出点表复核数据');
 $('modeNote').textContent=t('Predicted from initial values · No device connection','根据初始值预测 · 未连接设备');
 $('review').hidden=!review;
 if(review)$('modeNote').textContent=t('Matching a prediction can reproduce an error. No device validation.','符合预测也可能复现错读。未验证真实设备。');
 const evidence=$('evidence'),n=plan.vectors.length;
 evidence.className=readError?'push warning':'push';
 if(readError)evidence.textContent=t(readError,issues[readError]||'文件无效');
 else if(reading)evidence.textContent=t('Reading results…','正在读取结果…');
 else if(review){
  const count=status=>review.vectors.filter(v=>v.status===status).length;
  const simulated=review.vectors.some(v=>v.evidence==='simulation');
  const layoutCount=review.vectors.filter(v=>v.targetLayoutStatus==='mismatch').length;
  evidence.textContent=(simulated?t('Includes simulation','含模拟结果'):t('Reported vs predicted','导入与预测对比'))+' · '+count('match')+t(' matched',' 符合')+' · '+
   count('mismatch')+t(' differed',' 不符')+' · '+count('pending')+t(' untested',' 待测')+
   (layoutCount?t(' · Target settings differ on '+layoutCount+' reads',' · '+layoutCount+' 条配置与目标不符'):'')
 }else evidence.textContent=n+t(' reads · No results imported',' 条读数 · 未导入结果');
 showPredictions()
}
$('signal').onchange=showPredictions;
$('vectors').onclick=()=>{if(plan)file('modbus-vectors.json',JSON.stringify(plan,null,2))};
$('review').onclick=()=>{if(review)file('modbus-review.json',JSON.stringify(review,null,2))};
$('observations').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';
 if(!f||!plan)return;
 const token=++readToken;
 review=readError=null;reading=true;renderRehearsal();
 try{
  requireTrue(f.size<=16000000,'Invalid observation');
  const bytes=await f.arrayBuffer();
  if(token!==readToken)return;
  const imported=parseRetest(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  review=reviewRetest(plan,imported);
  const firstMismatch=review.vectors.find(v=>v.status==='mismatch');
  if(firstMismatch)$('signal').value=firstMismatch.signal
 }catch(err){
  if(token!==readToken)return;
  readError=Object.hasOwn(issues,err.message)?err.message:'Invalid observation'
 }
 reading=false;renderRehearsal()
};
translate();example();
