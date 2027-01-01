'use strict';
// Keep this non-financial contract aligned with Engineering Desk.
const deskPlans = {
  map: {
    name:'Register map check', models:1, points:5,
    purpose:'Find gaps in a single register map.',
    limit:'One map revision · Up to 5 points',
    outputs:'Normalized CSV and an issue list for the supplied map.',
    acceptance:'Account for each input point with a normalized row or an explicit issue. Check offsets, widths and overlaps.',
    needed:'Sanitized map with point names, function codes, address convention, types, byte order, scale and units.'
  },
  profile: {
    name:'Device profile', models:1, points:5,
    purpose:'Get a reviewed map with manual references and worked examples showing how synthetic bytes decode to expected values.',
    limit:'One model and configuration · Up to 5 points',
    outputs:'Reviewed map, cited evidence and worked examples with reference bytes and expected readings.',
    acceptance:'Decode each point using the documented order and scale. Match the independent expected reading and unit. Missing or conflicting evidence blocks release. Assumptions cannot replace evidence.',
    needed:'Map, matching manual revision and one configuration per model. For each point, cite the page or section and decoding basis. Before simulation, record the reference bytes, independent expected reading, unit and source.'
  },
  suite: {
    name:'RTU regression suite', models:1, points:10,
    purpose:'Check how a parser handles valid and faulty replies.',
    limit:'One model and configuration · Up to 10 points',
    outputs:'Sourced profile, reference evidence, positive and negative RTU cases and an offline verifier.',
    acceptance:'Replay every case. Match each independent expected reading or reject the reply for the agreed reason. Missing or conflicting evidence blocks release. Assumptions cannot replace evidence.',
    needed:'Map, matching manual revision and one configuration per model. For each point, cite the page or section and decoding basis. Before simulation, record the reference bytes, independent expected reading, unit and source. Specify expected parser behavior.'
  },
  fleet: {
    name:'Fleet comparison', models:3, points:5,
    purpose:'Compare equivalent points across models.',
    limit:'2–3 models · Up to 5 points per model',
    outputs:'Individual profiles with reference evidence and a cross-model comparison by point name.',
    acceptance:'Verify each reading against its independent reference. Flag missing points, different encodings and incompatible units. Missing or conflicting evidence blocks release. Assumptions cannot replace evidence.',
    needed:'Map, matching manual revision and one configuration per model. For each point, cite the page or section and decoding basis. Before simulation, record the reference bytes, independent expected reading, unit and source. Identify shared point names.'
  },
  custom: {
    name:'Custom feasibility review',
    purpose:'Define a milestone for a larger offline project.',
    limit:'One written feasibility milestone',
    outputs:'Feasibility note with assumptions, open questions and a proposed test plan.',
    acceptance:'Record a decision for each agreed question, the evidence still needed and a check for the next milestone.',
    needed:'Sanitized inventory, constraints and one decision to support. Implementation is outside this milestone.'
  }
};

