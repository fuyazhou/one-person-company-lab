'use strict';

const reconciliation = (() => {
  // The fixture IDs are local only. No log content is read from a URL.
  const plans = {
    roster: [['PCB-101','Power','P','P'], ['PCB-103','Power','F','F']],
    swapped: [['A','Power','P','F'], ['B','Power','F','P']],
    history: [['A','Power','PPFP','PFPP']],
    omitted: [['A','Power','P','P'], ['A','Radio','F','']],
    migration: [
      ['PCB-101','Power','P','P'], ['PCB-101','Radio','P','F'],
      ['PCB-102','Power','F','P'], ['PCB-102','Radio','P','P'],
      ['PCB-103','Power','PPFP','PFPP'], ['PCB-103','Radio','P','P'],
      ['PCB-104','Power','P','P'], ['PCB-104','Radio','F',''],
      ['PCB-105','Power','P','P'], ['PCB-105','Radio','FP','P'],
      ['PCB-106','Power','P','P'], ['PCB-106','Radio','P','P']
    ]
  };

  function demo(id) {
    const plan = plans[id];
    const files = [0,1].map(i => {
      const rows = [yieldLog.columns.join(',')];
      for (const row of plan) {
        for (const result of row[i+2]) {
          const time = new Date(Date.UTC(2026,0,1,0,0,rows.length-1)).toISOString().replace('.000','');
          const station = id === 'migration' && i ? 'Station-B' : 'Station-A';
          rows.push([station,row[0],row[1],time,result === 'P' ? 'PASS' : 'FAIL'].join(','));
        }
      }
      return rows.join('\n') + '\n';
    });
    return {files, ...(id === 'roster' ? {rosterText:'PCB-101\nPCB-102'} : {}), routeText:[...new Set(plan.map(row => row[1]))].join('\n')};
  }

  const normalized = text => text.replace(/\r\n?/g, '\n').trim();
  const fixtures = new Set(Object.keys(plans).flatMap(id => demo(id).files.map(normalized)));
  const isExample = text => text.length < 65536 && fixtures.has(normalized(text));

  function read(side, input, routeText) {
    try {
      const data = yieldLog.analyze(input.text, {routeText, mapping:input.mapping});
      return {name:input.name || side, synthetic:input.synthetic === true, ...data};
    } catch (error) {
      throw Error(side + ' · ' + error.message);
    }
  }

  function parseRoster(text) {
    if (text.length > yieldLog.maxBytes || new TextEncoder().encode(text).length > yieldLog.maxBytes)
      throw Error('Use an expected serial list up to 4 MiB.');
    if (!text.trim()) return null;
    const lines = new Set();
    for (const match of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
      const serial = match[0].trim();
      if (!serial) continue;
      if (!yieldLog.validLabel(serial))
        throw Error('Expected serials need 1–96 characters without controls. Paste one column only.');
      if (lines.has(serial))
        throw Error('Duplicate expected serial. Use each serial once.');
      lines.add(serial);
      if (lines.size > yieldLog.maxRows) throw Error('Use up to 25,000 expected serials.');
    }
    return lines;
  }

  function compare(before, after, {routeText = '', rosterText = '', sameBatch, aligned} = {}) {
    const expected = parseRoster(rosterText);
    const route = yieldLog.routeSteps(routeText);
    const logs = [read('Before',before,routeText), read('After',after,routeText)];
    const indexes = logs.map(log => new Map(log.devices.map(d => [d.serial,d])));
    const serials = [...new Set([...indexes[0].keys(),...indexes[1].keys(),...(expected || [])])].sort();
    const roster = expected && {expected:[...expected],missingBoth:[],unexpected:[]};
    const blockers = [];
    if (logs[0].synthetic !== logs[1].synthetic)
      blockers.push('One log is a synthetic example. Replace both logs or load a complete example.');
    if (!route.length) blockers.push('Required route missing. Enter every step from the test plan.');
    if (sameBatch !== true) blockers.push('Confirm the same reference batch and serial identifiers.');
    if (aligned !== true) blockers.push('Confirm that chronological attempt numbers correspond.');
    if (!serials.some(serial => indexes.every(index => index.has(serial)))) blockers.push('No shared serials.');
    for (const [i,log] of logs.entries()) {
      const side = i ? 'After' : 'Before';
      if (log.route.absent.length) blockers.push(side + ' · Missing across the entire log — ' + log.route.absent.join(', '));
    }

    const counts = {serials:serials.length, held:0, compared:0, changed:0, unchanged:0, changedAttempts:0};
    const passed = logs.map(() => ({first:0,final:0}));
    const devices = serials.map(serial => {
      const pair = indexes.map(index => index.get(serial));
      const issues = [];
      const changes = [];
      if (expected && !expected.has(serial)) {
        roster.unexpected.push(serial);
        issues.push('Outside expected serial list');
      } else if (expected && !pair.some(Boolean)) {
        roster.missingBoth.push(serial);
        issues.push('Expected serial missing from both logs');
      }
      const checks = pair.map((device,i) => {
        const side = i ? 'After' : 'Before';
        if (!device) {
          if (pair.some(Boolean)) issues.push(side + ' · Serial absent');
          return;
        }
        const steps = new Map(device.checks.map(check => [check.step,check.runs]));
        for (const issue of device.issues || []) {
          if (issue === 'Missing required steps') {
            // Limit repeated text for very sparse exports. The complete list follows from route and checks.
            const required = route.length ? route : logs[i].steps.map(s => s.step);
            const missing = required.filter(step => !steps.has(step));
            issues.push(side + (route.length ? ' · Missing ' : ' · Missing inferred step(s) ') + missing.slice(0,3).join(', ') + (missing.length > 3 ? ' and ' + (missing.length-3) + ' more' : ''));
          } else if (issue === 'Unexpected steps outside the route') {
            issues.push(side + ' · Unexpected ' + [...steps.keys()].filter(step => !route.includes(step)).join(', '));
          } else issues.push(side + ' · ' + issue);
        }
        return steps;
      });
      if (checks.every(Boolean)) {
        for (const [step,runs] of checks[0]) {
          const other = checks[1].get(step);
          if (other && runs.length !== other.length)
            issues.push(step + ' · Attempt count ' + runs.length + ' → ' + other.length);
        }
      }
      if (blockers.length || issues.length) {
        counts.held++;
        return {serial,status:'HOLD',issues};
      }

      // Hold the entire serial before assigning any ordinal within it.
      counts.compared++;
      pair.forEach((device,i) => {
        for (const key of ['first','final']) if (device[key] === 'PASS') passed[i][key]++;
      });
      for (const step of route) {
        checks[0].get(step).forEach((old,i) => {
          const next = checks[1].get(step)[i];
          if (old.result !== next.result) changes.push({step,attempt:i+1,before:old,after:next});
        });
      }
      counts.changedAttempts += changes.length;
      if (changes.length) counts.changed++;
      else counts.unchanged++;
      return {serial,status:changes.length ? 'CHANGED' : 'SAME',first:pair.map(d => d.first),final:pair.map(d => d.final),changes};
    });

    const pairedRates = passed.map(({first,final}) => ({
      first:yieldLog.rate(first,counts.compared), final:yieldLog.rate(final,counts.compared)
    }));
    return {
      schema:roster ? 'yield-reconciliation/2' : 'yield-reconciliation/1',
      ...(roster ? {roster} : {}), createdUtc:new Date().toISOString(),
      status:counts.held ? 'HOLD' : counts.changed ? 'CHANGED' : 'SAME',
      method:[
        logs.some(log => log.synthetic)
          ? 'Synthetic example data included. Example confirmations are illustrative only.'
          : 'Compare recorded PASS/FAIL only. Batch identity and attempt correspondence are operator declarations.',
        'Match trimmed, case-sensitive serial and step. Compare attempts in ascending UTC order across stations. Lines count from 1 in each original CSV, including the header.',
        'Missing or unexpected steps, tied times, unequal counts or missing devices hold the serial. Global blockers hold every serial. No forced matches.',
        'Paired rates use only compared devices. First and final require all required steps to pass on their earliest or latest attempt respectively. Individual log rates use separate denominators.',
        ...(roster ? ['Serial total includes the expected list and both logs. Missing or unlisted serials are held. Only paired, eligible expected serials enter paired rates.'] : []),
        'No station equivalence, step order, measurement tolerance, release decision or certification is implied.'
      ],
      evidence:{route,sameBatch:sameBatch === true,aligned:aligned === true},
      blockers,counts,pairedRates:{before:pairedRates[0],after:pairedRates[1]},devices,
      pairedPasses:{before:passed[0],after:passed[1]},
      before:logs[0],after:logs[1]
    };
  }

  function sourceLabel({before,after}) {
    if (before.synthetic && after.synthetic) return 'Synthetic example';
    return before.synthetic || after.synthetic ? 'Mixed inputs including a synthetic example' : 'Current logs';
  }

  function passCounts({pairedPasses,counts},key) {
    if (!counts.compared) return 'No paired devices';
    return ['before','after'].map(side => pairedPasses[side][key] + '/' + counts.compared).join(' → ') + ' passed';
  }

  function coverage({roster}) {
    return roster ? roster.expected.length + ' expected · ' + roster.missingBoth.length +
      ' missing from both logs · ' + roster.unexpected.length + ' outside the list'
      : 'No expected list. Units missing from both logs cannot be detected.';
  }

  function summary(report) {
    const {status,counts,createdUtc,evidence,pairedRates,blockers,devices,before,after} = report;
    const lines = [
      'PRODUCTION TEST  /  REFERENCE BATCH REVIEW', createdUtc + '  ·  ' + report.schema,
      sourceLabel(report), '', 'STATUS  ' + status,
      'Compared ' + counts.compared + ' / ' + counts.serials + ' serials  ·  Held ' + counts.held,
      'Changed ' + counts.changed + ' serials  ·  ' + counts.changedAttempts + ' attempts  ·  Unchanged ' + counts.unchanged,
      'Paired first pass    ' + pairedRates.before.first + ' → ' + pairedRates.after.first + '    ' + passCounts(report,'first'),
      'Paired final pass    ' + pairedRates.before.final + ' → ' + pairedRates.after.final + '    ' + passCounts(report,'final'),
      ...(report.roster ? ['Serial coverage    ' + coverage(report)] : []),
      ...blockers.map(reason => 'HOLD  ' + reason),
      '', 'EVIDENCE',
      'Required steps    ' + (evidence.route.join(' / ') || 'Unspecified'),
      'Same batch confirmed    ' + evidence.sameBatch,
      'Attempt alignment confirmed    ' + evidence.aligned
    ];
    for (const [i,log] of [before,after].entries()) {
      lines.push((i ? 'After' : 'Before') + '    ' + log.name + '  ·  ' + log.counts.records + ' records',
        '  Mapping    ' + JSON.stringify(log.mapping));
    }
    lines.push('', 'EXCEPTIONS');
    if (!counts.changed && !counts.held) lines.push('All recorded results agree.');
    for (const device of devices) {
      if (device.status === 'SAME') continue;
      lines.push(device.serial + '    ' + device.status);
      if (device.issues) lines.push(...(device.issues.length ? device.issues : ['See global holds.']).map(issue => '  ' + issue));
      else {
        lines.push('  First    ' + device.first.join(' → ') + '    Final    ' + device.final.join(' → '));
        for (const change of device.changes) {
          lines.push('  ' + change.step + ' #' + change.attempt + '    ' + [change.before,change.after]
            .map(run => run.result + ' · ' + run.station + ' · line ' + run.line + ' · ' + run.timestamp).join(' → '));
        }
      }
    }
    lines.push('', 'FOLLOW-UP');
    if (counts.held) lines.push('Resolve missing evidence and export complete histories before repeating the comparison.');
    if (counts.changed) lines.push('Review the listed attempts against the source logs and repeat the affected tests.');
    lines.push('Retain the JSON audit with both source files for full traceability.', '', 'METHOD', ...report.method);
    return lines.join('\n') + '\n';
  }

  return {compare,demo,summary,coverage,sourceLabel,passCounts,isExample};
})();
