'use strict';
// Synthetic Modbus Proof v1 cases. No I/O and no write functions.
const studioProof=(()=>{
 const types=new Map([
  ['uint16','Uint16'],['int16','Int16'],['uint32','Uint32'],['int32','Int32'],['float32','Float32']
 ]);
 const word=n=>[n>>>8,n&255];
 function frame(bytes,transport,transaction){
  if(transport==='tcp')bytes=[...word(transaction),0,0,...word(bytes.length),...bytes];
  else{
   let crc=0xffff;
   for(const b of bytes){
    crc^=b;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xa001:0)
   }
   bytes.push(crc&255,crc>>>8)
  }
  return bytes.map(b=>b.toString(16).padStart(2,'0')).join(' ').toUpperCase()
 }

 // Proof compares shortest decimal spellings, even for decoded float32.
 // Binary subtraction can hide real differences or give 0.1 × 3 a spurious one.
 function decimal(n){
  const [mantissa,e=0]=String(n).split('e');
  return [BigInt(mantissa.replace('.','')),Number(e)-(mantissa.split('.')[1]||'').length]
 }
 function tolerance(raw,scale,expected){
  const [a,i]=decimal(raw),[b,j]=decimal(scale),[c,k]=decimal(expected);
  const power=Math.min(i+j,k);
  const shift=n=>10n**BigInt(n);
  const delta=a*b*shift(i+j-power)-c*shift(k-power);
  if(delta===0n)return 0;
  const distance=delta<0n?-delta:delta;
  const nearest=Number(distance+'e'+power);
  const [d,m]=decimal(nearest);
  const base=Math.min(m,power);
  if(d*shift(m-base)>=distance*shift(power-base))return nearest;
  // If JSON serialization would round down, use the next larger double.
  const view=new DataView(new ArrayBuffer(8));
  view.setFloat64(0,nearest);
  view.setBigUint64(0,view.getBigUint64(0)+1n);
  return view.getFloat64(0)
 }

 function check(ok){if(!ok)throw Error('Expected a validated Register Studio project')}
 function label(s,max=64){
  check(typeof s==='string'&&s&&s.trim()===s&&Array.from(s).length<=max&&
   !/^[=+@-]|[\p{C}\p{Z}]/u.test(s.replaceAll(' ',''))&&!['constructor','__proto__','prototype'].includes(s))
 }
 function encode({type,order,initial,scale}){
  const value=initial/scale, floating=type==='float32';
  const view=new DataView(new ArrayBuffer(8));
  if(!floating){
   // Same two-ULP allowance as the map validator for scaled integers.
   view.setFloat64(0,value);
   const exponent=(view.getUint16(0)>>>4)&2047;
   const ulp=exponent?2**(exponent-1075):Number.MIN_VALUE;
   check(Math.abs(Math.round(value)-value)<=2*ulp)
  }
  const method=types.get(type);
  view['set'+method](0,floating?value:Math.round(value));
  const raw=view['get'+method](0);
  check((floating||raw===Math.round(value))&&(raw!==0||initial===0)&&Math.abs(raw*scale)<=1e36);
  return {raw,data:Array.from(order,c=>view.getUint8(c.charCodeAt(0)-65))}
 }

 function build(project,transport){
  if(!['rtu','tcp'].includes(transport))throw Error('Expected rtu or tcp');
  const {name,unit:unitId,points}=project;
  label(name);
  check(Number.isInteger(unitId)&&unitId>=1&&unitId<=247&&Array.isArray(points)&&points.length>=1&&points.length<=512);
  const cases=[],excluded=[],rounded=[],occupied=new Set(),names=new Set();
  for(const p of points){
   const {name,area,address,type,order,scale,unit,initial,writable}=p;
   label(name);
   if(unit!=='')label(unit,24);
   check(!names.has(name));names.add(name);
   check(['holding','input','coil','discrete'].includes(area));
   check(typeof writable==='boolean'&&(!writable||area==='holding'||area==='coil'));
   check(Number.isFinite(scale)&&scale>=1e-12&&scale<=1e12&&Number.isFinite(initial)&&Math.abs(initial)<=1e36);
   const bit=area==='coil'||area==='discrete';
   check(bit?type==='bool':types.has(type));
   const count=type.endsWith('32')?2:1;
   check(Number.isInteger(address)&&address>=0&&address+count<=65536);
   for(let i=0;i<count;i++){
    const key=area+(address+i);
    check(!occupied.has(key));occupied.add(key)
   }
   if(bit){
    check(order==='AB'&&scale===1&&(initial===0||initial===1));
    excluded.push(name);continue
   }
   check((count===1?['AB','BA']:['ABCD','BADC','CDAB','DCBA']).includes(order));
   const fc=area==='holding'?3:4,transaction=cases.length+1;
   const {raw,data}=encode(p),margin=tolerance(raw,scale,initial);
   if(margin)rounded.push(name);
   cases.push({
    id:'fc0'+fc+'-'+address,name,transport,unitId,fc,start:address,count,address,type,order,scale,
    unit:unit||'—',expected:initial,tolerance:margin,
    request:frame([unitId,fc,...word(address),...word(count)],transport,transaction),
    reply:frame([unitId,fc,data.length,...data],transport,transaction)
   })
  }
  const suite=cases.length?{version:1,name:'Synthetic '+transport.toUpperCase()+' · '+name,cases}:null;
  return {suite,excluded,rounded}
 }
 return {build}
})();
