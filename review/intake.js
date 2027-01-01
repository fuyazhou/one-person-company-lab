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
 device:{
  name:'Read-only meter profile review',
  volume:['Read-only measurements','只读测量点数',['One to five','1 至 5 个'],['More than five','超过 5 个']],
  basis:['Meter and wiring','电表与接线',['One model and one configuration','一种型号和一种配置'],['Multiple models or configurations','多种型号或配置']],
  priority:[['Check byte and word order','核对字节序和字序'],['Verify scaling and units','核对比例和单位'],['Detect invalid readings','识别无效读数']],
  scope:['One meter model, one manual revision and one configuration for up to five read-only measurements. Repeat normal and fault cases offline with a Register Bench project, a zero-based CSV map and an English guide.','限一种电表型号、一个手册版本和一种配置，最多 5 个只读测量点。使用 Register Bench 项目、从零编址的 CSV 点表和英文指南，离线复测正常和异常情况。']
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
  basis:['Circuit','电路类型',['Resistive divider','电阻分压器'],['First-order RC low-pass filter','一阶 RC 低通滤波器'],['Divider with RC low-pass','分压加 RC 低通']],
  priority:[['Estimate input loading error','评估输入负载误差'],['Check component tolerances','核对元件容差'],['Compare two candidate values','比较两组候选值']],
  scope:['One low-voltage passive path. A reproducible SPICE model and load and tolerance checks under agreed assumptions.','一条低压无源通道。按约定假设交付可复算 SPICE 模型和负载、容差核对结果。']
 }
};
const guides={
 modbus:{
  material:['Available evidence','可提供的依据',['Two maps and known readings','两版点表和已知读数'],['Two maps only','只有两版点表'],['Only one map','只有一版点表']],
  example:['../sample/index.html','See the three checks and CSV ↗','查看三项核对与 CSV ↗'],
  need:['Provide two CSV revisions, the unit ID and three reference readings from a separate source. Write access needs a separate test.','准备两版 CSV、站号和三个有独立依据的参考读数。写入权限需另行测试。'],
  accept:'Trace three read checks to source rows, expected values and raw words. Flag unverified permissions.'
 },
 bench:{
  material:['Bench inputs','台架输入',['Map and known test values','点表与已知测试值'],['Map without test values','只有点表'],['Live access required','必须连接现场设备']],
  example:['../registers/replay/index.html','Replay a simulated readback ↗','查看写后读回回放 ↗'],
  need:['Prepare a holding-register CSV, client version and expected response for each scenario.','准备保持寄存器 CSV、客户端版本和各场景的预期响应。'],
  accept:'Record write acknowledgement and readback separately, with a trace and outcome for each agreed simulation.'
 },
 device:{
  material:['Reference material','参考资料',['Authorized manual and expected readings','获授权的手册和预期读数'],['Authorized manual only','只有获授权的手册'],['Live access required','必须连接现场设备']],
  example:['../device-library/index.html','Explore the Device Library ↗','查看设备库 ↗'],
  need:['Confirm the manual revision, wiring, firmware, byte and word order and expected readings. Keep credentials and production traffic out of the inquiry.','确认手册版本、接线、固件、字节序、字序和预期读数。请勿提供登录凭据或生产流量。'],
  accept:'Replay a normal reading and a rejected case offline. Compare raw words, units and outcomes with the recorded results for each point.'
 },
 yield:{
  material:['Attempt history','试次记录',['Complete, aligned attempts','完整且可对齐'],['Incomplete or interrupted tests','缺失或中止的测试'],['Attempt order unknown','试次顺序未知']],
  example:['../yield/index.html#compare','Try the batch comparison ↗','试用批次对账 ↗'],
  need:['Use the same serials and steps in both CSVs. Include an expected serial list to detect units absent from both.','两份 CSV 需有可对应的序列号和步骤。另备预期名单，才能发现两边都缺的整机。'],
  accept:'Trace changed results to attempts and source rows. Separate held records from paired yield denominators.'
 },
 analog:{
  material:['Design inputs','设计依据',['Loads, tolerances and limits','负载、容差与限值'],['Nominal values only','仅有标称值'],['Physical measurements required','必须实物量测']],
  example:['../circuits/index.html','Try the loaded circuit model ↗','试用带载电路模型 ↗'],
  need:['Prepare the source voltage, load range, component tolerances and acceptable output limits.','准备源电压、负载范围、元件容差和输出限值。'],
  accept:'Reproduce the worst corners and compare against agreed limits in an ideal passive model.'
 }
};
const fromURL=new URLSearchParams(location.search).get('service');
el('service').value=Object.hasOwn(details,fromURL)?fromURL:'modbus';
const fields=['volume','basis','priority','material'];
function configure(keep){
 const spec=details[el('service').value];
 for(const key of fields){
  const prev=el(key).value;
  const opts=key==='material'?guides[el('service').value].material:spec[key];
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
 const guide=guides[kind],material=el('material').selectedIndex;
 const single=kind==='modbus'&&material===2;
 const physical=(kind==='analog'||kind==='bench'||kind==='device')&&material===2;
 const incompatible=kind==='yield'&&[1,2].includes(el('basis').selectedIndex);
 const multiple=kind==='device'&&el('basis').selectedIndex===1;
 const oversized=el('volume').selectedIndex!==0&&el('volume').value!=='To be confirmed';
 const blocked=single||physical||incompatible||multiple;
 const uncertain=blocked||oversized||el('volume').value==='To be confirmed'||el('basis').value==='To be confirmed'||
  material!==0;
 const price=s.price?choice('From USD '+s.price,'参考价 '+s.price+' 美元起'):'';
 const reason=single?['Two revisions are required. For one holding-register map, consider an offline bench.','双版本核对需要两版点表。只有一版保持寄存器点表时，可改看离线台架。','Can one map support a bench test?']:
  physical?['Physical testing and live connections are outside this offline service.','离线服务不含实物量测和现场连接。','Which parts could be checked offline?']:
  incompatible?['Both exports must cover the same units and route. Totals alone cannot establish equivalence.','两份导出需对应相同样件和路线。仅凭汇总数无法证明一致。','What would make the two exports comparable?']:
  multiple?['Start with one model and one configuration. Additional profiles need a separate scope.','请先选择一种型号和一种配置。其他配置需另行约定范围。','Could we start with one model and one configuration?']:
  oversized?['The selected volume exceeds this pilot. Choose a smaller subset or request a separate estimate.','所选规模超出试单上限。可先选取一个子集，或单独询价。','Could we start with a subset or get a separate estimate?']:null;
 const title=document.createElement('h3');
 title.textContent=blocked?choice('Outside standard scope','超出标准范围'):uncertain?choice('Scope check needed','需确认范围'):price||choice('Offline profile review','离线配置核对');
 el('summary').replaceChildren(title);
 el('summary').classList.toggle('attention',Boolean(reason));
 for(const line of [reason&&choice(...reason),!blocked&&((uncertain&&!oversized&&price?price+' · ':'')+scope),!blocked&&choice(...guide.need)]){
  if(!line)continue;
  const p=document.createElement('p');p.textContent=line;el('summary').append(p);
 }
 const example=el('example');
 example.href=single?'?service=bench':guide.example[0];
 example.textContent=single?choice('See offline bench scope ↗','查看离线台架范围 ↗'):choice(...guide.example.slice(1));
 const brief=['Hello OPC Lab,','',blocked?'Could you suggest a feasible offline alternative to the '+s.name.toLowerCase()+'?':'I would like to discuss '+(kind==='bench'?'an ':'a ')+s.name.toLowerCase()+'.','',
  s.volume[0]+': '+el('volume').value,s.basis[0]+': '+el('basis').value,guide.material[0]+': '+el('material').value,
  'Goal: '+el('priority').value,'Timing: '+el('window').value,'Purchasing: '+el('terms').value,'',
  reason?'Scope question: '+reason[2]:
   s.price?'Standard pilot reference: from USD '+s.price+' (subject to scope).':'Proposed scope: '+s.scope[0],
  !blocked?'Proposed acceptance: '+guide.accept:'Please identify any requirements that cannot be checked offline.','',
  'Could you confirm required inputs, fee, timing and revision terms before we exchange files?'].join('\n');
 el('brief').textContent=brief;
 el('email').href='mailto:'+el('address').textContent+'?subject='+encodeURIComponent('Scope enquiry - '+s.name)+'&body='+encodeURIComponent(brief.replaceAll('\n','\r\n'));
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
el('service').onchange=()=>{
 el('terms').selectedIndex=el('window').selectedIndex=0;
 configure(false);
};
el('window').onchange=el('terms').onchange=update;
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
