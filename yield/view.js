'use strict';

const byId = id => document.getElementById(id);
const put = (id, text) => { byId(id).textContent = text; };
const source = byId('source');
const labels = {passedBoth:'Passed both', recovered:'Recovered', regressed:'Regressed', failedBoth:'Failed both', HOLD:'On hold'};
const perPage = 10;
let report = null, page = 0, version = 0;

function cell(row, text) {
  const td = row.insertCell();
  td.textContent = text;
  return td;
}

function makeTable(id, records, values) {
  const body = byId(id);
  body.replaceChildren();
  for (const record of records) {
    const row = body.insertRow();
    for (const value of values(record)) cell(row, value);
  }
}

function historyText(device) {
  const lines = [...(device.issues || [])];
  if (device.issues) {
    const observed = new Set(device.checks.map(check => check.step));
    const missing = report.steps.filter(s => !observed.has(s.step));
    if (missing.length) lines.push('Missing steps — ' + missing.map(s => s.step).join(', '));
  }
  for (const check of device.checks) {
    for (const run of check.runs) {
      lines.push([check.step, run.result, run.station, run.timestamp, 'Line ' + run.line].join('  ·  '));
    }
  }
  return lines.join('\n');
}

function historyPage(index) {
  if (!report) return;
  const query = byId('find').value.trim().toLowerCase();
  const filter = byId('filter').value;
  const matching = report.devices.filter(d => d.serial.toLowerCase().includes(query) &&
    (!filter || (filter === 'retested' ? d.retests > 0 : d.outcome === filter)));
  const body = byId('devices');
  body.replaceChildren();
  body.parentElement.parentElement.scrollTop = 0;
  page = index;
  const start = page * perPage;
  const visible = matching.slice(start, start + perPage);
  for (const device of visible) {
    const row = body.insertRow();
    const toggle = document.createElement('button');
    toggle.textContent = device.serial;
    toggle.setAttribute('aria-expanded','false');
    cell(row,'').append(toggle);
    for (const value of [device.first, device.final, device.retests, labels[device.outcome]]) {
      const td = cell(row, value ?? '—');
      if (value === 'FAIL' || value === labels.HOLD) td.className = 'bad';
    }
    const detail = body.insertRow();
    detail.hidden = true;
    const trace = cell(detail, '');
    trace.colSpan = 5;
    trace.className = 'trace';
    toggle.onclick = () => {
      detail.hidden = !detail.hidden;
      toggle.setAttribute('aria-expanded', String(!detail.hidden));
      if (!detail.hidden) trace.textContent = historyText(device);
    };
  }
  put('page', matching.length ? (start + 1) + '–' + (start + visible.length) + ' of ' + matching.length : 'No matching devices');
  byId('prev').disabled = page === 0;
  byId('next').disabled = start + perPage >= matching.length;
}

