'use strict';
const el=id=>document.getElementById(id);
const choice=(en,cn)=>zh?cn:en;
const mapRequirements=[
 'One unit, two maps, one shared address convention. Each revision must total 3–20 slots. A 32-bit point uses two slots, a 16-bit word or bit uses one. Choose three changed signals present in both maps whose old addresses remain readable. Supply three independent reference readings, one per signal.',
 '同一单元的两版点表须使用相同地址规则。每版合计 3–20 个地址位，32 位测点占两个，16 位寄存器字或单个位点占一个。选择两版中都存在且旧地址仍可读的三个变更信号，各提供一个有独立依据的参考读数。'
];
const details={
 modbus:{
  name:'Two-map review',price:450,
  requirements:mapRequirements,
  volume:['Total address slots per revision','每版占用的地址位总数',['3–20','3–20'],['21 to 100','21 至 100'],['More than 100','超过 100'],['Fewer than 3','少于 3 个']],
  basis:['Address convention for both maps','两版点表的地址规则',['Zero-based offsets','从零开始'],['One-based offsets','从一开始'],['Five-digit references','五位参考地址'],['Different conventions','两版规则不同']],
  priority:[['Find old tags reading a different signal','找出读到其他信号的旧标签'],['Check word order and scaling','检查字序和比例'],['Review permission changes','检查权限变更']],
  scope:[mapRequirements[0]+' Change list, three simulated read checks and an exceptions report.',mapRequirements[1]+'交付变更清单、三个模拟读数用例与异常报告。']
 },
 bench:{
  name:'Offline bench setup',price:300,
  volume:['Holding-register words','保持寄存器字数',['Up to 20','不超过 20'],['More than 20','超过 20']],
  basis:['Local client','本地客户端',['Python test client','Python 测试客户端'],['HMI software','人机界面软件'],['Two different clients','两种客户端']],
  priority:[['Verify a write and the later readback','验证写入和后续读回'],['Check exception handling','核对异常响应'],['Verify timeout recovery','核对超时恢复']],
  scope:['One unit and one map, up to 20 holding-register words. A local simulator, three scripted scenarios and an evidence review.','一个单元、一版点表，最多 20 个保持寄存器字。交付本机模拟器、三个脚本场景和证据复核。']
 },
 device:{
  name:'Read-only meter replay project',
  volume:['Read-only measurements','只读测量点数',['One to five','1 至 5 个'],['More than five','超过 5 个']],
  basis:['Meter and wiring','电表与接线',['One model and one configuration','一种型号和一种配置'],['Multiple models or configurations','多种型号或配置']],
  priority:[['Check byte and word order','核对字节序和字序'],['Verify scaling and units','核对比例和单位'],['Detect invalid readings','识别无效读数']],
  scope:['One meter model, one manual revision and one configuration for up to five read-only measurements. Repeat normal and fault cases offline with a Register Bench project, a zero-based CSV map and an English guide.','限一种电表型号、一个手册版本和一种配置，最多 5 个只读测量点。使用 Register Bench 项目、从零编址的 CSV 点表和英文指南，离线复测正常和异常情况。']
 },
 measurements:{
  name:'Station measurement review',
  volume:['Measurements per station','每个工站的测量记录数',['Up to 25,000','不超过 25,000 条'],['Over 25,000','超过 25,000 条']],
  basis:['Matching trials','试次匹配',['Same batch and aligned trial IDs','同一批次，试次已对齐'],['Different batches or unpaired trials','不同批次或未配对']],
  priority:[['Find readings outside tolerance','识别实测偏差'],['Trace a single unit','核对单件记录'],['Check missing trials','核对缺失试次']],
  scope:['Two numeric CSVs from one batch, a roster and an approved plan of steps, units, trial counts and absolute tolerances. Up to 25,000 planned trials. No calibration or production release.','同批次两份数值 CSV、样件名单及确认的测项、单位、试次数与绝对容差。最多 25,000 个计划试次，不含校准和生产放行。']
 },
 yield:{
  name:'Test log review',price:450,
  volume:['Rows per export','每份文件行数',['Up to 25,000','不超过 25,000'],['More than 25,000','超过 25,000']],
  basis:['Reference batch','参考批次',['Same units and test route','相同样件和测试路线'],['Different test routes','测试路线不同'],['Different units','样件不同']],
  priority:[['Find missing test steps','查找遗漏步骤'],['Explain retest differences','解释复测差异'],['Reconcile first and final yields','核对首测及末次良率']],
  scope:['One reference batch and route across two logs. Review a masked JSON copy or authorized CSVs. Compare units and steps, listing unresolved records.','两个日志，同一参考批次和路线。可复核代号版 JSON 或经授权的 CSV，按整机和步骤对账并列出未决项。']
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
  material:['Evidence for three changed signals in both maps with readable old addresses','两版均有且旧地址仍可读的三个变更信号的依据',['Two maps + 3 independent readings','两版点表和三个有独立依据的读数'],['Two maps only','只有两版点表'],['Only one map','只有一版点表'],['Signals or old reads missing','缺少信号或旧地址不可读']],
  example:['../sample/index.html','See the three checks and CSV ↗','查看三项核对与 CSV ↗'],
  need:['Prepare both CSV revisions and the unit ID. Write access needs a separate test.','准备两版 CSV 和站号。写入权限需另行测试。'],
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
 measurements:{
  material:['Available evidence','已有资料',['Numeric CSVs, roster and approved plan','数值 CSV、名单与确认的计划'],['ATML or another format','ATML 或其他格式'],['No approved plan','没有确认的计划']],
  example:['../yield/measurements.html','Try the measurement example ↗','查看实测值示例 ↗'],
  need:['Confirm trial pairing and tolerance ownership. Describe the file types only. Do not attach logs.','请核对试次匹配与容差审批人。仅说明文件类型，勿附原始数据。'],
  accept:'Trace each expected trial to the source lines. Show the signed difference or explain the hold. Flag every absolute difference above the approved tolerance.'
 },
 yield:{
  material:['Attempt history','试次记录',['Complete, aligned attempts','完整且可对齐'],['Incomplete or interrupted tests','缺失或中止的测试'],['Attempt order unknown','试次顺序未知']],
  example:['../yield/index.html#compare','Try the batch comparison ↗','试用批次对账 ↗'],
  need:['Use matching serials and steps. Include an expected list to catch missing units. A masked copy uses aliases and review lines. Keep the lookup key with you. Never attach files to the first email.','按序列号和步骤对应，提供预期名单以识别两边都缺的整机。代号版用代号和复核行号。请自行保留对照表，首封邮件不要附加文件。'],
  accept:'Trace changes to attempts and source rows or masked review lines. Keep held units out of paired yield denominators.'
 },
 analog:{
  material:['Design inputs','设计依据',['Loads, tolerances and limits','负载、容差与限值'],['Nominal values only','仅有标称值'],['Physical measurements required','必须实物量测']],
  example:['../circuits/index.html','Try the loaded circuit model ↗','试用带载电路模型 ↗'],
  need:['Prepare the source voltage, load range, component tolerances and acceptable output limits.','准备源电压、负载范围、元件容差和输出限值。'],
  accept:'Reproduce the worst corners and compare against agreed limits in an ideal passive model.'
 }
};
const handoffs={
 modbus:{
  free:['Use the sample CSVs to see how a stale tag can return a plausible value. A custom review follows your two revisions.','用示例 CSV 查看旧标签如何读到看似合理的数值。定制核对使用你的两版点表。'],
  delivery:[['Change list and read checks','变更清单与读数核对'],['Exceptions report for sign-off','验收异常报告']],
  acceptZh:'将三项读数核对追溯至源行、预期值和原始字，标记未验证的权限。',
  second:['List each changed tag with its old and new address, supporting row and unresolved questions.','逐项列出变更标签的新旧地址、依据行和待确认问题。']
 },
 bench:{
  free:['Replay a sample transaction. A custom setup uses your map and agreed client responses.','回放示例通信。定制台架采用你的点表与约定的客户端响应。'],
  delivery:[['Simulator and scenario scripts','模拟器与场景脚本'],['Scenario evidence report','场景证据报告']],
  acceptZh:'分别记录写入确认和读回，保留每个约定场景的通信记录与结果。',
  second:['Compare expected and observed responses for three scenarios and identify missing evidence.','对比三个场景的预期与实际响应，指出缺失证据。']
 },
 device:{
  free:['Check sample frames or run the built-in fault cases. A custom replay project follows your manual revision and wiring.','核对示例帧或运行内置故障用例。定制回放项目依据你的手册版本与接线。'],
  delivery:[['Replay project and CSV map','回放项目与 CSV 点表'],['Point-by-point evidence guide','逐点验收指南']],
  acceptZh:'离线复现正常与拒绝用例，逐点对照原始字、单位与结果。',
  second:['Trace each point to a manual reference, zero-based offset, scaling and invalid-value rule. Mark unknowns.','逐点核对手册依据、从零编址的偏移、比例与无效值规则，标明未知项。']
 },
 measurements:{
  free:['Try the free local comparison first. A separate review can document one batch for your customer.','先在本机免费对账。也可单独委托复核一批数据，整理成客户报告。'],
  delivery:[['Measurement comparison and exceptions','测量值对账及异常清单'],['One unit report','单件复核报告']],
  acceptZh:'每个计划试次追溯至原始行，显示带符号的差值或待核原因，并标出超差项。',
  second:['For one agreed serial, include all required steps, source lines, tolerances and unresolved trials. Exclude other serials. Limit each unit report to 2,000 trial rows and 4 MiB.','仅列约定样件的全部测项、来源行、容差与待核试次，不含其他样件编号。每份单件报告最多 2,000 行试次记录且不超过 4 MiB。']
 },
 yield:{
  free:['Compare sample batches in the browser. A custom review reconciles your two exports by serial and step.','在浏览器对比示例批次。定制核对按序列号和步骤比对你的两份导出。'],
  delivery:[['Attempt reconciliation table','试次对账表'],['Unresolved records report','未决记录报告']],
  acceptZh:'追溯变更至试次与源行或复核行，待核记录不计入配对良率分母。',
  second:['List unmatched units and steps with source or masked references and reasons for exclusion.','列出未配对的设备和步骤、原始或代号版记录位置以及排除原因。']
 },
 analog:{
  free:['Try a loaded circuit in the browser. A custom check uses your component ranges and output limits.','在浏览器试用带载电路。定制核对使用你的元件范围与输出限值。'],
  delivery:[['Reproducible SPICE model','可复算的 SPICE 模型'],['Load and tolerance report','负载与容差报告']],
  acceptZh:'在理想无源模型中复现最差组合并与约定限值对比。',
  second:['List the load and component values at each output extreme and the margin to its limit.','列出输出极值对应的负载、元件值和距离限值的裕量。']
 }
};
const milestones=[
 ['Agree on inputs, acceptance checks, fee, timing and revision terms in writing.','书面确认输入、验收项、费用、交期与修改条款。'],
 ['Exchange authorized, anonymised inputs privately. Check one reference case before the full review.','私下交换获授权的脱敏资料，先核对一个参考用例。'],
 ['Review the files against the selected checks. Record gaps and agree on corrections before sign-off.','按所选验收项核对文件，记录差异，约定修正方式后验收。']
];
const params=new URLSearchParams(location.search);
const fromURL=deskCategory()||params.get('service');
const known=id=>id==='decoder'||Object.hasOwn(details,id)||Object.hasOwn(deskPlans,id);
let draftTopic='General engineering enquiry';
el('service').value=known(fromURL)?fromURL:'general';
const models=['abb-b23','eastron-sdm630'];
if(fromURL==='device'&&[...models,'other'].includes(params.get('meter')))el('meter').value=params.get('meter');
const fields=['volume','basis','priority','material','delivery'];
function offerSwitch(id){
 const button=el('deskAlternative');
 button.hidden=false;
 button.textContent=choice('Switch to ','切换至 ')+el('service').querySelector('option[value="'+id+'"]').textContent+' →';
 button.onclick=()=>{
  const keepDesk=Object.hasOwn(deskPlans,el('service').value)&&Object.hasOwn(deskPlans,id);
  el('service').value=id;
  clearReadStatus();
  if(!keepDesk)el('meter').selectedIndex=0;
  configure(keepDesk);
  rememberCategory();
  el('service').focus();
 };
}
function configure(keep){
 const kind=el('service').value,spec=details[kind];
 const chineseDraft=kind==='decoder'&&zh;
 el('brief').lang=chineseDraft?'zh-Hans':'en';
 el('previewTitle').textContent=chineseDraft?'邮件预览  /  中文':choice('Email preview  /  English','邮件预览  /  英文');
 el('printLabel').textContent=chineseDraft?'下载可打印的中文需求书 ↓':choice('Download printable brief ↓','下载可打印的英文需求书 ↓');
 el('meterField').hidden=kind!=='device';
 el('milestones').replaceChildren(...milestones.map(pair=>{
  const item=document.createElement('li');item.textContent=choice(...pair);return item;
 }));
 el('deskFields').hidden=!!spec;
 el('decoderFields').hidden=kind!=='decoder';
 el('deskDetails').hidden=kind==='general'||kind==='decoder';
 el('legacyFields').hidden=!spec;
 if(!keep)resetDesk();else showReadStatus();
 if(!spec){update();return}
 for(const key of fields){
  const prev=el(key).value;
  const opts=key==='material'?guides[kind].material:key==='delivery'?
   ['Requested deliverable and acceptance check','期望交付物与验收项',...handoffs[kind].delivery]:spec[key];
  if(key!=='priority')el(key+'Title').textContent=choice(opts[0],opts[1]);
  const rows=key==='priority'?opts:opts.slice(2).concat(key==='delivery'?[]:[['To be confirmed','待确认']]);
  el(key).replaceChildren(...rows.map(pair=>new Option(choice(...pair),pair[0])));
  if(keep&&prev)el(key).value=prev;
  if(!keep && key!=='priority' && key!=='delivery')el(key).selectedIndex=rows.length-1;
 }
 update();
}
function update(){
 const kind=el('service').value,s=details[kind];
 el('deskAlternative').hidden=true;
 el('missingNote').hidden=true;
 if(!s)return renderDesk(kind);
 const guide=guides[kind],material=el('material').selectedIndex;
 const pack=handoffs[kind],meter=kind==='device'?el('meter').value:'';
 const missing=meter==='other';
 const accept=el('delivery').selectedIndex===0?[guide.accept,pack.acceptZh]:pack.second;
 el('free').textContent=choice(...pack.free);
 el('missingNote').hidden=!missing;
 el('missing').parentElement.hidden=missing;
 const single=kind==='modbus'&&material===2;
 const differentBasis=kind==='modbus'&&el('basis').value==='Different conventions';
 const tooSmall=kind==='modbus'&&el('volume').value==='Fewer than 3';
 const physical=(kind==='analog'||kind==='bench'||kind==='device')&&material===2;
 const incompatible=kind==='yield'&&[1,2].includes(el('basis').selectedIndex);
 const multiple=kind==='device'&&el('basis').selectedIndex===1;
 const oversized=!tooSmall&&el('volume').selectedIndex!==0&&el('volume').value!=='To be confirmed';
 const valuesGap=kind==='measurements'&&(el('basis').selectedIndex!==0||material!==0||el('volume').selectedIndex!==0);
 const blocked=single||physical||incompatible||multiple||valuesGap;
 const uncertain=(kind==='device'&&!meter)||missing||blocked||oversized||tooSmall||differentBasis||el('volume').value==='To be confirmed'||el('basis').value==='To be confirmed'||
  material!==0;
 const pendingMaps=kind==='modbus'&&uncertain;
 for(const id of ['deliveryTitle','delivery','acceptance'])el(id).hidden=pendingMaps||valuesGap;
 el('acceptance').textContent=(pendingMaps||valuesGap)?'':choice(...accept);
 const scope=choice(...(pendingMaps?s.requirements:s.scope));
 const price=s.price&&!pendingMaps?choice('From USD '+s.price,'参考价 '+s.price+' 美元起'):'';
 const reason=valuesGap?['First confirm trial pairing, volumes, input format and the approved plan. File conversion requires separate review.','请先确认试次、规模、文件格式及核准的计划。格式转换需另行评估。','What evidence or conversion is needed before comparison?']:single?['Two revisions are required. To check a single map, choose Register map check. For simulated writes, choose Offline bench setup.','双版本核对需要两版点表。单表请选择单版点表检查，模拟写入请用离线台架。','Could you check a single register map instead?']:
  physical?['Physical testing and live connections are outside this offline service.','离线服务不含实物量测和现场连接。','Which parts could be checked offline?']:
  incompatible?['Both exports must cover the same units and route. Totals alone cannot establish equivalence.','两份导出需对应相同样件和路线。仅凭汇总数无法证明一致。','What would make the two exports comparable?']:
  multiple?['Start with one model and one configuration. Additional profiles need a separate scope.','请先选择一种型号和一种配置。其他配置需另行约定范围。','Could we start with one model and one configuration?']:
  differentBasis?['The pilot requires one address convention. Confirm how to normalize both maps before proceeding.','试单要求两版地址规则一致。请先确认如何统一地址规则。','How can we normalize the different address conventions before review?']:
  tooSmall?['Each revision needs at least three slots for the three changed signals.','每版至少需要三个地址位，才能核对三个变更信号。','Could we discuss a smaller review?']:
  oversized?['The selected volume exceeds this pilot. Choose a smaller subset or request a separate estimate.','所选规模超出试单上限。可先选取一个子集，或单独询价。','Could we start with a subset or get a separate estimate?']:
  pendingMaps?['Confirm the slot count, shared address convention and supporting evidence first.','请先确认地址位总数、共同的地址规则和读数依据。','Could you help me confirm the scope and the independent evidence needed for three reference readings?']:null;
 const title=document.createElement('h3');
 title.textContent=valuesGap?choice('Scope check needed','需确认范围'):blocked?choice('Outside standard scope','超出标准范围'):uncertain?choice('Scope check needed','需确认范围'):price||(kind==='measurements'?choice('Station measurement review','工站实测值对账'):choice('Offline meter replay project','电表离线回放项目'));
 el('summary').replaceChildren(title);
 el('summary').classList.toggle('attention',Boolean(reason));
 for(const line of [reason&&choice(...reason),!blocked&&((uncertain&&!oversized&&price?price+' · ':'')+scope),!blocked&&!pendingMaps&&choice(...guide.need)]){
  if(!line)continue;
  const p=document.createElement('p');p.textContent=line;el('summary').append(p);
 }
 const example=el('example');
 if(single)offerSwitch('map');
 example.href=single?'../map-review/index.html':guide.example[0];
 if(models.includes(meter))example.href+='?meter='+meter;
 example.textContent=single?choice('See a single-map example ↗','查看单版点表示例 ↗'):choice(...guide.example.slice(1));
 const brief=['Hello Register Bench team,','',blocked?'Could you suggest a feasible offline alternative to the '+s.name.toLowerCase()+'?':
  missing?'My meter is missing from the Device Library. Could you assess whether an offline meter replay project is feasible?':
  'I would like to discuss '+(kind==='bench'?'an ':'a ')+s.name.toLowerCase()+'.','',
  ...(kind==='measurements'?['Please confirm the scope and fee separately. No files or identifiers are attached.','']:[]),
  ...(kind==='yield'?['I will retain any private lookup key locally. Please confirm the exchange method before data transfer.','']:[]),
  ...(kind==='device'?['Meter: '+(missing?'Unlisted model':meter?el('meter').selectedOptions[0].textContent:'To be confirmed')]:[]),
  s.volume[0]+': '+el('volume').value,s.basis[0]+': '+el('basis').value,guide.material[0]+': '+el('material').value,
  'Goal: '+el('priority').value,'Timing: '+el('window').value,'Purchasing: '+el('terms').value,'',
  ...(reason?['Scope question: '+reason[2]]:s.price?['Standard pilot reference: from USD '+s.price+' (subject to scope).']:[]),
  ...(pendingMaps&&!blocked?['Requirements: '+s.requirements[0]]:
   !blocked?['Proposed scope: '+s.scope[0],'Requested deliverable: '+el('delivery').value,'Proposed acceptance: '+accept[0]]:
   ['Please identify any requirements that cannot be checked offline.']),'',
  'Could you confirm required inputs, fee, timing and revision terms before we exchange files?'].join('\n');
 draftForReview(brief,blocked?'Offline feasibility question':s.name);
}
function draftForReview(brief,name){
 draftTopic=name;
 el('brief').textContent=brief;
 el('email').href='mailto:'+el('address').textContent+'?subject='+encodeURIComponent('Scope enquiry - '+name)+'&body='+encodeURIComponent(brief.replaceAll('\n','\r\n'));
 el('copyMessage').textContent='';
 el('public').checked=false;
 setIssue();
}
function setIssue(){
 const button=el('issue'),consent=el('public').checked;
 button.setAttribute('aria-disabled',String(!consent));
 if(!consent){button.removeAttribute('href');return}
 const name=draftTopic;
 const params=new URLSearchParams({title:'Scope enquiry — '+name,body:'Could you explain the next steps and how to arrange a private conversation?\n\nPlease keep project details and contact information out of this public thread.'});
 button.href='https://github.com/fuyazhou/one-person-company-lab/issues/new?'+params;
}
function rememberCategory(){
 // Only the public category name belongs in navigation history.
 const id=el('service').value;
 if(known(id)||id==='general')history.replaceState(null,'','#desk-'+id);
}
el('service').onchange=()=>{
 rememberCategory();
 el('meter').selectedIndex=0;
 el('terms').selectedIndex=el('window').selectedIndex=0;
 configure(false);
};
el('missing').onclick=()=>{
 el('meter').value='other';
 update();
 el('preview').focus();
};
el('meter').onchange=el('window').onchange=el('terms').onchange=update;
for(const key of fields)el(key).onchange=update;
el('public').onchange=setIssue;
el('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(el('brief').textContent);el('copyMessage').textContent=choice('Copied. Nothing sent.','已复制，未发送。')}
 catch{
  const range=document.createRange();range.selectNodeContents(el('brief'));const selection=getSelection();
  selection.removeAllRanges();selection.addRange(range);el('copyMessage').textContent=choice('Selected. Use Copy on your device.','已选中，请使用系统复制命令。')
 }
};
function downloadBrief(ext,type,body){
 const a=document.createElement('a');
 a.download='register-bench-'+el('service').value+'-brief.'+ext;
 a.href=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1200);
}
el('save').onclick=()=>downloadBrief('txt','text/plain',el('brief').textContent);
el('handoff').onclick=()=>{
 const doc=document.implementation.createHTMLDocument('Register Bench | Engineering inquiry');
 const style=doc.createElement('style');
 style.textContent='@page{size:auto;margin:16mm}body{max-width:46rem;margin:auto;font:11pt/1.38 Arial,sans-serif;color:#102837}h1{font-size:20pt}h2{font-size:13pt;border-top:1px solid #94afa8;padding-top:10pt}article{white-space:pre-wrap}section{break-inside:avoid}ol{padding-left:1.5em}@media screen{body{padding:5vw}}';
 doc.head.append(style);
 const add=(tag,text,parent=doc.body)=>{
  const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;
 };
 const cn=el('brief').lang==='zh-Hans';
 add('header','Register Bench  /  '+(cn?'工程咨询':'Engineering inquiry')+'  /  '+el('address').textContent);
 add('h1',cn?'解码器版本核对':draftTopic);
 add('article',el('brief').textContent);
 const section=add('section','');
 add('h2',cn?'拟议交付步骤':'Proposed delivery milestones',section);
 const list=add('ol','',section);
 for(const pair of milestones)add('li',pair[cn?1:0],list);
 add('h2',cn?'范围与数据处理':'Limits and data handling',section);
 add('p',cn?'仅供讨论，不产生订单。不含设备接入、调试或认证。交换资料前先约定私下传递方式。':'For discussion only. No order is placed. Live equipment access, commissioning and certification are excluded. Agree on a private transfer method before exchanging project data.',section);
 downloadBrief('html','text/html','<!doctype html><html lang="'+el('brief').lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+doc.head.innerHTML+'</head>'+doc.body.outerHTML+'</html>');
};
setupDesk();
document.addEventListener('localechange',()=>configure(true));
window.addEventListener('hashchange',()=>{
 if(!location.hash.startsWith('#desk-'))return;
 const id=deskCategory()||'general';
 if(el('service').value===id)return;
 el('service').value=id;
 el('service').onchange();
});
configure(false);
