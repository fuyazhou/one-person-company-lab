'use strict';
const $=id=>document.getElementById(id),val=id=>Number($(id).value),fmt=x=>Number(x.toPrecision(6)).toString();
const e=[10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91];
const resistors=Array.from({length:4},(_,d)=>e.map(n=>n*10**(d+1))).flat();
const caps=Array.from({length:5},(_,d)=>e.filter((_,j)=>j%2===0).map(n=>Number((n*10**(d-2)).toPrecision(7)))).flat();
let csv='',sweepCsv='',netlist='';
function clear(){
 for(const id of ['export','sweepCsv','spice'])$(id).disabled=true;
 csv=sweepCsv=netlist='';
 for(const x of ['sweep','sweepNote','rows','envelope','plot','search','verdict','srcV','Rone','Rtwo','cap'])$(x).textContent=''
}
function run(opt=false){
 clear();
 if(!$('spec').reportValidity())return;
 const v=val('vin'),target=val('vo'),freq=val('fc'),L=val('load'),r=val('rt')*.01,t=val('ct')*.01,tol=val('lim')*.01-loadSweep.guard;
 const second=$('second').value ? val('second') : L*10;
 if(second<=L){$('verdict').textContent='Choose a second load above the minimum resistance or leave it blank.';return}
 if(target>=v){$('verdict').textContent='Choose a target below the input voltage.';return}
 const pi=2*Math.PI,gl=1/L;
 if(opt){
  let best=Infinity,count=0;
  for(const a of resistors)for(const b of resistors){
   const u=a*(1-r),w=b*(1-r),high=a*(1+r),highB=b*(1+r);
   const vlow=v/(1+high*(1/w+gl)),vhigh=v/(1+u/highB);
   if(vlow<=target*(1-tol)||vhigh>=target*(1+tol))continue;
   const imax=v/(u+1/(1/w+gl));
   for(const c of caps){
    const low=(1/high+1/highB)*1e9/(pi*c*(1+t)),hi=(1/u+1/w+gl)*1e9/(pi*c*(1-t));
    if(low<=freq*(1-tol)||hi>=freq*(1+tol))continue;
    count++;if(imax<best){best=imax;$('r1').value=a;$('r2').value=b;$('c').value=c}
   }
  }
  $('search').textContent=count?count+' / 552,960 standard combinations pass. Selected for minimum worst-case current.':'No feasible standard combination. Existing values retained. Check load and tolerances.';
 }
 let A=val('r1'),B=val('r2'),C=val('c'),rows=[];
 $('srcV').textContent=v+' V';$('Rone').textContent=fmt(A)+' Ω';$('Rtwo').textContent=fmt(B)+' Ω';$('cap').textContent=fmt(C)+'nF';
 function measure(a,b,c,load){
   const g=load==='open'?0:1/load;
   const G=1/a+1/b+g,vo=v/(a*G),fc=G*1e9/(pi*c),I=v*1000/(a+1/(1/b+g));
   return [a,b,c,load,vo,fc,I,Math.abs(vo/target-1)<tol&&Math.abs(fc/freq-1)<tol?'Pass':'Fail'];
 }
 // Keep the original 16 endpoint cases in their original order. The intermediate
 // resistance adds evidence to the sweep without changing the search domain.
 const loads=['open',second,L];
 const groups=loads.map(load=>[measure(A,B,C,load)]);
 for(const a of [A*(1-r),A*(1+r)])for(const b of [B*(1-r),B*(1+r)])for(const c of [C*(1-t),C*(1+t)]){
   const trials=loads.map(load=>measure(a,b,c,load));
   trials.forEach((row,i)=>groups[i].push(row));
   rows.push(trials[0],trials[2]);
 }
 $('sweep').innerHTML=groups.map(([nominal,...corners])=>{
   const passed=corners.filter(row=>row[7]==='Pass').length;
   const values=[4,5,6].map((index,i)=>{
     const unit=['Output V','Cutoff Hz','DC mA'][i];
     const range=corners.map(row=>row[index]);
     return '<td data-label="'+unit+'">'+fmt(nominal[index])+'<span>'+fmt(Math.min(...range))+' – '+fmt(Math.max(...range))+'</span></td>';
   });
   return '<tr><td data-label="Load Ω">'+nominal[3]+'</td>'+values.join('')+'<td data-label="Within limits" class="'+(passed===8?'':'bad')+'">'+passed+' / 8<span>Nominal '+nominal[7]+'</span></td></tr>';
 }).join('');
 const delta=index=>100*(groups[2][0][index]/groups[0][0][index]-1);
 $('sweepNote').textContent='From open to '+fmt(L)+' Ω, nominal output falls by '+fmt(Math.abs(delta(4)))+'% and cutoff rises by '+fmt(delta(5))+'%.';
 const cases=groups.flat();
 sweepCsv=loadSweep.csv(cases,[v,target,freq,val('lim'),val('rt'),val('ct')]);
 netlist=loadSweep.netlist(cases,v,freq);
 const num=rows.filter(x=>x[7]==='Pass').length;
 $('verdict').className=num===16?'':'bad';$('verdict').textContent=num+' / 16 corners within limits · '+(num===16?'Pass under stated assumptions':'Outside specification');
 const cells=r=>'<tr>'+r.map(x=>'<td class="'+(x==='Fail'?'bad':'')+'">'+(typeof x==='number'?fmt(x):x)+'</td>').join('')+'</tr>';
 $('rows').innerHTML=rows.map(cells).join('');
 $('envelope').innerHTML=['Output (V)','Cutoff (Hz)','DC current (mA)'].map((k,i)=>{const xs=rows.map(row=>row[4+i]);return cells([k,Math.min(...xs),Math.max(...xs),[target,freq,'—'][i]])}).join('');
 const db=(g,f)=>-20*Math.log10(A*Math.hypot(1/A+1/B+g,pi*C*1e-9*f));
 const min=Math.floor(db(gl,100*freq)/10)*10;
 let chart='';
 for(let j=0;j<=4;j++){
  let x=56+j*137,y=14+j*38;
  chart+='<path d="M56 '+y+'h548 M'+x+' 14v152" stroke="#d7e4e5"/><text x="45" y="'+(y+5)+'" text-anchor="end">'+Math.round(j*min/4)+'</text><text x="'+x+'" y="192" text-anchor="middle">'+Number((freq*10**(j-2)).toPrecision(3))+'</text>'
 }
 for(const [g,color] of [[0,'#006b59'],[1/second,'#9b4d12'],[gl,'#3979ab']]){
   const pts=Array.from({length:241},(_,i)=>[56+548*i/240,14+152*db(g,freq*10**(i/60-2))/min].join(','));
   chart+='<polyline fill="none" stroke-width="3" stroke="'+color+'" points="'+pts.join(' ')+'"/>'
 }
 $('plot').innerHTML='<g fill="#496368" font-size="13">'+chart+'</g>';
 csv=['R1_ohm,R2_ohm,C_nF,RL_ohm,Vout_V,fc_Hz,I_mA,result,Vin,target_V,target_Hz,error_pct,pass_rule',...rows.map(r=>r.concat([v,target,freq,val('lim'),loadSweep.limitRule]).join(','))].join('\r\n');
 for(const id of ['export','sweepCsv','spice'])$(id).disabled=false;
}
$('spec').onsubmit=e=>{e.preventDefault();run()};$('spec').onreset=()=>setTimeout(run,0);$('spec').oninput=clear;$('opt').onclick=()=>run(true);
function download(name,type,data){
 if(!data)return;
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([data],{type}));
 a.download=name;
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('export').onclick=()=>download('corners.csv','text/csv',csv);
$('sweepCsv').onclick=()=>download('load-sweep.csv','text/csv',sweepCsv);
$('spice').onclick=()=>download('loaded-rc.cir','text/plain',netlist);
run();
