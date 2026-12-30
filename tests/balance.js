const fs=require("node:fs")
const scenario=new Function(fs.readFileSync("kinetics.js","utf8")+"\nreturn scenario")()
const assert=require("node:assert/strict")
const defaults={flow:150,hours:24,split:1,grams:200,percent:65,count:3,area:21796,volume:3.812,rate:75,half:.5,exponent:.65,idle:0,limit:500,contact:30,decay:.1,demand:.2,inlet:0,custom:Array.from({length:24},(_,i)=>i%2===0?0:150)}
let checks=0
for(const law of ['reference','sat','power','shrink','total']){
  for(const profile of ['solar','cloud','steady','cycle','custom']){
    for(const override of [{},{idle:10},{split:0},{grams:1,rate:700},{flow:0},{limit:1},{percent:0}]){
      const cfg={...defaults,profile,law,...override}
      const out=scenario(cfg)
      assert(Math.abs(out.initial-out.stock-out.pool-out.delivered)<1e-5)
      for(const row of out.rows){
        assert(row.stock>=0&&row.stored>=0&&row.delivered>=0)
        assert(row.stored<=cfg.volume*cfg.limit+1e-7)
        if(!row.flow)assert(row.dose===null&&row.residual===null&&row.delivered===0)
        else assert(Math.abs(row.dose*row.flow-row.delivered)<1e-7)
        if(!row.bypass)assert.equal(row.delivered,0)
      }
      checks++
    }
  }
}
const steady=scenario({...defaults,profile:'steady',law:'reference'})
assert(Math.abs(steady.rows.at(-1).dose-.5)<1e-8)
console.log('Mass balance and operating limits passed for',checks,'scenarios.')

const martin=JSON.parse(fs.readFileSync("projects.json","utf8")).find(p=>p.id==="martin")
for(const row of martin.table){
  const t=scenario({...defaults,profile:'steady',law:'total',hours:7,grams:400,percent:65,count:1,area:martin.area[0],volume:martin.litres[0],split:100,rate:row.rate,flow:row.flow})
  assert(Math.abs(t.rows.at(-1).dose-row.rate/row.flow)<1e-6)
  assert(Math.abs(t.rows.at(-1).dose/row.mgL-1)<.005)
  assert(Math.abs(t.initial-t.stock-row.rate*420)<1e-5)
}
console.log('Martin presets checked')

for(const sol of [1,1.2]){
  const cfg={...defaults,profile:'steady',law:'power',sol,percent:90,limit:50000,split:100,flow:.01,exponent:.1,rate:1e8,grams:1e6,count:10}
  const out=scenario(cfg)
  assert(out.rows.every(r=>r.stored<=cfg.volume*9000*sol+1e-6))
  assert(out.rows.at(-1).dose>=8999*sol && out.rows.at(-1).dose<=9000*sol+.001)
  assert(Math.abs(out.initial-out.stock-out.pool-out.delivered)<.1)
}
console.log('High source saturation bounds verified at 25 C')
