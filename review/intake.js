'use strict';
const el=id=>document.getElementById(id);
const choice=(en,cn)=>zh?cn:en;
const details={
 modbus:{
  name:'Two-map review',price:450,
  volume:['Register words per revision','每版寄存器字数',['Up to 20','不超过 20'],['21 to 100','21 至 100'],['More than 100','超过 100']],
  basis:['Address convention','地址规则',['Zero-based offsets','从零开始'],['One-based offsets','从一开始'],['Five-digit references','五位参考地址'],['Different conventions','两版规则不同']],
  priority:[['Find old tags reading a different signal','找出读到其他信号的旧标签'],['Check word order and scaling','检查字序和比例'],['Review permission changes','检查权限变更']],
  scope:['One unit, two maps, up to 20 words per revision. Change list, three simulated read checks and an exceptions report.','一个单元、两版点表，每版最多 20 个字。变更清单、三个模拟读数用例与异常报告。']
 },
 bench:{
  name:'Offline bench setup',price:300,
  volume:['Holding-register words','保持寄存器字数',['Up to 20','不超过 20'],['More than 20','超过 20']],
  basis:['Local client','本地客户端',['Python test client','Python 测试客户端'],['HMI software','人机界面软件'],['Two different clients','两种客户端']],
  priority:[['Verify a write and the later readback','验证写入和后续读回'],['Check exception handling','核对异常响应'],['Verify timeout recovery','核对超时恢复']],
  scope:['One unit and one map, up to 20 holding-register words. A local simulator, three scripted scenarios and an evidence review.','一个单元、一版点表，最多 20 个保持寄存器字。交付本机模拟器、三个脚本场景和证据复核。']
 },
 yield:{
  name:'Test log review',price:450,
  volume:['Rows per export','每份文件行数',['Up to 25,000','不超过 25,000'],['More than 25,000','超过 25,000']],
  basis:['Reference batch','参考批次',['Same units and test route','相同样件和测试路线'],['Different test routes','测试路线不同'],['Different units','样件不同']],
  priority:[['Find missing test steps','查找遗漏步骤'],['Explain retest differences','解释复测差异'],['Reconcile first and final yields','核对首测及末次良率']],
  scope:['Two CSV files, one reference batch and one route. Compare results by serial and step, with a list of unresolved records.','两份 CSV，同一参考批次和路线。按序列号与步骤对账，并列明未决记录。']
 },
 analog:{
  name:'Circuit design check',price:180,
  volume:['Number of sensing paths','信号通道数',['One','一个'],['More than one','多个']],
  basis:['Circuit','电路类型',['Resistive divider','电阻分压器'],['First-order RC low-pass filter','一阶 RC 低通滤波器']],
  priority:[['Estimate input loading error','评估输入负载误差'],['Check component tolerances','核对元件容差'],['Compare two candidate values','比较两组候选值']],
  scope:['One low-voltage passive path. A reproducible SPICE model and load and tolerance checks under agreed assumptions.','一条低压无源通道。按约定假设交付可复算 SPICE 模型和负载、容差核对结果。']
 }
};
const fromURL=new URLSearchParams(location.search).get('service');
el('service').value=Object.hasOwn(details,fromURL)?fromURL:'modbus';
const fields=['volume','basis','priority'];
function configure(keep){
 const spec=details[el('service').value];
 for(const key of fields){
  const prev=el(key).value;
  const opts=spec[key];
  if(key!=='priority')el(key+'Title').textContent=choice(opts[0],opts[1]);
  const rows=key==='priority'?opts:opts.slice(2).concat([['To be confirmed','待确认']]);
  el(key).replaceChildren(...rows.map(pair=>new Option(choice(...pair),pair[0])));
  if(keep&&prev)el(key).value=prev;
  if(!keep && key!=='priority')el(key).selectedIndex=rows.length-1;
 }
 update();
}
function update(){
 const kind=el('service').value,s=details[kind],scope=choice(...s.scope);
 const uncertain=el('volume').selectedIndex!==0||el('basis').value==='To be confirmed'||(kind==='yield'&&el('basis').selectedIndex!==0);
 const price=choice('From USD '+s.price,'参考价 '+s.price+' 美元起');
 el('summary').replaceChildren();
 const title=document.createElement('h3');
 title.textContent=uncertain?choice('Scope check needed','需确认范围'):price;
 const text=document.createElement('p');
 text.textContent=(uncertain?price+choice(' for this standard scope. ','，适用于以下标准范围。'):'')+scope;
 el('summary').append(title,text);
 el('brief').textContent=['Hello OPC Lab,','','I would like to discuss '+(kind==='bench'?'an ':'a ')+s.name.toLowerCase()+'.','',
  s.volume[0]+': '+el('volume').value,s.basis[0]+': '+el('basis').value,'Goal: '+el('priority').value,'',
  'Could you confirm the scope, evidence required, fee and delivery options before we share any files?'].join('\n');
 el('copyMessage').textContent='';
 el('public').checked=false;
 setIssue();
}
function setIssue(){
 const button=el('issue'),consent=el('public').checked;
 button.setAttribute('aria-disabled',String(!consent));
 if(!consent){button.removeAttribute('href');return}
 const name=details[el('service').value].name;
 const params=new URLSearchParams({title:'Scope enquiry — '+name,body:'I am interested in the '+name.toLowerCase()+
  '. Could you explain the next steps and how to arrange a private conversation?\n\nPlease keep project details and contact information out of this public thread.'});
 button.href='https://github.com/fuyazhou/one-person-company-lab/issues/new?'+params;
}
el('service').onchange=()=>configure(false);
for(const key of fields)el(key).onchange=update;
el('public').onchange=setIssue;
el('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(el('brief').textContent);el('copyMessage').textContent=choice('Copied. Nothing sent.','已复制，未发送。')}
 catch{
  const range=document.createRange();range.selectNodeContents(el('brief'));const selection=getSelection();
  selection.removeAllRanges();selection.addRange(range);el('copyMessage').textContent=choice('Selected. Use Copy on your device.','已选中，请使用系统复制命令。')
 }
};
el('save').onclick=()=>{
 const a=document.createElement('a');a.download='opc-'+el('service').value+'-brief.txt';a.href=URL.createObjectURL(new Blob([el('brief').textContent],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)
};
document.addEventListener('localechange',()=>configure(true));
configure(false);
