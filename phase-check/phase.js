'use strict';
const el = id => document.getElementById(id);
const lines = ['L1', 'L2', 'L3'];
const fields = ['tx', 'rx', 'l1', 'l2', 'l3', 'tol'];
const orders = [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]];
const examples = {
  match: '05 04 06 09 01 08 EC 09 1A 2B 04',
  swap: '05 04 06 08 EC 09 01 09 1A 17 0B',
  equal: '05 04 06 09 01 09 01 09 01 FA C6',
  bad: '05 04 06 09 01 08 EC 09 1A 2B 05'
};

function validCRC(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xa001 : 0);
  }
  return crc === 0; // Includes the two transmitted CRC bytes.
}

function parseFrame(id, report) {
  const name = id === 'tx' ? 'Request' : 'Reply';
  const input = el(id).value.trim();
  const fail = message => {
    report.crc[name] = 'Unchecked';
    throw new Error(name + ' ' + message);
  };
  if (!input) fail('is missing.');
  if (input.length > 256 || input.split(/\s+/).some(token => !/^(?:[a-f\d]{2})+$/i.test(token))) {
    fail('must contain only complete hex byte pairs.');
  }
  const bytes = input.match(/[a-f\d]{2}/gi).map(pair => parseInt(pair, 16));
  if (id === 'tx' && bytes.length !== 8) fail('must contain eight bytes.');
  if (id === 'rx' && bytes.length !== (bytes[1] === 0x84 ? 5 : 11)) fail('length is invalid. Expect 11 bytes or a five-byte exception.');
  report.crc[name] = validCRC(bytes) ? 'Valid' : 'Invalid';
  if (report.crc[name] === 'Invalid') throw new Error(name + ' CRC failed. Check the copied bytes and CRC order.');
  if (bytes[0] !== 5) throw new Error(name + ' is outside this unit 5 example.');
  if (id === 'rx' && bytes[1] === 0x84) throw new Error('FC04 exception code ' + bytes[2] + '. No readings returned.');
  if (bytes[1] !== 4) throw new Error(name + ' must use FC04.');
  if (id === 'tx' && (word(bytes, 2) !== 1214 || word(bytes, 4) !== 3)) {
    throw new Error('Request must start at 1214 (0x04BE) and read three words.');
  }
  if (id === 'rx' && bytes[2] !== 6) throw new Error('Reply byte count must be six.');
  return bytes;
}

const word = (bytes, index) => bytes[index] * 256 + bytes[index + 1];
// Compare integer millivolts to keep the tolerance boundary inclusive.
function millivolts(id) {
  const value = el(id).value.trim();
  if (!/^(?:\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})$/.test(value) || Number(value) > 6553.5) return null;
  return Math.round(Number(value) * 1000);
}
const volts = mv => mv === null ? null : mv / 1000;

function evaluate(origin) {
  const refs = ['l1', 'l2', 'l3'].map(millivolts);
  const tolerance = millivolts('tol');
  const report = {
    profile: 'EKM Omnimeter Pulse v.4 with Modbus enabled, RTU unit 5 FC04 1214–1216, RMS V',
    source: document.querySelector('aside a').href,
    scope: 'Supplied values only. No physical phase, wiring or compatibility verification.',
    origin, crc: { Request: 'Unchecked', Reply: 'Unchecked' },
    toleranceV: volts(tolerance),
    lines: lines.map((line, i) => ({ line, register: 1214+i, referenceV: volts(refs[i]), decodedV: null, deltaV: null, withinTolerance: null })),
    referenceOrdersByRegister: null
  };
  const result = (status, reason) => ({ ...report, status, reason });
  let reply;
  try {
    parseFrame('tx', report);
    reply = parseFrame('rx', report);
  } catch (error) {
    return result(!el('tx').value.trim() || !el('rx').value.trim() ? 'Incomplete' : 'Frame rejected', error.message);
  }
  const values = [3, 5, 7].map(index => word(reply, index) * 100);
  report.lines.forEach((row, i) => { row.decodedV = volts(values[i]); });
  if (refs.includes(null) || tolerance === null) {
    return result('Incomplete', 'Enter three references and a tolerance from 0 to 6553.5 V with up to three decimal places.');
  }
  const fits = (i, j) => Math.abs(values[i] - refs[j]) <= tolerance;
  report.lines.forEach((row, i) => {
    row.deltaV = volts(values[i] - refs[i]);
    row.withinTolerance = fits(i, i);
  });
  const candidates = orders.filter(order => order.every((j, i) => fits(i, j)));
  report.referenceOrdersByRegister = candidates.map(order => order.map(j => lines[j]));
  if (!candidates.length) return result('Voltage mismatch', 'No assignment fits all three references. Check the timing, scale and tolerance.');
  if (candidates.length > 1) {
    const direct = candidates.includes(orders[0]) ? 'The listed order fits.' : 'The listed order fails.';
    return result('Order unknown', direct + ' ' + candidates.length + ' assignments fit within tolerance. The readings cannot distinguish them.');
  }
  if (candidates[0] !== orders[0]) {
    return result('Possible line mix-up', 'Only reference order ' + report.referenceOrdersByRegister[0].join(' → ') + ' fits registers 1214–1216. Check the tag labels.');
  }
  return result('Values match', 'All three readings are within tolerance. Only the listed order fits.');
}

const display = value => value === null ? '—' : Number.isInteger(value) ? value.toFixed(1) : String(value);
let current;
function update(origin) {
  current = evaluate(origin);
  el('origin').textContent = origin;
  el('status').textContent = current.status;
  el('status').parentElement.dataset.state = current.status === 'Values match' ? 'pass' : 'warning';
  el('reason').textContent = current.reason;
  el('checks').textContent = 'Request CRC · ' + current.crc.Request + '  /  Reply CRC · ' + current.crc.Reply;
  el('limit').textContent = 'Δ = RTU − reference. Tolerance ' + (current.toleranceV === null ? 'unset.' : '±' + display(current.toleranceV) + ' V, inclusive.');
  el('rows').replaceChildren();
  for (const row of current.lines) {
    const tr = el('rows').insertRow();
    for (const value of [row.line, display(row.decodedV), display(row.referenceV), display(row.deltaV)]) tr.insertCell().textContent = value;
    if (row.withinTolerance === false) {
      tr.lastChild.className = 'flag';
      tr.lastChild.textContent += ' ×';
    }
  }
  if (current.lines.some(row => row.withinTolerance === false)) el('limit').textContent += ' × outside tolerance.';
}

function loadExample(key) {
  const refs = key === 'equal' ? ['230.5', '230.5', '230.5'] : ['230.5', '228.4', '233.0'];
  const values = ['05 04 04 BE 00 03 D0 9B', examples[key], ...refs, '0.2'];
  fields.forEach((id, i) => { el(id).value = values[i]; });
  update('Synthetic example');
}
for (const key of Object.keys(examples)) el(key).onclick = () => loadExample(key);
for (const id of fields) el(id).oninput = () => update('Edited inputs · unverified');
el('clear').onclick = () => {
  fields.forEach(id => { el(id).value = ''; });
  update('Manual input');
  el('tx').focus();
};
el('save').onclick = () => {
  const a = document.createElement('a');
  a.download = 'phase-check.json';
  a.href = URL.createObjectURL(new Blob([JSON.stringify(current, null, 2)], {type:'application/json'}));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
el('print').onclick = () => window.print();
loadExample('match');
