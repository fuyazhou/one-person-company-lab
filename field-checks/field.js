'use strict';
const el=id=>document.getElementById(id);
const set=(id,v)=>el(id).textContent=v;
function frame(bytes){
 let crc=65535;
 for(const x of bytes){
  crc^=x;
  for(let i=0;i<8;i++)crc=(crc&1)?(crc>>>1)^0xa001:crc>>>1;
 }
 return [...bytes,crc&255,crc>>>8].map(x=>x.toString(16).toUpperCase().padStart(2,'0')).join(' ');
}
let corrected=false;
function render(){
 const abb=el('meter').value==='abb',fc=abb?3:4,addr=abb?23308:6;
 const [first,next]=['first','second'].map(k=>el(k).value.trim());
 set('map',abb?'FC03 · Offset 23308 · UInt32 × 0.01':'FC04 · Offset 6 · Float32 · ABCD');
 el('block').href='../device-library/index.html?meter='+(abb?'abb-b23':'eastron-sdm630')+'&view=block';
 const bad=first===next||![first,next].every(x=>/^[1-9]\d{0,2}$/.test(x)&&Number(x)<=247);
 el('switch').disabled=bad;el('data').hidden=bad;
 el('verdict').className=!bad&&corrected?'ok':'';
 if(bad){
  set('verdict','Check unit IDs');set('explain','Use two different decimal IDs from 1 to 247, without leading zeros.');
  return;
 }
 const id=Number(corrected?next:first);
 const data=abb?[0,0,4,226]:[65,72,0,0];
 set('tx',frame([id,fc,addr>>>8,addr&255,0,2]));
 set('rx',frame([id,fc,4,...data]));
 const buf=new DataView(new Uint8Array(data).buffer);
 set('reading',(abb?buf.getUint32(0)/100:buf.getFloat32(0))+' A');
 set('verdict',corrected?'Unit '+next+' matches':'Unit '+first+' instead of '+next);
 set('explain',corrected?'The unit and CRC bytes changed. The four data bytes stayed the same.':'Both frames refer to the first unit. The reading alone cannot establish which meter replied.');
 set('switch',corrected?'Replay copied ID ↺':'Use the next unit →');
}
el('switch').onclick=()=>{corrected=!corrected;render()};
for(const id of ['first','second','meter'])el(id).oninput=()=>{corrected=false;render()};
render();
