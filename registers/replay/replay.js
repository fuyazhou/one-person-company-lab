'use strict';
const $ = id => document.getElementById(id);
const all = selector => Array.from(document.querySelectorAll(selector));
const labels = all('[data-z]').map(el => [el, el.textContent, el.dataset.z]);
let language = navigator.language.startsWith('zh') ? 'zh' : 'en';
try { language = localStorage.getItem('opc-language') || language; } catch {}
const t = (en, zh) => language === 'zh' ? zh : en;
const channels = [
  {name:'T01', order:'AB', type:'int16', scale:0.1, unit:' °C'},
  {name:'SP01', order:'AB', type:'uint16', scale:0.1, unit:' °C'},
  {name:'M01', order:'BA', type:'uint16', scale:1, unit:''}
];
const words = coolerReplay.retest.read.match(/.{4}/g);
const spaced = word => word.slice(0,2) + ' ' + word.slice(2);
let selected = 1, order = channels[selected].order, run = 'retest';

function decode(index, byteOrder) {
  const channel = channels[index];
  const word = words[index];
  const hex = byteOrder === 'AB' ? word : word.slice(2) + word.slice(0,2);
  let raw = parseInt(hex, 16);
  if (channel.type === 'int16' && raw >= 32768) raw -= 65536;
  const value = Number((raw * channel.scale).toFixed(1)) + channel.unit;
  return {hex, raw, value};
}

function renderCalculation() {
  const channel = channels[selected], manual = order !== channel.order;
  for (const button of all('[data-channel]')) {
    const index = Number(button.dataset.channel);
    button.setAttribute('aria-pressed', String(index === selected));
    button.querySelector('code').textContent = spaced(words[index]);
  }
  for (const button of all('[data-order]')) {
    button.setAttribute('aria-pressed', String(button.dataset.order === order));
  }
  const {hex, raw, value} = decode(selected, order);
  $('signal').textContent = channel.name + ' · ' + t('Current decode', '当前试算');
  $('type').textContent = channel.type + ' · ' + order;
  $('formula').textContent = '0x' + hex + ' → ' + raw + ' × ' + channel.scale;
  $('value').textContent = value;
  $('decoded').classList.toggle('manual', manual);
  $('comparison').textContent = (manual ? t('Different from the map', '与点表不符') : t('Matches the map', '与点表一致'))
    + ' · ' + channel.order + ' → ' + decode(selected, channel.order).value;
}

function renderRun() {
  const data = coolerReplay[run], connected = run === 'retest';
  for (const key of ['control', 'retest']) {
    $(key).setAttribute('aria-pressed', String(key === run));
    $(key).querySelector('b').textContent = coolerReplay[key].passed.filter(Boolean).length + '/5';
  }
  $('outcome').textContent = connected ? t('5/5 passed', '5/5 通过') : t('0/5 · Expected failure', '0/5 · 预期失败');
  $('outcome').classList.toggle('warning', !connected);
  $('context').textContent = connected
    ? t('The script wrote over one connection and read back all three signals over another.', '同一脚本用一个连接写入，再用另一个连接读回三个信号。')
    : t('The test window closed without any client activity.', '测试窗口结束时，未观察到任何客户端操作。');
  $('traffic').textContent = connected ? t('2 exchanges', '2 次通信') : t('0 exchanges', '0 次通信');
  $('end').textContent = data.end + ' °C';
  const names = [t('Write','写入') + ' SP01', ...channels.map(c => t('Read','读取') + ' ' + c.name), t('Final SP01','终值 SP01')];
  const values = connected
    ? [parseInt(data.write,16)/10 + ' °C', ...channels.map((c,i) => decode(i, c.order).value)]
    : Array(4).fill(t('Missing','未观察到'));
  values.push($('end').textContent);
  $('checks').replaceChildren(...names.map((name,i) => {
    const row = document.createElement('tr');
    const label = row.insertCell();
    const mark = document.createElement('b');
    mark.className = data.passed[i] ? 'pass' : 'warning';
    mark.textContent = data.passed[i] ? '✓' : '×';
    mark.setAttribute('aria-label',data.passed[i] ? t('Passed','通过') : t('Failed','失败'));
    label.append(mark,name);
    row.insertCell().textContent = values[i];
    row.insertCell().textContent = i === 4 ? t('End value','终值采样') : connected ? (i === 0 ? 'FC06' : 'FC03') : '—';
    return row;
  }));
  $('packet').hidden = !connected;
  $('empty-run').hidden = connected;
  if (connected) {
    $('write').textContent = 'SP01 · ' + spaced(data.write);
    renderCalculation();
  }
}

function renderPage() {
  document.documentElement.lang = t('en','zh-CN');
  $('language').textContent = t('中文','English');
  for (const [element,en,zh] of labels) element.textContent = t(en,zh);
  document.title = document.querySelector('h1').textContent + ' · OPC Lab';
  renderRun();
}

for (const key of ['control', 'retest']) $(key).onclick = () => { run = key; renderRun(); };
$('inspect').onclick = () => {
  $('retest').click();
  all('[data-channel]')[selected].focus();
};
for (const button of all('[data-channel]')) button.onclick = () => {
  selected = Number(button.dataset.channel);
  order = channels[selected].order;
  renderCalculation();
};
for (const button of all('[data-order]')) button.onclick = () => {
  order = button.dataset.order;
  renderCalculation();
};
$('language').onclick = () => {
  language = t('zh','en');
  try { localStorage.setItem('opc-language', language); } catch {}
  renderPage();
};
renderPage();
