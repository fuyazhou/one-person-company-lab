'use strict'
let zh=false
try{zh=localStorage.getItem('opc-language')==='zh'}catch{}
const t=(en,cn)=>zh?cn:en
const townName=()=>t('Qinghe Town','青禾镇')
const englishScenarios={
  base:'Equal starting cash',ubi:'Universal basic income',automation:'Automation',
  unequal:'Unequal starting cash',tax:'Higher taxes',food:'Food supply shock',education:'Job training',
  trust:'High trust',select_ai:'Limited AI access',all_ai:'Universal AI access',
  shared:'Shared ownership',auto_low:'Moderate automation',ubi_low:'Lower basic income'
}
const scenario=key=>t(englishScenarios[key],Genesis.scenarios[key])
const firmNames={
  青麦农庄:'Wheat Farm',稻香农场:'Rice Farm',河畔公寓:'River Flats',林间民宿:'Forest Inn',
  陶土工坊:'Clay Studio',蓝线织坊:'Blue Loom',露天剧场:'Open Stage',晴空咖啡:'Sunny Café'
}
const surnames={林:'Lin',陈:'Chen',王:'Wang',徐:'Xu',李:'Li',郭:'Guo',周:'Zhou',蔡:'Cai',何:'He',刘:'Liu'}
const givenNames={
  清和:'Qinghe',以安:"Yi'an",远航:'Yuanhang',可欣:'Kexin',思源:'Siyuan',
  子墨:'Zimo',若雨:'Ruoyu',晓岚:'Xiaolan',初阳:'Chuyang',明月:'Mingyue'
}
function nameOf(name){
  if(zh)return name
  if(firmNames[name])return firmNames[name]
  const surname=surnames[name[0]], given=givenNames[name.slice(1)]
  return surname&&given?surname+' '+given:name
}

// Translate the model's log formats only for display. Saved histories stay unchanged.
function activity(text){
  if(zh)return text
  const [month,message]=text.split(' 月 · ')
  if(!message)return text
  const translated=message
    .replace(/^招聘 (\d+) 人，迁居 (\d+) 人，发放补助 (\d+) 元$/,'Hires $1 · Moves $2 · Benefits ¥$3')
    .replace(/^完成职业培训$/,'Completed job training')
    .replace(/^失去工作 · (.+)$/,(_,firm)=>'Lost job at '+nameOf(firm))
    .replace(/^入职 (.+)$/,(_,firm)=>'Joined '+nameOf(firm))
    .replace(/^家人资助 (\d+) 元$/,'Received ¥$1 from family')
    .replace(/^资助家人 (\d+) 元$/,'Gave ¥$1 to family')
    .replace(/^援助 (.+) (\d+) 元$/,(_,person,sum)=>'Gave ¥'+sum+' to '+nameOf(person))
    .replace(/^收到 (.+) (\d+) 元$/,(_,person,sum)=>'Received ¥'+sum+' from '+nameOf(person))
    .replace(/^随家人迁居至 (\d+) 号院$/,'Moved with family to Courtyard $1')
    .replace(/^迁居至 (\d+) 号院$/,'Moved to Courtyard $1')
    .replace(/^当月未购得食物$/,'Could not buy food')
  return 'Month '+month+' · '+translated
}

function dateLabel(year,month,day){
  return t(`Year ${year} · Month ${month} · Day ${day}`,`第 ${year} 年 ${month} 月 ${day} 日`)
}
// Archive keys retain the v1 suffix in both languages. Never parse custom names as HTML.
function saveLabel(label){
  return label.replace(/^(.*) · (.+) · 种子 (\d+) · 第 (\d+) 年 (\d+) 月 (\d+) 日$/,(_,name,policy,seed,y,m,d)=>{
    const key=Object.keys(Genesis.scenarios).find(k=>Genesis.scenarios[k]===policy)
    if(name==='青禾镇'||name==='Qinghe Town')name=townName()
    return [name,key?scenario(key):policy,t('Seed ','种子 ')+seed,dateLabel(y,m,d)].join(' · ')
  })
}
const modelErrors={
  '种子须为 0 到 2147483647 的整数':'Enter a whole number from 0 to 2,147,483,647 for the seed.',
  '情景无效':'Invalid scenario.',
  '资金或库存核验失败':'Cash or inventory check failed.',
  '居民账目异常':'Resident accounts do not balance.',
  '财政账目异常':'Treasury accounts do not balance.',
  '企业账目异常':'Firm accounts do not balance.',
  '交易核验失败':'Transaction check failed.',
  '天数无效':'Invalid number of days.',
  '起点不均须新建世界':'Start a new world to use unequal starting cash.',
  '存档包含无效内容':'This save contains invalid data.',
  '存档不可用':'This save is unavailable.',
  '请先选择存档':'Select a saved world first.'
}
const englishRules={
  base:'Each resident starts with ¥1,000. Each of the eight firms pays dividends to one owner. Wages and dividends are taxed at 12%.',
  ubi:'A monthly payment of ¥18 per resident replaces targeted aid. If funds run short, residents split the remaining balance equally.',
  ubi_low:'A monthly payment of ¥9 per resident replaces targeted aid. If funds run short, residents split the remaining balance equally.',
  automation:'From month 37, productivity rises by 60%. Firms use the higher rate to calculate how many workers to hire.',
  auto_low:'From month 37, productivity rises by 30%. Firms use the higher rate to calculate how many workers to hire.',
  unequal:'Ten residents start with ¥6,000 each. The other 90 split the remaining ¥40,000. Available only in a new world.',
  tax:'Tax on wages and dividends rises from 12% to 24%. Benefits still depend on treasury funds.',
  food:'In months 49–60, both farms operate at half capacity. Sales inform demand forecasts.',
  education:'From month 13, the 20 least skilled residents train each month. Each gains up to 0.025 skill. The treasury pays teachers ¥10 per student until funds run out.',
  trust:'Trust starts at 0.85 when creating or branching a world. It affects hiring, mutual aid and happiness.',
  select_ai:'From month 37, the 20 residents with the highest initial skills gain 25% productivity. AI represents only this assumed boost.',
  all_ai:'From month 37, every resident gains 25% productivity. AI represents only this assumed boost.',
  shared:'The eight firms pool their monthly dividends. All 100 residents share the pool equally and take turns receiving any remainder.'
}
const staticText=[...document.querySelectorAll('[data-zh]')].map(node=>[node,node.textContent])
const ariaText=[...document.querySelectorAll('[data-aria-zh]')].map(node=>[node,node.getAttribute('aria-label')])
function localizePage(){
  document.documentElement.lang=t('en','zh-Hans')
  for(const [node,en] of staticText)node.textContent=t(en,node.dataset.zh)
  for(const [node,en] of ariaText)node.setAttribute('aria-label',t(en,node.dataset.ariaZh))
  const button=document.querySelector('#language')
  button.textContent=t('中文','English')
  button.lang=t('zh-Hans','en')
  const name=document.querySelector('#name')
  if(name&&name.value===name.defaultValue)name.value=name.defaultValue=townName()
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

const rule=key=>t(englishRules[key],rules[key])
