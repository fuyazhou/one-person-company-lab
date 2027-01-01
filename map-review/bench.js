'use strict';
const byId = id => document.getElementById(id);
function showRevision(revised) {
  document.querySelector('.device').classList.toggle('revised', revised);
  byId('original').setAttribute('aria-pressed', String(!revised));
  byId('revised').setAttribute('aria-pressed', String(revised));
  byId('diagram').setAttribute('aria-label', 'Voltage spans offsets zero and one. ' +
    (revised ? 'Frequency starts at two.' : 'Frequency also starts at one.'));
  byId('readout').textContent = revised ? 'No overlap in this pair' : 'Overlap at offset 1';
  byId('summary').textContent = revised ? 'This example assumes offset 2 was confirmed for frequency.' :
    'Frequency starts on the second word of voltage.';
}
byId('original').onclick = () => showRevision(false);
byId('revised').onclick = () => showRevision(true);

document.querySelector('.switch').hidden = false;

function point(id) {
  const field = key => byId(key + id).value.trim();
  const table = field('table'), order = field('order'), ref = field('ref');
  const width = field('type').endsWith('32') ? 2 : 1;
  const offset = /^[0-9]{1,5}$/.test(field('offset')) ? Number(field('offset')) : NaN;
  const last = offset + width - 1;
  const valid = last <= 65535;
  const messages = [];
  const base = table === 'FC03' ? 40001 : 30001;
  if (!valid) messages.push('Enter a start that fits the full register range 0–65535.');
  if (ref && (!/^[0-9]{5}$/.test(ref) || Number(ref) < base || Number(ref) > base + 9998 ||
      (Number.isFinite(offset) && Number(ref) !== base + offset))) {
    messages.push('Reference does not match this table or offset.');
  }
  if (order.length !== 2 * width) messages.push('Byte order must describe ' + width * 2 + ' bytes.');
  const span = valid ? ' · ' + table + ' ' + offset + (last === offset ? '' : '–' + last) : '';
  return {table,offset,last,valid,messages,detail:'Point ' + id + span + (messages.length ? ' · ' + messages.join(' ') : '')};
}
function check() {
  const a = point('A'), b = point('B');
  const common = Math.max(a.offset,b.offset);
  const rangeOK = a.valid && b.valid;
  const overlap = rangeOK && a.table === b.table && common <= Math.min(a.last,b.last);
  const verdict = byId('verdict'), title = document.createElement('strong');
  const warnings = a.messages.length + b.messages.length;
  verdict.dataset.state = !rangeOK || overlap || warnings ? 'check' : 'ok';
  title.textContent = (!rangeOK ? 'Range check incomplete' : overlap ? 'Overlap at offset ' + common :
    a.table !== b.table ? 'Separate tables · no overlap' : 'No overlap') + (warnings ? ' · Check the fields below' : '');
  verdict.replaceChildren(title);
  for (const p of [a,b]) {
    const detail = document.createElement('p');
    detail.textContent = p.detail;
    verdict.append(detail);
  }
}
// These pairs are checked against both CSVs in exercise.zip by the release tests.
const voltage = ['Line voltage','FC04','0','float32','ABCD','30001'];
const pairs = {
  loadConflict: ['R1','2–3',voltage,['Frequency','FC04','1','uint16','AB','30002']],
  loadRevised: ['R2','2–3',voltage,['Frequency','FC04','2','uint16','AB','30003']],
  differentTable: ['R1','2 and 4',voltage,['Run hours','FC03','0','uint32','CDAB','40001']],
  loadWarnings: ['R1','5–6',['Case temperature','FC04','3','int16','AB','30005'],['Load current','FC04','4','float32','AB','30005']],
  fixWarnings: ['R2','5–6',['Case temperature','FC04','3','int16','AB','30004'],['Load current','FC04','4','float32','ABCD','30005']]
};
function syncPair() {
  const fields = ['table','offset','type','order','ref'];
  const matches = (id, row) => fields.every((key,i) => byId(key + id).value === row[i+1]);
  let caption = 'Custom pair · Only the two points below are checked.';
  for (const [button,[revision,rows,a,b]] of Object.entries(pairs)) {
    const selected = matches('A',a) && matches('B',b);
    byId(button).setAttribute('aria-pressed',String(selected));
    if (selected) caption = 'Demo-M5 ' + revision + ' · CSV rows ' + rows + ' · A = ' + a[0] + ' · B = ' + b[0];
  }
  byId('sourceRows').textContent = caption;
  check();
}
for (const [button,[,,a,b]] of Object.entries(pairs)) {
  byId(button).onclick = () => {
    for (const [id,row] of [['A',a],['B',b]]) {
      ['table','offset','type','order','ref'].forEach((key,i) => { byId(key + id).value = row[i+1]; });
    }
    syncPair();
  };
}
byId('pair').addEventListener('input',syncPair);
byId('pair').addEventListener('change',syncPair);
window.addEventListener('pageshow',syncPair);
syncPair();
byId('pair').hidden = byId('presets').hidden = false;
