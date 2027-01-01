'use strict';
const select = (group, action) => {
  group.hidden = false;
  const tabs = [...group.querySelectorAll('button')];
  tabs.forEach(tab => tab.addEventListener('click', () => {
    tabs.forEach(b => b.setAttribute('aria-pressed', String(tab === b)));
    action(tab);
  }));
};
select(document.querySelector('.modes'), button => {
  const wire = Uint8Array.of(0x43, 0x66, 0x80, 0);
  const order = [...button.textContent].map(c => wire[c.charCodeAt(0) - 65]);
  const reading = new DataView(Uint8Array.from(order).buffer).getFloat32(0, false);
  document.querySelector('#value').value = (Math.abs(reading) < 0.01 ? reading.toExponential(2) : reading.toFixed(1)) + ' V';
});
select(document.querySelector('#filter'), button => {
  const task = button.dataset.filter;
  document.querySelectorAll('.tools a').forEach(a => a.hidden = task !== 'all' && !a.dataset.tag.split(' ').includes(task));
});
