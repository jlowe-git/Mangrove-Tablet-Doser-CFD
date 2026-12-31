const fs=require('node:fs')
const assert=require('node:assert/strict')
const code=fs.readFileSync('saturation.js','utf8')+'\n'+fs.readFileSync('pipe.js','utf8')
const estimate=new Function(code+'\nreturn loopEstimate')()
const cases=JSON.parse(fs.readFileSync('pipe/index.json'))
const close=(x,y)=>assert(Math.abs(x-y)<1e-7*Math.max(1,Math.abs(y)),x+' vs '+y)
let scenarios=0
for(const row of cases){
  const fixed=estimate(cases,{...row,law:'fixed',sol:1,rate:75})
  assert(fixed.exact)
  close(fixed.q,row.branch)
  close(fixed.mixed,fixed.rate/row.flow)
  assert(fixed.rate<=75&&fixed.rate>0)
  assert(row.branch>0 && row.branch<row.flow)
  assert(Math.abs(row.qo/row.qi-1)<.01)
  assert(row.controlX<0&&row.isolationX>0)
  assert(Math.abs(row.outletX-15.5)<.001)
  for(const r of row.responses){
    assert(r.span>=0&&r.cv>=0&&row.stations.length===60&&r.profile.length===60)
    assert(row.stations.every((x,i)=>Math.abs(x-(i+1)*.25)<.05))
    for(const [min,mean,max,cv] of r.profile)assert(min>=0&&min<=mean&&mean<=max&&max<=9000.01&&cv>=0)
    assert(Math.abs(r.profile.at(-1)[1]-r.outlet)<1e-6)
    assert(Math.abs(r.recovery-1)<.001&&r.peak<=9000)
  }
}
for(const base of cases.filter(c=>c.control===50&&c.isolation===0)){
  for(const law of ['fixed','mean','flux','power']){
    for(const sol of [1,1.2]){
      for(const isolation of [0,20,50,90,100]){
        let prev=Infinity
        for(let control=0;control<=100;control++){
          const r=estimate(cases,{...base,control,isolation,law,rate:75,sol,exponent:.65})
          assert(Number.isFinite(r.q)&&r.q>=0&&r.q<base.flow)
          if(!r.q){
            assert(r.shut&&r.branchCl===null&&r.mixed===0)
          }else{
            close(r.branchCl*r.q,r.mixed*base.flow)
            close(r.potential,law==='mean'?345:law==='fixed'?75:law==='flux'?base.area*1e-6*.035*60*70906:75*base.area/21796*r.q**.65)
            assert(r.branchCl<=sol*9000+1e-6&&r.peak<=sol*9000+1e-6)
            assert(r.rate<=r.potential&&r.rate>0)
          }
          assert(r.q<=prev*1.001,'Check branch response '+[base.id,control,isolation,r.q,prev])
          prev=r.q
          scenarios++
        }
      }
    }
  }
}
console.log('Verified',cases.length,'stored loops and',scenarios,'valve, solubility and source combinations')
