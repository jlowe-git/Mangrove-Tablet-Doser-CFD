// Measured boundaries are imposed as flow. Release is a separate scalar source.
let pipeIndex
function loopEstimate(all,state){
  const group=all.filter(c=>c.project===state.project&&c.pump===state.pump)
  const base=group.find(c=>c.count===state.count&&c.control===50&&c.isolation===0)
  const exact=group.find(c=>c.count===state.count&&c.control===state.control&&c.isolation===state.isolation)
  if(!base)throw Error('No stored loop for this combination.')
  const c=exact||base,total=c.flow
  let q=c.branch
  const shut=state.control===100||state.isolation===100
  if(shut)q=0
  else if(!exact){
    // For each pump and device, interpolate squared main-to-branch flow ratio.
    // Transfer the change in effective resistance from the 3-disk calibration.
    const anchors=group.filter(x=>x.count===3&&x.isolation===0).sort((a,b)=>a.control-b.control)
    const resistance=x=>(x.main/x.branch)**2
    const loss=v=>(v/(100-v))**2
    const k=loss(state.control)
    const both=group.find(x=>x.count===3&&x.control===50&&x.isolation===50)
    const i=k<=loss(50)?0:1
    const a=anchors[i],b=anchors[i+1]
    const w=(k-loss(a.control))/(loss(b.control)-loss(a.control))
    const isolationLoss=(resistance(both)-resistance(anchors[1]))*loss(state.isolation)
    const scale=(resistance(a)+w*(resistance(b)-resistance(a))+isolationLoss)/resistance(anchors[1])
    q=total/(1+Math.sqrt(resistance(base)*Math.max(.00001,scale)))
  }
  const rate=shut?0:state.law==='flux'?.035*70906*60*c.area/1e6:state.law==='mean'?345:state.rate
  return {c,exact:!!exact,q,total,main:exact?c.main:total-q,rate,branchCl:q?rate/q:null,mixed:rate/total,shut}
}
async function pipePage(params,gen){
  $('content').innerHTML='<p>Reading the connected cases…</p>'
  if(!pipeIndex)pipeIndex=await (await fetch('pipe/index.json?v=1')).json()
  if(gen!==generation)return
  const ids=unique(pipeIndex.map(c=>c.project)).sort()
  const counts=unique(pipeIndex.map(c=>c.count)).sort((a,b)=>a-b)
  const pumps=unique(pipeIndex.map(c=>c.pump)).sort((a,b)=>a-b)
  const s={project:'sharp',pump:1,count:3,control:50,isolation:0,law:'fixed',rate:75,field:'cl',range:'log'}
  const fields={p:'Pressure',u:'Velocity',cl:'Chlorine'}
  const laws={fixed:'Fixed total release',flux:'Martin · surface flux',mean:'Martin · mean release'}
  const allowed={range:['log','main','branch'],project:ids,pump:pumps,count:counts,field:Object.keys(fields),law:Object.keys(laws)}
  for(const k of Object.keys(s)){
    if(!params.has(k))continue
    const v=typeof s[k]==='number'?Number(params.get(k)):params.get(k)
    if(allowed[k]?allowed[k].includes(v):Number.isFinite(v)&&v>=0&&v<=(k==='rate'?10000:100)&&(k==='rate'||Number.isInteger(v)))s[k]=v
  }
  const menu=(title,id,items)=>'<label>'+title+'<select id="b-'+id+'">'+options(items,s[id])+'</select></label>'
  const valve=(name,key)=>'<label class="valve">'+name+'<output id="b-'+key+'-out"></output><input type="range" min="0" max="100" step="1" value="'+s[key]+'" id="b-'+key+'"></label>'
  $('content').innerHTML='<div class="pl-grid"><aside class="panel pl-side">'+
    menu('Project','project',ids.map(i=>[i,project(i).name]))+
    '<div class="twocol">'+menu('Pump flow','pump',pumps.map(q=>[q,q+' m³/h']))+menu('Tablets','count',counts.map(n=>[n,n]))+'</div>'+
    '<fieldset><legend>Valve Close %</legend>'+valve('Dosing control','control')+valve('Isolation','isolation')+
    '<div class="line pl-open"><span>Open</span><span>Shut</span></div><button id="b-reset">Reset valves</button></fieldset>'+
    menu('Chlorine release','law',Object.entries(laws))+
    '<label id="b-rate-wrap">Total mg/min as Cl₂<input type="number" required min="0" max="10000" step="any" id="b-rate" value="'+s.rate+'"></label>'+
    '<p id="b-source"></p></aside>'+
    '<section class="panel pl-map"><div class="line tools"><div class="group">'+Object.entries(fields).map(([id,title])=>'<button id="b-'+id+'">'+title+'</button>').join('')+'</div><div id="b-color">'+menu('Chlorine scale','range',[['log','Log · full field'],['main','Main · 2× mean'],['branch','Bypass · 2× mean']])+'</div><span id="b-kind"></span></div>'+
    '<div id="b-caption"></div><div class="pl-plot"><canvas id="b-canvas" aria-label="Connected water circuit, center cutaway. Pump on left, return to tank on right."></canvas></div>'+
    '<div class="pl-legend"><div><span id="b-units"></span><div class="ramp"></div><div class="line" id="b-ticks"></div></div><div id="b-probe">Hover to inspect a water cell</div><div class="group"><button id="b-less" aria-label="Zoom out">−</button><button id="b-fit">Fit</button><button id="b-more" aria-label="Zoom in">+</button></div></div>'+
    '<div id="b-stats"></div><div id="b-note"></div></section></div>'+
    '<section class="panel pad pl-summary"><div class="line"><h2>Compare tablet stacks</h2><a download href="pipe/screening.csv">All solved cases · CSV ↓</a></div>'+
    '<div class="scroll"><table><thead><tr><th>Tablets</th><th>Exposed cm²</th><th>Bypass L/min</th><th>Release mg/min</th><th>Bypass mg/L</th><th>Mixed mg/L</th></tr></thead><tbody id="b-table"></tbody></table></div>'+
    '<h2 class="pl-sub">Solved valve settings · three tablets</h2><div class="scroll"><table><thead><tr><th>Dosing / Isolation</th><th>Bypass L/min</th><th>Bypass %</th><th>Bypass mg/L</th><th>Mixed mg/L</th><th>Outlet CV</th></tr></thead><tbody id="b-valves"></tbody></table></div>'+
    '<p>Both valves sit between the chamber and the return tee. Closure means blocked area. The actual valve travel and flow relationship needs bench measurements. A 100% closure stops delivery and leaves trapped water outside the steady release model.</p>'+
    '<details class="diagnostic" open><summary>Run checks and downloads</summary><div id="b-check"></div></details></section>'
  const el=k=>$('b-'+k)
  const map=pipeCut(el('canvas'),el)
  renderers.push(map)
  function update(){
    const result=loopEstimate(pipeIndex,s)
    const {c,exact,total,q,main,rate,branchCl,mixed,shut}=result
    history.replaceState(null,'','#pipe?'+new URLSearchParams(s))
    for(const k of ['control','isolation']){
      el(k+'-out').textContent=s[k]+'%'
      el(k).setAttribute('aria-valuetext',s[k]+' percent closed')
    }
    for(const k in fields)el(k).setAttribute('aria-pressed',k===s.field)
    el('color').hidden=s.field!=='cl'
    el('rate-wrap').hidden=s.law!=='fixed'
    el('source').textContent=({fixed:'A single total rate across the stack, independent of flow and tablet count.',flux:'0.035 mol/m²/s transferred to the wetted stack area. This extrapolates a 2D assumption.',mean:'345 mg/min for the entire stack. Martin’s experimental mean came from a single tablet.'})[s.law]
    el('kind').textContent=exact?'OpenFOAM · cutaway':'Estimated split · reference cutaway'
    el('caption').textContent=(exact?'':'Reference field only · ')+project(c.project).name+'  /  '+c.pump+' m³/h  /  '+c.count+' tablets  /  valves '+c.control+'% and '+c.isolation+'%'+(s.field==='cl'?'  /  '+fmt(shut?loopEstimate(pipeIndex,{...s,control:50,isolation:0}).rate:rate,4)+' mg/min':'')
    el('stats').innerHTML=stats([metric('Bypass · '+fmt(q/total*100,3)+'%',fmt(q,4),'L/min'),metric('Main between tees',fmt(main,4),'L/min'),metric('Bypass chlorine',branchCl==null?'—':fmt(branchCl,4),'mg/L'),metric('Mixed outlet',fmt(mixed,4),'mg/L')])
    el('note').innerHTML='<strong>Reference outlet CV '+fmt(c.outletCV*100,3)+'% at 1.2 m. The mixed average can differ from a tap sample.</strong> '+(!exact?'<strong>'+(shut?'Flow stopped in bypass.':'Estimated valve setting.')+' The cutaway and run checks stay at 50% / 0%.</strong> ':'')+
      'At '+fmt(total,5)+' L/min of pump flow, '+fmt(rate,5)+' mg/min delivered gives '+fmt(mixed,4)+' mg/L as Cl₂. While flowing, a prescribed release keeps this average fixed as the valves change the bypass concentration. Zero inlet chlorine, demand and decay are assumed. Local values can exceed physical solubility.'
    el('table').innerHTML=counts.map(count=>{
      const r=loopEstimate(pipeIndex,{...s,count})
      return '<tr class="'+(count===s.count?'current':'')+'"><td><button data-stack="'+count+'">'+count+'</button> '+(r.exact?'CFD':r.shut?'Shut':'Estimate')+'</td>'+[r.c.area/100,r.q,r.rate,r.branchCl,r.mixed].map(v=>'<td>'+fmt(v,5)+'</td>').join('')+'</tr>'
    }).join('')
    el('valves').innerHTML=pipeIndex.filter(x=>x.count===3&&x.project===s.project&&x.pump===s.pump).sort((a,b)=>a.control-b.control||a.isolation-b.isolation).map(x=>{
      const r=loopEstimate(pipeIndex,{...s,count:3,control:x.control,isolation:x.isolation})
      return '<tr class="'+(x===c&&exact?'current':'')+'"><td><button data-c="'+x.control+'" data-i="'+x.isolation+'">'+x.control+'% / '+x.isolation+'% ↗</button></td>'+[r.q,100*r.q/total,r.branchCl,r.mixed].map(v=>'<td>'+fmt(v,5)+'</td>').join('')+'<td>'+fmt(x.outletCV*100,4)+'%</td></tr>'
    }).join('')
    const res=Math.max(...Object.values(c.residuals))
    el('check').innerHTML='<p><b>'+((res>1e-4||c.drift>.01)?'Review convergence':'Screening result')+'</b> · '+c.cells.toLocaleString()+' cells · '+fmt(c.dp,4)+' Pa inlet relative to outlet · '+fmt(100*Math.abs(c.qo/c.qi-1))+'% water imbalance · '+fmt(c.chlorine.recovery*100,6)+'% chlorine recovered. Pressure change over the final 80 iterations '+fmt(c.drift*100,3)+'%. Largest initial residual in the final iteration '+res.toExponential(2)+'.</p>'+
    '<p>The outlet is 1.2 m beyond the return. Flow-weighted concentration CV is '+fmt(c.outletCV*100,4)+'%. The mixed value is a mass balance across the whole pipe. A single tap can differ. The storage tank is excluded.</p>'+
    (c.mix?'<p><b>Straight-pipe estimate for the displayed run</b> · CV '+fmt(100*c.mix.cvAt5,3)+'% at 5 m and '+fmt(100*c.mix.cvAt10,3)+'% at 10 m. The estimated distance to 5% CV is '+fmt(c.mix.distance,3)+' m from the return tee. This calculation extends the final velocity and diffusivity profiles with no transverse flow or decay. The 5% criterion is illustrative. Additional bends, valves and changing turbulence could alter the length.</p>':'')+
    '<p>Only 50% / 0% is solved for every stack. Three tablets also have 0% / 0%, 75% / 0% and 50% / 50%. Other settings estimate the split from those runs using additive restriction losses. Estimates beyond 75% dosing or 50% isolation closure are extrapolations. Pressure excludes static elevation.</p>'+
    '<p><a href="cad/line-'+c.project+'.zip">Loop STEP · 50% / 0% ↓</a> &nbsp; <a href="pipe/'+c.id+'/paraview.zip">ParaView cutaway ↓</a> &nbsp; <a href="'+repo+'/tree/data-'+c.run+'/pipe/'+c.id+'">Full fields ↗</a> &nbsp; <a href="'+repo+'/actions/runs/'+c.run+'">Solver run ↗</a></p>'
    map.draw(c,s.field,shut?loopEstimate(pipeIndex,{...s,control:50,isolation:0}).rate:rate)
  }
  for(const key in s){
    if(key==='field')continue
    el(key).addEventListener(['control','isolation'].includes(key)?'input':'change',()=>{
      if(!el(key).checkValidity()){el(key).value=s[key];return}
      s[key]=typeof s[key]==='number'?+el(key).value:el(key).value
      update()
    })
  }
  for(const key in fields)el(key).onclick=()=>{s.field=key;update()}
  el('reset').onclick=()=>{el('control').value=s.control=50;el('isolation').value=s.isolation=0;update()}
  el('valves').onclick=e=>{
    const {c,i}=e.target.dataset
    if(c!==undefined){el('count').value=s.count=3;el('control').value=s.control=+c;el('isolation').value=s.isolation=+i;update()}
  }
  el('table').onclick=e=>{if(e.target.dataset.stack){el('count').value=s.count=+e.target.dataset.stack;update()}}
  update()
}