function render() {
  const {counts:c, rates, steps, stations} = report;
  put('basis', (report.route.fixed ? 'Fixed route' : 'Observed steps only') + ' · ' + c.eligible + ' of ' + c.devices + ' eligible · Required steps ' + steps.length + ' · Input records ' + c.records);
  for (const key of ['first','final','retested']) put(key, rates[key]);
  put('firstN', c.firstPassed + ' of ' + c.eligible + ' passed');
  put('finalN', c.finalPassed + ' of ' + c.eligible + ' passed');
  put('retestedN', c.retested + ' devices · ' + c.retests + ' extra attempts');
  put('held', c.held);
  put('heldN', 'of ' + c.devices + ' devices');
  byId('warning').hidden = !c.held;
  if (c.held) {
    const reasons = new Map();
    for (const d of report.devices) {
      if (!d.issues) continue;
      const kinds = new Set(d.issues.map(issue => issue.split(' ')[0]));
      for (const kind of kinds) reasons.set(kind, (reasons.get(kind) || 0) + 1);
    }
    const names = {Duplicate:'duplicates', Time:'tied times', Conflict:'conflicts', Missing:'missing steps', Unexpected:'unexpected steps'};
    const issues = [...reasons].map(([key,count]) => names[key] + ' (' + count + ')').join(', ');
    put('issues', (c.eligible ? 'Holds excluded from all rates. ' : 'No eligible devices. ') +
      'Devices with ' + issues + '. Counts can overlap. Incomplete logs can bias yield.' +
      (report.route.absent.length ? ' Absent across the entire log — ' + report.route.absent.join(', ') + '.' : '') +
      (report.route.unexpected.length ? ' Outside the route — ' + report.route.unexpected.join(', ') + '.' : ''));
  }
  const outcomes = byId('outcomes');
  outcomes.replaceChildren();
  for (const key of ['passedBoth', 'recovered', 'regressed', 'failedBoth']) {
    const row = document.createElement('div');
    row.className = 'bar' + (['regressed','failedBoth'].includes(key) ? ' bad' : '');
    const name = document.createElement('span');
    name.textContent = labels[key];
    const bar = document.createElement('progress');
    bar.max = c.eligible || 1;
    bar.value = c[key];
    bar.setAttribute('aria-label', labels[key]);
    const count = document.createElement('b');
    count.textContent = c[key];
    row.append(name, bar, count);
    outcomes.append(row);
  }
  makeTable('steps', steps, s => [s.step, s.firstFails, s.finalFails, s.retests]);
  makeTable('stations', stations, s => [s.station, s.devices, s.attempts, s.fails, yieldLog.rate(s.fails, s.attempts)]);
  byId('noStations').hidden = stations.length > 0;
  historyPage(0);
  byId('report').hidden = false;
}

function reset(message, error = false) {
  version++;
  report = null;
  byId('report').hidden = true;
  for (const id of ['steps','stations','devices']) byId(id).replaceChildren();
  byId('filter').value = byId('find').value = '';
  put('status', message);
  byId('status').classList.toggle('bad',error);
}

function analyze() {
  reset('');
  try {
    report = yieldLog.analyze(source.value, {routeText:byId('singleRoute').value});
    render();
    const synthetic = source.value === yieldLog.sample().replace(/\r\n/g,'\n');
    put('status', (synthetic ? 'Synthetic sample' : 'Current log') + ' · ' + report.counts.records + ' rows analyzed locally.');
  } catch (error) {
    reset(error.message, true);
  }
}

async function openFile(files) {
  reset('Reading CSV locally…');
  const current = version;
  if (files.length !== 1) return reset('Choose one CSV at a time.', true);
  const file = files[0];
  if (file.size > yieldLog.maxBytes) return reset('Use a CSV up to 4 MiB.', true);
  try {
    const text = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
    if (current !== version) return;
    source.value = text;
    analyze();
  } catch {
    if (current === version) reset('Could not read this file as UTF-8 CSV.', true);
  }
}

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

byId('sample').onclick = () => download('synthetic-tests.csv','text/csv;charset=utf-8',yieldLog.sample());
byId('download').onclick = () => {
  if (report) download('yield-report.json','application/json',JSON.stringify(report,null,2));
};
byId('open').onclick = () => byId('file').click();
byId('file').onchange = event => {
  openFile(event.target.files);
  event.target.value = '';
};
byId('input').ondragover = event => {
  if (event.dataTransfer.types.includes('Files')) {
    event.preventDefault();
    byId('input').classList.add('dragging');
  }
};
byId('input').ondragleave = () => byId('input').classList.remove('dragging');
byId('input').ondrop = event => {
  byId('input').classList.remove('dragging');
  if (event.dataTransfer.files.length) {
    event.preventDefault();
    openFile(event.dataTransfer.files);
  }
};
byId('singleRoute').oninput = source.oninput = () => reset('Log changed. Analyze again to update the report.');
byId('clear').onclick = () => {
  source.value = byId('singleRoute').value = '';
  reset('Log cleared.');
  source.focus();
};
byId('analyze').onclick = analyze;
byId('load').onclick = () => { byId('singleRoute').value = ''; source.value = yieldLog.sample(); analyze(); };
byId('find').oninput = () => historyPage(0);
byId('filter').onchange = () => historyPage(0);
byId('inspect').onclick = () => {
  byId('find').value = '';
  byId('filter').value = 'HOLD';
  historyPage(0);
};
byId('next').onclick = () => historyPage(page + 1);
byId('prev').onclick = () => historyPage(page - 1);
byId('load').click();
