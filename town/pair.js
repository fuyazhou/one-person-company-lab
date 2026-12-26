'use strict'
const $=selector=>document.querySelector(selector)
const metrics={
  unemployment:['Unemployment (%)','失业率 (%)','%'],
  gini:['Cash Gini','现金基尼',''],
  shortage:['No food purchase (%)','未购粮率 (%)','%'],
  happiness:['Happiness','幸福指数',''],
  output:['Total output','总产量',''],
  treasury:['Treasury (¥)','财政余额 (元)','¥'],
  tax:['Taxes (¥)','税收 (元)','¥'],
  transfers:['Benefits (¥)','补助 (元)','¥']
}
const windows={summary:[109,120],shock:[49,60],full:[1,120],early:[1,12]}
const mean=values=>values.reduce((a,b)=>a+b,0)/values.length
const query=new URLSearchParams(location.search)
const lesson=query.get('lesson')==='ownership'
const requested=lesson?'shared':query.get('policy')
let batch=null, job=null, selection=null
function options(select,keys,label,initial){
  const current=select.value||initial
  select.replaceChildren(...keys.map(key=>new Option(label(key),key,false,key===current)))
}
function language(){
  localizePage()
  options($('#policy'),Object.keys(Genesis.scenarios),key=>scenario(key),
    Object.hasOwn(Genesis.scenarios,requested)?requested:'automation')
  options($('#metric'),Object.keys(metrics),key=>t(...metrics[key]),'unemployment')
  options($('#period'),Object.keys(windows),key=>{
    const [a,b]=windows[key]
    return t('Months '+a+'–'+b,'第 '+a+'–'+b+' 月')
  },'summary')
  describe()
  if(batch)render()
  else if(job)progress()
  else invalidate()
}
function describe(){
  $('#control').textContent=t('Baseline · ','基准 · ')+rule('base')
  $('#alternative').textContent=scenario($('#policy').value)+' · '+rule($('#policy').value)
}
function invalidate(){
  batch=null
  selection=null
  $('#results').hidden=true
  $('#discussion').hidden=true
  if(lesson){
    $('#progress').textContent=$('#forecast input:checked')?'':t('Choose a prediction to unlock the run.','选择预测后即可运行。')
    return
  }
  $('#progress').textContent=t('Run to calculate the new comparison.','请运行实验以计算新的对照结果。')
  describe()
}
function progress(){
  $('#progress').textContent=t('Running pairs','正在运行配对')+' · '+job.pairs.length+' / '+job.count
}
function lock(active){
  if(lesson)$('#forecast').disabled=active||!!batch
  for(const item of $('#experiment').elements)item.disabled=active&&item.id!=='cancel'
  $('#cancel').hidden=!active
}
async function run(){
  if(job||(lesson&&!$('#forecast input:checked')))return
  invalidate()
  const first=$('#first').valueAsNumber,count=$('#count').valueAsNumber,policy=$('#policy').value
  if(!$('#experiment').checkValidity()||first+count-1>2147483647){
    $('#progress').textContent=t('Every seed must fall between 0 and 2,147,483,647.','种子须全部在 0 至 2147483647 之间。')
    return
  }
  const current=job={first,count,policy,pairs:[],money:0,stock:0}
  lock(true)
  try{
    for(let seed=first;seed<first+count;seed++){
      progress()
      await new Promise(resolve=>setTimeout(resolve,12))
      if(job!==current)return
      // A fresh pair shares the seed and monthly draw schedule, never a save or branch.
      const history=key=>Genesis.advance(Genesis.create(seed,key),120*30).history
      const base=history('base'),alt=history(policy)
      for(const rows of [base,alt]){
        if(rows.length!==120)throw Error('Incomplete run')
        rows.forEach((r,i)=>{
          if(r.month!==i+1||r.money_error!==0||r.stock_error!==0)throw Error('Invalid accounts')
          current.money=Math.max(current.money,r.money_error)
          current.stock=Math.max(current.stock,r.stock_error)
        })
      }
      current.pairs.push({seed,base,alt})
    }
    batch=current
    render()
  }catch(error){
    invalidate()
    $('#progress').textContent=t('Run stopped. Check the model and accounts.','运行中止，请核查模型和账目。')+' '+(zh?error.message:modelErrors[error.message]||error.message)
  }finally{
    if(job===current){job=null;lock(false)}
  }
}
function fmt(value,difference=false){
  const unit=metrics[selection.key][2]
  const digits=selection.key==='gini'?4:2
  const display=value.toLocaleString(zh?'zh-CN':'en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits,signDisplay:difference?'exceptZero':'auto'})
  return (unit==='¥'?'¥':'')+display+(unit==='%'?(difference?t(' pp',' 个百分点'):'%'):'')
}
function render(){
  const {first,count,policy,pairs}=batch
  const key=$('#metric').value
  const [start,end]=windows[$('#period').value]
  const avg=rows=>mean(rows.slice(start-1,end).map(r=>r[key]))
  const seeds=pairs.map(p=>{
    const base=avg(p.base),alt=avg(p.alt)
    return {seed:p.seed,base,alt,diff:alt-base}
  })
  const monthly=side=>Array.from({length:120},(_,i)=>mean(pairs.map(p=>p[side][i][key])))
  selection={key,start,end,seeds,base:monthly('base'),alt:monthly('alt')}
  const diff=seeds.map(p=>p.diff)
  $('#progress').textContent=t('Completed','已完成')+' · '+count+t(' seed pairs',' 对种子')+' · '+first+'–'+(first+count-1)+' · '+count*240+t(' simulated months',' 个模拟月')
  $('#baseLabel').textContent=t('Baseline','基准')
  $('#policyLabel').textContent=scenario(policy)
  $('#base').textContent=fmt(mean(seeds.map(p=>p.base)))
  $('#choice').textContent=fmt(mean(seeds.map(p=>p.alt)))
  $('#delta').textContent=fmt(mean(diff),true)
  $('#summary').textContent=t('Alternative minus baseline','对照情景减基准')+' · '+t('Paired range ','配对范围 ')+fmt(Math.min(...diff),true)+t(' to ',' 至 ')+fmt(Math.max(...diff),true)
  $('#audit').textContent=t('Maximum monthly gap across both groups','两组逐月最大守恒误差')+' · '+t('Cash ¥','资金 ¥')+batch.money+' · '+t('Inventory ','库存 ')+batch.stock+t(' units',' 份')
  $('#month').value=end
  $('#results').hidden=false
  if(lesson){
    const prediction=$('#forecast input:checked').nextElementSibling.textContent
    const lower=diff.filter(d=>d<0).length
    $('#finding').textContent=t(
      'Your prediction was “'+prediction+'”. Year 10 cash Gini averaged '+$('#base').textContent+' in the baseline and '+$('#choice').textContent+' with sharing (Δ '+$('#delta').textContent+'). Sharing gave a lower Gini in '+lower+' of '+count+' pairs.',
      '你预测的是“'+prediction+'”。第十年平均现金基尼，基准镇为 '+$('#base').textContent+'，全民分红镇为 '+$('#choice').textContent+'（差值 '+$('#delta').textContent+'）。共 '+count+' 对，其中 '+lower+' 对的全民分红镇基尼更低。')
    $('#discussion').hidden=false
    $('#forecast').disabled=true
    $('#run').hidden=true
  }
  const limit=Math.max(...diff.map(Math.abs))||1
  $('#seeds').replaceChildren(...seeds.map(p=>{
    const row=document.createElement('tr')
    for(const value of [p.seed,fmt(p.base),fmt(p.alt),fmt(p.diff,true)])row.insertCell().textContent=value
    const width=49*Math.abs(p.diff)/limit
    row.insertCell().innerHTML='<svg aria-hidden="true" viewBox="0 0 100 20" preserveAspectRatio="none"><path d="M50 0V20" stroke="#71857a" stroke-width=".4"/><rect y="4" height="12" x="'+(p.diff<0?50-width:50)+'" width="'+width+'" fill="'+(p.diff<0?'#986232':'#157054')+'"/></svg>'
    return row
  }))
  plot()
}
function plot(){
  if(!selection||$('#results').hidden)return
  const {base,alt,start,end,key}=selection
  const svg=$('#chart'),width=svg.clientWidth,height=svg.clientHeight
  const left=metrics[key][2]==='¥'?67:48,right=width-14,bottom=height-26
  const lo=Math.min(...base,...alt),hi=Math.max(...base,...alt),pad=(hi-lo||1)*.06
  const min=Math.max(0,lo-pad),max=hi+pad
  const x=i=>left+(right-left)*i/119,y=v=>bottom-(bottom-14)*(v-min)/(max-min)
  const path=series=>series.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join('')
  svg.setAttribute('aria-label',t(...metrics[key])+' · '+t('Baseline','基准')+' / '+scenario(batch.policy))
  svg.setAttribute('viewBox','0 0 '+width+' '+height)
  let html='<rect x="'+x(start-1)+'" y="8" width="'+(x(end-1)-x(start-1))+'" height="'+(bottom-8)+'" fill="#e6efda"/>'
  const text=(xx,yy,anchor,value)=>'<text x="'+xx+'" y="'+yy+'" text-anchor="'+anchor+'" fill="#455c50" font-size="12">'+value+'</text>'
  for(let i=0;i<5;i++){
    const v=min+(max-min)*i/4
    html+='<path d="M'+left+' '+y(v)+'H'+right+'" stroke="#d6ddcf"/>'
    html+=text(left-8,y(v)+4,'end',v.toFixed(key==='gini'?3:max-min>20?0:2))
  }
  for(const month of width<530?[1,30,60,90,120]:[1,12,24,36,48,60,72,84,96,108,120]){
    html+=text(x(month-1),height-5,'middle',month)
  }
  html+='<path d="'+path(alt)+'" fill="none" stroke="#157054" stroke-width="2.5"/>'
  html+='<path d="'+path(base)+'" fill="none" stroke="#986232" stroke-width="2" stroke-dasharray="6 4"/><g id="marker"></g>'
  svg.innerHTML=html
  const inspect=()=>{
    const i=+$('#month').value-1
    $('#marker').innerHTML='<path d="M'+x(i)+' 8V'+bottom+'" stroke="#344a3e"/>'+
      [base,alt].map((s,n)=>'<circle cx="'+x(i)+'" cy="'+y(s[i])+'" r="4.5" stroke="#fff" fill="'+(n?'#157054':'#986232')+'"/>').join('')
    $('#readout').textContent=t('Month ','第 ')+(i+1)+t('',' 月')+' · '+fmt(base[i])+' → '+fmt(alt[i])+' · Δ '+fmt(alt[i]-base[i],true)
  }
  svg.onpointermove=svg.onpointerdown=e=>{
    const mouse=e.clientX-svg.getBoundingClientRect().left
    $('#month').value=1+Math.round(119*(mouse-left)/(right-left))
    inspect()
  }
  $('#month').oninput=inspect
  inspect()
}
function download(monthly){
  if(!batch||!selection)return
  const {policy,pairs}=batch,{key,start,end,seeds}=selection
  const unit=metrics[key][2]==='%'?'percent':metrics[key][2]==='¥'?'currency':key==='output'?'units':key==='gini'?'coefficient':'index'
  const rows=[['baseline','alternative','seed','month_start','month_end','metric','unit','baseline_mean','alternative_mean','delta','delta_unit','baseline_max_cash_error','alternative_max_cash_error','baseline_max_stock_error','alternative_max_stock_error']]
  pairs.forEach((p,i)=>{
    const add=(a,b,base,alt)=>{
      const max=(side,k)=>Math.max(...p[side].slice(a-1,b).map(m=>m[k]))
      rows.push(['base',policy,p.seed,a,b,key,unit,base,alt,alt-base,unit==='percent'?'percentage_points':unit,
        max('base','money_error'),max('alt','money_error'),max('base','stock_error'),max('alt','stock_error')])
    }
    if(monthly)p.base.forEach((m,j)=>add(m.month,m.month,m[key],p.alt[j][key]))
    else add(start,end,seeds[i].base,seeds[i].alt)
  })
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  link.download=['genesis',policy,key,batch.first,batch.count,monthly?'monthly':start+'-'+end].join('-')+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
$('#experiment').onsubmit=e=>{e.preventDefault();run()}
$('#experiment').oninput=invalidate
$('#cancel').onclick=()=>{job=null;lock(false);invalidate()}
$('#metric').onchange=$('#period').onchange=()=>{if(batch)render()}
$('#language').onclick=()=>{
  zh=!zh
  try{localStorage.setItem('opc-language',t('en','zh'))}catch{}
  language()
}
$('#download').onclick=()=>download(true)
$('#pairsCSV').onclick=()=>download(false)
new ResizeObserver(plot).observe($('#chart'))
if(lesson){
  document.body.classList.add('classroom')
  $('#lesson').hidden=false
  $('#print').onclick=()=>window.print()
  $('#run').disabled=true
  $('#forecast').onchange=()=>{
    $('#run').disabled=false
    $('#progress').textContent=''
  }
}
language()
if(lesson)$('#metric').value='gini'
else run()
