(() => {
  'use strict';
  let serial = 0;
  const repeat = (n, draw) => Array.from({length:n}, (_, i) => draw(i)).join('');
  const defs = `
    <pattern id="g-grid" width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M16 0H0V16" stroke="#8ebac4" stroke-opacity=".14" fill="none"/>
    </pattern>
    <radialGradient id="g-light">
      <stop stop-color="#286365"/><stop offset="1" stop-color="#102d39"/>
    </radialGradient>
    <linearGradient id="g-steel">
      <stop stop-color="#325463"/><stop offset=".22" stop-color="#9bbec4"/>
      <stop offset=".47" stop-color="#587e89"/><stop offset=".88" stop-color="#244957"/>
      <stop offset="1" stop-color="#638d99"/>
    </linearGradient>
    <linearGradient id="g-glass">
      <stop stop-color="#446a79"/><stop offset=".15" stop-color="#2b5260"/>
      <stop offset=".58" stop-color="#122f40"/><stop offset=".9" stop-color="#173b4a"/>
      <stop offset="1" stop-color="#476c77"/>
    </linearGradient>
    <linearGradient id="g-water" x2="0" y2="1">
      <stop stop-color="#42e5c3"/><stop offset="1" stop-color="#068685"/>
    </linearGradient>
    <linearGradient id="g-sheen">
      <stop stop-color="#0d394c" stop-opacity=".38"/><stop offset=".18" stop-color="white" stop-opacity=".17"/>
      <stop offset=".43" stop-color="white" stop-opacity="0"/><stop offset=".9" stop-color="#002f47" stop-opacity=".37"/>
      <stop offset="1" stop-color="white" stop-opacity=".18"/>
    </linearGradient>`;

  function pipe(x, y, length) {
    return `<g transform="translate(${x} ${y}) rotate(-90)" fill="url(#g-steel)" stroke="#aac9ce" stroke-width=".7">
      <rect x="-7" width="14" height="${length}"/>
      <rect x="-11" y="10" width="22" height="5" rx="1"/>
      <rect x="-11" y="17" width="22" height="5" rx="1"/>
    </g>`;
  }

  // The elliptical surface is centered on the corresponding tick at every level.
  function tank(y) {
    return `<g transform="translate(219 148) rotate(90)">${pipe(0,0,40)}</g>
      <g fill="url(#g-steel)" stroke="#86abb4" stroke-width=".8">
        <path d="M208 33V21Q208 15 216 15H311V6H216Q198 6 198 21V33Z"/>
        <path d="M202 19Q203 9 216 9H311" fill="none" stroke="#d6eeee" opacity=".58"/>
        <rect x="193" y="21" width="20" height="4" rx="1"/>
        <rect x="245" y="2" width="5" height="17" rx="1"/>
        <rect x="252" y="2" width="5" height="17" rx="1"/>
        ${[186,243].map(x=>`<rect x="${x}" y="148" width="10" height="22"/><rect x="${x-4}" y="168" width="18" height="4" rx="1"/>`).join('')}
      </g>
      <path d="M174 42C174 18 265 18 265 42V144C265 168 174 168 174 144Z" fill="url(#g-glass)" stroke="#bad4d8" stroke-width="1.4"/>
      <path d="M178 43Q219 57 261 43M178 144Q219 130 261 144" fill="none" stroke="#a0d2df" stroke-opacity=".26" stroke-dasharray="3 3"/>
      ${y < 144 ? `<path d="M178 ${y}V144C178 158 261 158 261 144V${y}Z" fill="url(#g-water)"/>
        <ellipse cx="219.5" cy="${y}" rx="41.5" ry="7" fill="#71f8cf" stroke="#cbfff2"/>` : ''}
      <path d="M178 42Q220 27 261 42V144C261 158 178 158 178 144Z" fill="url(#g-sheen)"/>
      <path d="M186 37V145M256 50V140" stroke="#fff" stroke-opacity=".23" stroke-width="2.5"/>
      ${[40,144].map(t=>`<path d="M172 ${t}q48 14 95 0v5q-47 14-95 0Z" fill="url(#g-steel)" stroke="#accad1" stroke-width=".7"/>`).join('')}
      <g stroke="#afced4">${repeat(21,i=>`<path d="M271 ${44+i*5}h${i%5 ? 4 : 9}"/>`)}</g>
      <g font-size="10" fill="#c1dbe0" font-family="ui-monospace, monospace">
        <text x="284" y="47">100</text><text x="284" y="97">50</text><text x="284" y="147">0</text>
      </g>
      <path d="M270 ${y}l9 -4v8Z" fill="#78f9d6"/>`;
  }

  function roundCase(symbol) {
    return `<g transform="translate(224 90)">
      <circle r="51" fill="url(#g-steel)" stroke="#acd1d4"/>
      <circle r="42" fill="#102e39" stroke="#b4ccd3"/>
      ${repeat(8,i=>`<g transform="rotate(${i*45+22.5}) translate(46 0)"><circle r="2" fill="#193847"/><path d="M-1 0h2" stroke="#a6c8cd"/></g>`)}
      ${symbol}</g>`;
  }

  function temperature() {
    return `<g fill="url(#g-steel)" stroke="#9fbfc5">
      <rect x="219" y="135" width="10" height="41" rx="5"/>
      <rect x="213" y="136" width="22" height="13" rx="2"/>
      <rect x="210" y="151" width="28" height="5" rx="1"/>
    </g>` + roundCase(`
      <path d="M-7 7V-20a7 7 0 0 1 14 0V7a12 12 0 1 1-14 0Z" fill="none" stroke="#d0f4f1" stroke-width="2"/>
      <circle cy="17" r="8" fill="#69f8cf"/>
      <path d="M0 17V-6" stroke="#69f8cf" stroke-width="6" stroke-linecap="round"/>
      <path d="M13 -18h9m-9 8h6m-6 8h9" stroke="#add4d6" stroke-width="2"/>`);
  }

  function flow(value) {
    return pipe(142,90,170) + pipe(277,90,36) + roundCase(`
      <g fill="#58e1c0" transform="scale(${value<0?-1:1} 1)" opacity="${value?1:.45}">
        ${repeat(6,i=>`<path transform="rotate(${i*60})" d="M0-11Q6-33 26-22Q16-19 9-5Z"/>`)}
      </g>
      <circle r="8" fill="url(#g-steel)" stroke="#d1e8e7"/><circle r="3" fill="#1c4852"/>
      ${value?`<path transform="scale(${value<0?-1:1} 1)" d="M-26 67H26l-8-6m8 6-8 6" fill="none" stroke="#71eccc" stroke-width="2"/>`:''}`);
  }

  function contact(on) {
    return `<g transform="translate(224 90)" stroke="#a9cbd3">
      <path d="M-76 0H-68V9H90" stroke-width="3" fill="none"/>
      <rect x="-59" y="-44" width="118" height="88" rx="10" fill="url(#g-glass)"/>
      <rect x="-51" y="-36" width="102" height="72" rx="5" fill="#102d39" stroke="#4d707b"/>
      <path d="M-51 9h21m60 0h21" stroke-width="3"/>
      <path d="M-30 9H30" transform="rotate(${on?0:-34} -30 9)" stroke="${on?'#72fdd2':'#c1dce0'}" stroke-width="6" stroke-linecap="round"/>
      ${[-30,30].map(x=>`<circle cx="${x}" cy="9" r="8" fill="url(#g-steel)"/><circle cx="${x}" cy="9" r="4" fill="${on?'#72fdd2':'#102d39'}"/>`).join('')}
    </g>`;
  }

  function chip() {
    return `<g transform="translate(224 90)">
      ${repeat(4,i=>`<g transform="rotate(${90*i})">${repeat(8,j=>`<rect x="${j*11-41}" y="48" width="5" height="15" rx="1" fill="url(#g-steel)"/>`)}</g>`)}
      <rect x="-50" y="-50" width="100" height="100" rx="7" fill="url(#g-glass)" stroke="#afcdd3"/>
      <rect x="-42" y="-42" width="84" height="84" rx="3" fill="#123441" stroke="#567a84"/>
      <circle cx="-32" cy="-32" r="3" fill="#7df8d7"/>
      <text data-type text-anchor="middle" y="5" font-family="ui-monospace,monospace" font-size="15" fill="#b4ffeb"></text>
    </g>`;
  }

  window.drawGauge = (container, p, lang) => {
    const {type, unit, initial} = p;
    const bit = type === 'bool';
    const level = !bit && /^[%％]$/.test(unit) && initial >= 0 && initial <= 100;
    const y = level ? 144 - initial : 90;
    const rate = /^(m[³3]|[mk]?l|gal|ft[³3]|kg)\/(s|min|h)$/i.test(unit);
    const scene = bit ? contact(initial) : level ? tank(y)
      : /^(°[CF]|deg[CF]|℃|℉|K)$/i.test(unit) ? temperature()
      : rate ? flow(initial) : chip();
    const anchor = bit || rate ? 149 : 174;
    const label = lang === 'zh' ? '初始值' : 'INITIAL VALUE';
    const suffix = unit || (bit ? (initial ? (lang==='zh'?'开':'ON') : (lang==='zh'?'关':'OFF')) : '');
    const prefix = 'gauge' + ++serial + '-';
    // Only trusted shapes enter the template. CSV text goes through textContent.
    container.innerHTML = `<svg viewBox="0 0 310 185" width="100%" style="display:block" role="img" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,sans-serif">
      <defs>${defs}</defs>
      <rect width="310" height="185" fill="#102d39"/>
      <ellipse cx="224" cy="90" rx="155" ry="152" fill="url(#g-light)"/>
      <rect width="310" height="185" fill="url(#g-grid)"/>
      ${scene}
      <text x="19" y="57" font-size="${lang==='zh'?13:11}" letter-spacing="1.2" font-weight="550" fill="#b1d2d5">${label}</text>
      <text data-value x="17" y="107" font-size="48" font-weight="600" fill="#f2fffb"></text>
      <text data-unit font-size="21" font-weight="500" fill="#74f6d3"></text>
      <path d="M20 125H128L${anchor-6} ${y}H${anchor}" stroke="#75eacb" stroke-opacity=".66" fill="none"/>
      <circle cx="${anchor}" cy="${y}" r="3" stroke="#153d49" fill="#86ffdb"/>
    </svg>`.replaceAll('id="g-', 'id="'+prefix).replaceAll('#g-', '#'+prefix);
    const svg = container.firstElementChild;
    svg.setAttribute('aria-label', `${p.name} · ${label} ${initial} ${suffix}`);
    const chipLabel = svg.querySelector('[data-type]');
    if (chipLabel) chipLabel.textContent = type.toUpperCase();
    const value = svg.querySelector('[data-value]');
    const units = svg.querySelector('[data-unit]');
    value.textContent = initial;
    units.textContent = suffix;
    function fit(text, max) {
      const width = text.getComputedTextLength();
      if (width > max) text.setAttribute('font-size', Math.max(10, +text.getAttribute('font-size') * max / width));
      if (text.getComputedTextLength() > max) {
        text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
        text.setAttribute('textLength', max);
      }
      return text.getComputedTextLength();
    }
    const unitWidth = units.getComputedTextLength();
    const inline = unitWidth <= 43 && value.getComputedTextLength() < 115;
    const end = 23 + fit(value, inline ? 111-unitWidth : 111);
    units.setAttribute('x', inline ? end : 19);
    units.setAttribute('y', inline ? 106 : 151);
    if (!inline) fit(units, 114);
  };
})();
