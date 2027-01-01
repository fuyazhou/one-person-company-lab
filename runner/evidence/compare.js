'use strict';

const header = 'run_id,seq,connection,socket,point,request,reply,outcome,start_ms,elapsed_ms,timeout_ms';
const identifier = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;
const runId = /^[0-9a-f]{32}$/;
const limits = 'Agreement covers supplied frames and client-reported timing only. Bench suppression cannot prove a client timeout. A later reply cannot establish automatic retry, application state or field performance. Verify clock origin, socket mapping and capture provenance independently.';
const validId = n => Number.isSafeInteger(n) && n > 0;
const word = (hex, i) => parseInt(hex.slice(2*i, 2*i+4), 16);

function requireEvidence(test, message) {
  if (!test) throw new Error(message);
}

function observations(csv) {
  const lines = csv.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
  requireEvidence(lines.shift() === header, 'Use the CSV template header in the original order.');
  requireEvidence(lines.length <= 2, 'Select only the two consecutive exchanges for this rule.');
  return lines.map((line, i) => {
    const fields = line.split(',');
    const prefix = `CSV line ${i+2} · `;
    requireEvidence(fields.length === 11, prefix + 'Expected 11 unquoted fields. Keep empty cells between commas.');
    const row = Object.fromEntries(header.split(',').map((key, j) => [key, fields[j]]));
    for (const [key, pattern] of Object.entries({
      run_id: runId, seq: /^[1-9]\d{0,14}$/, connection: /^[1-9]\d{0,14}$/,
      socket: identifier, point: identifier, request: /^[\da-f]{24}$/i,
      reply: /^(?:[\da-f]{2}){9,259}$/i, outcome: /^(ok|timeout|exception:[1-9]\d{0,2})$/
    })) {
      requireEvidence(!row[key] || pattern.test(row[key]), prefix + `Invalid ${key}. Check the CSV column guide.`);
    }
    requireEvidence(!(Number(row.outcome.split(':')[1]) > 255), prefix + 'Exception code exceeds 255.');
    for (const key of ['start_ms','elapsed_ms','timeout_ms']) {
      if (!row[key]) continue;
      const n = Number(row[key]);
      requireEvidence(/^\d{1,8}(\.\d{1,3})?$/.test(row[key]) && n <= 86400000 && (key !== 'timeout_ms' || n > 0),
        prefix + `Check ${key} in milliseconds.`);
      row[key] = n;
    }
    row.request = row.request.toLowerCase();
    row.reply = row.reply.toLowerCase();
    return row;
  });
}

// Parse the narrow wire format before trusting the report's decoded fields.
function decode(event, unit, target) {
  const q = event?.request, r = event?.reply;
  if (typeof q !== 'string' || typeof r !== 'string' || !/^[a-f0-9]{24}$/.test(q) ||
      q.slice(4,12) !== '00000006' || parseInt(q.slice(12,14),16) !== unit ||
      !/^(?:[a-f0-9]{2}){0,259}$/.test(r)) return false;
  const fc = parseInt(q.slice(14,16),16);
  const address = word(q,8), count = fc === 3 ? word(q,10) : 1;
  if (![3,6].includes(fc) || event.fc !== fc || event.address !== address || event.count !== count ||
      count < 1 || count > 125 || address + count > 65536 || target < address || target >= address + count ||
      event.kind !== (fc === 3 ? 'read' : 'write') || event.area !== 'holding') return false;
  if (fc === 6) return event.status === 'ok' && r === q;
  if (event.status === 'timeout') return r === '';
  if (r.slice(0,8) !== q.slice(0,8) || r.slice(12,14) !== q.slice(12,14) || word(r,4) !== r.length/2-6) return false;
  const n = parseInt(r.slice(16,18),16);
  if (r.slice(14,16) === '83') return r.length === 18 && n === 4 && event.status === 'exception:4';
  return event.status === 'ok' && r.slice(14,16) === '03' && n === 2*count && r.length === 18+2*n;
}

