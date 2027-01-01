'use strict';

// JSON.parse alone keeps only the last occurrence of a repeated property.
function parseExport(source){
 requireTrue(new TextEncoder().encode(source).length<=1000000,'JSON exceeds 1 MB');
 let root;
 try{root=JSON.parse(source)}catch{throw Error('Invalid tag JSON. Choose a Designer export.')}
 const stack=[];
 for(const token of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]]/g)){
  const value=token[0];
  if(value==='{'||value==='['){
   requireTrue(stack.length<64,'JSON nesting exceeds 64 levels');
   stack.push(new Set());
  }else if(value[0]!=='"')stack.pop();
  else{
   let pos=token.index+value.length;
   while(/\s/.test(source[pos]))pos++;
   if(source[pos]===':'){
    const key=JSON.parse(value),keys=stack.at(-1);
    requireTrue(!keys.has(key),'Duplicate JSON property. Re-export the tags.');
    keys.add(key)
   }
  }
 }
 requireTrue(Array.isArray(root?.tags),'Expected an export object containing a tags array');
 const leaves=[];
 let count=0;
 function visit(node,parent,blocked){
  const wrapper=node===root;
  requireTrue(wrapper||++count<=2048,'More than 2,048 tag nodes');
  requireTrue(node&&typeof node==='object'&&!Array.isArray(node),'Invalid tag node');
  const anonymous=wrapper&&!('name' in node);
  const name=anonymous?'[export]':node.name;
  requireTrue(typeof name==='string'&&name.length<=128&&name.trim()===name&&name&&!/[\/\p{C}]/u.test(name),'Invalid or missing tag name');
  if('tags' in node)requireTrue(Array.isArray(node.tags),'Expected a tags array');
  const path=parent+name;
  const folder=(node.tagType==='Folder'||(wrapper&&!('tagType' in node)))&&
   !['typeId','opcItemPath','opcServer','valueSource','dataType'].some(key=>key in node);
  const atomic=node.tagType==='AtomicTag'&&!('typeId' in node)&&!('tags' in node);
  if(!folder){
   requireTrue(leaves.length<512,'More than 512 non-folder tags');
   leaves.push({name,path,node,blocked:blocked||(!atomic&&'UDT, inherited or unsupported tag structure')})
  }
  const reason=blocked||(!folder&&'UDT, inherited or unsupported parent')||
   ('enabled' in node&&node.enabled!==true&&'Disabled or bound parent enabled state');
  for(const child of node.tags||[])visit(child,anonymous?'':path+'/',reason)
 }
 visit(root,'',false);
 requireTrue(leaves.length,'No tags in this export');
 return leaves
}

function parseMap(source){
 const [header,...rows]=csv(source),columns=header.row.map(x=>x.toLowerCase());
 requireTrue(new Set(columns).size===columns.length&&columns.every(x=>fields.includes(x))&&fields.slice(0,5).every(x=>columns.includes(x)),'Include name, area, address, type and order. Use only unique Studio columns.');
 const names=new Map(),occupied=new Map();
 for(const {row,line} of rows){
  try{
   requireTrue(row.length===columns.length,'Wrong column count');
   const raw=Object.fromEntries(columns.map((key,i)=>[key,row[i]]));
   requireTrue(raw.type&&raw.order,'Fill in type and order');
   const {p}=point(raw,'zero'),key=nameKey(p.name);
   requireTrue(!names.has(key),'Duplicate point name');
   names.set(key,p);
   for(const cell of slots(p)){
    requireTrue(!occupied.has(cell),'Map overlap at '+cell);
    occupied.set(cell,p)
   }
  }catch(error){throw Error('CSV line '+line+' · '+error.message)}
 }
 return {names,occupied}
}
const storage={bool:'Boolean',int16:'Int2',uint16:'Int4',int32:'Int4',uint32:'Int8',float32:'Float4'};
const width=p=>p.type.endsWith('32')?2:1;
const slots=p=>Array.from({length:width(p)},(_,i)=>p.area+' '+(p.address+i));
const describe=p=>p.area+' '+p.address+(width(p)>1?'–'+(p.address+1):'')+' · '+p.type+' '+p.order;

