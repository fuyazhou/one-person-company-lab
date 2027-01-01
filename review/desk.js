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
  return renderDecoder(title,summary,add);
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

function renderDecoder(title,summary,add){
 const value=key=>el('decoder'+key).value;
 const issue=value('Issue'),scope=value('Scope'),format=value('Format');
 const evidence=value('Evidence'),reference=value('Reference');
 const acceptance=value('Acceptance'),budget=value('Budget');
 const outside=[],missing=[];
 if(scope==='multiple'||scope==='suite')outside.push(choice('Choose one point and two cases or discuss a broader review.','请选择一个测点和两个用例，或另议核对范围。'));
 else if(scope!=='pair')missing.push(choice('Confirm one failing case and a passing control for the same point.','请确认同一测点有一个失败用例和一个合格对照。'));
 if(format==='other'||format==='reserved')outside.push(choice('Other configurations and reserved values need separate assessment.','其他配置和保留值需另行评估。'));
 else if(format!=='fixed')missing.push(choice('Check the RTU map and integer limits above.','请核对上述 RTU 点表及整数限制。'));
 if(acceptance==='fix')outside.push(choice('A repair, field check or release decision is outside this review.','此核对不提供修复、现场验证或放行决定。'));
 if(issue==='unknown')missing.push(choice('Identify the disputed result.','请明确有争议的结果。'));
 if(issue==='ids'||evidence==='unmatched')missing.push(choice('Resolve case ID or input differences before comparing builds.','请先解决用例编号或输入不一致的问题。'));
 if(issue==='hold')missing.push(choice('Resolve the evidence hold first.','请先查明证据待核原因。'));
 if(evidence==='before'||evidence==='after')missing.push(evidence==='before'?
  choice('Record the before run on the same cases.','请补录相同用例的旧版结果。'):
  choice('Record the after run on the same cases.','请补录相同用例的新版结果。'));
 else if(evidence!=='paired'&&evidence!=='unmatched')missing.push(choice('Confirm redacted requests, replies and both recorded outputs. A report alone is insufficient.','请确认有脱敏请求、响应及两版实测输出。仅有比较报告不足。'));
 if(reference!=='approved')missing.push(choice('Verify both expected readings independently of either build.','请独立核准两个预期读数，不能以任一版本的输出为准。'));
 const route=outside.length?'custom':missing.length?'missing':acceptance!=='diagnostic'||budget!=='approved'?'preliminary':'candidate';
 const prompts={
  custom:['Separate scope needed','需另议范围','Which parts could be reviewed offline under a separate scope?','哪些部分可以另行约定范围并离线复核？'],
  missing:['Evidence to confirm','待确认的证据','What should we verify before comparing two Modbus decoder versions?','核对两个 Modbus 解码器版本之前，需要先确认哪些资料？'],
  preliminary:['Preliminary discussion','初步咨询',budget==='quote'?'Can we discuss an estimate for approval?':'Can we discuss feasibility only?',budget==='quote'?'能否先讨论估价以供审批？':'能否先讨论可行性？'],
  candidate:['One-point review for discussion','可讨论单点核对','Could you quote an offline comparison of two Modbus decoder versions?','能否为两个 Modbus 解码器版本的离线核对报价？']
 };
 const [en,cn,ask,askZh]=prompts[route];
 el('deskPurpose').textContent=choice('Check one disputed reading against a passing control. Your choices prepare a local draft only.','用合格对照核对一个有争议的读数。选项仅用于在本机生成草稿。');
 title.textContent=choice(en,cn);
 summary.classList.toggle('attention',route!=='candidate');
 const notes=[...outside,...missing];
 if(acceptance==='unknown')notes.push(choice('Identify an acceptance owner who can accept a documented FAIL.','请确定能接受有依据的 FAIL 结果的验收负责人。'));
 if(budget!=='approved')notes.push(budget==='quote'?choice('An estimate is for approval only.','估价仅供审批。'):choice('Confirm funding before planning delivery.','安排交付前须确认预算。'));
 if(route==='candidate'){
  notes.push(choice('Requested deliverable: A before/after discrepancy report, replay suite, recorded outputs, JSON comparison and retest command.','期望交付物：前后差异报告、回放用例、两版记录、JSON 对比和复测命令。'),
   choice('Proposed acceptance: Reproduce the classification by case ID using the same reference, units and tolerance. A documented FAIL is valid. Missing or ambiguous evidence blocks acceptance.','拟议验收：按用例编号使用相同参考值、单位与容差复现分类。有依据的 FAIL 可验收。证据不全或含糊则暂停验收。'));
 }
 const limits=choice('Recorded readings only. No proof of execution, guaranteed pass, driver fix or release sign-off.','仅核对所提供的读数。无法证明实际执行，不保证通过，不含驱动修复或放行签字。');
 notes.push(limits);
 notes.forEach(add);
 if(scope==='multiple')offerSwitch('profile');
 const selected=field=>field.selectedOptions[0].textContent;
 const lines=[choice('Hello Register Bench team,','Register Bench 团队您好，'),'',choice(ask,askZh),''];
 for(const field of decoderFields){
  let text=selected(field);
  if(field===el('decoderFormat')&&format==='fixed')text=el('formatHelp').textContent;
  if(field===el('decoderReference')&&reference==='approved')text+=choice(' (values, units, scale, byte order and tolerance from a cited source)','（有出处的预期值、单位、倍率、字节序及容差）');
  lines.push(field.labels[0].textContent+choice(': ','：')+text);
 }
 lines.push(choice('Timing: ','交期：')+selected(el('window')),choice('Purchasing: ','采购要求：')+selected(el('terms')),'',...notes,'',
  choice('No attachments. Agree on scope, fee, timing, permission, private transfer and retention in writing before sharing files.','不附文件。交换资料前请书面确认范围、费用、交期、使用授权、私下传递方式及留存期。'));
 draftForReview(lines.join('\n'),'Decoder revision review');
}
