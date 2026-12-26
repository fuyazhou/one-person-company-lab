'use strict';
// Build a read-only image from explicit engineering values. Do not fill holes,
// use defaults or assume two partial registers belong to the same tag.
function wireImage(rows,side){
 const image=new Map();
 for(const row of rows){
  const point=row[side];
  if(!point?.hex)continue;
  const words=point.hex.replaceAll(' ','').match(/.{1,4}/g);
  slots(point).forEach((slot,i)=>image.set(slot,{word:words[i],name:point.name}))
 }
 return image
}
function decodedValue(words,client){
 if(client.type==='bool')return Number(words[0]);
 const bytes=words.join('').match(/../g),view=new DataView(new ArrayBuffer(4));
 for(const [index,byte] of bytes.entries())view.setUint8(client.order.charCodeAt(index)-65,parseInt(byte,16));
 const read={uint16:'getUint16',int16:'getInt16',uint32:'getUint32',int32:'getInt32',float32:'getFloat32'};
 return view[read[client.type]](0)*client.scale
}
function makeRetest(result,sources=result.sources,sample=false){
 const vectors=[],images={before:wireImage(result.rows,'before'),after:wireImage(result.rows,'after')};
 result.rows.forEach(({before,after,status,name},index)=>{
  if(status==='same'||!after?.hex||before&&!before.hex)return;
  function predict(scenario,client){
   const map=scenario==='baseline'?'before':'after',goal=map==='before'?before:after;
   const {area,address:offset,width,type,order,scale,unit,unitId}=client;
   if(unitId!==goal.unitId)return;
   const cells=slots(client).map(slot=>images[map].get(slot));
   if(!cells.every(Boolean))return;
   const words=cells.map(cell=>cell.word),value=decodedValue(words,client);
   if(!Number.isFinite(value))return;
   const fc={coil:1,discrete:2,holding:3,input:4}[area];
   const target=decodedValue(goal.hex.replaceAll(' ','').match(/.{1,4}/g),goal);
   vectors.push({id:(index+1)+'-'+scenario,signal:name,scenario,map,unitId,area,fc,offset,width,type,order,scale,unit,
    reads:[...new Set(cells.map(cell=>cell.name))],expected:{words,value},target,observed:null})
  }
  if(before){
   predict('baseline',before);
   predict('legacy',before);
   if(before.address!==after.address)predict('addressOnly',{...before,address:after.address})
  }
  predict('corrected',after)
 });
 // Freeze the JSON representation, including numeric normalization on disk.
 return JSON.parse(JSON.stringify({schema:'modbus-retest/v1',sample,sources,points:result.rows,vectors}))
}
function sameData(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameData(a[k],b[k]))
}
function matchesValue(a,b){
 return a===b||Math.abs(a-b)<=1e-12*Math.abs(b)
}
function layoutDifferences(vector,goal){
 // A partial register read can accidentally reproduce the entire tag's value.
 const differences=['unitId','area','address','width','type','order','scale','unit']
  .filter(k=>(k==='address'?vector.offset:vector[k])!==goal[k]);
 if(vector.reads.length!==1||nameKey(vector.reads[0])!==nameKey(goal.name))differences.push('name');
 return differences
}
function parseRetest(text){
 // Validate JSON syntax first. JSON.parse keeps only the last value for a repeated
 // key, so check the original tokens before using the parsed observations.
 const data=JSON.parse(text),objects=[];
 for(let i=0;i<text.length;i++){
  if(text[i]==='{'){
   requireTrue(objects.length<64,'Invalid observation');
   objects.push(new Set())
  }else if(text[i]==='}')objects.pop();
  else if(text[i]==='"'){
   const start=i;
   while(text[++i]!=='"')if(text[i]==='\\')i++;
   let next=i+1;
   while(/\s/.test(text[next]))next++;
   if(text[next]!==':')continue;
   const key=JSON.parse(text.slice(start,i+1)),keys=objects.at(-1);
   requireTrue(!keys.has(key),'Duplicate JSON field');
   keys.add(key)
  }
 }
 return data
}
function validReadTime(at){
 if(typeof at!=='string'||!/^\d{4}-\d\d-\d\dT[0-2]\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(at))return false;
 const day=at.slice(0,10);
 return Number(at.slice(11,13))<24&&Number.isFinite(Date.parse(at))&&new Date(day).toISOString().startsWith(day)
}
function reviewRetest(plan,imported){
 const message='Use the original vectors for this map pair';
 requireTrue(Array.isArray(imported?.vectors)&&imported.vectors.length===plan.vectors.length,message);
 const {vectors,...header}=imported;
 const {vectors:original,...basis}=plan;
 requireTrue(sameData(basis,header),message);
 const points=new Map(plan.points.map(row=>[row.name,row]));
 const results=original.map((vector,i)=>{
  const candidate=vectors[i];
  requireTrue(candidate&&Object.hasOwn(candidate,'observed')&&sameData(vector,{...candidate,observed:null}),message);
  const {observed}=candidate;
  const targetLayoutDifferences=layoutDifferences(vector,points.get(vector.signal)[vector.map]);
  const targetLayoutStatus=targetLayoutDifferences.length?'mismatch':'match';
  const checked={...vector,targetLayoutStatus,targetLayoutDifferences};
  if(observed===null)return {...checked,status:'pending',targetValueStatus:'pending'};
  const {words,value,client,at}=observed;
  const pattern=vector.type==='bool'?/^0[01]$/:/^[\da-f]{4}$/i;
  requireTrue(Object.keys(observed).length===4&&Array.isArray(words)&&words.length===vector.width&&
   words.every(w=>typeof w==='string'&&pattern.test(w))&&Number.isFinite(value)&&
   typeof client==='string'&&client.trim()&&client.length<=160&&!/[\p{C}]/u.test(client)&&
   validReadTime(at),'Invalid observation');
  const match=words.every((word,j)=>word.toUpperCase()===vector.expected.words[j])&&matchesValue(value,vector.expected.value);
  return {...checked,observed,status:match?'match':'mismatch',
   evidence:/in-memory simulation/i.test(client)?'simulation':'unverified-import',
   targetValueStatus:matchesValue(value,vector.target)?'match':'mismatch'}
 });
 return {...plan,schema:'modbus-review/v1',vectors:results}
}
