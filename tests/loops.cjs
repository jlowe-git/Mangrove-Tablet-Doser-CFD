const fs=require('node:fs')
const assert=require('node:assert/strict')
const estimate=new Function(fs.readFileSync('pipe.js','utf8')+'\nreturn loopEstimate')()
const cases=JSON.parse(fs.readFileSync('pipe/index.json'))
const close=(x,y)=>assert(Math.abs(x-y)<1e-7*Math.max(1,Math.abs(y)),x+' vs '+y)
let scenarios=0
for(const row of cases){
  const r=estimate(cases,{...row,law:'fixed',rate:75})
  assert(r.exact)
  close(r.q,row.branch)
  close(r.mixed,75/row.flow)
  assert(row.branch>0 && row.branch<row.flow)
  assert(Math.abs(row.qo/row.qi-1)<.01)
  assert(Math.abs(row.chlorine.recovery-1)<.001)
}
for(const base of cases.filter(c=>c.control===50&&c.isolation===0)){
  for(const law of ['fixed','mean','flux']){
    for(const isolation of [0,20,50,90,100]){
      let prev=Infinity
      for(let control=0;control<=100;control++){
        const r=estimate(cases,{...base,control,isolation,law,rate:75})
        assert(Number.isFinite(r.q)&&r.q>=0&&r.q<base.flow)
        if(!r.q){
          assert(r.shut&&r.branchCl===null&&r.mixed===0)
        }else{
          close(r.branchCl*r.q,r.mixed*base.flow)
          close(r.rate,law==='mean'?345:law==='fixed'?75:base.area*1e-6*.035*60*70906)
        }
        assert(r.q<=prev*1.001,'Check branch response '+[base.id,control,isolation,r.q,prev])
        prev=r.q
        scenarios++
      }
    }
  }
}
console.log('Verified',cases.length,'stored loops and',scenarios,'valve and source combinations')
