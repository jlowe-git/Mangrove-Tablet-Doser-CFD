const fs=require("node:fs")
const scenario=new Function(fs.readFileSync("kinetics.js","utf8")+"\nreturn scenario")()
const assert=require("node:assert/strict")
const defaults={flow:150,hours:24,split:1,grams:200,percent:65,count:3,area:21796,volume:3.812,rate:75,half:.5,exponent:.65,idle:0,limit:500,contact:30,decay:.1,demand:.2,inlet:0,custom:Array.from({length:24},(_,i)=>i%2===0?0:150)}
let checks=0
for(const law of ['reference','sat','power','shrink']){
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
