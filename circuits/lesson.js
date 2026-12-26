'use strict';
const get = id => document.getElementById(id);
const original = [5100, 10000, 47];
const revised = [620, 1300, 390];
let chinese = new URLSearchParams(location.search).get('lang') === 'zh';
const tr = (en, zh) => chinese ? zh : en;
for (const select of document.querySelectorAll('select')) {
    for (const [value, en, zh] of [['', 'Choose…', '请选择…'], ['up', 'Rises ↑', '上升 ↑'], ['down', 'Falls ↓', '下降 ↓'], ['same', 'No change', '不变']]) {
        const option = new Option(en, value);
        option.dataset.zh = zh;
        select.add(option);
    }
}
const copy = [...document.querySelectorAll('[data-zh]')].map(node => [node, node.textContent]);
function translate() {
    document.documentElement.lang = tr('en', 'zh-CN');
    document.title = tr('Loaded RC lab', '带负载 RC 实验') + ' · One-Person Company Lab';
    get('language').textContent = tr('中文', 'English');
    for (const [node, en] of copy) node.textContent = tr(en, node.dataset.zh);
    if (!get('results').hidden) showResults();
}
function measure(r1, r2, nf, load) {
    const g = 1/r1 + 1/r2 + 1/load;
    const volts = 5/(r1*g);
    const hz = g*1e9/(2*Math.PI*nf);
    const ma = (5-volts)*1000/r1;
    const pass = Math.max(Math.abs(volts/3.3-1), Math.abs(hz/1000-1)) < 0.05-1e-12;
    return {volts, hz, ma, pass};
}
function compare([r1, r2, nf]) {
    const extremes = [0.99, 1.01];
    const rows = [];
    for (const a of extremes) for (const b of extremes) for (const c of extremes) {
        for (const load of [Infinity, 10000]) rows.push(measure(r1*a, r2*b, nf*c, load));
    }
    return [rows.filter(row => row.pass).length + ' / 16', Math.max(...rows.map(row => row.ma)).toFixed(4)];
}
function renderTable(id, rows) {
    const body = get(id);
    body.replaceChildren();
    for (const values of rows) {
        const row = body.insertRow();
        for (const value of values) row.insertCell().textContent = value;
    }
}
function showResults() {
    get('results').hidden = false;
    const voltage = get('output').value === 'down';
    const cutoff = get('cutoff').value === 'up';
    get('feedback').textContent = [
        voltage ? tr('Voltage ✓', '电压预测正确') : tr('Recheck voltage ↓', '再看电压 ↓'),
        cutoff ? tr('Cutoff ✓', '频率预测正确') : tr('Recheck cutoff ↑', '再看频率 ↑')
    ].join('　  ·　  ');
    renderTable('readings', [Infinity, 100000, 10000].map(load => {
        const {volts, hz, pass} = measure(...original, load);
        return [load === Infinity ? tr('Open', '空载') : load/1000+' kΩ', volts.toFixed(3), hz.toFixed(2), pass ? tr('Yes','是') : tr('No','否')];
    }));
    renderTable('comparison', [[tr('Original','原方案'), ...compare(original)], [tr('Revised','改版'), ...compare(revised)]]);
}
function clearResults() {
    get('results').hidden = true;
    get('solution').open = false;
}
get('language').onclick = () => {
    chinese = !chinese;
    translate();
};
get('worksheet').onclick = () => window.print();
get('predictions').onchange = clearResults;
get('predictions').onsubmit = event => {
    event.preventDefault();
    showResults();
    get('resultTitle').focus();
    get('resultTitle').scrollIntoView({block: 'nearest'});
};
get('retry').onclick = () => {
    get('predictions').reset();
    clearResults();
    get('output').focus();
};
translate();
if (location.hash === '#worksheet') window.print();
