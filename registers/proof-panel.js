'use strict';
(() => {
 const panel=$('proofDialog'),save=$('proofSave'),scope=$('proofScope'),transport=$('proofTransport');
 let source=null,suite=null;
 function reset(){
  source=suite=null;save.disabled=true;
  scope.replaceChildren();
  for(const id of ['proofCoverage','proofBytes','proofSkipped','proofRounded','proofRule','proofTip'])$(id).textContent='';
 }
 // Studio projects have no vendor-rule field. Recognize the complete bundled
 // definition, even after its initial readings or unit ID have been edited.
 function isB23Project(project){
  const ref=meterExamples.get('abb-b23');
  if(project.name!==ref.name)return false;
  const rows=csv(ref.csv).slice(1);
  return project.points.length===rows.length&&rows.every(({row})=>{
   const base=point(Object.fromEntries(fields.map((k,i)=>[k,row[i]])),'zero').p;
   return project.points.some(p=>fields.every(k=>k==='initial'||p[k]===base[k]))
  })
 }
 function preview(){
  suite=null;save.disabled=true;
  $('proofBytes').textContent='';$('proofBytes').hidden=true;
  $('proofRule').textContent=$('proofSkipped').textContent=$('proofRounded').textContent=$('proofTip').textContent='';
  $('proofDetails').hidden=true;$('proofDetails').open=false;
  if(!source||checked!==source)return;
  try{
   const data=scope.value==='all'?source:{...source,points:[source.points[Number(scope.value)]]};
   const result=studioProof.build(data,transport.value);
   suite=result.suite;
   const total=suite?.cases.length||0;
   $('proofCoverage').textContent=t(total+' of '+data.points.length+' signals included',data.points.length+' 个信号中包含 '+total+' 个');
   if(result.excluded.length){
    $('proofDetails').hidden=false;
    $('proofSkipped').textContent=t('Excluded coils and discrete inputs','跳过线圈和离散输入')+' · '+result.excluded.join(', ');
   }
   if(!total){
    $('proofTip').textContent=t('Add an input or holding register to enable export.','请添加输入寄存器或保持寄存器后再导出。');
    return
   }
   // Apply only documented all-ones patterns for the ABB example.
   // Do not infer vendor identity from a user-entered project name.
   const abb=(slug==='abb-b23'&&!$('meterNote').hidden)||isB23Project(source);
   let reserved=0;
   for(const c of suite.cases){
    if(!abb||c.fc!==3)continue;
    if(c.type==='uint32'&&[23296,23308].includes(c.address))c.invalid=['FFFFFFFF'];
    if(c.type==='uint16'&&c.address===23340)c.invalid=['FFFF'];
    if(c.invalid)reserved++
   }
   $('proofRule').textContent=reserved
    ?t('ABB B23 · All-FFFF is invalid on '+reserved+' matched reads. Other device rules are not applied.','ABB B23 · '+reserved+' 条匹配读取已排除全 FFFF，其他设备规则未应用。')
    :t('Check wiring and reserved values separately. No device rules applied.','请单独核对接线与保留值。当前未应用设备规则。');
   if(result.rounded.length){
    $('proofDetails').hidden=false;
    $('proofRounded').textContent=t('Numeric tolerances can admit more than one byte pattern','数值容差内可能存在多种字节组合')+' · '+suite.cases.filter(c=>c.tolerance).map(c=>c.name+' ±'+c.tolerance).join(', ');
   }
   const c=suite.cases[0];
   $('proofBytes').textContent=[t('First read','首条读取')+' · '+c.name+' · '+c.expected+' '+c.unit+' ±'+c.tolerance,
      t('Request','请求')+'   '+c.request,t('Reply  ','响应')+'   '+c.reply].join('\n');
   $('proofBytes').hidden=false;
   save.disabled=false
  }catch{
   suite=null;
   $('proofCoverage').textContent=t('Cannot encode the selected values. Check the scale, range and precision.','所选数值无法编码，请检查比例、范围与精度。')
  }
 }
 $('proofExport').onclick=()=>{
  if(!checked)return;
  reset();source=checked;transport.value='rtu';
  scope.add(new Option(t('All signals','所有信号'),'all'));
  source.points.forEach((p,i)=>{
   if(['input','holding'].includes(p.area))scope.add(new Option(p.name+' · FC0'+(p.area==='holding'?3:4)+' / '+p.address,String(i)))
  });
  preview();panel.showModal()
 };
 transport.onchange=scope.onchange=preview;
 save.onclick=()=>{
  if(!source||checked!==source||!suite)return;
  file('synthetic-'+transport.value+'-suite.json',JSON.stringify(suite,null,2)+'\n');
  $('proofTip').textContent=t('In Modbus Proof, choose Import JSON, select the file, then Load & run.','在 Modbus Proof 中选择 Import JSON，打开文件后点击 Load & run。')
 };
 $('proofClose').onclick=()=>panel.close();
 panel.onclose=()=>{reset();$('exportBtn').focus()};
})();
