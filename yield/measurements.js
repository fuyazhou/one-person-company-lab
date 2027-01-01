'use strict';

const Measurements = (() => {
  const maxBytes = 4 * 1024 * 1024;
  const maxRows = 25000;
  const logHeader = 'serial,step,attempt,value,unit';

  // One physical line per record. A quoted field may contain commas and doubled quotes.
  function fields(line, width, location) {
    const result = [];
    const field = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
    while (result.length < width) {
      const match = field.exec(line);
      if (!match) throw Error(location + ' has invalid CSV quoting. Use one line per record.');
      result.push(match[1] === undefined ? match[2] : match[1].replace(/""/g, '"'));
      if (!match[3]) {
        if (result.length === width) return result;
        break;
      }
    }
    throw Error(location + ' has the wrong number of columns.');
  }

  function read(text, source, header, visit) {
    if (typeof text !== 'string' || text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes)
      throw Error(source + ' must be text up to 4 MiB.');
    const width = header && header.split(',').length;
    let number = 0;
    for (const match of text.replace(/^\uFEFF/, '').matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
      if (!match[0]) break;
      const location = source + ' line ' + (++number);
      if (number > maxRows + (header ? 1 : 0)) throw Error(source + ' exceeds 25,000 data rows.');
      const cells = header ? fields(match[1], width, location) : [match[1]];
      if (header && number === 1) {
        if (cells.join(',') !== header) throw Error(source + ' requires the header ' + header + '.');
      } else {
        visit(cells, String(number), location);
      }
    }
  }

  function identifier(value, location) {
    if (!value || value.length > 96 || value.trim() !== value || /[\p{C}\p{Zl}\p{Zp}\uFFFD]/u.test(value))
      throw Error(location + ' needs identifiers of 1–96 characters without controls or outer spaces.');
    return value;
  }

  const decimal = value => value.length <= 96 && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value);

  function difference(before, after, tolerance) {
    const parts = [before, after, tolerance].map(value => value.split('.'));
    const scale = Math.max(...parts.map(([, fraction = '']) => fraction.length));
    const [a, b, limit] = parts.map(([whole, fraction = '']) => BigInt(whole + fraction.padEnd(scale, '0')));
    const delta = b - a;
    const magnitude = delta < 0n ? -delta : delta;
    let digits = magnitude.toString().padStart(scale + 1, '0');
    if (scale) digits = digits.slice(0, -scale) + ('.' + digits.slice(-scale)).replace(/0+$/, '').replace(/\.$/, '');
    return {delta: (delta < 0n ? '-' : '') + digits, status: magnitude > limit ? 'CHANGED' : 'SAME'};
  }

  function compare(beforeCsv, afterCsv, planCsv, rosterText, confirmed) {
    const roster = new Set();
    const plan = new Map();
    const pairs = new Map();
    const blockers = [];
    read(rosterText, 'Roster', '', ([serial], line, location) => {
      if (roster.has(serial)) throw Error(location + ' repeats an expected serial.');
      roster.add(identifier(serial, location));
    });
    const withCounts = typeof planCsv === 'string' && /^\uFEFF?step,unit,tolerance,attempts(?:[\r\n]|$)/.test(planCsv);
    let expectedPerSerial = 0;
    read(planCsv, 'Plan', 'step,unit,tolerance' + (withCounts ? ',attempts' : ''), ([step, unit, tolerance, attempts], line, location) => {
      identifier(step, location);
      identifier(unit, location);
      if (plan.has(step)) throw Error(location + ' repeats a plan step.');
      if (!decimal(tolerance) || tolerance.startsWith('-'))
        throw Error(location + ' needs a nonnegative decimal tolerance up to 96 characters.');
      if (withCounts && (!/^[1-9]\d{0,4}$/.test(attempts) || Number(attempts)>maxRows))
        throw Error(location+' requires a planned count from 1 to 25,000.');
      expectedPerSerial += withCounts ? Number(attempts) : 1;
      plan.set(step, {unit, tolerance, attempts:withCounts ? Number(attempts) : null});
    });
    if (roster.size * expectedPerSerial > maxRows) throw Error('Limit the roster × plan to 25,000 serial and step pairs including planned repeats.');
    if (!roster.size) blockers.push('Expected serial list missing.');
    if (!plan.size) blockers.push('Measurement plan missing.');
    if (confirmed !== true) blockers.push('Confirm batch identity and shared attempt numbering.');

    function pairFor(serial, step) {
      const key = serial + '\0' + step;
      if (!pairs.has(key)) pairs.set(key, {serial, step, attempts: new Map()});
      return pairs.get(key);
    }
    for (const serial of roster) for (const step of plan.keys()) pairFor(serial, step);

    for (const [side, csv] of [['Before', beforeCsv], ['After', afterCsv]]) {
      read(csv, side, logHeader, ([serial, step, attempt, value, unit], line, location) => {
        identifier(serial, location);
        identifier(step, location);
        if (unit) identifier(unit, location);
        if (!/^[1-9]\d{0,4}$/.test(attempt) || Number(attempt) > maxRows)
          throw Error(location + ' needs an integer attempt from 1 to 25,000 without leading zeros.');
        const {attempts} = pairFor(serial, step);
        if (!attempts.has(attempt)) attempts.set(attempt, {Before: [], After: []});
        attempts.get(attempt)[side].push({line, value, unit});
      });
    }

    const rows = [];
    const counts = {total: 0, held: 0, changed: 0, same: 0};
    for (const {serial, step, attempts} of pairs.values()) {
      const rule = plan.get(step);
      const issues = [...blockers];
      if (!roster.has(serial)) issues.push('Unexpected serial.');
      if (!rule) issues.push('Step outside plan.');
      if (rule?.attempts && roster.has(serial)) {
        for (let i=1;i<=rule.attempts;i++)
          if (!attempts.has(String(i))) attempts.set(String(i),{Before:[],After:[]});
        if (attempts.size > rule.attempts) issues.push('Attempt outside the approved plan.');
      }
      const keys = [...attempts.keys()].sort((a, b) => Number(a) - Number(b));
      // Check continuity without allocating rows up to a potentially sparse maximum.
      if (!keys.length) {
        keys.push('1');
        attempts.set('1', {Before: [], After: []});
      } else if (keys.some((key, i) => Number(key) !== i + 1)) {
        issues.push('Gap in attempts.');
      }
      if (keys.some(key => attempts.get(key).Before.length !== 1 || attempts.get(key).After.length !== 1))
        issues.push('Attempt histories incomplete or ambiguous.');

      for (const attempt of keys) {
        const {Before, After} = attempts.get(attempt);
        const reasons = [...issues];
        for (const [side, records] of [['Before', Before], ['After', After]]) {
          if (!records.length) reasons.push(side + ' missing.');
          if (records.length > 1) reasons.push(side + ' duplicate attempt.');
          if (records.some(record => !decimal(record.value))) reasons.push(side + ' invalid decimal.');
          if (records.some(record => !record.unit || record.unit !== rule?.unit)) reasons.push(side + ' unit missing or outside plan.');
        }
        const before = Before.length === 1 ? Before[0].value : '';
        const after = After.length === 1 ? After[0].value : '';
        const tolerance = rule?.tolerance || '';
        const result = reasons.length ? {status: 'HOLD', delta: ''} : difference(before, after, tolerance);
        rows.push({
          serial, step, attempt, plannedAttempts: rule?.attempts ? String(rule.attempts) : '', unit: rule?.unit || '', before, after, tolerance,
          beforeUnit: Before.length === 1 ? Before[0].unit : '',
          afterUnit: After.length === 1 ? After[0].unit : '',
          beforeLine: Before.map(record => record.line).join(', '),
          afterLine: After.map(record => record.line).join(', '),
          ...result, reason: reasons.join(' ')
        });
        counts.total++;
        counts[result.status === 'HOLD' ? 'held' : result.status.toLowerCase()]++;
      }
    }
    if (counts.held) blockers.push('Resolve held rows before relying on this comparison.');
    const status = blockers.length ? 'HOLD' : counts.changed ? 'CHANGED' : 'SAME';
    for (const key of Object.keys(counts)) counts[key] = String(counts[key]);
    return {status, counts, rows, blockers, confirmed:confirmed === true, plannedCounts:withCounts};
  }

  return {compare};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Measurements;
