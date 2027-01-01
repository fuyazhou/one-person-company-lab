'use strict';

const before = document.querySelector('#before');
const after = document.querySelector('#after');
const result = document.querySelector('#result');

function readColumn(input, side) {
  const text = input.value.replace(/\r\n?/g, '\n');
  if (text.length > 500000) throw new Error(side + ' exceeds 500,000 text units.');
  const lines = (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n');
  if (lines.length > 10000) throw new Error(side + ' exceeds 10,000 lines.');

  const ids = new Map();
  for (const [index, id] of lines.entries()) {
    const line = index + 1;
    const where = side + ' line ' + line;
    if (id.includes('\t')) throw new Error(where + ' contains a tab. Paste one column only.');
    if (!id.trim()) throw new Error(where + ' is blank.');
    if (ids.has(id)) throw new Error(where + ' duplicates line ' + ids.get(id) + '.');
    ids.set(id, line);
  }
  return ids;
}

function unmatched(source, other) {
  const lines = [];
  for (const [id, line] of source) {
    if (!other.has(id)) lines.push(line);
  }
  return lines;
}

function check() {
  try {
    const a = readColumn(before, 'A');
    const b = readColumn(after, 'B');
    const onlyA = unmatched(a, b);
    const onlyB = unmatched(b, a);
    const summary = ['In both ' + (a.size - onlyA.length) + ' · Only A ' + onlyA.length + ' · Only B ' + onlyB.length];
    for (const [side, lines] of [['A', onlyA], ['B', onlyB]]) {
      if (lines.length) {
        summary.push('Only ' + side + ' · lines ' + lines.slice(0, 10).join(', ') +
          (lines.length > 10 ? ' … (first 10 shown)' : ''));
      }
    }
    if (before.value===after.value) summary.push('Both pasted columns are identical. Confirm that they came from separate sources.');
    result.textContent = summary.join('\n');
  } catch (error) {
    result.textContent = 'Check stopped. ' + error.message;
  }
}

function clearInputs() {
  before.value = '';
  after.value = '';
  result.textContent = '';
}

for (const input of [before, after]) {
  input.addEventListener('input', () => { result.textContent = ''; });
}
document.querySelector('#check').addEventListener('click', check);
document.querySelector('#example').addEventListener('click', () => {
  before.value = '001\n002\n003';
  after.value = '003\n001\n004';
  check();
});
document.querySelector('#reset').addEventListener('click', () => {
  clearInputs();
  before.focus();
});
window.addEventListener('pagehide', clearInputs);
