'use strict';

const $ = id => document.getElementById(id);
const exampleId = '00000000000000000000000000000001';
const sample = {
  version:'0.2.0', id:exampleId, status:'pass', omitted:0,
  scenario:'Synthetic timeout',
  project:{unit:7, points:[{name:'Level',type:'uint16',area:'holding',address:5,order:'AB',scale:1,writable:false}],
    scenarios:[{name:'Synthetic timeout',steps:[
      {fault:'timeout',checks:[{name:'Level',kind:'value',min:123,max:123}]},
      {fault:'none',checks:[{name:'Level',kind:'read'}],acceptance:{kind:'recovery',name:'Level',connection:'new',min:123,max:123,address:5,words:[123]}}
    ]}]},

  results:['fault','recovery'].map((kind,i) => ({
    status:'pass', values:{Level:123},
    checks:[{name:'Level',kind:i?'read':'value',actual:123,seq:i?2:null,passed:true}],
    acceptance:{name:'Level', kind, status:'pass', passed:true, seq:i?[1,2]:[1], connections:i?[1,2]:[1], clients:i?['alpha','beta']:['alpha']}
  })),
  trace:[1,2].map(n => ({
    seq:n, connection:n, client:n===1?'alpha':'beta', opened_after:n-1, step:n-1, points:['Level'], area:'holding',
    fc:3, kind:'read', address:5, count:1, status:n===1?'timeout':'ok',
    request:'001'+n+'00000006070300050001', reply:n===1?'':'001200000005070302007b'
  }))
};
const sampleCSV = `${header}
${exampleId},1,1,A,Level,001100000006070300050001,,timeout,0,302,300
${exampleId},2,2,B,Level,001200000006070300050001,001200000005070302007b,ok,500,2,
`;

function download(name, data) {
  const json = name.endsWith('.json');
  const blob = new Blob([json ? JSON.stringify(data,null,2) : data], {type:json?'application/json':'text/csv'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function add(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function show(result) {
  result.source = result.id === exampleId ? 'Synthetic example' : 'Supplied files';
  $('output').hidden = false;
  $('output').dataset.result = result.verdict;
  $('verdict').textContent = result.verdict + (result.kind ? ' · '+result.kind : '');
  $('context').textContent = `${result.source} ${result.id} · Bench ${result.benchStatus}` +
    (result.point ? ` · Unit ${result.unit} · ${result.point} at offset ${result.address}` : '');
  $('limits').textContent = result.limits;
  for (const issue of result.issues) add($('issues'),'li',issue);
  for (const {bench,client} of result.frames) {
    const article = add($('frames'),'article','');
    add(article,'h3',`Sequence ${bench.seq} · FC${bench.request.slice(14,16)} · Transaction ${word(bench.request,0)}`);
    const pair = add(article,'div','');
    pair.className = 'pair';
    for (const row of [bench,client]) {
      const card = add(pair,'div', row===bench?'Simulator':'Client');
      if (!row) { add(card,'p','No observation'); continue; }
      add(card,'p',`${row.outcome || '?'} · Connection ${row.connection || '?'}` +
        (row===bench ? ` · Opened after #${row.opened_after}` : ` · Socket ${row.socket || '?'}`));
      add(card,'code','TX  '+(row.request || 'Missing'));
      add(card,'code','RX  '+(row.reply || 'No bytes recorded'));
      if (row===client) {
        if (row.seq !== String(bench.seq) || row.point !== result.point || row.run_id !== result.id)
          add(card,'p',`Client mapping · ${row.run_id || '?'} · #${row.seq || '?'} · ${row.point || '?'}`);
        const timing = n => n === '' ? '?' : n;
        add(card,'p',`Start +${timing(row.start_ms)} ms · Wait ${timing(row.elapsed_ms)} ms` +
          (row.timeout_ms ? ` · Deadline ${row.timeout_ms} ms` : ''));
      }
    }
  }
  $('save').onclick = () => download('client-findings.json',result);
  $('verdict').focus();
}

let revision = 0;
function reset(clearFiles=false) {
  revision++;
  if (clearFiles) $('bench').value = $('client').value = '';
  $('error').textContent = '';
  $('output').hidden = true;
  $('frames').replaceChildren();
  $('issues').replaceChildren();
  $('context').textContent = '';
  $('save').onclick = null;
}

async function read(id, max) {
  const file = $(id).files[0];
  requireEvidence(file && file.size && file.size <= max, `Choose a nonempty ${id} file up to ${max/1024} KiB.`);
  try {
    return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  } catch {
    throw new Error(`Cannot read ${id} file. Save as UTF-8 and try again.`);
  }
}

$('bench').onchange = $('client').onchange = () => reset();
$('clear').onclick = () => reset(true);
$('demo').onclick = () => { reset(true); show(reconcile(sample,sampleCSV)); };
$('template').onclick = () => download('observations.csv',header+'\n');
$('sampleBench').onclick = () => download('synthetic-report.json',sample);
$('sampleClient').onclick = () => download('synthetic-client.csv',sampleCSV);
$('print').onclick = () => window.print();
$('compare').onclick = async () => {
  reset();
  const current = revision;
  try {
    const [json,csv] = await Promise.all([read('bench',1048576),read('client',16384)]);
    if (current === revision) show(reconcile(parseReport(json),csv));
  } catch (error) {
    if (current === revision) $('error').textContent = error instanceof SyntaxError ?
      'Invalid JSON. Choose the scenario report from the run folder.' : error.message;
  }
};
