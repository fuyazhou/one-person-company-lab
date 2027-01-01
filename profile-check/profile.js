'use strict';
const $ = id => document.getElementById(id);
const fields = ['point','type','address','order','factor','base'];
const orders = new Map([['n','ABCD'],['w','CDAB'],['b','BADC'],['bw','DCBA']]);
const tables = new Map([['inputregister','FC04 input'],['register','FC03 holding']]);
const sizeLimit = 1000000;
let source, reference, report, revision = 0;

function requireCheck(ok, message) {
  if (!ok) throw new Error(message);
}
function parseProfile(text) {
  requireCheck(text.trim(), 'Open a file or paste a profile.');
  requireCheck(new Blob([text]).size <= sizeLimit, 'Use a profile up to 1 MB.');
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error('Invalid JSON. Check quotes, commas and brackets.'); }
  // JSON.parse silently keeps the last duplicate. Track decoded keys in each object.
  const stack = [];
  for (const token of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)) {
    const part = token[0];
    if (part === '{') stack.push(new Set());
    else if (part === '}') stack.pop();
    else if (part.endsWith(':')) {
      const key = JSON.parse(part.slice(0,-1));
      requireCheck(!stack.at(-1).has(key), 'Duplicate JSON key. Keep one value per field.');
      stack.at(-1).add(key);
    } else if (!part.startsWith('"')) {
      requireCheck(numberField(part), 'A JSON number loses precision or exceeds the supported range.');
    }
  }
  requireCheck(Array.isArray(data?.mapping), 'Expected a profile with a mapping array.');
  return data;
}
// Compare decimal digits and powers of ten before and after Number conversion.
// This accepts equivalent spellings like 0.10 and 1e-1 without rounding a near miss.
function decimalKey(text) {
  const [mantissa, exponent = '0'] = text.replace(/^[+-]/,'').split(/e/i);
  const [whole, fraction = ''] = mantissa.split('.');
  const digits = (whole + fraction).replace(/^0+/,'');
  if (!digits) return '0';
  const significant = digits.slice(0,digits.search(/[1-9]0*$/)+1);
  return significant + 'e' + (Number(exponent) - fraction.length + digits.length - significant.length);
}
function numberField(value) {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return false;
  const number = Number(value);
  if (!Number.isFinite(number) || (Number.isInteger(number) && !Number.isSafeInteger(number))) return false;
  return decimalKey(value) === decimalKey(String(number));
}
function check() {
  const profile = parseProfile($('json').value);
  const [name,type,address,order,factor,base] = fields.map(id => $(id).value);
  requireCheck(name.trim() && type && order && address && factor && base, 'Complete the expected read from your independent map.');
  requireCheck(/^\d+$/.test(address) && +address <= 65534, 'Enter a zero-based integer address from 0 to 65534.');
  requireCheck(numberField(factor) && numberField(base), 'Use finite multiplier and base values that preserve decimal precision.');
  const matches = profile.mapping.filter(point => point?.name === name);
  requireCheck(matches.length === 1, matches.length ? 'Multiple mappings have this name. Select a unique name.' : 'No mapping has this exact name. Check spelling and case.');
  const point = matches[0];
  const issues = [];
  function verify(ok, message) { if (!ok) issues.push(message); }
  function supported(obj, allowed) {
    const extra = Object.keys(obj).filter(key => !allowed.includes(key));
    verify(!extra.length, 'Outside scope: '+extra.slice(0,5).map(key => key.slice(0,40)).join(', ')+'.');
  }
  supported(profile,['manufacturer','description','mapping','read_swap','timeout','product_code','read_delay','write_delay']);
  supported(point,['name','type','address','datatype','bus_datatype','read_swap','value_multiplier','value_base','units','read_count','read_offset','writable','write_only','bus_address']);
  verify(['manufacturer','description'].every(key => typeof profile[key] === 'string' && profile[key].trim()), 'Include manufacturer and description strings.');
  verify(point.bus_datatype === 'float32','Only bus_datatype float32 is checked.');
  verify(!['writable','write_only'].some(key => key in point && point[key] !== false), 'Only read-only mappings are checked.');
  const direct = (!('read_count' in point) || point.read_count === 2) && (!('read_offset' in point) || point.read_offset === 0);
  verify(direct,'Block read or invalid read length. Verify read_count and read_offset manually.');
  const {read_swap: globalSwap} = profile;
  const {read_swap: swap = globalSwap === undefined ? 'w' : globalSwap, value_multiplier = 1, value_base = 0} = point;
  const origin = 'read_swap' in point ? 'mapping' : 'read_swap' in profile ? 'global' : 'default';
  const knownSwap = orders.has(swap) && (globalSwap === undefined || globalSwap === swap);
  verify(knownSwap,'Unsupported or conflicting read_swap. Check global and mapping settings.');
  const validAddress = Number.isInteger(point.address) && point.address >= 0 && point.address <= 65534;
  verify(validAddress,'Expected a numeric two-register address in range.');
  verify(tables.has(point.type),'Check type. Only inputregister and register are supported.');
  const knownType = ['float32','float16','int16','uint16','int32','uint32','int64','uint64','float64','quad10k','s10k','string'].includes(point.datatype);
  verify(knownType,'Missing or unsupported datatype.');
  verify(Number.isFinite(value_multiplier) && Number.isFinite(value_base),'Scaling fields must be finite JSON numbers.');
  const comparison = [];
  function row(field, expected, actual, detail = '') {
    const result = actual === undefined ? 'Unverified' : expected === actual ? 'Match' : 'Conflict';
    comparison.push({field,expected,actual:actual ?? null,detail,result});
  }
  row('Table',tables.get(type),tables.get(point.type));
  row('Address',+address,direct && validAddress ? point.address : undefined);
  row('Data type','float32',knownType ? point.datatype : undefined);
  row('Order',order,knownSwap && point.datatype === 'float32' ? orders.get(swap) : undefined,knownSwap ? swap+' · '+origin : '');
  row('Multiplier',+factor,Number.isFinite(value_multiplier) ? value_multiplier : undefined);
  row('Base',+base,Number.isFinite(value_base) ? value_base : undefined);
  const conflicts = comparison.filter(r => r.result === 'Conflict').map(r => r.field);
  const status = issues.length || comparison.some(r => r.result === 'Unverified') ? 'Unverified' : conflicts.length ? 'Conflict' : 'Match';
  if (conflicts.includes('Order')) {
    issues.unshift('The '+origin+' swap setting ('+swap+') gives '+orders.get(swap)+'. The map expects '+order+' (read_swap "'+[...orders].find(([,value]) => value === order)[0]+'").');
  } else if (conflicts.length) {
    issues.unshift('Check '+conflicts.join(', ').toLowerCase()+' against the map.');
  }
  return {status,source,reference,name,comparison,issues,scope:'One read-only Float32 mapping. Units, device operation and import compatibility are outside scope.'};
}

