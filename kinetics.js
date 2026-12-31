// Rates are mg available chlorine (as Cl2 equivalent) per minute. Synthetic inputs.
function scenario(s,law=s.law) {
  const rows=[]
  let stock=s.grams*s.count*s.percent*10, initial=stock, pool=0, delivered=0, litres=0, peak=0
  for(let i=0;i<s.hours*60;i++){
    const t=(i+.5)/60, h=t%24
    const sun=Math.pow(Math.max(0, Math.sin(Math.PI*(h-6)/12)),1.35)
    const cloud=1-.62*Math.exp(-Math.pow((h-11)/.45,2))-.37*Math.exp(-Math.pow((h-14.5)/.9,2))
    const pattern={steady:1,solar:sun,cloud:sun*cloud,cycle:(h%4)<2?1:0,custom:s.custom?.[Math.floor(h)]??0}
    const q=s.profile==='custom'?pattern.custom:s.flow*pattern[s.profile]
    const b=q*s.split/100, x=b/1, fraction=initial?stock/initial:0
    let factor=law==='reference'?1:law==='sat'?x*(1+s.half)/(x+s.half):Math.pow(x,s.exponent)
    let area=law==='shrink'||law==='sat'?Math.pow(fraction,2/3):1
    const target=law==='total'?s.rate*(b>0?1:s.idle/100):s.rate*s.area/21796*area*(b>0?factor:s.idle/100)
    // Exact mixed-volume update at fixed one-minute source. Limit by inventory and solubility.
    const k=b/s.volume, a=Math.exp(-k), gain=k>0?-Math.expm1(-k)/k:1
    const limit=Math.min(s.limit??Infinity,10000*(s.sol??1)*(s.percent/100))
    const capacity=limit*s.volume
    // For dynamic laws integrate dM/dt = target*(1-M/capacity)-k M.
    // Fixed mass inputs retain their prescribed target up to the hard liquid limit.
    let release=Math.min(target,stock,Math.max(0,(capacity-pool*a)/gain))
    let next=pool*a+release*gain
    if(!['reference','total'].includes(law)&&capacity>0&&target>0&&stock>0){
      const lambda=k+target/capacity, eq=target/lambda
      const end=t=>pool+(eq-pool)*(-Math.expm1(-lambda*t))
      const added=t=>target*((1-eq/capacity)*t-(pool-eq)/capacity*(-Math.expm1(-lambda*t))/lambda)
      let t=1
      if(added(1)>stock){
        let l=0,h=1
        for(let j=0;j<52;j++){t=(l+h)/2;if(added(t)>stock)h=t;else l=t}
      }
      release=Math.min(stock,Math.max(0,added(1)))
      next=Math.max(0,Math.min(capacity,end(t)*Math.exp(-k*(1-t))))
    }
    const out=b>0?Math.max(0,pool+release-next):0
    stock-=release
    pool=next
    delivered+=out
    litres+=q
    const dose=q>0?out/q:null
    const residual=q>0?Math.max(0,dose+s.inlet-s.demand)*Math.exp(-s.decay*s.contact/60):null
    peak=Math.max(peak,b)
    rows.push({minute:i,flow:q,bypass:b,release,delivered:out,dose,residual,stock,stored:pool})
  }
  const active=rows.filter(r=>r.flow>0)
  function range(k){
    if(!active.length)return [null,null]
    const a=active.map(r=>r[k])
    return [Math.min(...a),Math.max(...a)]
  }
  return {rows,rate:range('delivered'),dose:range('dose'),residual:range('residual'),peak,mean:litres?delivered/litres:null,litres,delivered,initial,stock,pool}
}
