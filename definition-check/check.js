'use strict';
const byId = id => document.getElementById(id);
const examples = {
  import: [-4250, 425, -0.1],
  export: [4250, -425, -0.1],
  sign: [4250, -425, 0.1],
  scale: [4250, -425, -1]
};

function requireFields(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== fields.length || fields.some(key => !Object.hasOwn(value, key))) {
    throw Error('Use exactly the example fields. Expected ' + fields.join(', ') + '.');
  }
}

function parseDefinition(text) {
  if (text.length > 4096) throw Error('Use a short excerpt of at most 4096 characters.');
  const data = JSON.parse(text);
  requireFields(data, ['rtype', 'mtype', 'modbus_read', 'power_w']);
  const point = data.power_w;
  requireFields(point, ['address', 'type', 'resolution']);
  // After validating the exact shape, any extra object key means a duplicate.
  const tokens = text.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (tokens.split(':').length !== 8) throw Error('Remove duplicate keys.');
  if (/[eE]|\.\d{7}/.test(tokens)) throw Error('Use plain decimal numbers with at most six fractional digits.');
  if (data.rtype !== 0 || data.mtype !== 1 || ![3, 4].includes(data.modbus_read))
    throw Error('Use rtype 0, mtype 1 and modbus_read 3 or 4 for this Modbus grid exercise.');
  if (!['int16', 'int32'].includes(point.type)) throw Error('Use signed int16 or int32.');
  const lastStart = point.type === 'int16' ? 65535 : 65534;
  if (!Number.isInteger(point.address) || point.address < 0 || point.address > lastStart)
    throw Error('Use an integer address from 0 to ' + lastStart + '.');
  if (typeof point.resolution !== 'number' || !point.resolution || Math.abs(point.resolution) >= 1e9)
    throw Error('Use a nonzero numeric resolution with up to nine integer digits.');
  return point;
}

// Compare millionths of a watt exactly, including the int32 limits.
function millionths(value) {
  const [whole, part = ''] = value.split('.');
  return BigInt(whole + part.padEnd(6, '0'));
}

function watts(value) {
  const digits = String(value < 0n ? -value : value).padStart(7, '0');
  const fraction = digits.slice(-6).replace(/0+$/, '');
  return (value < 0n ? '-' : '') + digits.slice(0, -6) + (fraction ? '.' + fraction : '') + ' W';
}

function report(state, status, equation, reason) {
  byId('status').parentElement.dataset.state = state;
  byId('status').textContent = status;
  byId('equation').textContent = equation;
  byId('reason').textContent = reason;
}

let synthetic = false;
function check(sample) {
  for (const id of Object.keys(examples)) byId(id).setAttribute('aria-pressed', String(sample === id));
  byId('source').textContent = sample ? 'SYNTHETIC EXAMPLE' : synthetic ? 'EDITED SYNTHETIC EXAMPLE' : 'MANUAL INPUT';
  try {
    const {type, resolution} = parseDefinition(byId('definition').value);
    const raw = byId('raw').value.trim();
    const target = byId('target').value.trim();
    const limit = type === 'int16' ? 32768 : 2147483648;
    if (!/^[+-]?\d{1,10}$/.test(raw) || Number(raw) < -limit || Number(raw) >= limit)
      throw Error('Enter a decoded ' + type + ' integer from ' + (-limit) + ' to ' + (limit - 1) + '.');
    if (!/^[+-]?\d{1,19}(?:\.\d{1,6})?$/.test(target))
      throw Error('Enter an independent target in watts with up to six fractional digits.');
    const expected = millionths(target);
    const actual = BigInt(raw) * millionths(String(resolution));
    const equation = raw + ' × ' + resolution + ' = ' + watts(actual);
    if (!expected || !actual)
      return report('issue', 'Inconclusive', equation, 'Use a nonzero reading and target to test direction and scale.');
    const direction = value => value > 0n ? 'import' : 'export';
    const detail = 'Calculated ' + direction(actual) + '. Target ' + direction(expected) + ' at ' + watts(expected) + '. ';
    const sign = direction(actual) !== direction(expected);
    const scale = actual !== (sign ? -expected : expected);
    if (sign || scale) {
      const problem = sign && scale ? 'Sign and scale' : sign ? 'Sign' : 'Scale';
      return report('issue', problem + ' mismatch', equation, detail + 'Check the decoded integer and resolution against the meter specification.');
    }
    report('match', 'Power value matches', equation, detail + 'Register selection is unverified. Check the opposite direction with a second reading.');
  } catch (error) {
    report('issue', 'Not checked', '', error instanceof SyntaxError ? 'Enter strict JSON without comments or trailing commas.' : error.message);
  }
}

for (const [id, [raw, target, resolution]] of Object.entries(examples)) {
  byId(id).onclick = () => {
    byId('definition').value = JSON.stringify({
      rtype: 0, mtype: 1, modbus_read: 4,
      power_w: {address: 120, type: 'int16', resolution}
    }, null, 2);
    byId('raw').value = raw;
    byId('target').value = target;
    synthetic = true;
    check(id);
  };
}
const inputs = document.querySelectorAll('textarea, input');
for (const input of inputs) input.oninput = () => check();
byId('clear').onclick = () => {
  synthetic = false;
  for (const input of inputs) input.value = '';
  check();
  byId('definition').focus();
};
byId('import').click();