function render(message) {
  report = null;
  if (!message) {
    try { report = check(); }
    catch (error) { message = error.message; }
  }
  $('status').textContent = $('status').dataset.state = report?.status || 'Unverified';
  $('reason').textContent = message || report.issues.join(' ') || 'All six fields agree with the expected read.';
  $('save').disabled = !report;
  $('rows').replaceChildren();
  $('rows').closest('table').hidden = !report;
  for (const item of report?.comparison || []) {
    const tr = $('rows').insertRow();
    if (item.result === 'Conflict') tr.className = 'conflict';
    for (const value of [item.field,item.expected,(item.actual ?? 'Unverified')+(item.detail ? ' ('+item.detail+')' : '')+(item.result === 'Conflict' ? ' ≠' : '')]) {
      tr.insertCell().textContent = value;
    }
  }
}
function setReference(values) {
  reference = values ? 'Synthetic line current' : 'User-entered map';
  fields.forEach((id,i) => $(id).value = values?.[i] ?? '');
  $('basis').textContent = values ? 'Synthetic line current · 12.5 A is 4148 0000 at offsets 6–7, high word first. No scaling.' : 'Enter the exact name and independent device map values. Use 1 and 0 for an unscaled read.';
}
function example() {
  revision++;
  source = 'Synthetic example';
  const point = {name:'Line current',type:'inputregister',address:6,datatype:'float32',bus_datatype:'float32',read_swap:'n',units:'A'};
  switch ($('example').value) {
    case 'swap': delete point.read_swap; break;
    case 'type': point.type = 'register'; break;
    case 'address': point.address++; break;
    case 'scale': point.value_multiplier = 0.1; break;
    case 'block': point.read_count = 8; point.read_offset = 2; break;
  }
  $('file').value = '';
  $('json').value = JSON.stringify({manufacturer:'Register Bench',description:'Synthetic meter',mapping:[point]},null,2);
  setReference(['Line current','inputregister',6,'ABCD',1,0]);
  render();
}
$('load').onclick = example;
$('clear').onclick = () => {
  revision++;
  source = 'Pasted JSON';
  $('file').value = $('json').value = '';
  setReference();
  render();
  $('json').focus();
};
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  const current = ++revision;
  source = 'Local JSON';
  setReference();
  $('json').value = '';
  render('Reading local file…');
  if (file.size > sizeLimit) return render('Use a profile up to 1 MB.');
  try {
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (current !== revision) return;
    $('json').value = text;
    render();
  } catch { if (current === revision) render('Cannot read file. Use UTF-8 JSON.'); }
};
$('json').oninput = () => {
  revision++;
  $('file').value = '';
  source = 'Edited JSON';
  render();
};
for (const id of fields) $(id).oninput = () => {
  reference = 'User-entered map';
  $('basis').textContent = 'Custom reference · Confirm each value against the device map.';
  render();
};
$('save').onclick = () => {
  if (!report) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  link.download = 'profile-check.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),1000);
};
example();
