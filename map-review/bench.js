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
function loadPair(revised, separate) {
  for (const id of ['A','B']) {
    const first = id === 'A';
    byId('table' + id).value = !first && separate ? 'FC03' : 'FC04';
    byId('offset' + id).value = first || separate ? '0' : revised ? '2' : '1';
    byId('type' + id).value = first ? 'float32' : 'uint16';
    byId('order' + id).value = first ? 'ABCD' : 'AB';
    byId('ref' + id).value = first ? '30001' : separate ? '40001' : revised ? '30003' : '30002';
  }
  check();
}
byId('loadConflict').onclick = () => loadPair(false,false);
byId('loadRevised').onclick = () => loadPair(true,false);
byId('differentTable').onclick = () => loadPair(false,true);
byId('pair').addEventListener('input',check);
byId('pair').addEventListener('change',check);
window.addEventListener('pageshow',check);
check();
byId('pair').hidden = byId('presets').hidden = false;
