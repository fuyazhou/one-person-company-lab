'use strict';

const reviewCopy = (() => {
  const sides = ['before','after'];
  const fields = ['schema','id','route','roster','sameBatch','aligned','synthetic',...sides];

  function requireCopy(valid) {
    if (!valid) throw Error('Invalid station review copy.');
  }

  function array(value, min, max = min) {
    requireCopy(Array.isArray(value) && value.length >= min && value.length <= max &&
      Object.keys(value).length === value.length);
  }

  function replay(copy) {
    requireCopy(copy && typeof copy === 'object' && !Array.isArray(copy) &&
      Object.keys(copy).length === fields.length && fields.every(field => Object.hasOwn(copy,field)) &&
      copy.schema === 'station-review-copy/1' && typeof copy.id === 'string' && /^[a-f0-9]{16}$/.test(copy.id) &&
      typeof copy.sameBatch === 'boolean' && typeof copy.aligned === 'boolean');
    array(copy.synthetic,2);
    requireCopy(typeof copy.synthetic[0] === 'boolean' && typeof copy.synthetic[1] === 'boolean');

    const used = {U:new Set(), T:new Set(), S:new Set()};
    function alias(value, prefix) {
      requireCopy(typeof value === 'string' && /^[UTS]\d{5}$/.test(value) && value[0] === prefix);
      used[prefix].add(Number(value.slice(1)));
    }
    array(copy.route,0,100);
    for (const step of copy.route) alias(step,'T');
    requireCopy(used.T.size === copy.route.length);
    if (copy.roster !== null) {
      array(copy.roster,1,yieldLog.maxRows);
      for (const unit of copy.roster) alias(unit,'U');
      requireCopy(used.U.size === copy.roster.length);
    }

    // Only validated tokens enter the CSV. The clock restarts for each unit and step.
    const logs = sides.map((side,i) => {
      array(copy[side],1,yieldLog.maxRows);
      const lines = [yieldLog.columns.join(',')];
      let previous = '', lastRank = 0;
      for (const row of copy[side]) {
        array(row,5);
        const [unit,step,station,rank,result] = row;
        alias(unit,'U');
        alias(step,'T');
        alias(station,'S');
        const group = unit + step;
        requireCopy(group >= previous && Number.isInteger(rank) &&
          (group === previous ? rank === lastRank || rank === lastRank + 1 : rank === 1) &&
          (result === 'PASS' || result === 'FAIL'));
        previous = group;
        lastRank = rank;
        lines.push([station,unit,step,new Date(rank * 1000).toISOString(),result].join(','));
      }
      return {text:lines.join('\n'),synthetic:copy.synthetic[i]};
    });
    for (const numbers of Object.values(used)) {
      for (const n of numbers) requireCopy(n >= 1 && n <= numbers.size);
    }
    return reconciliation.compare(...logs, {
      routeText:copy.route.join('\n'), rosterText:(copy.roster || []).join('\n'),
      sameBatch:copy.sameBatch, aligned:copy.aligned
    });
  }

  function shuffledMap(names, prefix) {
    const labels = [...names];
    const random = new Uint32Array(1024);
    let cursor = random.length;
    // Fisher-Yates with rejection to avoid modulo bias.
    for (let size = labels.length; size > 1; size--) {
      let value;
      do {
        if (cursor === random.length) {
          crypto.getRandomValues(random);
          cursor = 0;
        }
        value = random[cursor++];
      } while (value >= 2 ** 32 - (2 ** 32 % size));
      const j = value % size;
      [labels[size-1],labels[j]] = [labels[j],labels[size-1]];
    }
    return new Map(labels.map((name,i) => [name,prefix + String(i+1).padStart(5,'0')]));
  }

  function verify(source, replayed, units, steps, stations) {
    function check(valid) {
      if (!valid) throw Error('Review copy did not reproduce the comparison.');
    }
    const equal = (a,b) => check(JSON.stringify(a) === JSON.stringify(b));
    equal(source.counts,replayed.counts);
    equal(source.pairedPasses,replayed.pairedPasses);
    equal(source.status,replayed.status);
    const indexed = log => new Map(log.devices.map(d => [d.serial,d]));
    const pairs = indexed(replayed);
    check(pairs.size === source.devices.length);
    for (const original of source.devices) {
      const pair = pairs.get(units.get(original.serial));
      check(pair && original.status === pair.status);
      equal(original.first,pair.first);
      equal(original.final,pair.final);
      const changes = (device,stepName) => device.changes?.map(c =>
        [stepName(c.step),c.attempt,c.before.result,c.after.result]);
      equal(changes(original,name => steps.get(name)),changes(pair,name => name));
    }

    // Held histories have no paired changes. Check every attempt, including
    // the boundary between adjacent tied groups, independently of pair status.
    for (const side of sides) {
      const devices = indexed(replayed[side]);
      equal(source[side].counts,replayed[side].counts);
      for (const device of source[side].devices) {
        const next = devices.get(units.get(device.serial));
        check(next && next.first === device.first && next.final === device.final && next.outcome === device.outcome);
        const checks = new Map(next.checks.map(c => [c.step,c.runs]));
        for (const {step,runs} of device.checks) {
          const other = checks.get(steps.get(step));
          check(other && other.length === runs.length);
          runs.forEach((run,i) => {
            check(run.result === other[i].result && stations.get(run.station) === other[i].station);
            if (i) check((run.timestamp === runs[i-1].timestamp) === (other[i].timestamp === other[i-1].timestamp));
          });
        }
      }
    }
  }

  function create(report) {
    const {route,sameBatch,aligned} = report.evidence;
    const stepNames = new Set(route), stationNames = new Set();
    for (const side of sides) {
      for (const device of report[side].devices) {
        for (const {step,runs} of device.checks) {
          stepNames.add(step);
          for (const run of runs) stationNames.add(run.station);
        }
      }
    }
    const units = shuffledMap(report.devices.map(d => d.serial),'U');
    const steps = shuffledMap(stepNames,'T');
    const stations = shuffledMap(stationNames,'S');
    const aliases = new Set([...units.values(),...steps.values(),...stations.values()]);
    for (const map of [units,steps,stations]) {
      for (const label of map.keys()) {
        if (aliases.has(label.normalize('NFKC').toUpperCase())) throw Error('Alias overlaps a source label.');
      }
    }
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)),n => n.toString(16).padStart(2,'0')).join('');
    const copy = {
      schema:'station-review-copy/1',id,route:route.map(name => steps.get(name)),
      roster:report.roster ? report.roster.expected.map(name => units.get(name)).sort() : null,
      sameBatch,aligned,synthetic:sides.map(side => report[side].synthetic)
    };
    const reverse = map => Object.fromEntries(Array.from(map,([name,alias]) => [alias,name]));
    const key = {schema:'station-local-key/1',id,units:reverse(units),steps:reverse(steps),stations:reverse(stations)};
    for (const side of sides) {
      const groups = [];
      for (const {serial,checks} of report[side].devices) {
        for (const {step,runs} of checks) groups.push({unit:units.get(serial),step:steps.get(step),runs});
      }
      groups.sort((a,b) => a.unit.localeCompare(b.unit) || a.step.localeCompare(b.step));
      const rows = copy[side] = [], lines = key[side+'Lines'] = [];
      for (const {unit,step,runs} of groups) {
        let rank = 0;
        runs.forEach((run,i) => {
          if (!i || run.timestamp !== runs[i-1].timestamp) rank++;
          rows.push([unit,step,stations.get(run.station),rank,run.result]);
          lines.push(run.line);
        });
      }
    }
    verify(report,replay(copy),units,steps,stations);
    return {copy,key};
  }

  return {create,replay};
})();
