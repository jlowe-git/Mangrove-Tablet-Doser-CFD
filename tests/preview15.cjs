// Exercise the same marching solver embedded in the offline preview.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const script = fs.readFileSync('preview15.html','utf8').split('<script>')[1].split('const el=id=>')[0]
const { cases, simulate } = new Function(script + '\nreturn {cases,simulate}')()
const rows = fs.readFileSync('preview15-all.csv','utf8').trim().split('\n').slice(1)
assert.equal(cases.length,32)
assert.equal(rows.length,57*32)
for (const c of cases) {
  const expected = rows.filter(x=>x.startsWith(c.k+',')).map(x=>x.split(',').slice(6))
  const main = simulate(c)
  const baseline = c.k.includes("-3-") && c.k.endsWith("-50-0")
  const refined = baseline ? simulate(c,1,2) : null
  const molecular = baseline ? simulate(c,0) : null
  const advective = baseline ? simulate(c,-1) : null
  assert.equal(main.records.length,57)
  assert.equal(main.records.at(-1).x,15)
  assert(Math.abs(main.records[16].cv-c.cv5)<1e-4)
  if(baseline)assert(Math.abs(advective.records[0].cv-advective.records.at(-1).cv)<1e-12)
  if(baseline)assert(molecular.records.at(-1).cv>main.records.at(-1).cv)
  main.records.forEach((p,i)=>{
    const check = [p.x,p.min,p.max,p.cv*100,main.fitted]
    assert(check.every((v,j)=>Math.abs(v-Number(expected[i][j+1]))<1e-8))
    if(baseline)assert(Math.abs(p.cv-refined.records[i].cv)<.0011)
    assert(p.min>=0&&p.min<=1&&p.max>=1)
    if(i)assert(p.cv<=main.records[i-1].cv+1e-12)
  })
  console.log(c.k,'CV at 10 and 15 m',main.records[36].cv,main.records[56].cv)
}
