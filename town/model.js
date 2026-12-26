'use strict'
// All monetary values and stocks are integers. Month 0 is the opening balance sheet.
const Genesis = (() => {
  const scenarios = {
    base:'等现金起点', ubi:'全民基本收入', automation:'自动化', unequal:'起点不均',
    tax:'提高税率', food:'粮食冲击', education:'职业教育', trust:'高信任',
    select_ai:'少数人使用 AI', all_ai:'全民使用 AI', shared:'共持企业',
    auto_low:'温和自动化', ubi_low:'低额基本收入'
  }
  const firms = ['青麦农庄','稻香农场','河畔公寓','林间民宿','陶土工坊','蓝线织坊','露天剧场','晴空咖啡']
  const surnames = '林陈王徐李郭周蔡何刘'
  const names = '清和 以安 远航 可欣 思源 子墨 若雨 晓岚 初阳 明月'.split(' ')
  const prices = [27,28,29,31], target = [51,51,43,34]
  const sum = (a, f) => a.reduce((v,x,i) => v + f(x,i), 0)
  const clamp = (x,min=0,max=1) => Math.max(min,Math.min(x,max))
  const check = (ok, label) => { if (!ok) throw Error(label) }

  // Compensated float sums and round-half-even for Python-compatible reporting.
  function preciseSum(items, value) {
    let total = 0, tail = 0
    for (const item of items) {
      const x = value(item), next = total+x
      tail += Math.abs(total)>=Math.abs(x) ? (total-next)+x : (x-next)+total
      total = next
    }
    return total+tail
  }
  function rounded(x,digits) {
    // A binary float exactly halfway at this decimal precision has an odd
    // numerator over 2^(digits+1). Multiplication by 5^digits preserves mod 4.
    if ((x*2**(digits+1))%4===1) return Math.floor(x*10**digits)/10**digits
    return +x.toFixed(digits)
  }

  // MT19937 with integer words in little-endian order. The 53-bit draws and
  // rejection sampling keep each month's random budget aligned with Python.
  function stream(seed) {
    const words = [seed >>> 0]
    if (seed >= 2**32) words.push(Math.floor(seed / 2**32))
    const a = new Uint32Array(624)
    a[0] = 19650218
    const mix = (x,b) => Math.imul(x ^ (x >>> 30), b)
    for (let i=1;i<624;i++) a[i] = mix(a[i-1],1812433253) + i
    let i = 1
    for (let n=0;n<1247;n++) {
      const j = n % words.length
      a[i] = n < 624 ? (a[i] ^ mix(a[i-1],1664525)) + words[j] + j
                     : (a[i] ^ mix(a[i-1],1566083941)) - i
      if (++i === 624) { a[0] = a[623]; i = 1 }
    }
    a[0] = 0x80000000
    let cursor = 624
    function word() {
      if (cursor === 624) {
        for (let k=0;k<624;k++) {
          const v = (a[k] & 0x80000000) | (a[(k+1)%624] & 0x7fffffff)
          a[k] = a[(k+397)%624] ^ (v >>> 1) ^ ((v & 1) ? 0x9908b0df : 0)
        }
        cursor = 0
      }
      let y = a[cursor++]
      y ^= y >>> 11
      y ^= (y << 7) & 0x9d2c5680
      y ^= (y << 15) & 0xefc60000
      return (y ^ (y >>> 18)) >>> 0
    }
    const draw = () => ((word() >>> 5) * 2**26 + (word() >>> 6)) / 2**53
    function below(n) {
      let k
      do { k = word() >>> Math.clz32(n) } while (k >= n)
      return k
    }
    function sample(items,count) {
      // Our only partial samples are 8 and 10 of 100.
      if (count < items.length) {
        const selected = new Set()
        while (selected.size < count) selected.add(items[below(items.length)])
        return [...selected]
      }
      const pool = items.slice()
      return items.map(() => {
        const at = below(pool.length), item = pool[at]
        pool[at] = pool[pool.length-1]
        pool.pop()
        return item
      })
    }
    return {draw,below,sample}
  }

  function validate(seed,policy) {
    check(Number.isInteger(seed) && seed >= 0 && seed <= 2147483647,'种子须为 0 到 2147483647 的整数')
    check(typeof policy === 'string' && Object.hasOwn(scenarios,policy),'情景无效')
  }
  function create(seed=101,policy='base') {
    validate(seed,policy)
    const {draw,below,sample} = stream(seed)
    const people = Array.from({length:100},(_,id) => ({
      id, name:surnames[Math.floor(id/10)] + names[id%10], family:Math.floor(id/2),
      age:20+below(31), cash:1000, job:-1, home:Math.floor(id/2)%20,
      skill:draw(), thrift:draw(), social:draw(), ambition:draw(), trust:policy==='trust'?.85:.5,
      happy:65, memory:[], friends:[[(id+1)%100,50],[(id+99)%100,50]],
      ai:false, gifts:0, income:0, spent:0, tax:0, saved:0, months_out:0, basket:[]
    }))
    const ids = people.map(p=>p.id)
    const owners = sample(ids,8), wealthy = sample(ids,10)
    if (policy==='unequal') {
      let extra = 40
      for (const p of people) p.cash = wealthy.includes(p.id) ? 6000 : 444 + (extra-- > 0)
    }
    const town = {
      seed, policy, month:0, day:0, history:[], events:[], changes:[[0,policy]], treasury:15000,
      early:people.slice().sort((a,b)=>b.skill-a.skill).slice(0,20).map(p=>p.id), people,
      firms:firms.map((name,id) => {
        const sector = Math.floor(id/2)
        return {id,name,sector,cash:3000,owner:owners[id],price:prices[sector],stock:0,sold:0,made:0,
          loss:0,revenue:0,profit:0,dividend:0,wages:0,employees:[],demand:target[sector],
          produced:0,consumed:0,wasted:0}
      })
    }
    town.metrics = summarize(town,0,0,0)
    return town
  }

  function audit(t) {
    const balances = [t.treasury,...t.people.map(p=>p.cash),...t.firms.map(f=>f.cash)]
    const money_error = Math.abs(sum(balances,v=>v)-139000)
    const stock_error = sum(t.firms,f=>Math.abs(f.produced-f.consumed-f.wasted-f.stock))
    check(t.people.length===100 && t.firms.length===8 && !money_error && !stock_error &&
      balances.concat(t.firms.map(f=>f.stock)).every(v=>Number.isSafeInteger(v) && v>=0),
      '资金或库存核验失败')
    return {money_error,stock_error}
  }

  function summarize(t,transfers,moves,education) {
    const {people, firms} = t
    const cash = people.map(p=>p.cash).sort((a,b)=>a-b)
    const total = sum(cash,x=>x)
    return {
      month:t.month, gini:total ? sum(cash,(x,i)=>(2*i-99)*x)/(100*total) : 0,
      top10:total ? sum(cash.slice(-10),x=>x)/total : 0,
      unemployment:sum(people,p=>p.job<0), happiness:rounded(preciseSum(people,p=>p.happy)/100,4),
      shortage:t.month ? sum(people,p=>!p.basket.includes(0)) : 0,
      output:sum(firms,f=>f.made), tax:sum(people,p=>p.tax), treasury:t.treasury, transfers,education,moves,
      wages:sum(firms,f=>f.wages), dividends:sum(firms,f=>f.dividend), wasted:sum(firms,f=>f.loss),
      sold:sum(firms,f=>f.sold), stock:sum(firms,f=>f.stock), consumption:sum(people,p=>p.spent),
      resident_cash:total, firm_cash:sum(firms,f=>f.cash), ...audit(t)
    }
  }

  function settle(t) {
    const {people, firms, policy} = t
    const m = ++t.month
    const {draw,sample} = stream(t.seed*100000+m)
    const noise = people.map(draw), queue = sample(people,100), contacts = sample(people,100)
    const buys = people.map(()=>Array.from({length:6},draw))
    const opening = t.treasury, balances = people.map(p=>p.cash), capital = firms.map(f=>f.cash)
    const prev = people.map(p=>p.job)
    function log(p,text) {
      p.memory.push(m+' 月 · '+text)
      if (p.memory.length>12) p.memory.shift()
    }
    function earn(p,gross) {
      const tax = Math.floor(gross*(policy==='tax'?24:12)/100)
      p.tax += tax
      t.treasury += tax
      p.income += gross-tax
      p.cash += gross-tax
    }
    for (const p of people) {
      p.job = -1
      p.income = p.spent = p.tax = p.gifts = 0
      p.basket = []
      p.ai = m>=37 && (policy==='all_ai' || (policy==='select_ai' && t.early.includes(p.id)))
    }
    let trained = 0
    if (policy==='education' && m>=13) {
      const order = people.slice().sort((a,b)=>a.skill-b.skill)
      for (let i=0;i<20 && t.treasury>=10;i++) {
        const teacher = order[99-i%5], pupil = order[i]
        t.treasury -= 10
        teacher.cash += 10
        teacher.income += 10
        trained += 10
        pupil.skill = Math.min(1,pupil.skill+.025)
        log(pupil,'完成职业培训')
      }
    }
    // Hiring and production
    const auto = m<37 ? 1 : policy==='automation' ? 1.6 : policy==='auto_low' ? 1.3 : 1
    const slots = firms.map(f=>{
      f.employees = []
      f.wages = 0
      const units = Math.max(0,f.demand-f.stock*.7)
      return Math.min(15,Math.ceil(units/(4.35*auto)),Math.floor(f.cash/104))
    })
    const score = people.map(p=>.44*p.skill+.12*p.ambition+.15*(prev[p.id]>=0)+
      .55*noise[p.id]+.10*p.trust*(p.friends.length>2))
    for (const p of people.slice().sort((a,b)=>score[b.id]-score[a.id])) {
      const old = prev[p.id]
      let j = slots[old]>0 ? old : -1
      if (j<0 && slots.some(Boolean)) {
        if (p.trust>.52) {
          for (const [id] of p.friends) {
            if (slots[prev[id]]>0) { j = prev[id]; break }
          }
        }
        if (j<0) {
          const value = slots.map((n,k)=>n*10-Math.abs(p.home%4-k%4))
          j = value.indexOf(Math.max(...value))
        }
      }
      if (j<0) {
        p.months_out++
        if (old>=0) log(p,'失去工作 · '+firms[old].name)
        continue
      }
      const f = firms[j]
      if (old!==j) log(p,'入职 '+f.name)
      p.job = j
      p.months_out = 0
      slots[j]--
      f.employees.push(p.id)
      const wage = rounded(88+16*p.skill,0)
      f.cash -= wage
      f.wages += wage
      earn(p,wage)
      p.skill = Math.min(1,p.skill+.0006*p.ambition)
    }
    for (const f of firms) {
      const factor = policy==='food' && m>=49 && m<=60 && f.sector===0 ? .5 : 1
      const power = preciseSum(f.employees,i=>(3.65+1.15*people[i].skill)*(people[i].ai?1.25:1))
      f.made = Math.floor(auto*factor*power+draw())
      f.stock += f.made
      f.produced += f.made
      f.sold = 0
    }

    // Fiscal transfers, purchases and dividends
    const ubi = policy==='ubi' || policy==='ubi_low'
    const recipients = ubi ? people : people.filter(p=>p.job<0 && p.cash<1200)
    const n = Math.max(1,recipients.length)
    const funds = sum(people,p=>p.tax)+clamp(t.treasury-15000,0,200)
    const goal = ubi ? (policy==='ubi'?18:9) : Math.min(60,Math.floor(funds/n))
    const amount = Math.min(goal,Math.floor(t.treasury/n)), transfers = amount*recipients.length
    t.treasury -= transfers
    for (const p of recipients) { p.cash += amount; p.income += amount }
    for (const p of queue) {
      for (let s=0;s<4;s++) {
        const pick = buys[p.id][s]
        if (s>=2 && (p.cash<75+100*p.thrift || pick>(s===2?1.02:.87)-.32*p.thrift)) continue
        let a = firms[s*2], b = firms[s*2+1]
        if (a.price>b.price || (a.price===b.price && pick<.5)) [a,b] = [b,a]
        const f = a.stock ? a : b
        if (!f.stock || p.cash<f.price) continue
        p.cash -= f.price
        p.spent += f.price
        p.basket.push(s)
        f.cash += f.price
        f.stock--
        f.sold++
        f.consumed++
      }
    }
    for (const f of firms) {
      const s = f.sector, unsold = f.stock
      f.revenue = f.sold*f.price
      f.profit = f.revenue-f.wages
      f.dividend = Math.max(0,Math.min(f.cash-3000,f.profit))
      f.cash -= f.dividend
      if (policy!=='shared') earn(people[f.owner],f.dividend)
      f.loss = Math.ceil(unsold*[.4,1,.05,1][s])
      f.stock -= f.loss
      f.wasted += f.loss
      f.demand = .65*f.demand+.35*Math.min(target[s]+5,f.sold+3)
      f.price = clamp(f.price+(unsold===0)-(unsold>5),prices[s]-3,prices[s]+4)
    }
    if (policy==='shared') {
      const pool = sum(firms,f=>f.dividend)
      for (const p of people) earn(p,Math.floor(pool/100)+(((p.id-m)%100+100)%100<pool%100))
    }

    // Household support, social ties and relocation
    function gift(a,b,amount) {
      a.cash -= amount
      a.gifts -= amount
      b.cash += amount
      b.gifts += amount
    }
    for (let i=0;i<100;i+=2) {
      let a = people[i], b = people[i+1]
      if (a.cash<b.cash) [a,b] = [b,a]
      if (b.cash<80 && a.cash>180) {
        gift(a,b,50)
        log(b,'家人资助 50 元')
        log(a,'资助家人 50 元')
      }
    }
    for (let i=0;i<100;i+=2) {
      const a = contacts[i], b = contacts[i+1]
      if (buys[a.id][4]>.15+.35*(a.social+b.social)) continue
      const good = buys[b.id][4]<.3+.4*(a.trust+b.trust)
      for (const [p,q] of [[a,b],[b,a]]) {
        const ties = p.friends
        let link = ties.find(([id])=>id===q.id)
        if (!link) ties.push(link=[q.id,35])
        link[1] = clamp(link[1]+(good?8:-7),0,100)
        if (ties.length>6) {
          const min = Math.min(...ties.map(x=>x[1]))
          ties.splice(ties.findIndex(x=>x[1]===min),1)
        }
        p.trust = clamp(.99*p.trust+.01*good)
        if (good && q.cash<60 && p.cash>400 && p.trust>.5) {
          gift(p,q,10)
          log(p,'援助 '+q.name+' 10 元')
          log(q,'收到 '+p.name+' 10 元')
        }
      }
    }
    let moves = 0
    for (const p of people) {
      if (p.job>=0 && Math.abs(p.home%4-p.job%4)>1 && buys[p.id][5]<.04) {
        const kin = people[p.id^1]
        kin.home = p.home = Math.floor(p.home/4)*4+p.job%4
        log(kin,'随家人迁居至 '+(p.home+1)+' 号院')
        log(p,'迁居至 '+(p.home+1)+' 号院')
        moves += 2
      }
      p.saved = p.cash-balances[p.id]
      check(p.saved===p.income+p.gifts-p.spent,'居民账目异常')
      const comfort = 22*p.basket.includes(0)+17*p.basket.includes(1)+7*p.basket.length+
        12*(p.job>=0)+11*Math.min(1,p.cash/500)+10*p.trust
      p.happy = rounded(.75*p.happy+.25*comfort,3)
      if (!p.basket.includes(0)) log(p,'当月未购得食物')
    }
    const r = t.metrics = summarize(t,transfers,moves,trained)
    check(t.treasury===opening+r.tax-transfers-trained,'财政账目异常')
    for (const f of firms) check(f.cash===capital[f.id]+f.profit-f.dividend,'企业账目异常')
    check(r.consumption===sum(firms,f=>f.revenue) && r.sold===sum(people,p=>p.basket.length) &&
      sum(people,p=>p.gifts)===0,'交易核验失败')
    t.history.push(r)
    if (t.history.length>240) t.history.shift()
    const hires = sum(people,p=>p.job>=0 && p.job!==prev[p.id])
    t.events.push(m+' 月 · 招聘 '+hires+' 人，迁居 '+moves+' 人，发放补助 '+transfers+' 元')
    if (t.events.length>36) t.events.shift()
  }

  function advance(t,days) {
    check(Number.isSafeInteger(days) && days>=0,'天数无效')
    audit(t)
    const months = Math.floor((t.day+days)/30)
    t.day = (t.day+days)%30
    for (let i=0;i<months;i++) settle(t)
    return t
  }
  function branch(t,policy) {
    validate(t.seed,policy)
    check(policy!=='unequal','起点不均须新建世界')
    if (policy==='trust') for (const p of t.people) p.trust=.85
    t.policy = policy
    t.changes.push([t.month,policy])
    return t
  }
  return {scenarios,create,advance,audit,branch}
})()
if (typeof module!=='undefined') module.exports = Genesis
