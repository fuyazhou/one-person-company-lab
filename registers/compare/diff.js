'use strict';
// The browser and the headless checks share this parser. Only explicitly
// selected formats and address conventions are accepted.
const mapColumns=[...fields,'unitId'];
const rangeTypes=new Map([['Coil',['coil','bool']],['DiscreteInput',['discrete','bool']],
 ['HoldingRegisterUInt16',['holding','uint16']]]);
function slots(p){
 return Array.from({length:p.width},(_,i)=>p.area+' '+(p.address+i))
}
function decimal(text,max){
 requireTrue(/^\d{1,10}$/.test(text)&&Number(text)<=max,'Invalid decimal integer or out of range');
 return Number(text)
}
function mapSource(text,basis,side,options={}){
 let line;
 try{
  const format=options.format||'studio',custom=format==='custom',range=format==='ignition81';
  requireTrue(range||custom||format==='studio','Unknown file format');
  requireTrue(['zero','one','reference'].includes(basis),'Unknown address basis');
  requireTrue(!range||basis!=='reference','Choose zero-based or one-based addresses');
  const [head,...data]=csv(text,custom?32:9);
  line=head.line;
  let columns=head.row.map(v=>v.toLowerCase());
  if(range){
   requireTrue(columns.length===1&&columns[0]==='10','Expected a single decimal radix of 10 on line 1')
  }else if(custom){
   columns=columns.map(()=>null);
   for(const [key,index] of Object.entries(options.mapping||{})){
    requireTrue(mapColumns.includes(key)&&Number.isInteger(index)&&index>=0&&index<columns.length&&!columns[index],
     'Choose each source column at most once');
    columns[index]=key
   }
   requireTrue(fields.slice(0,3).every(k=>columns.includes(k)),'Map name, area and address')
  }else{
   requireTrue(new Set(columns).size===columns.length&&columns.every(k=>fields.includes(k))&&
    fields.slice(0,3).every(k=>columns.includes(k)),
    'Use name, area and address. Remove duplicate or unknown columns.')
  }
  const points=new Map(),occupied=new Map();
  const fallback=range||columns.includes('unitId')?null:options.unitId;
  let unitId=fallback==null||fallback===''?null:decimal(String(fallback),255);
  function add(raw,rangeRow){
   requireTrue(points.size<512,'More than 512 points');
   if(raw.unitId!=null){
    const id=decimal(raw.unitId,255);
    requireTrue(unitId===null||unitId===id,'Use a single Unit ID per map');
    unitId=id
   }
   // Studio needs a complete record to calculate a preview. Keep the source and
   // its omissions separate so provisional values cannot certify a match.
   const missing=['type','order','scale','writable'].filter(k=>!raw[k]);
   const provisional={...raw};
   const unknownEncoding=(!raw.type||!raw.scale)&&!['coil','discrete'].includes(raw.area.toLowerCase());
   if(unknownEncoding)provisional.initial='0';
   if(!raw.type&&raw.order?.length===4)provisional.type='uint32';
   const {p,cells}=point(provisional,basis),key=nameKey(p.name);
   if(unknownEncoding&&raw.initial)p.initial=number(raw.initial);
   requireTrue(!points.has(key),'Duplicate point name');
   const inferred=Object.fromEntries([...missing,...(!raw.initial?['initial']:[])].map(k=>[k,p[k]]));
   const source={line,address:raw.address,basis,radix:10,raw,inferred,missing};
   if(rangeRow)source.range=rangeRow;
   const signal={...p,width:cells[3],hex:missing.length||!raw.initial?null:cells[7],unitId,source};
   for(const slot of slots(signal)){
    const owner=occupied.get(slot);
    if(owner)throw Error('Overlap at '+slot+' with '+owner.name);
    occupied.set(slot,signal)
   }
   points.set(key,signal)
  }
  for(const record of data){
   line=record.line;
   const row=record.row;
   if(range){
    requireTrue(row.length===7,'Expected seven Ignition columns including Unit ID');
    const [prefix,first,last,step,id,kind,address]=row;
    requireTrue(/^[a-zA-Z0-9_]+$/.test(prefix)&&!/^(hr|ir|c|di)$/i.test(prefix),'Invalid Ignition prefix');
    requireTrue(step.toLowerCase()==='false'&&rangeTypes.has(kind),'Unsupported Ignition step or type');
    const start=decimal(first,65535),end=decimal(last,65535),base=decimal(address,65536);
    requireTrue(start<=end,'Reversed range');
    requireTrue(points.size+end-start+1<=512,'More than 512 points');
    const [area,type]=rangeTypes.get(kind);
    for(let i=start;i<=end;i++)add({name:prefix+i,area,address:String(base+i-start),type,unitId:id},row)
   }else{
    requireTrue(row.length===columns.length,'Field count does not match header');
    add(Object.fromEntries(columns.flatMap((k,i)=>k?[[k,row[i]]]:[])))
   }
  }
  const info={name:options.name||side,basis,unitId,format,radix:10};
  if(custom)info.mapping=columns.flatMap((key,index)=>key?[{key,index,header:head.row[index]}]:[]);
  return {points,occupied,info}
 }catch(error){
  const prefix=/^Row (\d+) · /.exec(error.message);
  if(prefix){line=Number(prefix[1]);error.message=error.message.slice(prefix[0].length)}
  error.side=side;
  if(line!==undefined)error.line=line;
  throw error
 }
}
function compareMaps(beforeText,beforeBasis,afterText,afterBasis,options={}){
 const oldMap=mapSource(beforeText,beforeBasis,'before',options.before);
 const newMap=mapSource(afterText,afterBasis,'after',options.after);
 const rows=[];
 for(const key of new Set([...oldMap.points.keys(),...newMap.points.keys()])){
  const before=oldMap.points.get(key)??null,after=newMap.points.get(key)??null;
  // A project may omit test values entirely. A value present on just one
  // revision still needs review, even when it happens to be zero.
  if(before&&after&&!!before.source.raw.initial!==!!after.source.raw.initial){
   const incomplete=before.source.raw.initial?after:before;
   incomplete.source.missing.push('initial')
  }
  const changes=before&&after?mapColumns.filter(k=>{
   // A missing setting is not a change to Studio's fallback value.
   if(Object.hasOwn(before.source.inferred,k)||Object.hasOwn(after.source.inferred,k))return false;
   if(k==='initial'&&before.type==='float32'&&after.type==='float32')return !Object.is(before[k],after[k]);
   return before[k]!==after[k]
  }):[];
  const pending=!!(before?.source.missing.length||after?.source.missing.length);
  const status=!before?'added':!after?'removed':pending?'pending':changes.length?'changed':'same';
  const reused=new Set();
  if(before&&oldMap.info.unitId===newMap.info.unitId)for(const slot of slots(before)){
   const owner=newMap.occupied.get(slot);
   if(owner&&owner!==after)reused.add(owner.name)
  }
  rows.push({status,name:(after??before).name,before,after,fields:changes,reusedBy:[...reused]})
 }
 return {beforeCount:oldMap.points.size,afterCount:newMap.points.size,rows,sources:{before:oldMap.info,after:newMap.info}}
}