// JSON.parse checks syntax but silently accepts repeated keys. Walk the
// validated tokens and compare decoded keys, including Unicode escapes.
function parseReport(text) {
  const data = JSON.parse(text);
  const stack = [];
  for (let i=0; i<text.length; i++) {
    if (text[i] === '{') {
      requireEvidence(stack.length < 64, 'Report nesting exceeds 64 objects.');
      stack.push(new Set());
    } else if (text[i] === '}') stack.pop();
    else if (text[i] === '"') {
      const start = i;
      while (text[++i] !== '"') if (text[i] === '\\') i++;
      let next = i+1;
      while (/\s/.test(text[next])) next++;
      if (text[next] !== ':') continue;
      const key = JSON.parse(text.slice(start,i+1));
      requireEvidence(!stack.at(-1).has(key), 'Duplicate JSON field. Export a fresh report.');
      stack.at(-1).add(key);
    }
  }
  return data;
}

function clientReferences(rule, events) {
  return Array.isArray(rule.clients) && rule.clients.length === events.length &&
    events.every((e,i) => typeof e.client === 'string' && e.client.trim() && rule.clients[i] === e.client);
}

// Match schema.py's decimal scaling before testing an exact engineering limit.
function engineeringValue(point, raw) {
  if (point.order === 'BA') raw = ((raw & 255) << 8) | (raw >> 8);
  if (point.type === 'int16' && raw >= 32768) raw -= 65536;
  const [mantissa, exponent='0'] = String(point.scale).split('e');
  const [whole, fraction=''] = mantissa.split('.');
  const product = BigInt(whole+fraction) * BigInt(raw);
  return Number(String(product)+'e'+(Number(exponent)-fraction.length));
}

function validMap(points) {
  if (!points.length || points.length > 512) return false;
  const occupied = new Set(), names = new Set();
  for (const point of points) {
    if (typeof point?.name !== 'string' || !point.name.trim() || names.has(point.name.toLowerCase()) ||
        !['holding','input','coil','discrete'].includes(point.area) || !Number.isInteger(point.address) ||
        point.address < 0 || typeof point.writable !== 'boolean' ||
        !Number.isFinite(point.scale) || point.scale < 1e-12 || point.scale > 1e12) return false;
    names.add(point.name.toLowerCase());
    const bits = ['coil','discrete'].includes(point.area);
    const wide = ['int32','uint32','float32'].includes(point.type);
    if (bits ? point.type !== 'bool' : !wide && !['int16','uint16'].includes(point.type)) return false;
    if (!(wide ? ['ABCD','BADC','CDAB','DCBA'] : ['AB','BA']).includes(point.order)) return false;
    for (let i=point.address; i<point.address+(wide?2:1); i++) {
      const slot = point.area+'-'+i;
      if (i >= 65536 || occupied.has(slot)) return false;
      occupied.add(slot);
    }
  }
  return true;
}

// Match the simulator's ordered list of fully contained points. Even a
// partially read 32-bit neighbour must account for every requested word.
function mappedBlock(event, points) {
  if (event.area !== 'holding') return false;
  const end = event.address + event.count;
  let covered = 0;
  const names = [];
  for (const p of points.filter(p => p.area === 'holding').sort((a,b) => a.address-b.address)) {
    const stop = p.address + (p.type.endsWith('32') ? 2 : 1);
    covered += Math.max(0, Math.min(stop,end) - Math.max(event.address,p.address));
    if (p.address >= event.address && stop <= end) names.push(p.name);
  }
  return covered === event.count && names.length === event.points.length &&
    names.every((name,i) => event.points[i] === name);
}

// Reconcile each configured check with the step snapshot. TCP checks must
// also resolve to the correct successful event and its decoded wire value.
function checksAgree(report, steps) {
  const points = new Map(report.project.points.map(p => [p.name,p]));
  return steps.every((step,index) => {
    const result = report.results[index];
    if (!Array.isArray(step?.checks) || step.checks.length !== result.checks.length) return false;
    return step.checks.every((check,i) => {
      const observed = result.checks[i];
      const point = points.get(check?.name);
      if (!point || observed.kind !== check.kind || observed.name !== check.name ||
          !Number.isFinite(observed.actual) || result.values?.[point.name] !== observed.actual) return false;
      if (check.kind === 'value' || 'min' in check || 'max' in check) {
        if (check.kind === 'read' || !Number.isFinite(check.min) || !Number.isFinite(check.max) ||
            observed.actual < check.min || observed.actual > check.max) return false;
      }
      if (check.kind === 'value') return observed.seq === null;
      const event = report.trace.find(e => e.seq === observed.seq);
      if (!event || event.kind !== check.kind || event.step !== index || event.status !== 'ok' ||
          point.area !== 'holding' || !['int16','uint16'].includes(point.type) ||
          !event.points.includes(point.name) || point.address < event.address ||
          point.address >= event.address + event.count) return false;
      const raw = event.kind === 'write' ? word(event.request,10) : word(event.reply,9+2*(point.address-event.address));
      return engineeringValue(point,raw) === observed.actual;
    });
  });
}

