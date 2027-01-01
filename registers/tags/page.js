'use strict';

const demo=JSON.stringify({tags:[{name:'Line 2',tagType:'Folder',tags:[
 ['Inlet flow','IRF2','Float4'],['Cycle count','HRUI2','Int8'],['Temperature','IR2','Int2'],
 ['Target level','HR1','Int2'],['Valve open','DI1','Boolean'],['Alarm ack','C1','Boolean'],
 ['Tank level','IRUS1','Int4'],['Pump request','HR1.2','Boolean']
].map(([name,code,dataType])=>({name,tagType:'AtomicTag',valueSource:'opc',opcServer:'Ignition OPC UA Server',opcItemPath:'ns=1;s=[Line]7.'+code,dataType}))}]});
let report=null,inputs=null,generation=0;
const options=['device','unit','subtract','order','implicit'];
function clear(message,error=false){
 report=null;
 $('download').disabled=true;
 $('rows').replaceChildren();
 $('status').textContent=message;
 $('status').classList.toggle('error',error)
}
function display(){
 const body=document.createDocumentFragment();
 for(const row of report.rows){
  if($('attention').checked&&row.status==='Aligned')continue;
  const tr=document.createElement('tr');
  tr.dataset.state=row.status;
  function cell(value,sub){
   const td=tr.insertCell();
   td.textContent=value||'—';
   if(sub){
    const small=document.createElement('small');
    small.textContent=sub;
    td.append(small)
   }
  }
  cell(row.status);
  cell(row.path,[row.item,row.dataType].filter(Boolean).join(' · '));
  cell(row.actual);
  cell(row.point,row.expected);
  cell(row.findings.join(' · ')||'Layout agrees')
  body.append(tr)
 }
 $('rows').replaceChildren(body)
}
function run(){
 if(!inputs)return;
 try{
  const settings={device:$('device').value,unit:/^\d{1,3}$/.test($('unit').value)?Number($('unit').value):null,
   subtract:parseInt($('subtract').value,10),order:$('order').value,assumeUnit:$('implicit').checked};
  const rows=audit(inputs.json,inputs.map,settings);
  const summary=['Conflict','Unverified','Map only','Aligned'].map(key=>{
   const n=rows.filter(r=>r.status===key).length;
   return n+' '+key.toLowerCase()+(key==='Conflict'&&n!==1?'s':'')
  }).join('   ·   ');
  clear(summary);
  report={source:$('source').textContent,scope:$('scope').textContent,settings,summary,rows};
  display();
  $('download').disabled=false
 }catch(error){clear(error.message,true)}
}
function example(){
 generation++;
 $('json').value=$('map').value='';
 $('source').textContent='Synthetic sample';
 inputs={json:demo,map:sample};
 $('device').value='Line';
 $('unit').value='7';
 $('subtract').value='1';
 $('order').value='ABCD';
 $('implicit').checked=$('attention').checked=false;
 run()
}
async function loadFiles(){
 const id=++generation,files=[$('json').files[0],$('map').files[0]];
 inputs=null;
 $('source').textContent='Local files';
 for(const key of options.slice(0,-1))$(key).value='';
 $('implicit').checked=$('attention').checked=false;
 if(files.some(f=>f?.size>1000000))return clear('Each file must be at most 1 MB.',true);
 if(files.some(f=>!f))return clear('Select both the tag JSON and zero-based CSV.');
 clear('Reading local files…');
 try{
  const [json,map]=await Promise.all(files.map(async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())));
  if(id!==generation)return;
  inputs={json,map};
  run()
 }catch{if(id===generation)clear('Cannot read files. Use UTF-8.',true)}
}
$('json').onchange=$('map').onchange=loadFiles;
for(const key of options)$(key).oninput=run;
$('attention').onchange=()=>{if(report)display()};
$('example').onclick=example;
$('download').onclick=()=>{if(report)file((inputs.json===demo&&$('source').textContent==='Synthetic sample'?'sample-':'')+'tag-audit.json',JSON.stringify(report,null,2))};
example();
