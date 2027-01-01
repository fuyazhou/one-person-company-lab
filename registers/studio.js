'use strict';
const glyphs={
 shield:'M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5Z M8 12l3 3 5-6',
 upload:'M4 15v5h16v-5M12 16V3M6 9l6-6 6 6',
 download:'M4 15v5h16v-5M12 3v13m-6-6 6 6 6-6',
 down:'m6 9 6 6 6-6',rotate:'M3 11a9 9 0 1 1 2 7M3 5v6h6',
 alert:'M12 3 2 20h20L12 3ZM12 9v4m0 3v.5',
 table:'M3 4h18v16H3ZM3 9h18M3 14h18M10 9v11',
 code:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
 plus:'M12 5v14M5 12h14',undo:'M9 5 3 11l6 6M4 11h11a6 6 0 0 1 6 6v2',
 delete:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 ok:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12l3 3 7-7'
};
function icon(name){
 const el=document.createElement('i');
 el.setAttribute('aria-hidden','true');
 el.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[name]+'"/></svg>';
 return el
}
document.querySelectorAll('[data-i]').forEach(i=>i.replaceWith(icon(i.dataset.i)));
function node(tag,txt){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;return e}
let lang='en';
try{lang=localStorage.getItem('opc-language')||lang}catch{}
const t=(en,zh)=>lang==='zh'?zh:en;
const en=['Signal','Area','Address','Type','Initial','Unit'],zh=['信号名称','寄存器区','地址','类型','初始值','单位'];
const labels=['name','area','address','type','initial','unit'];
const areasText={input:['Input','输入寄存器'],holding:['Holding','保持寄存器'],coil:['Coil','线圈'],discrete:['Discrete','离散输入']};
const areasList=Object.keys(areasText),types=['uint16','int16','uint32','int32','float32','bool'];
const issueWords={
 'Duplicate point name':'信号名称重复','Invalid byte order':'字节序与类型不符','Empty, reserved or unsafe label':'名称为空或含有保留字符',
 'Invalid writable setting':'该区域不支持当前写入权限','Invalid UTF-8. File not imported.':'文件不是 UTF-8 编码，未导入。',
 'Bit scale must be one':'布尔量比例系数必须为 1','Bits must be zero or one':'布尔量只能为 0 或 1',
 'Initial value is not a multiple of scale':'初始值必须是比例系数的整数倍','Reference and area disagree':'地址和寄存器区不匹配',
 'Unknown area':'未知寄存器区','Unsupported type for area':'数据类型与区域不匹配','Expected an integer':'请输入整数',
 'Offset out of range':'地址超出范围','Unclosed quote or missing point rows':'引号未闭合或缺少信号行',
 'CSV exceeds 1 MB':'文件超过 1 MB','More than 512 points':'最多 512 个信号','Number underflow':'数字过小，无法表示',
 'Float underflow':'浮点下溢','Float outside supported engineering range':'浮点值超出工程范围',
 'Decimal precision exceeds integer resolution':'小数精度超出可表示范围'
};
function tr(msg){return lang==='zh'?(issueWords[msg]||msg.replace(/^Row (\d+) · /,'第 $1 行 · ').replace('Malformed quoted field','引号格式错误').replace('More than nine columns','超过九列').replace('Initial value exceeds ','初始值超出范围 ').replace('Overlap at ','地址冲突 ').replace(' with ','，已占用信号 ').replace('Number must be in ','数值范围 ')):msg}
function translate(){
 document.documentElement.lang=t('en','zh-CN');$('language').textContent=t('中文','English');
 document.querySelectorAll('[data-z]').forEach(el=>{el.dataset.e??=el.textContent;el.textContent=t(el.dataset.e,el.dataset.z)});
 $('find').setAttribute('aria-label',t('Find signals','查找信号'));
 $('source').setAttribute('aria-label',t('Source CSV','CSV 原文'));
 $('find').placeholder=t('Find signal','查找信号');
}
function options(el,list,current,format=v=>v){
 el.replaceChildren();
 if(!list.includes(current))el.append(new Option(current||'—',current));
 for(const v of list)el.append(new Option(format(v),v));
 el.value=current
}
function cellField(key,raw){
 const v=raw[key];
 if(key==='type')return (v||(['coil','discrete'].includes(raw.area)?'bool':'uint16')).toLowerCase();
 if(key==='order')return (v||(cellField('type',raw).endsWith('32')?'ABCD':'AB')).toUpperCase();
 if(key==='initial')return v||'0';
 if(key==='scale')return v||'1';
 if(key==='writable')return v?['1','true','yes'].includes(v.toLowerCase()):['holding','coil'].includes(raw.area);
 return v??''
}
let rawMode=false,records=[],selected=0,summary=[],lines=[],history=[],rawDirty=false;
const isBit=p=>['discrete','coil'].includes(p.area);
const canWrite=p=>['holding','coil'].includes(p.area);
function orders(p){return isBit(p)?['AB']:cellField('type',p).endsWith('32')?['ABCD','BADC','CDAB','DCBA']:['AB','BA']}
function snapshot(){return {text:$('source').value,basis:$('basis').value,name:$('project').value,unit:$('units').value,index:selected,rawMode,meter:!$('meterNote').hidden}}
function remember(snap=snapshot()){
 if(!history.length||JSON.stringify(snap)!==JSON.stringify(history.at(-1)))history.push(snap);
 if(history.length>24)history.shift();
 $('undo').disabled=false
}
const quote=v=>/[",\n\r]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v);
function serialize(){
 $('source').value=[fields.join(','),...records.map(r=>fields.map(k=>quote(r[k]??'')).join(','))].join('\n');
 lines=records.map((_,i)=>i+2);rawDirty=false;
}
function stopExport(){
 checked=null;$('json').disabled=$('download').disabled=$('exportBtn').disabled=true;
 $('exports').hidden=true;$('exportBtn').setAttribute('aria-expanded','false');$('rows').replaceChildren()
}
function showWarning(msg){
 stopExport();$('result').className='warning';$('result').textContent=tr(msg)
}
function appearance(){
 $('rawView').hidden=!rawMode;$('gridView').hidden=rawMode;
 $('tableMode').setAttribute('aria-pressed',String(!rawMode));$('textMode').setAttribute('aria-pressed',String(rawMode));
 $('find').parentElement.parentElement.hidden=rawMode;
 $('add').disabled=records.length>=512;
}
function parseInput(preferTable){
 try{
  const [head,...data]=csv($('source').value),h=head.row.map(x=>x.toLowerCase());
  requireTrue(new Set(h).size===h.length&&h.every(x=>fields.includes(x))&&fields.slice(0,3).every(x=>h.includes(x)),t('Use name, area and address. Remove duplicate or unknown columns.','表头至少包含 name、area 和 address，不能有重复列或未知列。'));
  records=data.map(({row,line})=>{
    requireTrue(row.length===h.length,t('Row '+line+' · Field count does not match header','第 '+line+' 行字段数与表头不符'));
    const r=Object.fromEntries(h.map((key,j)=>[key,row[j]]));r.area=r.area.toLowerCase();return r
  });
  lines=data.map(d=>d.line);
  if(preferTable)rawMode=false;
  rawDirty=false;selected=Math.max(0,Math.min(records.length-1,selected));$('find').value='';
  render();return true
 }catch(e){
  rawMode=true;rawDirty=true;records=[];summary=[];$('preview').hidden=true;selected=0;$('grid').replaceChildren();appearance();showWarning(e.message);inspect();return false
 }
}
function fieldFor(err){
 return /name|label/.test(err)?'name':/byte order/.test(err)?'order':/writ/.test(err)?'writable':/Unknown area/.test(err)?'area':/offset|overlap|reference|integer/i.test(err)?'address':/type for area/.test(err)?'type':/scale must/.test(err)?'scale':'initial'
}
function checkPoint(row,basis,names,occupied){
 const result=point(row,basis),{p,cells}=result;
 const sig=nameKey(p.name);requireTrue(!names.has(sig),'Duplicate point name');
 const slots=Array.from({length:cells[3]},(_,j)=>p.area+' '+(p.address+j));
 for(const a of slots)requireTrue(!occupied.has(a),'Overlap at '+a+' with '+occupied.get(a));
 slots.forEach(a=>occupied.set(a,p.name));names.add(sig);
 return result
}
function validate(){
 stopExport();summary=[];const errors=[],occupied=new Map(),names=new Set(),out=document.createDocumentFragment();
 let name,unit;
 for(const [id,get] of [['project',()=>name=clean($('project').value)],['units',()=>unit=integer($('units').value,1,247)]]){
  $(id).removeAttribute('aria-invalid');try{get()}catch(e){$(id).setAttribute('aria-invalid','true');errors.push({msg:(id==='project'?t('Map name','点表名称'):t('Unit ID','站号'))+' · '+tr(e.message),id})}
 }
 records.forEach((r,i)=>{
  const trEl=$('grid').children[i];
  trEl.classList.remove('issue');trEl.querySelectorAll('[aria-invalid]').forEach(el=>{el.removeAttribute('aria-invalid');el.title=''});
  let key='address';
  try{
   const rr=Object.fromEntries(Object.entries(r).map(([k,v])=>[k,String(v).trim()]));
   integer(rr.address,0,99999);
   key='scale';if(rr.scale)number(rr.scale,1e-12,1e12);
   key='initial';if(rr.initial)number(rr.initial);
   key='unit';if(rr.unit)clean(rr.unit,24);
   key=null;
   const result=checkPoint(rr,$('basis').value,names,occupied),{cells}=result;
   summary[i]=result;
   const line=node('tr');cells.forEach(c=>line.append(node('td',c)));out.append(line)
  }catch(e){
   const field=key||fieldFor(e.message),msg=tr(e.message);
   summary[i]={field,msg};errors.push({msg,i,field});
   trEl.classList.add('issue');
   const el=trEl.querySelector('[data-field="'+field+'"]');
   if(el){el.setAttribute('aria-invalid','true');el.title=msg}
  }
 });
 const result=$('result');result.replaceChildren();result.className='';
 if(!records.length){showWarning(t('Add a signal to begin.','请先添加一行信号。'))}
 else if(errors.length){
  result.className='warning';
  result.append(node('b',t(errors.length+' issue'+(errors.length>1?'s':'')+' · Export disabled',errors.length+' 处待修正，导出已暂停')));
  errors.slice(0,25).forEach(({msg,id,i,field})=>{
   const prefix=id?'':rawMode?t('Row '+lines[i]+' · ','第 '+lines[i]+' 行 · '):t('Signal '+(i+1)+' · ','第 '+(i+1)+' 个信号 · ');
   const b=node('button',prefix+msg);
   b.onclick=()=>{
    if(id)return $(id).focus();
    if(rawMode){$('source').focus();const v=$('source').value.split('\n'),pos=v.slice(0,lines[i]-1).join('\n').length+1;$('source').setSelectionRange(pos,pos+(v[lines[i]-1]||'').length);return}
    $('find').value='';filter();selectRow(i);
    ($('grid').children[i].querySelector('[data-field="'+field+'"]')||$(field))?.focus()
   };
   result.append(b)
  });
 }else{
  checked={name,unit,points:summary.map(s=>s.p),presets:[],scenarios:[]};
  result.append(icon('ok'),node('span',t(records.length+' signals valid · '+occupied.size+' addresses mapped',records.length+' 个信号通过校验 · 占用 '+occupied.size+' 个地址')));
  $('json').disabled=$('download').disabled=$('exportBtn').disabled=false;
  $('rows').append(out)
 }
 $('preview').hidden=!checked;inspect()
}
function selectRow(i){
 if(selected===i)return;
 selected=i;Array.from($('grid').children).forEach((row,j)=>row.dataset.selected=String(j===i));inspect()
}
function inspect(){
 const hidden=!rawMode&&!$('empty').hidden;
 const raw=hidden?null:records[selected],res=hidden?null:summary[selected],p=res?.p,c=res?.cells;
 $('selected').textContent=raw?.name||t('No signal','未选择信号');$('position').textContent=raw?(selected+1)+' / '+records.length:'';
 $('bytes').replaceChildren();$('offset').textContent=c?.[2]??'—';$('fc').textContent=c?.[4]||'—';
 $('readLabel').textContent=p?p.type:'';
 if(p){
  window.drawGauge($('gauge'),p,lang);
  c[7].split(' ').forEach(v=>$('bytes').append(node('b',v)));
  const rawValue=p.type==='float32'?Math.fround(p.initial/p.scale):Math.round(p.initial/p.scale);
  $('calc').textContent=rawValue+' × '+p.scale+(p.type==='float32'?' ≈ ':' = ')+p.initial+' '+p.unit
 }else{
  const note=node('div',res?.msg||t('Validate the source to preview a signal.','检查点表后显示信号预览。'));
  note.className='invalid';$('gauge').replaceChildren(note);$('calc').textContent='—'
 }
 for(const k of ['scale','order','writable']){
  const el=$(k);el.disabled=rawMode||!raw;el.removeAttribute('aria-invalid');
  if(!raw){if(k==='writable')el.checked=false;else el.value='';continue;}
  if(k==='scale'){if(document.activeElement!==el)el.value=cellField(k,raw)}
  if(k==='order')options(el,orders(raw),cellField(k,raw));
  if(k==='writable'){el.checked=cellField(k,raw)||(!canWrite(raw)&&res?.field===k);el.disabled=rawMode||(!canWrite(raw)&&!el.checked)}
  if(res?.field===k)el.setAttribute('aria-invalid','true')
 }
}
function changeCell(i,key,v){
 const r=records[i];if(!r)return;
 r[key]=v;
 if(key==='area'){
  if(isBit(r)){r.type='bool';r.scale='1';r.order='AB'}
  else if(r.type==='bool'){r.type='uint16';r.order='AB'}
  r.writable=String(canWrite(r))
 }
 if(key==='type'&&!orders(r).includes(r.order))r.order=orders(r)[0];
 serialize();
 if(key==='area'||key==='type'){render();$('grid').children[i].querySelector('[data-field="'+key+'"]').focus()}
 else validate()
}
function filter(){
 const term=$('find').value.toLowerCase().trim();
 let shown=0;
 Array.from($('grid').children).forEach((row,i)=>{
  const r=records[i];row.hidden=term!==''&&![r.name,r.address,r.type,r.area,r.unit,areasText[r.area]?.[1]].some(v=>String(v??'').toLowerCase().includes(term));
  if(!row.hidden)shown++
 });
 $('empty').hidden=shown!==0||!records.length;
 if(shown&&$('grid').children[selected]?.hidden)selectRow(Array.from($('grid').children).findIndex(el=>!el.hidden))
}
function render(){
 appearance();const body=document.createDocumentFragment();
 records.forEach((r,i)=>{
  const row=node('tr');row.dataset.selected=String(selected===i);row.dataset.area=r.area;
  row.append(node('td',i+1));
  row.onfocusin=e=>{
   selectRow(i);
   const el=e.target,scroller=$('grid').closest('.scroller');
   if(scroller.clientWidth<665){
    const a=el.getBoundingClientRect(),b=scroller.getBoundingClientRect();
    if(a.left<b.left||a.right>b.right)el.scrollIntoView({block:'nearest',inline:'center'})
   }
  };row.onclick=()=>selectRow(i);
  labels.forEach((k,j)=>{
   const cell=node('td'),list=k==='area'?areasList:k==='type'?(isBit(r)?['bool']:types.slice(0,-1)):null;
   const el=node(list?'select':'input');el.dataset.field=k;el.setAttribute('aria-label',t(en[j],zh[j])+' '+(i+1));
   if(list)options(el,list,cellField(k,r),v=>k==='area'?areasText[v][lang==='zh'?1:0]:v);
   else{el.value=cellField(k,r);el.spellcheck=false;if(k==='initial'||k==='address')el.inputMode='decimal'}
   el.onfocus=()=>{selectRow(i);el.dataset.edited=''};
   el[list?'onchange':'oninput']=()=>{if(!el.dataset.edited){remember();el.dataset.edited='1'}changeCell(i,k,el.value)};
   cell.append(el);row.append(cell)
  });
  const cell=node('td'),remove=node('button');remove.className='plain';remove.append(icon('delete'));
  remove.setAttribute('aria-label',t('Delete signal ','删除信号 ')+(i+1));remove.title=t('Delete signal','删除信号');
  remove.onclick=e=>{e.stopPropagation();remember();records.splice(i,1);selected=Math.max(0,Math.min(i,records.length-1));serialize();render()};
  cell.append(remove);row.append(cell);body.append(row)
 });
 $('grid').replaceChildren(body);filter();validate()
}
function load(s,table=true){
 $('source').value=s;selected=0;parseInput(table)
}
function reset(broken=false,initial=false){
 if(!initial)remember();
 $('meterNote').hidden=true;
 $('basis').value='zero';$('units').value='1';$('project').value='Tank station';
 load(sample+(broken?'\nSpare,input,3,uint16,AB,1,,52,false\nOffset,holding,5,uint16,AB,1,,-5,true':''));
 if(broken){selectRow(8);$('grid').children[8].scrollIntoView({block:'nearest'})}
}
$('language').onclick=()=>{
 lang=lang==='zh'?'en':'zh';try{localStorage.setItem('opc-language',lang)}catch{}
 translate();if(importResults.length)showImports();if(rawMode)parseInput(false);else render()
};
$('find').oninput=()=>{filter();inspect()};
$('sample').onclick=()=>reset();
$('broken').onclick=()=>reset(true);
$('tableMode').onclick=()=>{if(rawMode)parseInput(true)};
$('textMode').onclick=()=>{rawMode=true;appearance();inspect()};
$('source').oninput=()=>{
 if(!rawDirty)remember($('source').beforeEdit);
 rawDirty=true;stopExport();$('preview').hidden=true;summary=[];inspect();$('result').className='';$('result').textContent=t('Validate before exporting.','校验通过后可导出。')
};
$('source').onfocus=()=>{$('source').beforeEdit=snapshot()};
$('check').onclick=()=>parseInput(false);
for(const k of ['basis','project','units']){
 const el=$(k);
 el.onfocus=()=>{el.beforeEdit=snapshot();el.editing=false};
 el.oninput=()=>{
  if(!el.editing||k==='basis'){remember(el.beforeEdit);el.editing=true}
  el.beforeEdit=snapshot();
  if(!rawDirty)validate()
 };
}
for(const k of ['scale','order','writable']){
 const el=$(k);
 el.onfocus=()=>{el.editing=false};
 el[k==='scale'?'oninput':'onchange']=()=>{
  if(!el.editing||k!=='scale'){remember();el.editing=true}
  changeCell(selected,k,k==='writable'?String(el.checked):el.value)
 }
}
$('undo').onclick=()=>{
 const s=history.pop();if(!s)return;
 $('meterNote').hidden=!s.meter;
 $('project').value=s.name;$('units').value=s.unit;$('basis').value=s.basis;selected=s.index;
 $('source').value=s.text;rawMode=s.rawMode;parseInput(!rawMode);$('undo').disabled=!history.length
};
$('add').onclick=()=>{
 if(records.length>=512)return;
 remember();$('find').value='';
 const start={zero:0,one:1,reference:40001}[$('basis').value];
 const busy=new Set();
 for(const r of records.filter(p=>p.area==='holding')){
  busy.add(+r.address);if(cellField('type',r).endsWith('32'))busy.add(+r.address+1)
 }
 let a=start;while(busy.has(a))a++;
 let n=records.length+1;
 while(records.some(p=>nameKey(p.name)===nameKey('Signal '+n)))n++;
 selected=records.length;
 records.push({name:'Signal '+n,area:'holding',address:String(a),type:'uint16',order:'AB',scale:'1',unit:'',initial:'0',writable:'true'});
 serialize();render();const el=$('grid').lastElementChild.querySelector('input');el.focus();el.select()
};
// Compare nonzero decimal values without expanding exponents or rounding digits.
function decimalKey(token){
 const [mantissa,exponent='0']=token.split(/[eE]/);
 const [whole,fraction='']=mantissa.replace(/^-/,'').split('.');
 const digits=(whole+fraction).replace(/^0+/,'');
 let end=digits.length;
 while(end&&digits[end-1]==='0')end--;
 return (token.startsWith('-')?'-':'')+digits.slice(0,end)+'e'+(Number(exponent)-fraction.length+digits.length-end)
}
// JSON.parse checks syntax, but discards duplicate keys and rounds numbers.
// Check the original tokens before accepting any values from the parsed map.
function projectJSON(text){
 let obj;
 try{obj=JSON.parse(text)}catch{throw Error('Invalid project JSON')}
 const stack=[];
 for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}\[\]]|-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g)){
  if(token==='{'||token==='['){
   requireTrue(stack.length<12,'Project nested too deeply');
   stack.push(new Set())
  }else if(token==='}'||token===']')stack.pop();
  else if(token.endsWith(':')){
   const key=JSON.parse(token.slice(0,-1)),keys=stack.at(-1);
   requireTrue(!keys.has(key),'Duplicate JSON property');keys.add(key)
  }else if(token[0]!=='"'){
   const value=number(token);
   if(Number.isInteger(value)&&!Number.isSafeInteger(value)){
    requireTrue(decimalKey(token)===decimalKey(JSON.stringify(value)),'Decimal precision exceeds integer resolution')
   }
  }
 }
 return obj
}
function checkKeys(obj,allowed,required){
 requireTrue(obj!==null&&typeof obj==='object'&&!Array.isArray(obj),'Expected a JSON object');
 for(const key of required)requireTrue(Object.hasOwn(obj,key),'Missing field · '+key);
 for(const key of Object.keys(obj))requireTrue(allowed.includes(key),'Unsupported field · '+key.slice(0,64))
}
function readProject(text){
 const obj=projectJSON(text);
 checkKeys(obj,['name','unit','points','presets','scenarios'],['name','points']);
 for(const k of ['presets','scenarios']){
  if(!Object.hasOwn(obj,k))continue;
  requireTrue(Array.isArray(obj[k]),'Expected an array · '+k);
  requireTrue(!obj[k].length,'Open projects with presets or scenarios in Offline tools to preserve them')
 }
 requireTrue(typeof obj.name==='string'&&obj.name===obj.name.trim(),'Invalid map name');
 const name=clean(obj.name);
 const unit=obj.unit===undefined?1:obj.unit;
 requireTrue(Number.isInteger(unit)&&unit>=1&&unit<=247,'Unit ID must be an integer from 1 to 247');
 requireTrue(Array.isArray(obj.points)&&obj.points.length>0&&obj.points.length<=512,'Expected 1 to 512 points');
 const names=new Set(),occupied=new Map();
 const points=obj.points.map((row,i)=>{
  try{
   checkKeys(row,fields,fields.slice(0,3));
   const raw={};
   for(const [k,v] of Object.entries(row)){
    const type=k==='writable'?'boolean':['address','initial','scale'].includes(k)?'number':'string';
    requireTrue(typeof v===type,'Expected '+type+' · '+k);
    if(type==='string')requireTrue(v===v.trim()&&(v||k==='unit'),'Invalid text · '+k);
    raw[k]=String(v)
   }
   return checkPoint(raw,'zero',names,occupied).p
  }catch(e){throw Error('Signal '+(i+1)+' · '+e.message)}
 });
 return {name,unit,points}
}
function openProject(project){
 remember();
 $('meterNote').hidden=true;
 $('project').value=project.name;$('units').value=project.unit;$('basis').value='zero';
 $('find').value='';selected=0;rawMode=false;
 records=project.points.map(p=>Object.fromEntries(fields.map(k=>[k,String(p[k])])));
 serialize();render();
 $('grid').closest('.scroller').scrollTo(0,0)
}
Object.assign(issueWords,{
 'Invalid project JSON':'项目 JSON 语法错误','Project nested too deeply':'项目嵌套层级过多',
 'Duplicate JSON property':'JSON 属性重复','Expected a JSON object':'应为 JSON 对象',
 'Missing field':'缺少字段','Unsupported field':'不支持的字段','Expected an array':'应为数组',
 'Open projects with presets or scenarios in Offline tools to preserve them':'该项目含预设或场景，请使用离线工具打开以保留这些内容',
 'Invalid map name':'点表名称无效','Unit ID must be an integer from 1 to 247':'站号必须是 1 到 247 的整数',
 'Expected 1 to 512 points':'应包含 1 到 512 个信号','Invalid text':'文本无效',
 'Expected string':'应为字符串','Expected boolean':'应为布尔值','Expected number':'应为数字',
 'File exceeds 1 MB':'文件超过 1 MB','Choose one CSV or up to 24 JSON files':'请选择一个 CSV 或最多 24 个 JSON 文件',
 'Cannot read file':'无法读取文件'
});
function importError(msg){
 const parts=msg.split(' · '),prefix=/^Signal \d+$/.test(parts[0])?parts.shift():'';
 parts[0]=tr(parts[0]);
 if(prefix)parts.unshift(t(prefix,'第 '+prefix.slice(7)+' 个信号'));
 return parts.join(' · ')
}
let importResults=[];
function clearImports(){
 importResults=[];$('imports').hidden=true;$('batchList').replaceChildren()
}
$('dismiss').onclick=clearImports;
function showImports(){
 const count=importResults.filter(r=>r.project).length,total=importResults.length;
 $('imports').hidden=false;$('batchList').replaceChildren();
 $('importStatus').className=count===total?'':'warning';
 $('importStatus').textContent=total===1?t('Import failed. Current map unchanged.','导入失败，当前点表未更改。'):
  t(count+' of '+total+' projects valid. Export edits before opening another file.',count+' / '+total+' 个项目通过校验。打开其他文件前请先导出修改。');
 for(const {name,project,error} of importResults){
  const row=node('div');row.className='inline';
  if(project){
   const open=node('button',t('Open','打开'));open.className='push';
   open.onclick=()=>openProject(project);
   row.append(node('span',name+' · '+project.name+' · '+t('Unit ','站号 ')+project.unit+' · '+project.points.length+t(' signals',' 个信号')),open)
  }else{
   row.classList.add('warning');row.append(node('span',(name?name+' · ':'')+importError(error)))
  }
  $('batchList').append(row)
 }
}
$('upload').onchange=async e=>{
 const input=e.target,files=Array.from(input.files);if(!files.length)return;
 input.disabled=true;clearImports();
 try{
  if(files.length>24||files.length>1&&files.some(f=>!/\.json$/i.test(f.name))){
   importResults=[{error:'Choose one CSV or up to 24 JSON files'}];showImports();return
  }
  const results=[];
  for(const f of files){
   try{
    requireTrue(f.size<=1000000,'File exceeds 1 MB');
    const bytes=await f.arrayBuffer().catch(()=>{throw Error('Cannot read file')});
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(/\.json$/i.test(f.name)||/^\s*[\[{]/.test(text)){
     results.push({name:f.name,project:readProject(text)})
    }else{
     remember();
     if(!$('meterNote').hidden){
      $('meterNote').hidden=true;
      if($('project').value===meter.name)$('project').value='Imported map'
     }
     load(text);return
    }
   }catch(error){
    results.push({name:f.name,error:error instanceof TypeError?'Invalid UTF-8. File not imported.':error.message})
   }
  }
  if(results.length===1&&results[0].project)openProject(results[0].project);
  else{importResults=results;showImports()}
 }finally{input.value='';input.disabled=false}
};
function menu(open){$('exports').hidden=!open;$('exportBtn').setAttribute('aria-expanded',String(open))}
$('exportBtn').onclick=()=>menu($('exports').hidden);
document.addEventListener('click',e=>{if(!e.target.closest('.anchor')||e.target.closest('#exports button'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('exports').hidden){menu(false);$('exportBtn').focus()}});
$('print').onclick=()=>{$('preview').open=true;window.print()};
$('json').onclick=()=>{if(checked)file('project.json',JSON.stringify(checked,null,2))};
$('download').onclick=()=>{if(checked)file('zero-based.csv',[fields.join(','),...checked.points.map(p=>fields.map(k=>'"'+String(p[k]).replaceAll('"','""')+'"').join(','))].join('\r\n'))};
// Keep these v1 samples inline so the studio works from a local HTML copy.
const meterExamples=new Map([
 ['abb-b23',{
  name:'ABB B23 Modbus v1',
  en:'Use L1–N only with 3P4W. If every word of a reading is FFFF, discard it before scaling.',
  zh:'本示例仅在 3P4W 下使用 L1–N。若某读数的所有寄存器字均为 FFFF，该读数无效，请在换算前剔除。',
  csv:`name,area,address,type,order,scale,unit,initial,writable
L1-N voltage,holding,23296,uint32,ABCD,0.1,V,230.5,False
L1 current,holding,23308,uint32,ABCD,0.01,A,12.5,False
Frequency,holding,23340,uint16,AB,0.01,Hz,50.0,False`
 }],
 ['eastron-sdm630',{
  name:'Eastron SDM630-Modbus v1',
  en:'Use L1–N with 1P2W or 3P4W. In 3P3W, zero means L1–N is unavailable. Confirm word order (ABCD or CDAB).',
  zh:'L1–N 适用于 1P2W 或 3P4W。在 3P3W 下，零值表示 L1–N 不可用。请确认字序（ABCD 或 CDAB）。',
  csv:`name,area,address,type,order,scale,unit,initial,writable
L1-N voltage,input,0,float32,ABCD,1.0,V,230.5,False
L1 current,input,6,float32,ABCD,1.0,A,12.5,False
Frequency,input,70,float32,ABCD,1.0,Hz,50.0,False`
 }]
]);
const params=new URLSearchParams(location.search),slug=params.get('meter');
const meter=params.get('example')==='cooler'?null:meterExamples.get(slug);
if(meter){
 $('meterBack').href='../device-library/index.html?meter='+slug;
 $('meterName').textContent=meter.name;
 $('meterRules').textContent=meter.en;
 $('meterRules').dataset.z=meter.zh
}
translate();
if(meter){
 $('meterNote').hidden=false;
 $('project').value=meter.name;
 $('basis').value='zero';$('units').value='1';
 load(meter.csv)
}else reset(false,true);
if(params.get('example')==='cooler'){
 const example={
  "name": "Synthetic cooler R1",
  "unit": 7,
  "points": [
    {
      "name": "T01",
      "area": "holding",
      "address": 0,
      "type": "int16",
      "order": "AB",
      "scale": 0.1,
      "unit": "degC",
      "initial": -2.5,
      "writable": false
    },
    {
      "name": "SP01",
      "area": "holding",
      "address": 1,
      "type": "uint16",
      "order": "AB",
      "scale": 0.1,
      "unit": "degC",
      "initial": 21.5,
      "writable": true
    },
    {
      "name": "M01",
      "area": "holding",
      "address": 2,
      "type": "uint16",
      "order": "BA",
      "scale": 1,
      "unit": "code",
      "initial": 258,
      "writable": false
    }
  ]
};
 $('project').value=example.name;$('units').value=example.unit;
 records=example.points.map(p=>Object.fromEntries(fields.map(k=>[k,String(p[k])])));
 selected=1;serialize();render()
}