function matchesScenario(report, point, rule) {
  const {scenario,project,trace:[a,b]} = report;
  if (!Array.isArray(project.scenarios) || typeof scenario !== 'string' || !scenario.trim()) return false;
  const candidates = project.scenarios.filter(s => s?.name === scenario);
  const steps = candidates[0]?.steps;
  if (candidates.length !== 1 || !Array.isArray(steps) || steps.length !== report.results.length ||
      !checksAgree(report,steps)) return false;
  const last = steps.at(-1);
  const expected = last?.acceptance;
  if (!['none','delay'].includes(last?.fault) || expected?.kind !== rule.kind || expected.name !== point.name ||
      !Number.isFinite(expected.min) || !Number.isFinite(expected.max)) return false;
  if (rule.kind === 'readback') {
    if (!point.writable || !['different','new'].includes(expected.connection) ||
        ('write_fc' in expected && expected.write_fc !== 6)) return false;
  } else {
    const timeout = a.status === 'timeout';
    if (steps[0]?.fault !== (timeout ? 'timeout' : 'exception') ||
        expected.connection !== (timeout ? 'new' : 'same') || 'write_fc' in expected) return false;
  }
  if (expected.connection === 'new' && (b.connection <= a.connection || b.opened_after < a.seq)) return false;
  if ('words' in expected || 'address' in expected) {
    if (expected.address !== b.address || !Array.isArray(expected.words) || expected.words.length !== b.count ||
        !expected.words.every((n,i) => n === word(b.reply,9+2*i))) return false;
  }
  const actual = engineeringValue(point, word(b.reply,9+2*(point.address-b.address)));
  return actual >= expected.min && actual <= expected.max;
}

