'use strict';

(() => {
  let current, indexes, pageNumber, initialized = false, demoRoute = false;

  const clearCopy = attachReviewCopy(() => current);

  function node(tag, text, style) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (style) element.className = style;
    return element;
  }

  function invalidate(message, resetEvidence = true, error = false) {
    if (resetEvidence) byId('aligned').checked = byId('sameBatch').checked = false;
    current = indexes = null;
    clearCopy();
    byId('showPairResult').hidden = byId('pairResult').hidden = true;
    byId('pairRows').replaceChildren();
    byId('pairFind').value = '';
    put('pairWarning','');
    put('pairStatus', message);
    byId('pairStatus').classList.toggle('bad', error);
  }

  const roster = byId('roster');
  let demoRoster = false;

  function setRoster(text, synthetic = false) {
    roster.value = text;
    demoRoster = synthetic;
    byId('rosterPanel').open = !!text;
    put('rosterState',text ? '· List supplied' : '');
  }

  roster.oninput = () => {
    demoRoster = false;
    put('rosterState',roster.value.trim() ? '· List supplied' : '');
    invalidate('Expected list changed. Confirm both statements again.');
  };

  function configure(id) {
    const csv = byId(id + 'CSV'), file = byId(id + 'File'), fields = byId(id + 'Fields');
    const box = byId(id + 'Box'), map = byId(id + 'Map');
    let version = 0, pending = false, synthetic = false, replacing = false;

    function change(name, edited = false) {
      if (demoRoster) setRoster('');
      if (demoRoute) {
        demoRoute = false;
        byId('required').value = '';
      }
      version++;
      pending = false;
      invalidate('Input changed. Verify the route, any expected list and confirm both statements before comparing.');
      put(id + 'Name',name);
      byId(id + 'Save').disabled = !csv.value;
      const prior = getMapping();
      fields.replaceChildren();
      map.open = false;
      try {
        if (!csv.value.trim()) throw Error('Open or paste a CSV first.');
        if (csv.value.length > yieldLog.maxBytes) throw Error('Use a CSV up to 4 MiB.');
        const names = yieldLog.headerNames(csv.value);
        for (const key of yieldLog.columns) {
          const label = node('label', key);
          const select = node('select');
          select.id = id + '-' + key;
          select.append(new Option('Choose column', ''));
          for (const name of names) select.append(new Option(name,name));
          const standard = names.find(name => name.toLowerCase() === key);
          select.value = edited && names.includes(prior[key]) ? prior[key] : standard || '';
          if (!select.value || select.value !== standard || names.length > yieldLog.columns.length) map.open = true;
          select.onchange = () => invalidate('Mapping changed. Verify both statements again.');
          label.append(select);
          fields.append(label);
        }
      } catch (error) {
        fields.append(node('p',error.message));
      }
    }

    function getMapping() {
      return Object.fromEntries(yieldLog.columns.map(key => [key,byId(id + '-' + key)?.value]));
    }

    function set(text,name,example = false) {
      synthetic = example;
      csv.value = text;
      change(name);
    }

    async function open(files) {
      set('','Reading CSV…');
      pending = true;
      const ticket = version;
      try {
        if (files.length !== 1) throw Error('Choose one CSV at a time.');
        const input = files[0];
        if (input.size > yieldLog.maxBytes) throw Error('Use a CSV up to 4 MiB.');
        const data = await input.arrayBuffer();
        if (ticket === version) set(new TextDecoder('utf-8',{fatal:true}).decode(data), input.name);
      } catch (error) {
        if (ticket !== version) return;
        set('','No file');
        invalidate(error instanceof TypeError ? 'Use a UTF-8 CSV.' : error.message,true,true);
      }
    }

    // A select-all paste starts a new log. Do not inherit the last file's column choices.
    csv.onbeforeinput = () => {
      replacing = csv.selectionStart === 0 && csv.selectionEnd === csv.value.length;
    };
    csv.oninput = () => {
      if (replacing || !csv.value.trim()) synthetic = false;
      change(synthetic ? 'Edited synthetic example' : 'Edited CSV', !replacing);
      replacing = false;
    };
    byId(id + 'Open').onclick = () => file.click();
    file.onchange = () => {
      open(Array.from(file.files));
      file.value = '';
    };
    byId(id + 'Save').onclick = () => download(id + '.csv','text/csv;charset=utf-8',csv.value);
    box.ondragover = event => {
      if (event.dataTransfer.types.includes('Files')) {
        event.preventDefault();
        box.classList.add('dragging');
      }
    };
    box.ondragleave = () => box.classList.remove('dragging');
    box.ondrop = event => {
      box.classList.remove('dragging');
      if (event.dataTransfer.files.length) {
        event.preventDefault();
        open(Array.from(event.dataTransfer.files));
      }
    };
    return {set, read() {
      if (pending) throw Error('Wait for both files to finish loading.');
      return {name:byId(id + 'Name').textContent, text:csv.value, mapping:getMapping(), synthetic:synthetic || reconciliation.isExample(csv.value)};
    }};
  }
  const sides = [configure('before'),configure('after')];

  function trace(device) {
    if (!device) return 'Serial absent';
    return device.checks.flatMap(check => check.runs.map(run =>
      [check.step,run.result,run.station,run.timestamp,'Line ' + run.line].join(' · ')
    )).join('\n');
  }

  function renderPage(number) {
    if (!current) return;
    const query = byId('pairFind').value.trim().toLowerCase();
    const filter = byId('pairFilter').value;
    const subset = filter === 'missingBoth' || filter === 'unexpected' ? new Set(current.roster?.[filter]) : null;
    const records = current.devices.filter(d => d.serial.toLowerCase().includes(query) &&
      (subset ? subset.has(d.serial) : filter === 'issues' ? d.status !== 'SAME' : !filter || d.status === filter));
    pageNumber = number;
    const start = number * perPage;
    const list = byId('pairRows');
    list.replaceChildren();
    for (const d of records.slice(start,start + perPage)) {
      const item = node('article');
      const title = node('div', undefined, 'verdict');
      title.append(node('b',d.serial),node('strong',d.status,d.status === 'SAME' ? '' : 'bad'));
      if (d.first) title.append(node('span','First ' + d.first.join(' → ') + '   ·   Final ' + d.final.join(' → ')));
      item.append(title);
      if (d.status === 'HOLD') item.append(node('p',d.issues.join(' · ') || 'Resolve the batch holds above.'));
      for (const change of d.changes || []) {
        const row = node('div',undefined,'delta');
        row.append(node('b',change.step + ' #' + change.attempt));
        for (const [i,run] of [change.before,change.after].entries()) {
          row.append(node('span',(i ? 'After  ' : 'Before  ') + run.result + ' · line ' + run.line + ' · ' + run.station));
        }
        item.append(row);
      }
      const details = node('details');
      details.append(node('summary','Source lines in UTC'));
      details.ontoggle = () => {
        if (!details.open || details.childElementCount > 1 || !current) return;
        const logs = node('div',undefined,'grid');
        for (const [i,index] of indexes.entries()) {
          const content = node('div');
          content.append(node('b', i ? 'After' : 'Before'),node('pre',trace(index.get(d.serial))));
          logs.append(content);
        }
        details.append(logs);
      };
      item.append(details);
      list.append(item);
    }
    put('pairPage',records.length ? (start+1) + '–' + Math.min(start+perPage,records.length) + ' of ' + records.length : 'No matching serials');
    byId('pairPrev').disabled = !number;
    byId('pairNext').disabled = start + perPage >= records.length;
  }

  function compare(autoRun = false) {
    invalidate('',false);
    try {
      current = reconciliation.compare(...sides.map(side => side.read()),{
        routeText:byId('required').value, rosterText:roster.value, sameBatch:byId('sameBatch').checked, aligned:byId('aligned').checked
      });
      const {counts,blockers,pairedRates,before,after} = current;
      indexes = [before,after].map(log => new Map(log.devices.map(d => [d.serial,d])));
      put('pairTitle',counts.held ? 'Review on hold' : counts.changed ? 'Result changes found' : 'Recorded results agree');
      const origin = reconciliation.sourceLabel(current);
      put('pairCoverage',reconciliation.coverage(current));
      for (const key of ['missingBoth','unexpected']) byId('pairFilter').querySelector('[value="' + key + '"]').hidden = !current.roster;
      put('pairBasis',origin + ' · ' + counts.compared + ' of ' + counts.serials + ' serials compared · ' + counts.changedAttempts +
        ' changed attempts · Paired rates exclude holds');
      for (const key of ['first','final']) {
        const id = key === 'first' ? 'pairFirst' : 'pairFinal';
        put(id,pairedRates.before[key] + ' → ' + pairedRates.after[key]);
        put(id + 'N',reconciliation.passCounts(current,key));
      }
      put('pairChanged',counts.changed);
      put('pairHeld',counts.held);
      byId('pairWarning').hidden = !counts.held;
      put('pairWarning',blockers.join('\n') || 'Resolve the holds below before drawing a batch conclusion.');
      byId('pairFilter').value = counts.held || counts.changed ? 'issues' : '';
      renderPage(0);
      put('showPairResult', 'View results · ' + counts.changed + ' changed · ' + counts.held + ' on hold ↓');
      byId('showPairResult').hidden = byId('pairResult').hidden = false;
      put('pairStatus',origin + ' · ' + before.counts.records + ' rows before · ' + after.counts.records + ' rows after');
      if (!autoRun) byId('pairTitle').focus();
    } catch (error) {
      invalidate(error.message,false,true);
    }
  }

  function example() {
    const key = byId('examplePair').value;
    const {files,routeText,rosterText} = reconciliation.demo(key);
    sides.forEach((side,i) => side.set(files[i], 'Demo · ' + key + (i ? '-after.csv' : '-before.csv'),true));
    setRoster(rosterText || '', !!rosterText);
    byId('required').value = routeText;
    demoRoute = true;
    byId('sameBatch').checked = byId('aligned').checked = true;
    compare(true);
  }

  byId('required').oninput = () => {
    demoRoute = false;
    invalidate('Route changed. Confirm both statements again.');
  };
  byId('showPairResult').onclick = () => byId('pairTitle').focus();
  byId('sameBatch').onchange = byId('aligned').onchange = () => invalidate('Evidence changed. Compare again.',false);
  byId('loadPair').onclick = example;
  byId('clearPair').onclick = () => {
    setRoster('');
    sides.forEach(side => side.set('','No file'));
    byId('required').value = '';
    invalidate('Open two CSV files and enter the required steps from your test plan.');
  };
  byId('comparePair').onclick = () => compare();
  byId('pairPrev').onclick = () => renderPage(pageNumber-1);
  byId('pairNext').onclick = () => renderPage(pageNumber+1);
  byId('pairFind').oninput = byId('pairFilter').onchange = () => renderPage(0);
  byId('saveReview').onclick = () => {
    if (current) download('yield-review.txt','text/plain;charset=utf-8',reconciliation.summary(current));
  };
  byId('saveAudit').onclick = () => {
    if (current) download('yield-audit.json','application/json',JSON.stringify(current,null,2));
  };

  function switchMode() {
    const pair = location.hash === '#compare';
    byId('singlePanel').hidden = pair;
    byId('pairPanel').hidden = !pair;
    byId(pair ? 'pairLink' : 'singleLink').setAttribute('aria-current','page');
    byId(pair ? 'singleLink' : 'pairLink').removeAttribute('aria-current');
    if (pair && !initialized) {
      initialized = true;
      example();
    }
  }
  window.addEventListener('hashchange',switchMode);
  switchMode();
})();
