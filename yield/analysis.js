'use strict';

const yieldLog = (() => {
  const columns = ['station', 'serial', 'step', 'timestamp', 'result'];
  const maxBytes = 4 * 1024 * 1024;
  const maxRows = 25000;
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const sorted = map => [...map.keys()].sort(compare);
  function rate(count, total) {
    if (!total) return '—';
    // Retain enough digits to distinguish a single failure even at the row limit.
    const digits = total > 10000 ? 3 : total > 1000 ? 2 : 1;
    return (100 * count / total).toFixed(digits) + '%';
  }

  function sample() {
    const rows = [columns.join(',')];
    // Three steps per board. Each subsequent character represents one retest.
    const plan = [
      ['P','P','P'], ['P','FP','P'], ['P','P','PF'], ['P','P','P'],
      ['P','FFP','P'], ['P','P','P'], ['P','F','P'], ['P','P','P'],
      ['P','P','P'], ['P','P','P'], ['FP','P','P'], ['P','P','P']
    ];
    plan.forEach((board, index) => {
      board.forEach((runs, step) => {
        [...runs].forEach((result, attempt) => {
          const time = new Date(Date.UTC(2026, 0, 15, 8, index, step * 15 + attempt * 5));
          rows.push([
            ['ICT-1', index % 2 ? 'RF-2' : 'RF-1', 'FT-1'][step],
            'PCB-' + (101 + index), ['Power', 'Radio', 'Function'][step],
            time.toISOString(), result === 'P' ? 'PASS' : 'FAIL'
          ].join(','));
        });
      });
    });
    // Include one exact duplicate, one conflicting tie and one incomplete board.
    for (const id of [113,114,115]) {
      const device = rows.slice(1,4).map(row => row.replace('PCB-101','PCB-' + id));
      if (id === 113) device.push(device[0]);
      if (id === 114) device.push(device[1].replace('PASS','FAIL'));
      if (id === 115) device.pop();
      rows.push(...device);
    }
    return rows.join('\r\n') + '\r\n';
  }

  // One physical line per record. Support escaped quotes and quoted commas.
  function fields(line, number) {
    const invalid = () => { throw Error('Line ' + number + ' has invalid CSV quotes. Keep each record on one line.'); };
    const values = [];
    let pos = 0;
    while (true) {
      if (values.length === 64) throw Error('Use no more than 64 columns.');
      if (line[pos] === '"') {
        let value = '';
        pos++;
        while (true) {
          const end = line.indexOf('"', pos);
          if (end < 0) invalid();
          value += line.slice(pos, end);
          pos = end + 1;
          if (line[pos] !== '"') break;
          value += '"';
          pos++;
        }
        if (pos < line.length && line[pos] !== ',') invalid();
        values.push(value.trim());
      } else {
        let end = line.indexOf(',', pos);
        if (end < 0) end = line.length;
        const value = line.slice(pos, end);
        if (value.includes('"')) invalid();
        values.push(value.trim());
        pos = end;
      }
      if (pos === line.length) return values;
      pos++;
    }
  }

  function instant(value, line) {
    // Split the fractional part before conversion so the host Date parser cannot
    // truncate sub-millisecond attempts or turn them into false ties.
    const parts = /^(\d{4}-\d\d-\d\d)(T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d)(?:\.(\d{1,9}))?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
    const ms = parts ? Date.parse(parts[1] + parts[2] + parts[4]) : NaN;
    if (!Number.isFinite(ms) || new Date(parts[1]).toISOString().slice(0, 10) !== parts[1] ||
        new Date(ms).toISOString().length !== 24) {
      throw Error('Line ' + line + ' needs a valid timestamp with seconds, up to nine fractional digits and a zone, such as 2026-01-15T08:10:00Z.');
    }
    const fraction = (parts[3] || '').replace(/0+$/, '').padEnd(3,'0');
    return new Date(ms).toISOString().slice(0,20) + fraction + 'Z';
  }

  // Compare each attempt to representatives of its entire tied group.
  // Adjacent pairs alone miss duplicates separated by a conflicting result.
  function checkTies(runs, issues) {
    for (let start = 0; start < runs.length;) {
      let end = start + 1;
      while (end < runs.length && runs[end].timestamp === runs[start].timestamp) end++;
      if (end > start + 1) {
        const seen = {PASS:new Map(), FAIL:new Map()};
        for (let i = start; i < end; i++) {
          const {result, station, line} = runs[i];
          const same = seen[result];
          if (same.has(station)) {
            issues.push('Duplicate on lines ' + same.get(station) + ' and ' + line);
          } else {
            if (same.size) issues.push('Time tie on lines ' + same.values().next().value + ' and ' + line);
            else if (i > start) issues.push('Conflict on lines ' + runs[start].line + ' and ' + line);
            same.set(station, line);
          }
        }
      }
      start = end;
    }
  }

  function headerNames(text) {
    let line = 0, names;
    for (const match of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
      line++;
      if (!match[0].trim()) continue;
      names = fields(match[0].replace(/^\uFEFF/, '').replace(/[\r\n]+$/, ''), line);
      break;
    }
    if (!names) throw Error('Enter a CSV header.');
    if (names.some(name => /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u.test(name)))
      throw Error('Remove invisible formatting and control characters from column labels.');
    if (names.some(name => name.length > 128)) throw Error('Use column names up to 128 characters.');
    if (names.some(name => !name) || new Set(names.map(name => name.toLowerCase())).size !== names.length)
      throw Error('Use unique, nonempty column names.');
    return names;
  }

  const validLabel = label => label && label.length <= 96 && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u.test(label);

  function routeSteps(text) {
    const names = text.split(/\r\n?|\n/).map(step => step.trim()).filter(Boolean);
    if (names.length > 100 || names.some(step => !validLabel(step)) || new Set(names).size !== names.length)
      throw Error('Use up to 100 unique required steps, one per line, each 1–96 characters without controls.');
    return names;
  }

  function analyze(text, {routeText = '', mapping} = {}) {
    if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) throw Error('Use a CSV up to 4 MiB.');
    const required = routeSteps(routeText);
    const groups = new Map(), steps = new Map(), stations = new Map();
    const names = headerNames(text);
    let indexes;
    if (mapping) {
      indexes = columns.map(name => names.indexOf(mapping[name]));
      if (indexes.includes(-1) || new Set(indexes).size !== columns.length)
        throw Error('Map each field to a different CSV column.');
    } else {
      const header = names.map(name => name.toLowerCase());
      const missing = columns.filter(name => !header.includes(name));
      if (missing.length) throw Error('Missing columns — ' + missing.join(', ') + '.');
      if (header.length !== columns.length)
        throw Error('Extra columns found. Separate batches and routes first, then export only station, serial, step, timestamp and result.');
      indexes = columns.map(name => header.indexOf(name));
    }
    let headerSeen = false, records = 0, line = 0;
    for (const match of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
      line++;
      const row = match[0].replace(/[\r\n]+$/, '');
      if (!row.trim()) continue;
      if (!headerSeen) {
        headerSeen = true;
        continue;
      }
      const values = fields(row, line);
      if (++records > maxRows) throw Error('Use up to 25,000 data rows.');
      if (values.length !== names.length) throw Error('Line ' + line + ' must have ' + names.length + ' columns.');
      const [station, serial, step, time, status] = indexes.map(i => values[i]);
      for (const field of [station, serial, step]) {
        if (!validLabel(field))
          throw Error('Line ' + line + ' needs station, serial and step labels of 1–96 characters without controls.');
      }
      if (!/^(PASS|FAIL)$/i.test(status)) throw Error('Line ' + line + ' must have PASS or FAIL in result.');
      const result = status.toUpperCase();
      const timestamp = instant(time, line);
      if (!groups.has(serial)) groups.set(serial, new Map());
      const byStep = groups.get(serial);
      if (!byStep.has(step)) byStep.set(step, []);
      byStep.get(step).push({line, station, timestamp, result});
      if (!steps.has(step)) steps.set(step, {step, firstFails: 0, finalFails: 0, retests: 0});
    }
    if (!records) throw Error('Enter a header and at least one test record.');
    if (steps.size > 100) throw Error('More than 100 steps found. Check the step column and use one test route.');
    const route = required.length ? required : sorted(steps);
    const routeSet = new Set(route);
    const absent = route.filter(step => !steps.has(step));
    const unexpected = sorted(steps).filter(step => !routeSet.has(step));
    for (const step of absent) steps.set(step, {step, firstFails:0, finalFails:0, retests:0});
    const counts = {records, devices: groups.size, eligible: 0, held: 0, firstPassed: 0, finalPassed: 0,
      retested: 0, retests: 0, recovered: 0, regressed: 0, passedBoth: 0, failedBoth: 0};
    const devices = [];
    for (const serial of sorted(groups)) {
      const group = groups.get(serial);
      const issues = [];
      if (route.some(step => !group.has(step))) issues.push('Missing required steps');
      if ([...group.keys()].some(step => !routeSet.has(step))) issues.push('Unexpected steps outside the route');
      const checks = [];
      for (const step of sorted(group)) {
        const runs = group.get(step);
        runs.sort((a, b) => compare(a.timestamp.slice(0,-1), b.timestamp.slice(0,-1)) || a.line - b.line);
        checkTies(runs, issues);
        checks.push({step, runs});
      }
      if (issues.length) {
        counts.held++;
        devices.push({serial, outcome:'HOLD', issues, checks});
        continue;
      }
      counts.eligible++;
      let first = 'PASS', final = 'PASS', retests = 0;
      for (const {step, runs} of checks) {
        const summary = steps.get(step);
        if (runs[0].result === 'FAIL') { first = 'FAIL'; summary.firstFails++; }
        if (runs[runs.length - 1].result === 'FAIL') { final = 'FAIL'; summary.finalFails++; }
        retests += runs.length - 1;
        summary.retests += runs.length - 1;
        for (const run of runs) {
          if (!stations.has(run.station)) stations.set(run.station, {station:run.station, attempts:0, fails:0, serials:new Set()});
          const s = stations.get(run.station);
          s.serials.add(serial);
          s.attempts++;
          if (run.result === 'FAIL') s.fails++;
        }
      }
      counts.retests += retests;
      if (retests) counts.retested++;
      if (first === 'PASS') counts.firstPassed++;
      if (final === 'PASS') counts.finalPassed++;
      const outcome = first === final ? (first === 'PASS' ? 'passedBoth' : 'failedBoth') :
        final === 'PASS' ? 'recovered' : 'regressed';
      counts[outcome]++;
      devices.push({serial, first, final, retests, outcome, checks});
    }
    return {
      method: [
        required.length ? 'Fixed route. Missing or unexpected steps hold the device. Step execution order is outside scope.' :
          'One batch and route assumed, with all observed steps required.',
        'First and latest are within this export, grouped by trimmed serial and step across stations.',
        'Any missing step or tied time within a step holds the whole serial. All rates and breakdowns exclude held serials.',
        'First and final passes require PASS on the earliest or latest attempt respectively at every step. Retests count all subsequent attempts per step.',
        'Station failures count failed attempts. Step failures count distinct serials. Times in UTC. Educational use only.'
      ],
      route: {fixed: Boolean(required.length), absent, unexpected},
      mapping: Object.fromEntries(columns.map((key, index) => [key, names[indexes[index]]])),
      counts,
      rates: {first:rate(counts.firstPassed, counts.eligible), final:rate(counts.finalPassed, counts.eligible), retested:rate(counts.retested, counts.eligible)},
      steps: route.map(step => steps.get(step)),
      stations: sorted(stations).map(station => {
        const {attempts, fails, serials} = stations.get(station);
        return {station, attempts, fails, devices:serials.size};
      }),
      devices
    };
  }
  return {analyze, sample, rate, maxBytes, maxRows, validLabel, columns, headerNames, routeSteps};
})();
