'use strict';
const revision=`name,area,address,type,order,scale,unit,initial,writable
Tank level,input,0,uint16,AB,0.01,%,70,false
Temperature,input,1,int16,AB,0.1,°C,24.5,false
Inlet flow,input,4,float32,ABCD,1,L/min,12.5,false
Outlet flow,input,2,float32,CDAB,1,L/min,8,false
Target level,holding,0,uint16,AB,0.1,%,80,false
Cycle count,holding,1,uint32,ABCD,1,cycles,232,true
Pump request,coil,1,bool,AB,1,,1,true
Valve open,discrete,0,bool,AB,1,,1,false`;
const sides=['before','after'],sources={};
let lang='en',result=null,filter='diff';
try{if(localStorage.getItem('opc-language')==='zh')lang='zh'}catch{}
const t=(en,zh)=>lang==='zh'?zh:en;
const words={
 before:['Before','旧版'],after:['After','新版'],diff:['Changes','全部变更'],changed:['Changed','修改'],
 pending:['Needs review','待确认'],unitId:['Unit ID','站号'],added:['Added','新增'],removed:['Removed','删除'],same:['Unchanged','未变'],all:['All','全部'],
 reused:['Reused','地址复用'],details:['What changed','变更详情'],suggest:['Suggested retest','复测建议'],
 name:['Name','名称'],area:['Area','区域'],address:['Offset','零基地址'],type:['Type','类型'],width:['Read length','读取长度'],
 order:['Byte order','字节序'],scale:['Scale','比例系数'],unit:['Unit','单位'],initial:['Initial','初始值'],writable:['Access','权限'],
 input:['Input','输入寄存器'],holding:['Holding','保持寄存器'],coil:['Coil','线圈'],discrete:['Discrete','离散输入']
};
const word=k=>t(...words[k]);
const issues={
 'Paste a header and at least one data row':'请粘贴表头和至少一行数据',
 'Duplicate point name':'信号名称重复','Invalid byte order':'字节序与类型不符','Empty, reserved or unsafe label':'名称或单位为空、过长或含有保留字符',
 'Invalid writable setting':'写入权限无效','Invalid UTF-8':'文件不是 UTF-8 编码','Could not read file':'读取文件失败',
 'Bit scale must be one':'布尔量比例系数必须为 1','Bits must be zero or one':'布尔量只能为 0 或 1',
 'Initial value is not a multiple of scale':'初始值必须是比例系数的整数倍','Reference and area disagree':'引用地址与寄存器区不匹配',
 'Unknown area':'未知寄存器区','Unsupported type for area':'数据类型与区域不匹配','Expected an integer':'请输入整数',
 'Offset out of range':'地址超出范围','Unclosed quote or missing point rows':'引号未闭合或缺少信号行',
 'CSV exceeds 1 MB':'文件超过 1 MB','More than 512 points':'最多 512 个信号','Number underflow':'数字过小，无法表示',
 'Float underflow':'浮点下溢','Float outside supported engineering range':'浮点值超出工程范围',
 'Decimal precision exceeds integer resolution':'小数精度超出可表示范围','Field count does not match header':'字段数与表头不符',
 'Use name, area and address. Remove duplicate or unknown columns.':'表头必须包含 name、area、address，不能有重复列或未知列。',
 'More than 32 columns':'超过 32 列','Unknown address basis':'请选择地址基准','Invalid decimal integer or out of range':'请输入范围内的十进制整数',
 'Choose zero-based or one-based addresses':'请选择零基或一基地址','Expected a single decimal radix of 10 on line 1':'首行必须仅填写 10（十进制）',
 'Choose each source column at most once':'每个源列只能映射一次','Map name, area and address':'请映射名称、区域和地址',
 'Use a single Unit ID per map':'每份点表只能包含一个站号','Expected seven Ignition columns including Unit ID':'Ignition 必须包含站号等七列',
 'Invalid Ignition prefix':'Ignition 前缀无效','Unsupported Ignition step or type':'不支持该 Ignition 步长或类型','Reversed range':'区间起点大于终点',
 'Use the original vectors for this map pair':'请使用这两版点表的原始向量','Invalid observation':'导入的读数或记录信息无效',
 'Duplicate JSON field':'JSON 存在重复字段','Malformed quoted field':'引号格式错误','More than nine columns':'超过九列'
};
function issue(error){
 const msg=error.message;
 const text=t(msg,issues[msg]||msg.replace(/^Overlap at (\w+) (\d+) with /,'地址冲突 $1 $2，已占用信号 ').replace(/^Initial value exceeds /,'初始值超出范围 ').replace(/^Number must be in /,'数值范围 '));
 return [word(error.side),error.line&&t('Row '+error.line,'第 '+error.line+' 行'),text].filter(Boolean).join(' · ')
}
function element(tag,text,cls){
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(cls)el.className=cls;
 return el
}
function value(p,key){
 if(Object.hasOwn(p.source.inferred,key)||p[key]===null)return '?'
 if(key==='area')return word(p.area);
 if(key==='writable')return p.writable?t('Read/write','可读写'):t('Read only','只读');
 if(key==='initial'&&Object.is(p.initial,-0)&&p.type==='float32')return '-0';
 return String(p[key])||'—'
}
function span(p){
 return word(p.area)+' '+p.address+(p.width===2?'–'+(p.address+1):'')
}
function summary(p){
 return [value(p,'type'),value(p,'order'),'×'+value(p,'scale'),value(p,'initial')+(p.unit?' '+p.unit:''),value(p,'writable')].join(' · ')
}
function advice(row){
 const notes=[],has=(...keys)=>keys.some(k=>row.fields.includes(k));
 if(sides.some(s=>row[s]?.source.missing.length))notes.push(t('Confirm missing fields with the map owner.','请向点表负责人确认缺失字段。'));
 if(has('unitId'))notes.push(t('Check the destination Unit ID.','核对目标站号。'));
 if(row.reusedBy.length)notes.push(t('Check that no client still targets the old address.','确认所有客户端已停用旧地址绑定。'));
 if(row.status==='removed')notes.push(t('Remove stale tags from polling and alarms.','从轮询和报警中移除旧标签。'));
 if(row.status==='added')notes.push(t('Verify the first read against the expected value and unit.','核对首次读回值及单位。'));
 if(has('name'))notes.push(t('Check case-sensitive tag references.','检查区分大小写的标签引用。'));
 if(has('area','address'))notes.push(t('Check the polling range and function code.','核对轮询地址范围和功能码。'));
 if(has('type','order'))notes.push(t('Decode a known byte sequence with the new format.','用新格式解码一组已知字节。'));
 if(has('scale','unit'))notes.push(t('Check display units and alarm thresholds against a known input.','用已知输入核对显示单位和报警阈值。'));
 if(has('initial'))notes.push(t('Check the startup value in simulation.','在模拟环境中核对启动值。'));
 if(has('writable'))notes.push(row.after.writable?t('Verify write permissions in simulation.','在模拟环境中验证写权限。'):t('Confirm clients no longer send writes.','确认客户端已停止写入。'));
 return notes.join(' ')||'—'
}
function reuse(row){
 return t('Old address reused by ','旧地址已被占用 · ')+row.reusedBy.join(t(', ','、'))
}
function missingSettings(p){
 return p?.source.missing.length?t('Confirm ','待确认 ')+p.source.missing.map(word).join(t(', ','、')):''
}
function describe(row){
 if(row.status==='pending')return t('Incomplete settings','参数不完整');
 if(row.status==='added')return summary(row.after);
 if(row.status==='removed')return summary(row.before);
 return t('No changes','无变更')
}
function renderRow(row){
 const tr=element('tr');
 tr.dataset.name=row.name;tr.dataset.status=row.status;
 const title=element('td');
 title.append(element('strong',row.name),element('span',word(row.status),'tag'));
 tr.append(title);
 for(const side of sides){
  const p=row[side],td=element('td');
  td.dataset.label=word(side);
  if(p){
   const label=element('div',span(p),'location');
   label.dataset.area=p.area;
   td.append(label,element('div',value(p,'type')+' · '+(p.source.missing.includes('writable')?'?':p.writable?'R/W':'R'),'meta'),
    element('div',sourceLabel(p),'meta'))
  }else td.textContent='—';
  tr.append(td)
 }
 const details=element('td');
 details.dataset.label=word('details');
 for(const key of row.fields){
  const line=element('div',null,'delta');
  line.append(element('span',word(key)),value(row.before,key),' → ',element('b',value(row.after,key)));
  details.append(line)
 }
 if(!row.fields.length)details.append(element('div',describe(row),'delta'));
 for(const side of sides){
  const missing=missingSettings(row[side]);
  if(missing)details.append(element('div',word(side)+' · '+missing,'reuse'))
 }
 if(row.reusedBy.length)details.append(element('div',reuse(row),'reuse'));
 const check=element('td',advice(row));check.dataset.label=word('suggest');
 tr.append(details,check);
 return tr
}
function includes(row,key){
 if(key==='all')return true;
 if(key==='diff')return row.status!=='same';
 if(key==='pending')return sides.some(s=>row[s]?.source.missing.length);
 if(key==='reused')return !!row.reusedBy.length;
 return row.status===key
}
function filterTable(){
 if(!result)return;
 const query=nameKey($('find').value.trim());
 const rows=result.rows.filter(r=>includes(r,filter)&&sides.some(s=>r[s]&&nameKey(r[s].name).includes(query)));
 $('rows').replaceChildren(...rows.map(renderRow));
 $('empty').hidden=!!rows.length;
 $('empty').textContent=filter==='diff'&&!query?t('No differences. Choose All to review the signals.','未发现差异，选择“全部”可查看信号。'):t('No signals match this filter.','没有符合当前筛选条件的信号。');
 $('count').textContent=t('Showing '+rows.length+' of '+result.rows.length,'显示 '+rows.length+' / '+result.rows.length+' 个信号');
 for(const button of $('filters').children)button.setAttribute('aria-pressed',button.dataset.filter===filter)
}
function resetFilter(){filter='diff';$('find').value=''}
for(const button of $('filters').children)button.onclick=()=>{filter=button.dataset.filter;filterTable()};
$('find').oninput=filterTable;
function update(preserve=false){
 if(!preserve)resetRehearsal();
 result=null;
 $('rows').replaceChildren();$('results').hidden=true;$('download').disabled=true;
 const status=$('status');
 status.className='';
 for(const side of sides){
  const src=sources[side];
  $(side+'Source').classList.remove('invalid');
  mappingPreview(side);
  $(side+'Name').textContent=src?.pasted?t('Pasted cells','已粘贴单元格'):src?.name||t('Choose a CSV or paste cells','请选择 CSV 或粘贴单元格');
  $(side+'Meta').textContent=src?.sample?t('Sample','示例'):'';
 }
 const {before,after}=sources;
 try{
  for(const side of sides){
   const src=sources[side];
   if(src?.error)throw Object.assign(Error(src.error),{side});
   if(src?.loading){status.textContent=word(side)+' · '+t('Reading CSV…','正在读取 CSV…');return}
  }
  if(!before||!after){
   const missing=!before?'before':'after';
   status.textContent=t('Import the '+word(missing)+' CSV or paste its cells.','请导入'+word(missing)+' CSV 或粘贴单元格。');
   return
  }
  result=compareMaps(before.text,$('beforeBasis').value,after.text,$('afterBasis').value,{before:sourceOptions('before'),after:sourceOptions('after')})
 }catch(error){
  $(error.side+'Source').classList.add('invalid');
  status.className='warning';status.textContent=issue(error);return
 }
 for(const side of sides){
  const n=result[side+'Count'];
  $(side+'Meta').textContent+=(sources[side].sample?' · ':'')+t(n+(n===1?' signal':' signals'),n+' 个信号')
 }
 status.textContent=t('Offsets shown from zero. ','结果统一显示零基地址。')+(before.sample?t('Importing or pasting clears both samples.','导入或粘贴会清空两份示例。'):t('Each 32-bit signal occupies two addresses.','32 位信号占用两个地址。'));
 for(const button of $('filters').children){
  const k=button.dataset.filter;
  button.replaceChildren(word(k),element('b',result.rows.filter(r=>includes(r,k)).length))
 }
 $('results').hidden=false;$('download').disabled=false;
 filterTable();renderRehearsal()
}
function replaceSource(side,src){
 if(sources.before?.sample||sources.after?.sample){
  for(const key of sides){
   sources[key]=null;
   if($(key+'Unit').value==='7'&&$(key+'Unit').dataset.sample)$(key+'Unit').value='';
   delete $(key+'Unit').dataset.sample
  }
 }
 if(src.pasted||sources[side]?.pasted){
  $(side+'Basis').value='';
  $(side+'Unit').value=''
 }
 if(!src.pasted){
  $(side+'Paste').value='';
  $(side+'PastePanel').open=false
 }
 sources[side]=src;
 resetFilter();update()
}
async function load(side,f){
 const src={name:f.name.replace(/[\p{C}\p{Zl}\p{Zp}]/gu,' '),loading:true};
 replaceSource(side,src);
 try{
  if(f.size>1000000)src.error='CSV exceeds 1 MB';
  else{
   const bytes=await f.arrayBuffer();
   try{src.text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{src.error='Invalid UTF-8'}
  }
 }catch{src.error='Could not read file'}
 // A later choice or a sample reset supersedes this read.
 if(sources[side]!==src)return;
 src.loading=false;update()
}
// Preserve Excel's quoted cells (including tabs and newlines). Only unquoted
// cells containing commas need extra quoting for the shared CSV reader.
function pastedCSV(raw){
 requireTrue(new TextEncoder().encode(raw).length<=1000000,'CSV exceeds 1 MB');
 requireTrue(raw.trim(),'Paste a header and at least one data row');
 const input=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 let text=input;
 if(input.includes('\t')){
  const cell=/("(?:""|[^"])*"|[^"\t\n]*)(\t|\n|$)/y;
  text='';
  while(cell.lastIndex<input.length){
   const match=cell.exec(input);
   requireTrue(match,'Malformed quoted field');
   const [,value,separator]=match;
   text+=value.includes(',')&&!value.startsWith('"')?'"'+value+'"':value;
   text+=separator==='\t'?',':separator
  }
 }
 csv(text,32);
 return text
}
for(const side of sides){
 $(side+'Paste').oninput=e=>{
  const src={name:side+'-paste.csv',pasted:true};
  try{src.text=pastedCSV(e.target.value)}
  catch(error){src.error=error.message}
  replaceSource(side,src)
 };
 $(side+'File').onchange=e=>{
  const f=e.target.files[0];e.target.value='';
  if(f)load(side,f)
 };
 $(side+'Basis').onchange=()=>{resetFilter();update()}
}
function example(){
 sources.before={name:'tank-r1.csv',text:sample,sample:true};
 sources.after={name:'tank-r2.csv',text:revision,sample:true};
 for(const s of sides){
  $(s+'Basis').value='zero';$(s+'Format').value='studio';$(s+'Unit').value='7';$(s+'Unit').dataset.sample='true';
  $(s+'Paste').value='';$(s+'PastePanel').open=false;
  $(s+'Options').open=false
 }
 resetFilter();update()
}
$('example').onclick=example;
function checklist(){
 const rows=result.rows.filter(r=>r.status!=='same');
 const lines=[t('Modbus retest checklist','Modbus 复测清单')+(sources.before.sample?t(' · SAMPLE',' · 合成示例'):'')];
 for(const side of sides){
  const source=result.sources[side];
  lines.push([word(side),sources[side].name,source.format,t('Radix ','进制 ')+source.radix,$(side+'Basis').selectedOptions[0].textContent,result[side+'Count']].join(' · '))
 }
 lines.push(t('Zero-based offsets. Suggested checks only. No tests were run.','地址从 0 开始。以下为复测建议，尚未执行测试。'));
 lines.push([word('diff'),rows.length,word('same'),result.rows.length-rows.length].join(' · '));
 for(const row of rows){
  lines.push('','[ ] '+word(row.status)+' · '+row.name);
  for(const side of sides){
   const p=row[side];
   if(p)lines.push('    '+[word(side),p.name,span(p),summary(p),p.hex,sourceLabel(p),missingSettings(p)].filter(Boolean).join(' · '))
  }
  for(const key of row.fields)lines.push('    '+word(key)+'  '+value(row.before,key)+' → '+value(row.after,key));
  if(row.reusedBy.length)lines.push('    ! '+reuse(row));
  lines.push('    '+advice(row))
 }
 return lines.join('\r\n')+'\r\n'
}
$('download').onclick=()=>{
 if(!result)return;
 file((sources.before.sample?'sample-':'')+'modbus-retest.txt',checklist())
};
function translate(){
 document.documentElement.lang=t('en','zh-CN');$('language').textContent=t('中文','English');
 document.title=t('Modbus map comparison','Modbus 点表版本比较')+' · Register Bench';
 document.querySelectorAll('[data-z]').forEach(el=>{el.dataset.e??=el.textContent;el.textContent=t(el.dataset.e,el.dataset.z)});
 $('find').placeholder=t('Find signal','查找信号');$('find').setAttribute('aria-label',$('find').placeholder);
 $('filters').setAttribute('aria-label',t('Filter signals','筛选信号'));
 for(const side of sides){
  $(side+'Paste').setAttribute('aria-label',word(side)+t(' Excel cells or CSV',' Excel 单元格或 CSV'));
  $(side+'File').setAttribute('aria-label',word(side)+' CSV');
  $(side+'Basis').setAttribute('aria-label',word(side)+t(' address basis','地址规则'))
 }
}
$('language').onclick=()=>{
 lang=lang==='zh'?'en':'zh';try{localStorage.setItem('opc-language',lang)}catch{}
 translate();update(true)
};
