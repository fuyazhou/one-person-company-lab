'use strict';

// Rows are shared by the browser table and CSV. Only circuit inputs enter the netlist.
const loadSweep = (() => {
  const key = i => String(i + 1).padStart(3, '0');
  const guard = 1e-12;
  const limitRule = 'Both absolute relative errors < error_pct/100 - ' + guard;

  function netlist(rows, vin, frequency) {
    const circuit = [
      'Loaded RC divider - DC operating point and one-pole AC check',
      '* Run: ngspice -n -b loaded-rc.cir',
      '* IDs match load-sweep.csv. Each load has nominal then 8 tolerance cases.',
      '* voXXX = Vout (V), maXXX = DC source current (mA), fcXXX = cutoff (Hz).',
      '* Independent sources keep each case electrically separate.',
    ];
    const dc = ['.control','set numdgt=14','op'];
    const ac = [
      '* At frequency f, H = V(out) with a unit AC source.',
      '* For one real pole, fc = -f * real(H) / imag(H).',
      'ac lin 1 ' + frequency + ' ' + frequency
    ];
    rows.forEach(([r1,r2,c,load],i) => {
      const id = key(i);
      const input = 'in' + id, output = 'out' + id;
      circuit.push('', '* ' + id + ' ' + (i % 9 ? 'corner' : 'nominal') + ' load ' + load,
        'V' + id + ' ' + input + ' 0 DC ' + vin + ' AC 1',
        'R1_' + id + ' ' + input + ' ' + output + ' ' + r1,
        'R2_' + id + ' ' + output + ' 0 ' + r2,
        'C' + id + ' ' + output + ' 0 ' + (c * 1e-9).toExponential(15));
      if (load !== 'open') circuit.push('RL_' + id + ' ' + output + ' 0 ' + load);
      dc.push('let vo' + id + ' = v(' + output + ')',
        'let ma' + id + ' = -1000 * i(v' + id + ')',
        'print vo' + id + ' ma' + id);
      ac.push('let fc' + id + ' = -' + frequency + ' * real(v(' + output + ')) / imag(v(' + output + '))',
        'print fc' + id);
    });
    return [...circuit, '', ...dc, ...ac, 'quit', '.endc', '.end', ''].join('\n');
  }

  function csv(rows, spec) {
    return [
      'case_id,kind,R1_ohm,R2_ohm,C_nF,RL_ohm,Vout_V,fc_Hz,I_mA,result,Vin,target_V,target_Hz,error_pct,resistor_pct,capacitor_pct,pass_rule',
      ...rows.map((row,i) => [key(i),i%9 ? 'corner' : 'nominal',...row,...spec,limitRule].join(','))
    ].join('\r\n');
  }

  return {netlist,csv,guard,limitRule};
})();
