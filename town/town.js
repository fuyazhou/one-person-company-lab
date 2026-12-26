'use strict'
const $=s=>document.querySelector(s), canvas=$('#town'), ctx=canvas.getContext('2d')
let S, tab='overview', resident=0, firm=0, active=false, trend='gini'
let scale=1, shift=[0,0], pointer, hits=[]
const goods=['食物','住房','日用','休闲'], fmt=x=>x.toLocaleString('zh-CN',{maximumFractionDigits:2})
const options=(items,id)=>items.map(([k,v])=>`<option value="${k}" ${id==k?'selected':''}>${v}</option>`).join('')
const line=(k,v)=>`<div class="line"><span>${k}</span><b>${v}</b></div>`
const jump=(key,id,text)=>`<button data-${key}="${id}">${text}</button>`
const person=i=>jump('resident',i,S.people[i].name)
const measures={gini:'现金基尼',unemployment:'失业率 %',happiness:'幸福指数',output:'总产量',shortage:'未购粮率 %',treasury:'财政余额',tax:'税收',transfers:'补助'}
function graph(){
  const data=S.history.slice(-120).map(h=>h[trend]), end=S.month
  if(data.length<2)return '<p>至少结算两个月后显示走势。</p>'
  const hi=Math.max(...data),lo=Math.min(...data)
  const pts=data.map((v,i)=>[i*278/(data.length-1)+1,80-72*(v-lo)/(hi-lo||1)].join(',')).join(' ')
  return `<svg viewBox="0 0 280 86"><path fill="#e2efe1" d="M1 85 L${pts} L279 85Z"/><polyline fill="none" stroke="#247253" stroke-width="2" points="${pts}"/></svg>
  <small>第 ${end-data.length+1}–${end} 月　范围 ${fmt(lo)} – ${fmt(hi)}</small>`
}
function inspect(){
  if(!S)return
  const m=S.metrics,p=S.people[resident],f=S.firms[firm]
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('current',b.dataset.tab==tab))
  let body=''
  if(tab=='overview'){
    body=`<h2>青禾镇 <small>· 100 人</small></h2>`+
      line('当前情景',Genesis.scenarios[S.policy])+line('现金基尼',m.gini.toFixed(3))+
      line('前 10% 现金份额',fmt(m.top10*100)+'%')+line('失业率',S.month?m.unemployment+'%':'尚未招聘')+
      line('幸福指数',fmt(m.happiness)) +line('未购粮人数',m.shortage)+
      `<select aria-label="历史指标" id="measure">${options(Object.entries(measures),trend)}</select>`+graph()+
      '<h3>月度流水 · 元</h3>'+line('工资 / 分红',fmt(m.wages)+' / '+fmt(m.dividends))+
      line('消费 / 税收',fmt(m.consumption)+' / '+fmt(m.tax))+line('补助 / 培训',fmt(m.transfers)+' / '+fmt(m.education))+
      line('居民余额',fmt(m.resident_cash))+line('企业余额',fmt(m.firm_cash))+line('财政余额',fmt(m.treasury))+
      '<h3>资源流 · 份</h3>'+line('产出 / 售出',m.output+' / '+m.sold)+line('损耗 / 库存',m.wasted+' / '+m.stock)+
      '<h3>镇务记录</h3>'+S.events.slice(-4).reverse().map(x=>'<p>'+x+'</p>').join('')
  }else if(tab=='resident'){
    body=`<select aria-label="居民名册" id="roster">${options(S.people.map(x=>[x.id,(x.id+1)+' · '+x.name]),resident)}</select>
    <h2>${p.name} <small>· ${p.age+Math.floor(S.month/12)} 岁</small></h2>`+
      line('居住地',(p.home+1)+' 号院')+line('家人',person(p.id^1))+
      line('工作',p.job<0?'待业':jump('firm',p.job,S.firms[p.job].name))+
      line('持有分红权',S.policy=='shared'?'全镇共持':S.firms.find(f=>f.owner==p.id)?.name||'无')+
      line('现金余额',fmt(p.cash))+line('税后收入（含补助）',fmt(p.income))+
      line('缴税 / 消费',p.tax+' / '+p.spent)+line('净赠与 / 净储蓄',p.gifts+' / '+p.saved)+
      line('消费项目',p.basket.map(i=>goods[i]).join(' · ')||'无')+line('幸福指数',fmt(p.happy))+
      '<h3>能力与偏好</h3>'+line('技能 / AI',fmt(p.skill)+' / '+(p.ai?'有':'无'))+
      line('节俭 / 进取',fmt(p.thrift)+' / '+fmt(p.ambition))+line('社交 / 信任',fmt(p.social)+' / '+fmt(p.trust))+
      '<h3>关系与好感</h3>'+p.friends.map(([k,v])=>jump('resident',k,S.people[k].name+' '+v)).join('')+
      '<h3>近期记忆</h3>'+p.memory.slice().reverse().map(x=>'<p>'+x+'</p>').join('')
  }else if(tab=='firm'){
    body=`<select aria-label="企业名录" id="factory">${options(S.firms.map(x=>[x.id,x.name]),firm)}</select><h2>${f.name}</h2>`+
      line('分红权',S.policy=='shared'?'全镇共持':person(f.owner))+line('产品 / 下月单价',goods[f.sector]+' / '+f.price)+
      line('现金',fmt(f.cash))+line('收入 / 工资',f.revenue+' / '+f.wages)+line('利润 / 分红',f.profit+' / '+f.dividend)+
      line('产出 / 销量',f.made+' / '+f.sold)+line('损耗 / 余量',f.loss+' / '+f.stock)+
      '<h3>累计核算</h3>'+line('产出 − 售出 − 损耗',f.produced+' − '+f.consumed+' − '+f.wasted+' = '+f.stock)+
      '<h3>员工 · '+f.employees.length+' 人</h3>'+f.employees.map(person).join('')
  }else{
    body=study()
  }
  $('article').innerHTML=body
}
function select(type,id){
  tab=type
  if(type=='resident')resident=+id
  if(type=='firm')firm=+id
  inspect()
  $('aside').scrollTop=0
  if(innerWidth<=790)$('aside').scrollIntoView({behavior:'smooth'})
}
const rules = {
  base:'每人起始现金 1,000 元，8 家企业各向一位持有人分红，工资与分红税率为 12%。',
  ubi:'以每月每人 18 元的普遍补助替代定向救助。财政不足时按余额均分。',
  ubi_low:'以每月每人 9 元的普遍补助替代定向救助。财政不足时按余额均分。',
  automation:'第 37 月起工效提高 60%，企业按提高后的工效计算岗位数。',
  auto_low:'第 37 月起工效提高 30%，企业按提高后的工效计算岗位数。',
  unequal:'10 人各有 6,000 元，其余 90 人分配余下的 40,000 元。仅新建时可用。',
  tax:'工资与分红税率从 12% 提到 24%，补助仍受财政约束。',
  food:'第 49 至 60 月两家农场产能减半，需求预期随销量变化。',
  education:'第 13 月起每月培训技能最低的 20 人。每人技能增加 0.025，财政向教师支付 10 元，余额不足时停止。',
  trust:'初始信任度或分支时的信任度设为 0.85，影响求职、互助与幸福评分。',
  select_ai:'第 37 月起，初始技能最高的 20 人工效提高 25%。AI 仅代表生产率假设。',
  all_ai:'第 37 月起，所有人的工效提高 25%。AI 仅代表生产率假设。',
  shared:'8 家企业合并当月分红，100 人均分，余数轮流分配。'
}

