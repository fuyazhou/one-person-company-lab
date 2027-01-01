'use strict';

function attachReviewCopy(getResult) {
  const get = id => document.getElementById(id);
  const set = (id, text) => { get(id).textContent = text; };
  let files;
  const match = () => {
    const check = get('maskCheckId').value;
    get('maskSearch').disabled = !files || check !== files.copy.id;
    get('maskSearch').value = '';
    set('maskAnswer','');
    set('maskMatch',!check ? '' : get('maskSearch').disabled ? 'IDs differ. Use the original key.' : 'IDs match.');
  };
  get('maskCheckId').oninput = match;
  const reset = () => {
    files = null;
    get('maskCreate').hidden = false;
    get('maskReady').hidden = true;
    get('maskConfirm').checked = false;
    get('maskConfirm').disabled = get('maskDownload').disabled = true;
    for (const id of ['maskId','maskPreview','maskStatus','maskSummary','maskAnswer']) set(id,'');
    get('maskCheckId').value = '';
    match();
  };
  reset();
  get('maskCreate').onclick = () => {
    reset();
    const report = getResult();
    if (!report) return;
    try {
      const candidate = reviewCopy.create(report);
      if (getResult() !== report) return;
      files = candidate;
      const {copy} = files;
      const {compared,changed,held} = report.counts;
      set('maskId',copy.id);
      set('maskSummary',copy.before.length+' rows before · '+copy.after.length+' after · '+
        compared+' units compared · '+changed+' changed · '+held+' held');
      const rows = ['Before · first five rows','Unit    Step    Station  Rank   Result'];
      for (const [unit,step,station,rank,result] of copy.before.slice(0,5)) {
        rows.push([unit,step,station+' ',String(rank).padStart(4),result].join('  '));
      }
      set('maskPreview',rows.join('\n'));
      get('maskReady').hidden = false;
      get('maskCreate').hidden = true;
      set('maskStatus','Replay matched. '+(copy.synthetic.some(Boolean)?'Includes synthetic examples. ':'')+
        'The original comparison status is '+report.status+'.');
      get('maskKey').focus({preventScroll:true});
    } catch (error) {
      reset();
      if (error.message === 'Alias overlaps a source label.') {
        set('maskStatus','An alias overlaps an existing label. No masked copy was created. Use a different approved naming scheme locally.');
        return;
      }
      set('maskStatus','Could not reproduce this result with aliases. No copy was created. Keep both logs private.');
    }
  };
  get('maskKey').onclick = () => {
    if (!files) return;
    download('KEEP-LOCAL-'+files.key.id+'.json','application/json',JSON.stringify(files.key));
    get('maskConfirm').disabled = false;
  };
  get('maskConfirm').onchange = () => {
    get('maskDownload').disabled = !files || get('maskConfirm').disabled || !get('maskConfirm').checked;
  };
  get('maskDownload').onclick = () => {
    if (!files || get('maskConfirm').disabled || !get('maskConfirm').checked) return;
    download('review-copy-'+files.copy.id+'.json','application/json',JSON.stringify(files.copy));
  };
  get('maskClear').onclick = () => {
    reset();
    get('maskCreate').focus({preventScroll:true});
    set('maskStatus','Copy cleared in this tab. Previously downloaded files remain on your device.');
  };
  get('maskSearch').oninput = () => {
    const query = get('maskSearch').value.trim().toUpperCase();
    if (!files || get('maskCheckId').value !== files.copy.id || !query) { set('maskAnswer',''); return; }
    const {key} = files;
    const type = {U:'units',T:'steps',S:'stations'}[query[0]];
    if (type && /^[UTS]\d{5}$/.test(query) && Object.hasOwn(key[type],query)) {
      set('maskAnswer',key[type][query]); return;
    }
    const match = /^(BEFORE|AFTER)\s+(?:LINE\s+)?([1-9]\d{0,4})$/.exec(query);
    if (match) {
      const side = match[1].toLowerCase(), line = key[side+'Lines'][Number(match[2])-2];
      if (line) { set('maskAnswer','Original '+side+' CSV · line '+line); return; }
    }
    set('maskAnswer','No match in this copy.');
  };
  return reset;
}