function reconcile(report, csv) {
  const rows = observations(csv);
  const {version, id, results, trace, project, status, omitted} = report ?? {};
  requireEvidence(version === '0.2.0' && typeof id === 'string' && runId.test(id) &&
    Array.isArray(trace) && Array.isArray(results) && Array.isArray(project?.points) &&
    ['pass','fail'].includes(status), 'Choose a completed Register Bench 0.2.0 scenario JSON, including its project and trace.');
  const out = {version, id, benchStatus:status, verdict:'Unverified', issues:[], frames:[], limits};
  function incomplete(text) {
    out.issues.push(text);
    return out;
  }
  if (omitted !== 0 || trace.length !== 2)
    return incomplete('Need exactly two trace events and zero omissions. Repeat the run with just the intended client traffic.');
  const rule = results.at(-1)?.acceptance;
  if (status !== 'pass' || !results.every(s => s?.status === 'pass' && s.acceptance?.passed === true &&
      s.acceptance.status === 'pass' && Array.isArray(s.checks) && s.checks.length && s.checks.every(c => c?.passed === true)) ||
      !['readback','recovery'].includes(rule?.kind) || typeof rule.name !== 'string' || !identifier.test(rule.name))
    return incomplete('Check failed or missing simulator checks and the final ordered acceptance rule. Resolve these before comparing.');
  if (!validMap(project.points) || !Number.isInteger(project.unit) || project.unit < 1 || project.unit > 247)
    return incomplete('Check unit 1–247, unique point names and non-overlapping addresses in each map area.');
  const point = project.points.find(p => p.name === rule.name);
  if (point?.area !== 'holding' || !['int16','uint16'].includes(point.type))
    return incomplete('Use a named 16-bit holding point in the report project.');
  const target = point.address;
  const [a,b] = trace;
  const readback = rule.kind === 'readback';
  if (!Array.isArray(rule.seq) || !Array.isArray(rule.connections) || rule.seq.length !== 2 || rule.connections.length !== 2 ||
      !trace.every((e,i) => validId(e?.seq) && !e.late && validId(e.connection) && Number.isSafeInteger(e.opened_after) &&
        e.opened_after >= 0 && e.opened_after < e.seq && e.seq === rule.seq[i] && e.connection === rule.connections[i] &&
        e.step === (readback ? 0 : i) && Array.isArray(e.points) && e.points.includes(rule.name) && decode(e,project.unit,target)) ||
      b.seq !== a.seq + 1 || b.fc !== 3 || b.status !== 'ok' || results.length !== (readback ? 1 : 2))
    return incomplete('Check for late or nonconsecutive events, wrong frame bytes, exception codes other than 04, or inconsistent rule references.');
  if (!trace.every(e => mappedBlock(e, project.points)))
    return incomplete('Map every requested holding register and check the ordered point list against the trace.');
  const fault = results[0].acceptance;
  if (!readback && (fault.kind !== 'fault' || fault.name !== rule.name ||
      !Array.isArray(fault.seq) || fault.seq.length !== 1 || fault.seq[0] !== a.seq ||
      !Array.isArray(fault.connections) || fault.connections.length !== 1 || fault.connections[0] !== a.connection))
    return incomplete('The first fault rule does not identify the same point, sequence and connection as the trace.');
  const same = a.connection === b.connection;
  const timeout = a.status === 'timeout';
  if (!clientReferences(rule,trace) || (!readback && !clientReferences(fault,[a])) ||
      same !== (a.client === b.client) ||
      (a.connection < b.connection && a.opened_after > b.opened_after) ||
      (a.connection > b.connection && a.opened_after < b.opened_after))
    return incomplete('Check client identifiers and socket opening order against the trace and acceptance rules.');
  if (!matchesScenario(report,point,rule))
    return incomplete('Check step values, check sequences, connection policy, raw words and engineering limits against the trace.');
  if (readback ? (a.fc !== 6 || same || word(a.request,10) !== word(b.reply,9+2*(target-b.address))) :
      (a.fc !== 3 || a.status === 'ok' || a.request.slice(12) !== b.request.slice(12) ||
       (timeout ? same || b.opened_after < a.seq : !same || a.opened_after !== b.opened_after)))
    return incomplete('Unsupported write/readback or recovery sequence. Check the connection policy and read block.');
  Object.assign(out, {kind:rule.kind, point:rule.name, address:target, unit:project.unit});
  const differences = [];
  for (const [i,e] of trace.entries()) {
    const {seq,connection,request,reply,status,opened_after} = e;
    const client = rows[i];
    out.frames.push({bench:{seq,connection,request,reply,outcome:status,opened_after}, client:client ?? null});
    const prefix = `Sequence ${seq} · `;
    if (!client) {
      out.issues.push(prefix + 'Missing client observation. Capture this exchange independently.');
      continue;
    }
    const expected = {run_id:id, seq:String(seq), connection:String(connection), point:rule.name, request, reply, outcome:status};
    for (const [key,value] of Object.entries(expected)) {
      if (client[key] === value) continue;
      if (!client[key] && !(key === 'reply' && client.outcome === 'timeout'))
        out.issues.push(prefix + `Missing ${key}.`);
      else differences.push(prefix + `${key} differs. Check the run, row order and original capture.`);
    }
    for (const key of ['socket','start_ms','elapsed_ms']) {
      if (client[key] === '') out.issues.push(prefix + `Missing ${key}.`);
    }
    if (client.outcome === 'timeout') {
      if (!client.timeout_ms) out.issues.push(prefix + 'Supply the client timeout setting.');
      else if (client.elapsed_ms !== '' && client.elapsed_ms < client.timeout_ms)
        differences.push(prefix + 'Reported wait ended before the deadline. Check for an early disconnect.');
    } else if (client.outcome && client.timeout_ms && client.elapsed_ms !== '' && client.elapsed_ms > client.timeout_ms) {
      differences.push(prefix + 'Reply arrived after the supplied deadline. Check late responses.');
    }
  }
  const [first,last] = rows;
  if (first?.socket && last?.socket && (first.socket === last.socket) !== same)
    differences.push('Socket reuse disagrees with the bench. Verify connection aliases against the client log.');
  if (last && [first.start_ms,first.elapsed_ms,last.start_ms].every(Number.isFinite) &&
      Math.round(last.start_ms*1000) < Math.round(first.start_ms*1000) + Math.round(first.elapsed_ms*1000))
    differences.push('The following read began before the first outcome. Check the client clock and request order.');
  out.verdict = differences.length ? 'Mismatch' : out.issues.length ? 'Unverified' : 'Matched';
  out.issues.unshift(...differences);
  return out;
}