let period='summary'
function study(){
  const last=S.history.slice(-12)
  const live=last.length ? fmt(last.reduce((sum,h)=>sum+h[trend],0)/last.length) : '尚未结算'
  const heading='<h2>浏览器模拟 <small>· JavaScript</small></h2>'+
    line(Genesis.scenarios[S.policy],'种子 '+S.seed)+
    '<p class="study-intro">'+rules[S.policy]+'</p>'+
    '<select aria-label="比较指标" id="measure">'+options(Object.entries(measures),trend)+'</select>'+
    line(last.length?'近 '+last.length+' 月均值':'本地进度',live)+
    '<p>上方只统计当前世界，含分支前的历史。模拟按规则运行，不会调用 AI 服务。</p>'
  if(typeof pythonBaseline==='undefined')return heading+'<p>Python 基准数据未加载。</p>'
  const stats=pythonBaseline[period]
  return heading+'<h3>Python 配对实验 · 固定基准</h3>'+
    '<p>13 个情景各运行 20 个相同种子（101–120）。下表展示各组月均值，另列相对等现金起点的配对差和 95% 区间。</p>'+
    '<select aria-label="实验时段" id="period">'+options([['summary','第十年 · 第 109–120 月'],['shock','粮食冲击期 · 第 49–60 月']],period)+'</select>'+
    line('实验指标',measures[trend])+'<div id="results">'+
    Object.entries(stats).map(([k,v])=>{
      const a=v[trend]
      return line(Genesis.scenarios[k],a.mean.toFixed(3))+(k==='base'?'':'<small>差 '+a.delta.toFixed(3)+'（'+a.ci95.map(x=>x.toFixed(3)).join(' 至 ')+'）</small>')
    }).join('')+'</div><h3>如何解读</h3>'+
    '<p>先对每个种子的 12 个月取平均，再对种子等权平均。配对差的区间只反映种子变动。共持企业是试跑后增加的探索组。</p>'+
    '<p>现金基尼只计居民现金。未购粮可能来自缺钱或缺货。每人每类每月限购一份，企业按销量调整岗位。结果仅适用于本模型，不能推断现实政策效果。</p>'
}

