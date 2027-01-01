'use strict';

const UnitReport = (() => {
  const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
  // All variable text goes into text nodes. Preserve spaces in identifiers.
  function field(value) {
    return '<bdi>' + value.replace(/[&<>"']/g, char => entities[char]) + '</bdi>';
  }

  function reading(value, unit, line) {
    if (!line) return 'Missing';
    const source = '<small>Line ' + field(line) + '</small>';
    if (line.includes(',')) return 'Duplicate records' + source;
    let display;
    if (value.length > 96 || /[\p{C}\p{Zl}\p{Zp}]/u.test(value))
      display = '(invalid value omitted)';
    else display = value ? field(value) : '(empty)';
    return display + ' ' + (unit ? field(unit) : '(no unit)') + source;
  }

  function attempt(row) {
    const planned = row.plannedAttempts ? ' of ' + field(row.plannedAttempts) + ' planned' : '';
    const limit = row.tolerance ? field(row.tolerance) + ' ' + field(row.unit) : 'No plan';
    const delta = row.delta ? field(row.delta) + ' ' + field(row.unit) : 'Withheld';
    return `<tbody><tr>
      <th scope="row">${field(row.step)}<small>Attempt ${field(row.attempt)}${planned}</small></th>
      <td>${reading(row.before, row.beforeUnit, row.beforeLine)}</td>
      <td>${reading(row.after, row.afterUnit, row.afterLine)}</td>
      <td>${delta}</td><td>${limit}</td><td><strong>${field(row.status)}</strong></td>
    </tr>${row.reason ? '<tr><td colspan="6">Reason · ' + field(row.reason) + '</td></tr>' : ''}</tbody>`;
  }

  function html(result, serial, synthetic) {
    if (!Array.isArray(result?.rows) || result.counts?.total !== String(result.rows.length))
      throw Error('A complete measurement comparison is required.');
    if (typeof synthetic !== 'boolean') throw Error('Identify the data source before printing.');
    const rows = result.rows.filter(row => row.serial === serial);
    if (!serial || !rows.length) throw Error('Enter an exact serial from the comparison.');
    const oversized = 'Unit report exceeds 2,000 attempts or 4 MiB. Review the private JSON instead.';
    if (rows.length > 2000) throw Error(oversized);

    const verdict = rows.some(row => row.status === 'HOLD') ? 'HOLD' :
      rows.some(row => row.status === 'CHANGED') ? 'CHANGED' : 'SAME';
    const batch = result.status === 'HOLD' ? ' · Batch HOLD' : '';
    const origin = synthetic ? 'Synthetic example' : 'Supplied data';
    let alignment = '';
    if (result.confirmed === false || result.blockers?.includes('Confirm batch identity and shared attempt numbering.'))
      alignment = '<p>Batch identity and shared attempt numbering were not confirmed.</p>';
    else if (result.confirmed === true)
      alignment = '<p>Batch identity and shared attempt numbering were declared aligned.</p>';

    const start = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Private unit measurement report</title>
<style>
@page {margin: 14mm}
body {margin: 2rem auto; padding: 0 1rem; max-width: 64rem; font: 15px/1.45 system-ui, sans-serif; color: #13283a; overflow-wrap: anywhere}
h1 {font-size: 1.6em; margin: .6em 0}
p {margin: .5em 0}
header {border-bottom: 2px solid; padding-bottom: .6em}
table {margin-top: 1em; width: 100%; border-collapse: collapse; table-layout: fixed; font-variant-numeric: tabular-nums}
thead {display: table-header-group}
tbody {break-inside: avoid; border-top: 1px solid #88949d}
th,td {text-align: left; vertical-align: top; padding: .5em .35em}
small {display: block; font-size: .9em; font-weight: normal}
bdi {white-space: pre-wrap}
@media print {body {margin: 0; padding: 0; font-size: 10pt; color: black}}
</style></head><body>
<header><strong>Private · ${origin} · No release authorization</strong>
<h1>Unit measurement report</h1>
<p>Serial ${field(serial)}</p>
<strong>Unit verdict · ${verdict}${batch}</strong></header>
${alignment}
<p>Both logs can omit the same final attempts. Only an independent planned count can reveal that gap. Steps without a count have no such check.</p>
<p>Δ = after − before. SAME means |Δ| is within or exactly at the absolute tolerance. CHANGED means |Δ| exceeds it. HOLD takes priority and withholds the affected comparison.</p>
<p>Line numbers refer to each original station log, counting the header as line 1. Check duplicate records there.</p>
<table><thead><tr><th>Step</th><th>Before</th><th>After</th><th>Δ</th><th>Tolerance</th><th>Status</th></tr></thead>`;
    const end = '</table></body></html>';
    const encoder = new TextEncoder();
    let bytes = encoder.encode(start + end).length;
    const parts = [start];
    for (const row of rows) {
      const part = attempt(row);
      bytes += encoder.encode(part).length;
      if (bytes > 4 * 1024 * 1024) throw Error(oversized);
      parts.push(part);
    }
    return parts.join('') + end;
  }

  return {html};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = UnitReport;