// Accept only the category in the fragment. Never use URL text in the brief.
function deskCategory() {
 const from = location.hash.match(/^#desk-(map|profile|suite|fleet|custom|decoder|bench|modbus|device|analog|yield|measurements|general)$/);
 return from ? from[1] : '';
}
const deskSources = {
 unknown:'Still gathering material',
 map:'One sanitized register map per model',
 manual:'Map and matching manual with revision and pages'
};
const deskFormats = {
 unknown:'Encoding or scale still unknown',
 standard:'FC03 / FC04 · fixed scale · 16 or 32 bits',
 other:'Other offline encoding or dynamic scale',
 compare:'Compare two map revisions',
 bench:'Simulated writes and readback',
 live:'Live access, field writes or certification',
 tcp:'TCP or mixed captures',
 fault:'Troubleshoot a saved exchange'
};
const deskIntro = {
 map:'核对单版寄存器点表，最多五个只读点。',
 profile:'取得核对后的点表、手册出处和从合成字节解码到预期读数的示例。限一种型号和一种配置，最多五个点。',
 suite:'用合成的正确与异常 RTU 报文测试单一型号的解析器，最多十个点。',
 fleet:'对比两到三个型号的同名测点，每个型号最多五点。',
 custom:'确定一项可行性决策和后续测试方案，不含实施。'
};
const countInRange=n=>Number.isInteger(n)&&n>0&&n<=999;
let deskRead = 0;
function clearReadStatus() {
 deskRead++;
 el('deskLoadStatus').textContent='';
 el('deskLoadStatus').removeAttribute('data-result');
}
function showReadStatus(){
 const status=el('deskLoadStatus');
 const result=status.dataset.result;
 status.textContent=result==='success'?choice('Loaded four fields. Check the values below.','已读取四项，请核对。'):
  result==='error'?choice('Cannot read this brief. Use the same category, valid counts and a Desk JSON file up to 64 KiB. Previous values kept.','无法读取，请使用同类别、数量有效且不超过 64 KiB 的 Desk 需求书。原值已保留。'):'';
}
const decoderFields = document.querySelectorAll('#decoderFields select');
function resetDesk(){
 for(const field of decoderFields)field.selectedIndex=0;
 clearReadStatus();
 for(const id of ['deskModels','deskPoints','deskFile'])el(id).value='';
 for(const id of ['deskSource','deskFormat'])el(id).value='unknown';
}
function setupDesk(){
 for(const field of decoderFields)field.onchange=update;
 for(const id of ['deskModels','deskPoints','deskSource','deskFormat']){
  el(id).oninput=()=>{clearReadStatus();update()};
 }
 el('deskFile').onchange=async event=>{
  const file=event.target.files[0],plan=el('service').value;
  if(!file)return;
  event.target.value='';
  clearReadStatus();
  const token=deskRead;
  const status=el('deskLoadStatus');
  try{
   if(file.size>65536)throw new Error();
   const obj=JSON.parse(await file.text());
   if(token!==deskRead)return;
   const key=(options,value)=>Object.keys(options).find(k=>options[k]===value);
   const source=key(deskSources,obj?.source),format=key(deskFormats,obj?.format);
   if(!Object.hasOwn(deskPlans,plan)||obj?.plan!==plan||!source||!format||
      !countInRange(obj.models)||!countInRange(obj.points))throw new Error();
   // Ignore user text, rights, commercial fields and any saved eligibility decision.
   el('deskModels').value=obj.models;
   el('deskPoints').value=obj.points;
   el('deskSource').value=source;
   el('deskFormat').value=format;
   status.dataset.result='success';
   showReadStatus();
   update();
  }catch{
   if(token!==deskRead)return;
   status.dataset.result='error';
   showReadStatus();
  }
 };
}
function renderDesk(kind) {
 if (el('parserEvidence')) el('parserEvidence').hidden=kind!=='suite'&&kind!=='custom';
 const plan=deskPlans[kind];
 let topic=plan?.name||'General engineering enquiry';
 const lines=['Hello Register Bench team,',''];
 const title=document.createElement('h3');
 const summary=el('summary');
 summary.replaceChildren(title);
 summary.classList.remove('attention');
 const add=text=>{const p=document.createElement('p');p.textContent=text;summary.append(p)};
 if(kind==='decoder'){
  topic='Decoder revision review';
  el('deskPurpose').textContent=choice('Compare readings from two decoder versions against the same independent reference.','用同一份独立参考值核对两个解码器版本的读数。');
  title.textContent=choice('Offline decoder review','离线解码器核对');
  const acceptance='Match both runs by case ID. Report each value and unit against the same expected reading and tolerance. Flag regressions and mark missing or conflicting evidence as unresolved.';
  const limits='This checks supplied readings only. It cannot prove decoder execution, fault rejection or device readiness.';
  add(choice(acceptance,'按用例编号配对两次运行结果，使用同一预期读数和容差逐项核对数值与单位。标明退化项，证据缺失或冲突的用例列为未解决。'));
  add(choice(limits,'仅核对所提供的读数，无法证明解码器已运行、能拒绝异常报文或设备已可上线。'));
  lines.push('Could you assess an offline comparison of two Modbus decoder versions?','',
   'Observed issue: '+el('decoderIssue').value,
   'Evidence available: '+el('decoderEvidence').value,
   'Independent reference: '+el('decoderReference').value,
   'Requested scope: '+el('decoderScope').value,
   'Budget status: '+el('decoderBudget').value,'',
   'Requested deliverable: A before/after discrepancy report with evidence gaps and retest steps.',
   'Proposed acceptance: '+acceptance,limits,
   'Please identify any missing inputs before quoting. No logs, personal data, site identifiers or attachments in this enquiry.');
 }else if(!plan){
  el('deskPurpose').textContent=choice('Select a service above for specific inputs and acceptance checks. You can also start with a general question.','选择服务后可查看资料要求与验收条件，也可以先做一般咨询。');
  title.textContent=choice('Start with the decision','先说明要做的判断');
  add(choice('Describe the problem in your email and mention which files you have. Leave out attachments, site names and private details.','可在邮件里说明问题和材料类型。请勿附带文件、现场名称或私有资料。'));
  lines.push('Could you help me choose an offline engineering review? Please let me know what information you need to assess the scope and how we should agree on acceptance.');
 }else{
  el('deskPurpose').textContent=choice(plan.purpose+' '+plan.limit+'.',deskIntro[kind]);
  const model=el('deskModels'),point=el('deskPoints');
  const models=model.valueAsNumber,points=point.valueAsNumber;
  const format=el('deskFormat').value,source=el('deskSource').value;
  const custom=kind==='custom';
  const invalid=[model,point].some(field=>!field.validity.valid||field.value&&!countInRange(field.valueAsNumber));
  const exceeds=!custom&&(models>plan.models||points>plan.points);
  const reason=format==='live'?['No live access or certification. Ask which parts could be checked offline.','不提供现场接入或认证，请先确认可离线检查的部分。']:
   format==='bench'?['Simulated writes need a separate offline bench.','模拟写入需要独立的离线台架。','bench']:
   format==='compare'?['Use a two-map review to compare revisions.','比较两版点表请使用双版本核对。','modbus']:
   invalid?['Counts must be whole numbers from 1 to 999.','数量必须为 1 到 999 的整数。']:
   !custom&&['tcp','fault','other'].includes(format)?['This needs individual scoping. A fixed RTU check cannot establish the cause of a field failure.','需要单独评估。固定的 RTU 测试不能判定现场故障原因。','custom']:
   kind==='fleet'&&models===1&&points?['Comparison requires at least two models. Choose a single-model review.','多型号对比至少需要两种型号。请改选单型号核对。',points<=5?'profile':points<=10?'suite':'custom']:
   exceeds?['The counts are outside this scope. Choose a subset or discuss feasibility.','数量超出范围。请选择较小的子集或单独评估可行性。','custom']:null;
  const incomplete=!models||!points||source==='unknown'||(!custom&&(format==='unknown'||source==='map'&&kind!=='map'));
  title.textContent=reason?choice('Outside standard scope','超出标准范围'):incomplete?choice('Scope check needed','需确认范围'):choice('For discussion','待协商');
  if(reason)topic='Offline feasibility question';
  lines.push(reason?'Could you assess an alternative offline scope?':'I would like to discuss a review. My selected category is '+plan.name+'.','',
   'Models: '+(countInRange(models)?models:'To be confirmed'),
   'Max points per model: '+(countInRange(points)?points:'To be confirmed'),
   'Evidence: '+(source==='unknown'?'To be confirmed':deskSources[source]),'Technical scope: '+(format==='unknown'?'To be confirmed':deskFormats[format]),'');
  if(reason){
   summary.classList.add('attention');
   add(choice(...reason));
   if(reason[2])offerSwitch(reason[2]);
   lines.push('Scope question: '+reason[0]);
  }else{
   if(zh&&!custom&&kind!=='map'){
    add('每个型号需一份点表、对应版本手册和一种配置。逐点注明页码或章节、解码依据。仿真前记录参考字节、独立预期读数、单位及来源。证据缺失或矛盾时暂停交付，不能用假设替代。');
   }
   add(choice('Required input: ','所需资料（英文） · ')+plan.needed);
   add(choice('Acceptance: ','验收条件（英文） · ')+plan.acceptance);
   if(kind==='suite'){
    add(choice('Identify where the parser reports each cause. An empty result alone leaves the reason unknown.','请确认从哪里读取具体错误原因。单次返回空值无法证明异常原因。'));
    lines.push('Can we agree on a diagnostic source and how to record cases where no reason is available?');
   }
   lines.push('Proposed scope: '+plan.limit,'Required input: '+plan.needed,'Requested deliverable: '+plan.outputs,'Proposed acceptance: '+plan.acceptance);
   if(incomplete)lines.push('Please confirm whether the available inputs are sufficient.');
  }
  lines.push('Offline only. No live access, commissioning, certification or hardware verification.');
 }
 lines.push('','Timing: '+el('window').value,'Purchasing: '+el('terms').value,'',
 'Could you confirm the scope, fee, timing and revision terms before we exchange any authorized, sanitized files?');
 draftForReview(lines.join('\n'),topic);
}