function render(){
  $('#clock').textContent=calendar(S)
  $('#tag').textContent=Genesis.scenarios[S.policy]+'　种子 '+S.seed+'　已结算 '+S.month+' 月'
  $('#status').innerHTML='<b>✓ 守恒核验</b><span>资金差 '+S.metrics.money_error+' 元　库存差 '+S.metrics.stock_error+' 份</span><span>总额 139,000 元</span><span class="grow"></span><span>本地模拟 · JavaScript</span>'
  inspect()
}
function calendar(t){
  return '第 '+(Math.floor(t.month/12)+1)+' 年 '+(t.month%12+1)+' 月 '+(t.day+1)+' 日'
}
const prefix='genesis.town.v1.', current=prefix+'current', archive=prefix+'save.'
function notice(text){
  $('#notice').hidden=!text
  $('#notice').textContent=text
}
function persist(){
  try{
    localStorage.setItem(current,JSON.stringify(S))
    notice('')
  }catch{
    notice('浏览器无法保存进度。请检查站点存储权限或可用空间，刷新可能丢失进度。')
  }
}
function restore(key){
  // Only generated simulation strings enter the inspector. User-supplied slot
  // names are stored separately and displayed with the native Option API.
  const data=JSON.parse(localStorage.getItem(key),(name,v)=>{
    if(typeof v==='string' && /[<>&"']/.test(v))throw Error('存档包含无效内容')
    return v
  })
  if(!data || !Object.hasOwn(Genesis.scenarios,data.policy) || !Number.isInteger(data.seed) ||
    !Array.isArray(data.history) || !data.metrics)throw Error('存档不可用')
  Genesis.audit(data)
  return data
}
function slots(selected){
  const select=$('#slot')
  select.replaceChildren()
  $('#save').disabled=false
  try{
    for(const key of Object.keys(localStorage).filter(k=>k.startsWith(archive)).sort().reverse()){
      const label=key.slice(archive.length).split('|').slice(1).join('|')
      select.add(new Option(label,key))
    }
    if(selected)select.value=selected
  }catch{
    $('#save').disabled=true
    $('#saved').textContent='浏览器已禁用站点存储'
  }
  $('#remove').disabled=$('#load').disabled=$('#branch').disabled=!select.length
}
function update(action,params={}){
  try{
    const slot=$('#slot').value
    if(action==='save'){
      const name=$('#name').value.trim()||'青禾镇'
      const label=[name,Genesis.scenarios[S.policy],'种子 '+S.seed,calendar(S)].join(' · ')
      const key=archive+Date.now()+'|'+label
      localStorage.setItem(key,JSON.stringify(S))
      slots(key)
      $('#saved').textContent='已另存'
      return
    }
    if(action==='remove'){
      if(slot.startsWith(archive) && confirm('删除所选存档？当前世界将保持不变。')){
        localStorage.removeItem(slot)
        slots()
        $('#saved').textContent='已删除'
      }
      return
    }
    let next
    if(action==='step'){
      next=Genesis.advance(structuredClone(S),params.days)
    }else if(action==='reset'){
      if(!$('#seed').reportValidity())return
      next=Genesis.create($('#seed').valueAsNumber,$('#policy').value)
    }else{
      if(!slot.startsWith(archive))throw Error('请先选择存档')
      next=restore(slot)
      if(action==='branch')Genesis.branch(next,$('#policy').value)
    }
    S=next
    if(action!=='step')$('dialog').close()
    render()
    persist()
  }catch(e){
    pause()
    alert(action==='save'?'保存失败，请检查浏览器的存储权限或可用空间。':e.message)
  }
}
function pause(){
  active=false
  $('#play').textContent='▶ 运行'
}
$('#play').onclick=()=>{if(active)pause();else{active=true;$('#play').textContent='Ⅱ 暂停'}}
setInterval(()=>{if(active)update('step',{days:+$('#speed').value})},1000)
document.addEventListener('click',e=>{
  const d=e.target.dataset
  if(d.days){pause();update('step',{days:+d.days})}
  if(d.tab)select(d.tab,d.tab=='firm'?firm:resident)
  if(d.resident)select('resident',d.resident)
  if(d.firm)select('firm',d.firm)
})
document.addEventListener('change',e=>{
  const v=e.target.value
  if(e.target.id=='roster')select('resident',v)
  if(e.target.id=='factory')select('firm',v)
  if(e.target.id=='period'){period=v;inspect()}
  if(e.target.id=='measure'){trend=v;inspect()}
})
$('#policy').onchange=()=>$('#rule').textContent=rules[$('#policy').value]
$('#world').onclick=()=>{
  pause()
  $('#policy').innerHTML=options(Object.entries(Genesis.scenarios),S.policy)
  $('#policy').onchange()
  $('#seed').value=S.seed
  $('#saved').textContent=''
  slots()
  $('dialog').showModal()
}
for(const k of ['reset','load','save','branch','remove'])$('#'+k).onclick=()=>update(k)

// All scenery and sprites are drawn from elementary shapes. Coordinates are in world pixels.
const W=1040,H=690
const scene=document.createElement('canvas')
scene.width=W+1024;scene.height=H+1024
let c=scene.getContext('2d')
let rng=327
function rand(n){rng=(rng*16807)%2147483647;return Math.floor(rng/2147483647*n)}
function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
function label(text,x,y,color='#fff8de',size=14){
  c.fillStyle=color;c.font='bold '+size+'px system-ui';c.textAlign='center';c.fillText(text,x,y)
}
function tree(x,y){
  box(x-12,y-4,36,6,'#6d9f64');box(x-3,y-16,7,17,'#905539')
  box(x-15,y-32,30,20,'#326a4a');box(x-10,y-41,20,33,'#378052')
  box(x-13,y-34,21,16,'#559d4b');box(x-8,y-41,13,15,'#81b550')
  box(x-11,y-29,5,6,'#b1cf61')
}
const roofs=['#ae5543','#367a76','#b98234','#4c658b','#96586d']
function building(x,y,id,shop=false){
  const w=shop?66:31,h=shop?59:31,r=roofs[id%5]
  box(x-w-3,y-4,2*w+14,10,'#6f9e5c')
  box(x-w,y-h,w*2,h,'#8d6847')
  box(x-w+3,y-h,w*2-6,h-5,'#ffdda0')
  box(x-w+4,y-h,w*2-8,8,'#c59969')
  box(x-8,y-23,16,23,'#784c39')
  box(x-5,y-20,10,19,'#a46844')
  box(x+1,y-11,3,3,'#ffdd8f')
  for(const side of [-1,1]){
    const a=x+side*(shop?38:18)
    box(a-(shop?16:6),y-24,shop?32:12,16,'#785c42')
    box(a-(shop?14:4),y-22,shop?28:8,12,'#628c94')
    box(a-(shop?13:4),y-22,shop?24:6,4,'#c6edf1')
    box(a,y-22,2,12,'#fae0a6')
  }
  box(x+w-18,y-h-24,10,19,'#805448')
  for(let k=0;k<5;k++){
    box(x-w-5+k*4,y-h-k*5,w*2+10-k*8,6,k==0?'#6d483c':r)
    if(k==4)box(x-w+11,y-h-21,w*2-22,3,'#f3b274')
  }
  if(shop){
    box(x-53,y-56,106,23,'#3b4d43');label(S.firms[id].name,x,y-39)
    for(let k=0;k<12;k++)box(x-60+10*k,y-33,10,7,k%2?'#ffedc2':r)
    for(let k of [-1,1]){box(x+52*k-6,y-10,12,10,'#a55c37');box(x+52*k-8,y-16,16,8,'#468253')}
  }
}
function home(i){return [146+i%10*90,i<10?116:626]}
function shop(i){return [251+i%4*211,i<4?282:465]}
function drawTown(){
  c.translate(512,512)
  box(-512,-512,W+1024,H+1024,'#9dc779')
  for(let i=0;i<16000;i++)box(rand(W+1024)-512,rand(H+1024)-512,rand(5)+1,3,i%2?'#8dbd70':'#acd582')
  for(let i=0;i<1850;i++){
    const x=rand(W+1024)-512,y=rand(H+1024)-512
    if((x<-42||x>W+6||y<0||y>H+50)&&!(x<0&&y>293&&y<403))tree(x,y)
  }
  box(-512,315,512,38,'#ebcb8b')
  for(let y=-516;y<H+516;y+=6){
    if(y>=0&&y<H)continue
    let x=41+Math.sin(y/53)*19
    box(x-40,y,80,6,'#f5d790');box(x-34,y,68,6,'#3b9eab');box(x-29,y,58,6,'#66c4c2')
  }
  for(let i=0;i<5000;i++)box(rand(W),rand(H),rand(7)+1,rand(4)+1,['#8dbd70','#acd582','#92bf69'][i%3])
  for(let y=0;y<H;y+=6){
    let x=41+Math.sin(y/53)*19
    box(x-47,y,94,6,'#80ad6b');box(x-40,y,80,6,'#f5d790')
    box(x-34,y,68,6,'#3b9eab');box(x-29,y,58,6,'#66c4c2')
    box(x-24+rand(38),y,rand(11),2,'#b2e5ce')
  }
  for(let y of [152,335,519]){
    box(82,y-20,919,43,'#bf9c60');box(82,y-19,919,39,'#ebcb8b')
    for(let k=0;k<85;k++)box(100+rand(880),y-16+rand(31),5,3,'#dcba7b')
  }
  for(let x of [110,356,568,778,985]){
    box(x-16,153,32,367,'#ebcb8b')
    for(let y of [152,335,519])for(let k=-2;k<=2;k++)box(x+k*7,y-11,4,22,'#fff0c7')
  }
  for(let i=0;i<20;i++){
    let [x,y]=home(i)
    box(x-8,y-91*(i>=10),16,i<10?22:98,'#e5c285')
    tree(x+43,y+4);building(x,y,i)
  }
  for(let i=0;i<8;i++){
    const [x,y]=shop(i)
    box(x-16,y,32,36,'#e5c285')
    for(let k=-1;k<=1;k+=2){
      tree(x+83*k,y-23)
      for(let j=0;j<3;j++)box(x+77*k+j*6,y+11,4,4,j==0?'#fff2c1':'#ea774c')
    }
    building(x,y,i,true)
  }
  for(let i=0;i<39;i++){tree(65+rand(980),20+rand(29));tree(60+rand(990),666+rand(36))}
  for(let i=0;i<19;i++)box(i*7,319,6,33,'#af734d')
  for(let y of [315,350])box(0,y,135,5,'#724f40')
  for(let i=0;i<11;i++)tree(1018,135+i*39)
}
function walk(p,time){
  const [x,y]=home(p.home),[a,b]=shop(p.job>=0?p.job:p.id%8)
  const row=p.home<10?152:519,row2=p.job<0?335:(p.job<4?335:519)
  const cross=[110,356,568,778,985][Math.round((a-150)/209)]
  const offset=(p.id%5-2)*5
  const path=[[x+offset,row],[cross+offset,row],[cross+offset,row2],[a+offset*2,row2]]
  let q=(time/30+p.id*.173)%1
  q=(q<.5?q:1-q)*6
  const s=Math.min(2,Math.floor(q)),part=q-s
  return [path[s][0]*(1-part)+path[s+1][0]*part,path[s][1]*(1-part)+path[s+1][1]*part+offset]
}
function human(p,x,y,t){
  const step=Math.sin(t*8+p.id)>0?2:0
  if(tab=='resident'&&resident===p.id){
    box(x-8,y-35,16,4,'#fffcab');box(x-5,y-31,10,4,'#ffdf58');box(x-2,y-27,4,4,'#ffdf58')
  }
  box(x-6,y-1,15,3,'#79553c65')
  box(x-4,y-6,3,6-step,'#3e3e58');box(x+1,y-6,3,4+step,'#3e3e58')
  box(x-5,y-13,10,8,['#1d7289','#ad433b','#336646','#794a8b','#d18623'][p.id%5])
  box(x-4,y-20,9,9,['#ffd5a6','#d09469','#ebbf8e'][p.id%3])
  box(x-5,y-21,11,4,p.id%2?'#483031':'#73442b');box(x-5,y-17,3,4,'#56372c');box(x+2,y-16,2,2,'#342934')
}
function view(){
  const w=canvas.clientWidth,h=canvas.clientHeight,z=Math.min(w/W,h/H)*scale
  return [z,(w-W*z)/2+shift[0],(h-H*z)/2+shift[1]]
}
let lastDraw=0
function frame(ms){
  requestAnimationFrame(frame)
  if(!S||ms-lastDraw<40)return
  lastDraw=ms
  const dpr=Math.min(devicePixelRatio,2),w=canvas.clientWidth,h=canvas.clientHeight,t=ms/1000
  if(canvas.width!=Math.round(w*dpr)||canvas.height!=Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  }
  c=ctx;c.setTransform(dpr,0,0,dpr,0,0)
  box(0,0,w,h,'#99c476')
  const [z,l,u]=view()
  c.translate(l,u);c.scale(z,z);c.imageSmoothingEnabled=false
  c.drawImage(scene,-512,-512)
  hits=[]
  S.firms.forEach((f,i)=>{
    const [x,y]=shop(i)
    hits.push({x:x-67,y:y-80,w:134,h:80,id:i,type:'firm',name:f.name})
    if(tab=='firm'&&firm==i){c.strokeStyle='#fff8bc';c.lineWidth=4;c.strokeRect(x-70,y-84,140,87)}
  })
  S.people.map(p=>[p,...walk(p,t)]).sort((a,b)=>a[2]-b[2]).forEach(([p,x,y])=>{
    human(p,x,y,t)
    hits.push({x:x-8,y:y-23,w:16,h:25,type:'resident',id:p.id,name:p.name})
  })
  const night=Math.max(0,Math.cos((t/45+S.day/30)*Math.PI*2+Math.PI))
  if(night){
    c.setTransform(dpr,0,0,dpr,0,0);box(0,0,w,h,'rgba(19,29,76,'+night*.52+')')
    c.translate(l,u);c.scale(z,z)
    for(let i=0;i<20;i++){const [x,y]=home(i);box(x+14,y-22,8,12,'rgba(255,225,119,'+night+')')}
    for(let i=0;i<8;i++){const [x,y]=shop(i);box(x+25,y-21,26,10,'rgba(255,226,135,'+night+')')}
  }
}
function hit(e){
  const r=canvas.getBoundingClientRect(),[z,l,u]=view()
  const x=(e.clientX-r.left-l)/z,y=(e.clientY-r.top-u)/z
  return hits.findLast(h=>x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h)
}
canvas.onpointerdown=e=>{
  pointer=[e.clientX,e.clientY,...shift,hit(e)]
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(pointer){shift=[pointer[2]+e.clientX-pointer[0],pointer[3]+e.clientY-pointer[1]];return}
  const h=hit(e),tip=$('#tip')
  tip.hidden=!h
  canvas.style.cursor=h?'pointer':'grab'
  if(h){tip.textContent=h.name;tip.style.left=Math.min(e.offsetX+12,canvas.clientWidth-100)+'px';tip.style.top=Math.max(0,e.offsetY-38)+'px'}
}
canvas.onpointerup=e=>{
  if(!pointer)return
  let [x,y,,,h]=pointer
  if(h&&Math.hypot(x-e.clientX,y-e.clientY)<6)select(h.type,h.id)
  pointer=null
}
canvas.onpointercancel=()=>pointer=null
canvas.onpointerleave=()=>$('#tip').hidden=true
function zoom(k,x=0,y=0){
  const next=Math.min(4,Math.max(1,scale*k))
  shift=[x-(x-shift[0])*next/scale,y-(y-shift[1])*next/scale]
  scale=next
  if(scale==1)shift=[0,0]
}
canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.2:1/1.2,e.offsetX-canvas.clientWidth/2,e.offsetY-canvas.clientHeight/2)}
$('#minus').onclick=()=>zoom(.75)
$('#plus').onclick=()=>zoom(1.3)
$('#fit').onclick=()=>zoom(0)
try {
  if(localStorage.getItem(current)) S=restore(current)
} catch {
  notice('无法读取浏览器进度，已打开示例。请检查站点存储权限或读取手动存档。')
}
if(!S)S=Genesis.advance(Genesis.create(),30)
render()
drawTown()
requestAnimationFrame(frame)
