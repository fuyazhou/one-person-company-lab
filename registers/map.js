'use strict';
const $=id=>document.getElementById(id),fields='name,area,address,type,order,scale,unit,initial,writable'.split(',');
const sample=`name,area,address,type,order,scale,unit,initial,writable
Tank level,input,0,uint16,AB,0.1,%,70,false
Temperature,input,1,int16,AB,0.1,°C,24.5,false
Inlet flow,input,2,float32,CDAB,1,L/min,12.5,false
Target level,holding,0,uint16,AB,0.1,%,75,true
Cycle count,holding,1,uint32,ABCD,1,cycles,232,true
Alarm ack,coil,0,bool,AB,1,,0,true
Pump request,coil,1,bool,AB,1,,1,true
Valve open,discrete,0,bool,AB,1,,1,false`;
function requireTrue(ok,msg){if(!ok)throw Error(msg)}
function clean(s,max=64){
 const x=s.trim();requireTrue(x&&Array.from(x).length<=max&&!/^[=+@-]|[\p{C}\p{Z}]/u.test(x.replaceAll(' ',''))&&!['constructor','__proto__','prototype'].includes(x),'Empty, reserved or unsafe label');return x
}
function nameKey(name){
 // Use per-character casing to avoid final-sigma context. Preserve dotless i
 // and expand both ß and ẞ to SS for Register Bench's caseless comparison.
 return Array.from(name,c=>c==='ı'?c:c.toLowerCase().toUpperCase()).join('')
}
function csv(input,maxColumns=fields.length){
 requireTrue(new TextEncoder().encode(input).length<1000001,'CSV exceeds 1 MB');
 input=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const res=[];let row=[],value='',quoted=false,closed=false,line=1,start=0,rowStart=1;
 for(let i=0;i<=input.length;i++){
  const a=input[i]??'\n';
  if(quoted){if(a==='"'){if(input[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else{value+=a;if(a==='\n')line++}continue}
  if(a===','||a==='\n'){
   row.push(value.trim());value='';closed=false;
   requireTrue(row.length<=maxColumns,'Row '+line+' · '+(maxColumns===9?'More than nine columns':'More than 32 columns'));
   if(a==='\n'){
    if(i!==start||!res.length)res.push({row,line:rowStart});
    row=[];start=i+1;line++;rowStart=line
   }
  }else if(a==='"'&&!value&&!closed)quoted=true;
  else{requireTrue(!closed&&a!=='"','Row '+line+' · Malformed quoted field');value+=a}
  requireTrue(res.length<=513,'More than 512 points')
 }
 requireTrue(!quoted&&res.length>=2,'Unclosed quote or missing point rows');return res
}
// Compare nonzero decimal values without expanding exponents or rounding digits.
function mapDecimalKey(token){
 const [mantissa,exponent='0']=token.split(/[eE]/);
 const [whole,fraction='']=mantissa.replace(/^[+-]/,'').split('.');
 const digits=(whole+fraction).replace(/^0+/,'');
 let end=digits.length;
 while(end&&digits[end-1]==='0')end--;
 return (token.startsWith('-')?'-':'')+digits.slice(0,end)+'e'+(Number(exponent)-fraction.length+digits.length-end)
}
function number(x,min=-1e36,max=1e36){
 const val=Number(x);
 requireTrue(/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(x)&&Number.isFinite(val)&&val>=min&&val<=max,'Number must be in '+min+' … '+max);
 const [coefficient,exponent='0']=x.split(/[eE]/);
 requireTrue(val!==0||!/[1-9]/.test(coefficient),'Number underflow');
 // Compare the source literal before converting a CSV or JSON into a project.
 if(val!==0)requireTrue(mapDecimalKey(x)===mapDecimalKey(String(val)),'Decimal precision exceeds supported resolution');
 return val
}
function integer(x,min,max){
 const val=number(x,min,max);
 requireTrue(Number.isInteger(val),'Expected an integer');
 return val
}
function ulp(value){
 // Math.log2 can round a number just below a power of two up to its exponent.
 const bits=new DataView(new ArrayBuffer(8));
 bits.setFloat64(0,value);
 const exponent=(bits.getUint16(0)>>>4)&0x7ff;
 return exponent===0?Number.MIN_VALUE:2**(exponent-1023-52)
}
const areas=new Map([['coil',0],['discrete',1],['input',3],['holding',4]]);
const limits={bool:[0,1],uint16:[0,65535],int16:[-32768,32767],uint32:[0,4294967295],int32:[-2147483648,2147483647],float32:[-Infinity,Infinity]};
function point(r,basis){
 const name=clean(r.name),area=r.area.toLowerCase();requireTrue(areas.has(area),'Unknown area');
 let address=integer(r.address,0,99999);
 if(basis==='one')address--;
 if(basis==='reference'){requireTrue(Math.floor(address/10000)===areas.get(area),'Reference and area disagree');address=address%10000-1}
 const bit=['coil','discrete'].includes(area),type=(r.type||(bit?'bool':'uint16')).toLowerCase();
 requireTrue(Object.hasOwn(limits,type)&&(bit===(type==='bool')),'Unsupported type for area');
 const wide=type.endsWith('32'),width=wide?2:1;
 requireTrue(Number.isInteger(address)&&address>=0&&address+width<=65536,'Offset out of range');
 const order=(r.order||(wide?'ABCD':'AB')).toUpperCase();
 requireTrue((wide?['ABCD','BADC','CDAB','DCBA']:bit?['AB']:['AB','BA']).includes(order),'Invalid byte order');
 const scale=number(r.scale||'1',1e-12,1e12),unit=r.unit?clean(r.unit,24):'',initial=number(r.initial||'0');
 requireTrue(!bit||scale===1,'Bit scale must be one');
 const rw=['holding','coil'].includes(area),str=(r.writable||String(rw)).toLowerCase(),writable=['1','yes','true'].includes(str);
 requireTrue((writable&&rw)||['false','0','no'].includes(str),'Invalid writable setting');
 let value=initial/scale;
 if(bit)requireTrue(value===0||value===1,'Bits must be zero or one');
 if(type!=='float32'){requireTrue((initial===0||Math.round(value)!==0)&&Math.abs(Math.round(value)-value)<=2*ulp(value),'Initial value is not a multiple of scale');value=Math.round(value)}
 const [low,high]=limits[type];requireTrue(value>=low&&value<=high,'Initial value exceeds '+type);
 let v=new DataView(new ArrayBuffer(4));
 if(type==='float32'){v.setFloat32(0,value);requireTrue(Math.abs(Math.fround(value)*scale)<=1e36,'Float outside supported engineering range');requireTrue(Math.fround(value)!==0||initial===0,'Float underflow')}
 else if(wide)v.setUint32(0,value);else v.setUint16(0,value);
 const hex=bit?(value?'01':'00'):Array.from(order,c=>v.getUint8(c.charCodeAt(0)-65).toString(16).padStart(2,'0')).join(' ').toUpperCase();
 const access={coil:'01 / 05 / 15',discrete:'02',input:'04',holding:wide?'03 / 16':'03 / 06 / 16'}[area];
 return {p:{name,area,address,type,order,scale,unit,initial,writable},cells:[name,area,address,width,writable?access:access.slice(0,2),writable?'R/W':'R',initial+' '+unit,hex]}
}
let checked=null;
function file(name,content){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([content]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
