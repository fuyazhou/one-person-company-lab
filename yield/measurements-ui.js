'use strict';

(() => {
  const get = id => document.getElementById(id);
  const header = 'serial,step,attempt,value,unit\n';
  const example = {
    before: header + `S-101,VOUT,1,3.30,V
S-101,IDLE,1,12.0,mA
S-102,VOUT,1,3.32,V
S-102,IDLE,1,11.8,mA
S-103,VOUT,1,3.29,V
S-103,IDLE,1,12.1,mA`,
    after: header + `S-101,VOUT,1,3.35,V
S-101,IDLE,1,12.0,mA
S-102,VOUT,1,3.24,V
S-102,IDLE,1,11.9,mA
S-103,VOUT,1,3.30,V`,
    plan: 'step,unit,tolerance,attempts\nVOUT,V,0.05,1\nIDLE,mA,0.5,1',
    roster: 'S-101\nS-102\nS-103'
  };
  const fields = Object.keys(example);
  const columns = ['status','serial','step','attempt','unit','before','after','delta','tolerance','beforeLine','afterLine','reason'];
  const limit = 50;
  const pending = new Map();
  let demo, result, filtered, start;

  function message(text, error = false) {
    get('status').textContent = text;
    get('status').classList.toggle('bad', error);
  }

  function invalidate(clearConfirmation = true) {
    result = filtered = null;
    get('oneUnit').value = '';
    get('unitStatus').textContent = '';
    get('report').hidden = get('download').disabled = true;
    get('rows').replaceChildren();
    get('blockers').replaceChildren();
    get('filter').value = 'ALL';
    get('search').value = '';
    if (clearConfirmation) get('confirmed').checked = false;
    get('confirmed').disabled = demo || !!pending.size;
    get('compare').disabled = !!pending.size;
    message('');
  }

  function render() {
    const end = Math.min(start + limit, filtered.length);
    get('page').textContent = end ? `${start + 1}–${end} of ${filtered.length}` : 'No matching rows';
    get('prev').disabled = !start;
    get('next').disabled = end === filtered.length;
    const body = get('rows');
    body.replaceChildren();
    for (const row of filtered.slice(start, end)) {
      const tr = body.insertRow();
      for (const key of columns) {
        const cell = tr.insertCell();
        if (key === 'status') {
          const badge = document.createElement('span');
          badge.dataset.status = badge.textContent = row.status;
          cell.append(badge);
        } else {
          const text = row[key] || '—';
          cell.textContent = text.length>256 ? text.slice(0,220)+'… [full field in private JSON]' : text;
          if ((key === 'before' || key === 'after') && row[key] && row[key + 'Unit'] !== row.unit)
            cell.append(' ' + (row[key + 'Unit'] || '(no unit)'));
        }
      }
    }
    body.closest('.table').scrollTop = 0;
  }

  function filter() {
    if (!result) return;
    start = 0;
    const status = get('filter').value;
    const query = get('search').value.toLowerCase();
    filtered = result.rows.filter(row => (status === 'ALL' || row.status === status)
      && (row.serial.toLowerCase().includes(query) || row.step.toLowerCase().includes(query)));
    render();
  }

  function compare() {
    invalidate(false);
    if (pending.size) return;
    try {
      result = Measurements.compare(get('before').value, get('after').value, get('plan').value,
        get('roster').value, get('confirmed').checked);
    } catch (error) {
      message(error.message, true);
      return;
    }
    result.synthetic = demo;
    get('coverage').textContent = result.plannedCounts
      ? 'Includes planned trial counts for each step.'
      : 'No independent trial counts. Final trials absent from both files cannot be detected.';
    if (demo) get('oneUnit').value='S-102';
    for (const [id, count] of Object.entries(result.counts)) get(id).textContent = count;
    get('verdict').dataset.status = get('verdict').textContent = result.status;
    for (const reason of result.blockers) {
      const item = document.createElement('li');
      item.textContent = reason;
      get('blockers').append(item);
    }
    get('blockers').hidden = !result.blockers.length;
    filter();
    get('report').hidden = get('download').disabled = false;
    if (!demo) message(`${result.status} · ${result.counts.total} rows. ${result.blockers.join(' ')}`, result.status === 'HOLD');
  }

  function reset(useExample) {
    demo = useExample;
    pending.clear();
    invalidate();
    for (const id of fields) {
      get(id).value = demo ? example[id] : '';
      get(id).readOnly = demo;
      get(id + 'File').value = '';
      get(id + 'File').hidden = demo;
    }
    get('inputTitle').textContent = demo ? 'Synthetic example' : 'Your measurements';
    get('sourcesTitle').textContent = demo ? 'Sample files (read-only)' : 'Comparison inputs';
    get('sources').classList.toggle('demo', demo);
    get('workspace').after(demo ? get('report') : get('sources'));
    get('sample').hidden = demo;
    get('fresh').textContent = demo ? 'Use my data' : 'Clear all';
    get('fresh').classList.toggle('primary', demo);
    get('mode').textContent = demo
      ? 'Three devices, two steps, aligned trials. VOUT changed on S-102. The after station has no IDLE reading for S-103.'
      : 'Open a file or paste text in each field. Supply the plan and expected serials independently of the station logs.';
    if (demo) {
      get('confirmed').checked = true;
      compare();
    } else get('before').focus();
  }

  function save(name, text, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], {type}));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  for (const id of fields) {
    const input = get(id);
    const picker = get(id + 'File');
    get(id + 'Sample').onclick = () => {
      const list = id === 'roster';
      save('example-' + id + (list ? '.txt' : '.csv'), example[id] + '\n', list ? 'text/plain' : 'text/csv');
    };
    input.oninput = () => {
      pending.delete(id);
      picker.value = '';
      invalidate();
      message('Inputs changed. Verify trial alignment again before comparing.');
    };
    picker.onchange = async () => {
      const file = picker.files[0];
      if (demo || !file) return;
      // A paste, a reset or a newer file supersedes an outstanding read.
      pending.set(id, file);
      input.value = '';
      invalidate();
      message('Reading files…');
      try {
        if (file.size > 4 * 1024 * 1024) throw Error();
        const text = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
        if (pending.get(id) !== file) return;
        input.value = text;
      } catch {
        if (pending.get(id) !== file) return;
        picker.value = '';
        message('Could not read ' + id + '. Use a UTF-8 file up to 4 MiB.', true);
      } finally {
        if (pending.get(id) === file) {
          pending.delete(id);
          if (!pending.size) {
            get('confirmed').disabled = get('compare').disabled = false;
            if (!get('status').classList.contains('bad')) message('Verify trial alignment before comparing.');
          }
        }
      }
    };
  }

  get('fresh').onclick = () => reset(false);
  get('sample').onclick = () => reset(true);
  get('confirmed').onchange = () => {
    invalidate(false);
    message('Alignment confirmation changed. Compare again to refresh results.');
  };
  get('compare').onclick = compare;
  get('download').onclick = () => {
    if (result) save(demo ? 'example-measurements.json' : 'private-measurements.json',
      JSON.stringify(result, null, 2), 'application/json');
  };
  get('oneUnit').oninput = () => { get('unitStatus').textContent=''; };
  get('exportUnit').onclick = () => {
    if (!result) return;
    try {
      const html = UnitReport.html(result, get('oneUnit').value, demo);
      save(demo?'sample-unit.html':'private-unit.html',html,'text/html;charset=utf-8');
      get('unitStatus').textContent = '';
    } catch (error) { get('unitStatus').textContent = error.message; }
  };
  get('filter').onchange = get('search').oninput = filter;
  get('prev').onclick = () => { start -= limit; render(); };
  get('next').onclick = () => { start += limit; render(); };
  reset(true);
})();