function decode(node,settings,notes){
 if(node.valueSource!=='opc'||node.opcServer!=='Ignition OPC UA Server'){
  notes.push('Requires an OPC tag on Ignition OPC UA Server');return
 }
 const match=typeof node.opcItemPath==='string'&&/^(?:ns=1;s=)?\[([^\[\]{}\p{C}]{1,128})\](?:(\d{1,3})\.)?(C|DI|[HI]R(?:US|UI|I|F)?)(\d{1,5})$/u.exec(node.opcItemPath);
 if(!match){notes.push('Unsupported or bound item path');return}
 const [,device,id,code,digits]=match;
 if(device!==settings.device){notes.push('Different device');return}
 if(id===undefined&&!settings.assumeUnit){notes.push('No unit prefix. Confirm the implicit unit.');return}
 if(id!==undefined&&Number(id)!==settings.unit){notes.push('Unit '+id+' differs from map unit '+settings.unit);return}
 const area=code==='C'?'coil':code==='DI'?'discrete':code.startsWith('H')?'holding':'input';
 const type=code.length<2||code==='DI'?'bool':{'':'int16',US:'uint16',I:'int32',UI:'uint32',F:'float32'}[code.slice(2)];
 const p={area,address:Number(digits)-settings.subtract,type,order:type.endsWith('32')?settings.order:'AB'};
 if(p.address<0||p.address+width(p)>65536){notes.push('Offset or end outside 0–65535');return}
 if(node.dataType!==storage[type])notes.push('Review tag dataType. Expected '+storage[type]+' for '+type);
 if('enabled' in node&&node.enabled!==true)notes.push('Disabled or bound enabled state');
 if('scaleMode' in node&&node.scaleMode!=='Off')notes.push('Check tag scaling separately');
 return p
}

function audit(source,map,settings){
 const tags=parseExport(source),{names,occupied}=parseMap(map);
 requireTrue(typeof settings.device==='string'&&/^[^\[\]{}\p{C}]{1,128}$/u.test(settings.device)&&settings.device.trim()===settings.device,'Enter the exact device name without brackets.');
 requireTrue(Number.isInteger(settings.unit)&&settings.unit>=0&&settings.unit<=255,'Enter the map unit ID from 0 to 255.');
 requireTrue([0,1].includes(settings.subtract)&&['ABCD','CDAB'].includes(settings.order)&&typeof settings.assumeUnit==='boolean','Choose an offset rule and word order.');
 const seen=new Map(),uses=new Map();
 for(const tag of tags){
  const key=nameKey(tag.name);
  seen.set(key,(seen.get(key)||0)+1);
  tag.notes=[];
  if(tag.blocked)tag.notes.push(tag.blocked);
  else tag.actual=decode(tag.node,settings,tag.notes);
  if(tag.actual)for(const cell of slots(tag.actual))uses.set(cell,(uses.get(cell)||0)+1)
 }
 const rows=tags.map(({name,path,node,actual,notes})=>{
  const key=nameKey(name),expected=names.get(key),issues=[];
  if(seen.get(key)>1)notes.push('Ambiguous leaf name. Isolate the folder.');
  if(!expected)notes.push('No map point by name');
  else if(name!==expected.name)notes.push('Name case or spelling differs');
  if(actual){
   const cells=slots(actual);
   if(cells.some(cell=>uses.get(cell)>1))issues.push('Overlaps another direct tag');
   const others=new Set(cells.map(cell=>occupied.get(cell)).filter(p=>p&&p!==expected));
   for(const p of others)issues.push('Touches '+p.name+' ('+describe(p)+')');
   if(expected){
    if(expected.area!==actual.area)issues.push('Area mismatch');
    if(expected.address!==actual.address)issues.push('Offset mismatch');
    if(width(expected)!==width(actual))issues.push('Width mismatch');
    if(expected.type!==actual.type)issues.push('Type mismatch');
    if(width(expected)===width(actual)&&expected.order!==actual.order)issues.push('Byte or word order mismatch')
   }
  }
  return {status:issues.length?'Conflict':notes.length?'Unverified':'Aligned',path,
   item:typeof node.opcItemPath==='string'?node.opcItemPath.slice(0,512):null,
   dataType:typeof node.dataType==='string'?node.dataType.slice(0,64):null,
   actual:actual?describe(actual):null,point:expected?.name??null,expected:expected?describe(expected):null,
   findings:[...issues,...notes]}
 });
 for(const [key,p] of names)if(!seen.has(key))rows.push({status:'Map only',path:null,point:p.name,expected:describe(p),findings:['No tag by leaf name']});
 return rows
}
