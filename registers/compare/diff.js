'use strict';
// Load after ../map.js. Both sources must validate before reporting any changes.
function compareMaps(beforeText,beforeBasis,afterText,afterBasis){
 function slots(p){
  return Array.from({length:p.width},(_,i)=>p.area+' '+(p.address+i))
 }
 function parse(text,basis,side){
  let line;
  try{
   requireTrue(['zero','one','reference'].includes(basis),'Unknown address basis');
   const [head,...data]=csv(text),columns=head.row.map(v=>v.toLowerCase());
   line=head.line;
   requireTrue(new Set(columns).size===columns.length&&columns.every(k=>fields.includes(k))&&
    fields.slice(0,3).every(k=>columns.includes(k)),
    'Use name, area and address. Remove duplicate or unknown columns.');
   const points=new Map(),occupied=new Map();
   for(const record of data){
    line=record.line;
    requireTrue(record.row.length===columns.length,'Field count does not match header');
    const raw=Object.fromEntries(columns.map((k,i)=>[k,record.row[i]]));
    const {p,cells}=point(raw,basis),key=nameKey(p.name);
    requireTrue(!points.has(key),'Duplicate point name');
    const signal={...p,width:cells[3],hex:cells[7]};
    for(const slot of slots(signal)){
     const owner=occupied.get(slot);
     if(owner)throw Error('Overlap at '+slot+' with '+owner.name);
     occupied.set(slot,signal)
    }
    points.set(key,signal)
   }
   return {points,occupied}
  }catch(error){
   // csv() embeds the physical row number in syntax errors.
   const prefix=/^Row (\d+) · /.exec(error.message);
   if(prefix){line=Number(prefix[1]);error.message=error.message.slice(prefix[0].length)}
   error.side=side;
   if(line!==undefined)error.line=line;
   throw error
  }
 }
 const oldMap=parse(beforeText,beforeBasis,'before'),newMap=parse(afterText,afterBasis,'after');
 const rows=[];
 for(const key of new Set([...oldMap.points.keys(),...newMap.points.keys()])){
  const before=oldMap.points.get(key)??null,after=newMap.points.get(key)??null;
  const changes=before&&after?fields.filter(k=>{
   // A float's signed zero changes its bytes even though -0 === 0.
   if(k==='initial'&&before.type==='float32'&&after.type==='float32')return !Object.is(before[k],after[k]);
   return before[k]!==after[k]
  }):[];
  const status=!before?'added':!after?'removed':changes.length?'changed':'same';
  const reused=new Set();
  if(before)for(const slot of slots(before)){
   const owner=newMap.occupied.get(slot);
   if(owner&&owner!==after)reused.add(owner.name)
  }
  rows.push({status,name:(after??before).name,before,after,fields:changes,reusedBy:[...reused]})
 }
 return {beforeCount:oldMap.points.size,afterCount:newMap.points.size,rows}
}
