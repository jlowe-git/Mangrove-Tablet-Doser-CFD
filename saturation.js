// At 25 °C take 1 L of feed water as 1 kg. Unit of potential and rate is mg/min as Cl2.
function tcca(c,potential,sol=1,q=c.branch??c.flow){
  const series=c.responses
  const qr=c.branch??c.flow
  const cap=sol*9000
  if(!series)throw Error('No TCCA response for '+c.id)
  const input=q>0?potential*qr/(q*sol):0
  let hi=series.findIndex(x=>x.potential>=input)
  const beyond=hi<0
  if(beyond)hi=series.length-1
  const lo=Math.max(0,hi-1)
  const b=series[hi],a=series[lo]
  const part=hi?Math.min(1,(input-a.potential)/(b.potential-a.potential)):Math.min(1,input/b.potential)
  const wa=hi?1-part:0,wb=part
  const blend=k=>a[k]*wa+b[k]*wb
  const rate=Math.min(potential,cap*q,blend('rate')*sol*q/qr)
  const peak=Math.min(cap,blend('peak')*sol)
  const upper=key=>wa<=1e-10?b[key]:wb<=1e-10?a[key]:Math.max(a[key],b[key])
  return {rate,potential,cap,lo,hi,wa:wa*sol,wb:wb*sol,peak,beyond,
    mixed:rate/c.flow,branchCl:q?rate/q:null,
    distance:upper('distance'),span:upper('span'),cv:upper('cv'),
    recovery:upper('recovery'),residual:upper('residual'),
    profile:b.profile?.map((x,i)=>wa<=1e-10?x:wb<=1e-10?a.profile[i]:Math.max(x,a.profile[i]))}
}
function nominal(c,law,q,rate=75,exponent=.65){
  if(!q)return 0
  if(law==='mean')return 345
  if(law==='flux')return .035*70906*60*c.area/1e6
  if(law==='power')return rate*c.area/21796*Math.pow(q,exponent)
  return rate
}