function pipeCut(canvas,el){
  const ctx=canvas.getContext('2d')
  let c,field,rate,values,version=0,zoom=1,dx=0,dy=0,drag,unit,ox,oy,alive=true
  const pos=(x,z)=>[ox+x*unit,oy-z*unit]
  const cache=new Map()
  function render(){
    if(!alive||!c)return
    const dpr=Math.min(2,devicePixelRatio||1)
    const w=canvas.clientWidth,h=canvas.clientHeight
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    ctx.scale(dpr,dpr)
    if(!values)return
    const [sx,,sz]=c.step
    const lo=field==='p'?c.low:0
    const range=el('range').value, log=field==='cl'&&range==='log'&&rate>0
    const hi=field==='p'?c.high:field==='u'?c.vmax:rate*(range==='log'?c.chlorine.peak:range==='main'?c.chlorine.meanOutlet*2:2/c.branch)
    const unitCl=rate*c.chlorine.meanOutlet*.1
    const logMax=log?Math.log1p(hi/unitCl):1
    const legendValue=t=>log?unitCl*Math.expm1(t*logMax):lo+t*(hi-lo)
    const colorValue=x=>log?Math.log1p(x/unitCl)/logMax:(x-lo)/(hi-lo||1)
    el('units').textContent=field==='p'?'Pressure · Pa relative to outlet':field==='u'?'Velocity magnitude · m/s':'Residual · mg/L as Cl₂ · '+(range==='log'?'log scale':'clipped at 2× '+(range==='main'?'outlet':'bypass'))
    el('ticks').innerHTML=[0,.25,.5,.75,1].map(t=>'<span>'+fmt(legendValue(t),3)+'</span>').join('')
    const factor=field==='cl'?rate:1
    const k={p:2,u:3,cl:4}[field]
    unit=Math.min((w-32)/2.60,(h-85)/1.05)*zoom
    ox=w/2-.4*unit+dx;oy=h/2+dy
    ctx.fillStyle='#29495e'
    const tablet=project(c.project).tablet
    for(let j=0;j<c.count;j++){
      const [x,y]=pos(-tablet.diameter/2,tablet.bottom+(j+1)*tablet.height)
      ctx.fillStyle='#f0f6fa'
      ctx.fillRect(x,y,tablet.diameter*unit,tablet.height*unit)
      ctx.strokeStyle='#617784'
      ctx.strokeRect(x,y,tablet.diameter*unit,tablet.height*unit)
    }
    for(let i=0;i<values.length;i+=5){
      let [x,y]=pos(values[i]-sx/2,values[i+1]+sz/2)
      if(x>w||y>h||x<-unit*sx||y<-unit*sz)continue
      const t=Math.round(255*colorValue(values[i+k]*factor))
      ctx.fillStyle=palette[Math.max(0,Math.min(255,t))]
      ctx.fillRect(x,y,sx*unit+.5,sz*unit+.5)
    }
    ctx.font='600 '+(w<540?10:12)+'px system-ui'
    function label(x,z,txt,align='center',off=0){
      const [a,b]=pos(x,z)
      ctx.fillStyle='#d5e7ed';ctx.textAlign=align
      ctx.fillText(txt,a,b+off)
    }
    label(-.9,-.53,'Pump →','left',17)
    label(1.7,-.53,'→ Tank','right',17)
    label(.15,-.53,'4″ main','center',17)
    label(-.26,.045,'1″ bypass →','center',-5)
    if(w>=530){
      label(-.5,-.24,'↑','right')
      label(.53,c.returnZ-.08,'↓','left')
      label(-.055,.04,'IN','right',-7)
      label(.065,c.returnZ,'OUT','left',21)
      label(1.1,-.4,'1.2 m after return','center',-6)
    }
    for(const [x,title,y] of [[.34,'Control',-44],[.423,'Isolation',-22]]){
      const [a,b]=pos(x,c.returnZ)
      ctx.strokeStyle='#98b7c7';ctx.beginPath();ctx.moveTo(a,b-5);ctx.lineTo(a,b+y-4);ctx.lineTo(a+8,b+y-4);ctx.stroke()
      label(x+10/unit,c.returnZ,title,'left',y)
    }
    canvas.dataset.ready=c.id
  }
  async function draw(info,f,r){
    const token=++version
    if(c?.project!==info.project){zoom=1;dx=dy=0}
    c=info;field=f;rate=r
    values=cache.get(c.id)
    canvas.dataset.ready=''
    if(!values){
      el('probe').textContent='Reading cutaway…'
      render()
      try{
        const res=await fetch('pipe/'+c.id+'/section.gz?run='+c.run)
        if(!res.ok)throw Error()
        let data=await res.arrayBuffer()
        if(new Uint8Array(data)[0]===31&&new Uint8Array(data)[1]===139)data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        if(token!==version||!alive)return
        values=new Float32Array(data)
        if(!values.length||values.length%5)throw Error()
        cache.set(c.id,values)
      }catch{if(token===version)el('probe').textContent='Could not read this cutaway.';return}
    }
    el('probe').textContent='Hover to probe · Drag to pan'
    render()
  }
  canvas.onpointerdown=e=>{drag=[e.clientX-dx,e.clientY-dy];canvas.setPointerCapture(e.pointerId)}
  canvas.onlostpointercapture=()=>{drag=null}
  canvas.onpointermove=e=>{
    if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];render();return}
    if(!values)return
    const x=(e.offsetX-ox)/unit,z=(oy-e.offsetY)/unit
    for(let i=0;i<values.length;i+=5){
      if(Math.abs(x-values[i])<=c.step[0]/2&&Math.abs(z-values[i+1])<=c.step[2]/2){
        el('probe').textContent=fmt(values[i+2],4)+' Pa · '+fmt(values[i+3],4)+' m/s · '+fmt(values[i+4]*rate,4)+' mg/L'
        return
      }
    }
    el('probe').textContent='Hover to probe · Drag to pan'
  }
  function scale(f,x=canvas.clientWidth/2,y=canvas.clientHeight/2){
    const next=Math.min(15,Math.max(1,zoom*f))
    dx=(x-canvas.clientWidth/2)*(1-next/zoom)+dx*next/zoom
    dy=(y-canvas.clientHeight/2)*(1-next/zoom)+dy*next/zoom
    zoom=next
    if(zoom===1)dx=dy=0
    render()
  }
  canvas.onwheel=e=>{e.preventDefault();scale(e.deltaY>0?.84:1.19,e.offsetX,e.offsetY)}
  el('fit').onclick=()=>scale(0)
  el('more').onclick=()=>scale(1.55)
  el('less').onclick=()=>scale(1/1.55)
  const obs=new ResizeObserver(render)
  obs.observe(canvas)
  return {draw,stop(){alive=false;obs.disconnect()}}
}
