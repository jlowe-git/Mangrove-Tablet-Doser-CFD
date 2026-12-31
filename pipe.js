// The pump imposes total flow. Estimated settings scale the solved branch response.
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
  const potential=nominal(c,state.law,q,state.rate,state.exponent)
  const actual=tcca(c,potential,state.sol,q)
  const reference=exact?actual:tcca(c,nominal(c,state.law,c.branch,state.rate,state.exponent),state.sol)
  return {c,exact:!!exact,q,total,main:exact?c.main:total-q,...actual,reference,shut}
}
async function pipePage(params,gen){
  $('content').innerHTML='<p>Reading the connected cases…</p>'
  if(!pipeIndex)pipeIndex=await (await fetch('pipe/index.json?v=15')).json()
  if(gen!==generation)return
  const ids=unique(pipeIndex.map(c=>c.project)).sort()
  const counts=unique(pipeIndex.map(c=>c.count)).sort((a,b)=>a-b)
  const pumps=unique(pipeIndex.map(c=>c.pump)).sort((a,b)=>a-b)
  const s={project:'sharp',pump:1,count:3,control:50,isolation:0,law:'power',rate:75,exponent:.65,sol:1,field:'cl',range:'log'}
  const fields={p:'Pressure',u:'Velocity',cl:'Chlorine'}
  const laws={power:'Flow power × exposed area',fixed:'Fixed release target',flux:'Martin · surface flux',mean:'Martin · mean release'}
  const allowed={sol:[1,1.2],range:['log','main','branch'],project:ids,pump:pumps,count:counts,field:Object.keys(fields),law:Object.keys(laws)}
  for(const k of Object.keys(s)){
    if(!params.has(k))continue
    const v=typeof s[k]==='number'?Number(params.get(k)):params.get(k)
    if(k==='exponent'){if(v>=.05&&v<=2)s.exponent=v;continue}
    if(allowed[k]?allowed[k].includes(v):Number.isFinite(v)&&v>=0&&v<=(k==='rate'?10000:100)&&(k==='rate'||Number.isInteger(v)))s[k]=v
  }
  const menu=(title,id,items)=>'<label>'+title+'<select id="b-'+id+'">'+options(items,s[id])+'</select></label>'
  const valve=(name,key)=>'<label class="valve">'+name+'<output id="b-'+key+'-out"></output><input type="range" min="0" max="100" step="1" value="'+s[key]+'" id="b-'+key+'"></label>'
  $('content').innerHTML='<div class="pl-grid"><aside class="panel pl-side">'+
    menu('Project','project',ids.map(i=>[i,project(i).name]))+
    '<div class="twocol">'+menu('Pump flow','pump',pumps.map(q=>[q,q+' m³/h']))+menu('Tablets','count',counts.map(n=>[n,n]))+'</div>'+
    '<fieldset><legend>Valve Close %</legend>'+valve('Inlet dosing','control')+valve('Outlet isolation','isolation')+
    '<div class="line pl-open"><span>Open</span><span>Shut</span></div><button id="b-reset">Reset valves</button></fieldset>'+
    menu('Dissolution model','law',Object.entries(laws))+
    menu('TCCA at 25 °C · g / 100 g water','sol',[[1,'1.0 · default'],[1.2,'1.2 · sensitivity case']])+
    '<label id="b-exp-wrap">Flow exponent<input type="number" min=".05" max="2" step="any" required id="b-exponent" value="'+s.exponent+'"></label>'+
    '<label id="b-rate-wrap">Reference mg/min as Cl₂<input type="number" required min="0" max="10000" step="any" id="b-rate" value="'+s.rate+'"></label>'+
    '<p id="b-source"></p></aside>'+
    '<section class="panel pl-map"><div class="line tools"><div class="group">'+Object.entries(fields).map(([id,title])=>'<button id="b-'+id+'">'+title+'</button>').join('')+'</div><div id="b-color">'+menu('Chlorine scale','range',[['log','Log · full field'],['main','Main · 2× mean'],['branch','Bypass · 2× mean']])+'</div><span id="b-kind"></span></div>'+
    '<div id="b-caption"></div><div class="pl-plot"><canvas id="b-canvas" aria-label="Connected water circuit, center cutaway. Pump on left, return to tank on right."></canvas></div>'+
    '<div class="pl-legend"><div><span id="b-units"></span><div class="ramp"></div><div class="line" id="b-ticks"></div></div><div id="b-probe">Hover to inspect a water cell</div><div class="group"><button id="b-less" aria-label="Zoom out">−</button><button id="b-fit">Fit</button><button id="b-more" aria-label="Zoom in">+</button></div></div>'+
    '<div class="pl-mix"><div class="line"><b>Return tee to outlet</b><span id="b-pass"></span></div><div id="b-scale"></div>'+
    '<div class="pl-strip"><canvas id="b-strip" aria-label="Center cutaway of the 15 m main downstream of the return"></canvas><i id="b-cursor"></i></div><div class="line" id="b-stations"></div>'+
    '<div class="line pl-key"><b>Available chlorine · mg/L as Cl₂</b><span><i>Minimum</i> <i>Mean</i> <i>Maximum</i></span></div>'+
    '<div class="pl-curve"><svg id="b-trend" aria-label="Concentration across the pipe at 60 sections" role="img"></svg><div id="b-axis"></div><i id="b-guide"></i></div>'+
    '<input id="b-distance" type="range" aria-label="Distance downstream from bypass return in meters" min="0.25" max="15" step="0.25" value="5">'+
    '<div id="b-readout" aria-live="polite"></div><p id="b-uniform"></p><a href="pipe/profiles.csv" download>Profiles for all solved cases · CSV ↓</a></div><div id="b-stats"></div><div id="b-note"></div></section></div>' +
    '<section class="panel pad pl-summary"><div class="line"><h2>Compare tablet stacks</h2><a download href="pipe/screening.csv">All solved cases · CSV ↓</a></div>'+
    '<div class="scroll"><table><thead><tr><th>Tablets</th><th>Exposed cm²</th><th>Bypass L/min</th><th>Release mg/min</th><th>Bypass mg/L</th><th>Mean mg/L</th></tr></thead><tbody id="b-table"></tbody></table></div>'+
    '<h2 class="pl-sub">Solved valve settings · three tablets</h2><div class="scroll"><table><thead><tr><th>Dosing / Isolation</th><th>Bypass L/min</th><th>Bypass %</th><th>Bypass mg/L</th><th>Mean mg/L</th><th>Outlet CV</th></tr></thead><tbody id="b-valves"></tbody></table></div>'+
    '<p>The dosing valve is upstream of the chamber and the isolation valve is downstream. Closure means blocked area. The actual valve travel and flow relationship needs bench measurements. A 100% closure stops delivery and leaves trapped water outside the steady release model.</p>'+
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
    el('rate-wrap').hidden=!['fixed','power'].includes(s.law)
    el('exp-wrap').hidden=s.law!=='power'
    el('source').textContent=({power:'Reference × exposed area ratio × bypass flow to the selected exponent. Reference conditions are 217.96 cm² and 1 L/min. The exponent is illustrative.',fixed:'Fixed nominal input for the stack. Saturation can reduce actual release.',flux:'0.035 mol/m²/s transferred to the wetted stack area. This extrapolates a 2D assumption.',mean:'345 mg/min for the entire stack. Martin’s experimental mean came from a single tablet.'})[s.law]
    const r=result.reference
    el('source').textContent+=' At 90% available chlorine the cap is '+result.cap.toLocaleString()+' mg/L as Cl₂.'
    el('kind').textContent=exact?'OpenFOAM · cutaway':'Estimated split · reference cutaway'
    el('caption').textContent=(exact?'':'Reference field only · ')+project(c.project).name+'  /  '+c.pump+' m³/h  /  '+c.count+' tablets  /  valves '+c.control+'% and '+c.isolation+'%'+(s.field==='cl'?'  /  '+fmt(r.rate,4)+' mg/min':'')
    el('stats').innerHTML=stats([metric('Bypass · '+fmt(q/total*100,3)+'%',fmt(q,4),'L/min'),metric('Main between tees',fmt(main,4),'L/min'),metric('Bypass chlorine',branchCl==null?'—':fmt(branchCl,4),'mg/L'),metric('Outlet mean',fmt(mixed,4),'mg/L')])
    longitudinal(el,c,r,exact,s.field)
    el('note').innerHTML=(!exact?'<strong>'+(shut?'Bypass shut. No delivery.':'Estimated split and release.')+' The cutaway, mixing strip and run checks show 50% / 0%.</strong> ':'')+
      'Nominal release <b>'+fmt(result.potential,4)+'</b> → after saturation <b>'+fmt(rate,4)+' mg/min as Cl₂</b>. '+(result.beyond?'Beyond the response grid. The estimate holds the final concentration profile. ':'')+
      'Zero incoming chlorine, demand and decay. Available chlorine is shown before cyanurate speciation. The model does not determine free residual.'
    el('table').innerHTML=counts.map(count=>{
      const r=loopEstimate(pipeIndex,{...s,count})
      return '<tr class="'+(count===s.count?'current':'')+'"><td><button data-stack="'+count+'">'+count+'</button> '+(r.exact?'CFD':r.shut?'Shut':'Estimate')+'</td>'+[r.c.area/100,r.q,r.rate,r.branchCl,r.mixed].map(v=>'<td>'+fmt(v,5)+'</td>').join('')+'</tr>'
    }).join('')
    el('valves').innerHTML=pipeIndex.filter(x=>x.count===3&&x.project===s.project&&x.pump===s.pump).sort((a,b)=>a.control-b.control||a.isolation-b.isolation).map(x=>{
      const r=loopEstimate(pipeIndex,{...s,count:3,control:x.control,isolation:x.isolation})
      return '<tr class="'+(x===c&&exact?'current':'')+'"><td><button data-c="'+x.control+'" data-i="'+x.isolation+'">'+x.control+'% / '+x.isolation+'% ↗</button></td>'+[r.q,100*r.q/total,r.branchCl,r.mixed].map(v=>'<td>'+fmt(v,5)+'</td>').join('')+'<td>'+fmt(r.cv*100,4)+'%</td></tr>'
    }).join('')
    const res=Math.max(...Object.values(c.residuals))
    el('check').innerHTML='<p><b>'+((res>1e-4||c.drift>.01)?'Review convergence':'Screening result')+'</b> · '+c.cells.toLocaleString()+' cells · '+fmt(c.dp,4)+' Pa inlet relative to outlet · '+fmt(100*Math.abs(c.qo/c.qi-1))+'% water imbalance · '+fmt(r.recovery*100,6)+'% chlorine recovered. Pressure change over the final '+(c.iteration===256?8:80)+' iterations '+fmt(c.drift*100,3)+'%. Largest initial residual in the final iteration '+res.toExponential(2)+'.</p>'+
    '<p>15 m of 4-inch pipe follow the return tee. Variation uses (max − min) / flow-weighted mean over the full water cross-section, including near-wall cells. CV is reported separately. The reference field uses the two adjacent saturation solutions for intermediate settings. Calibration and a finer mesh are needed.</p>'+
    '<p><a href="https://pubchem.ncbi.nlm.nih.gov/compound/6909">TCCA solubility ↗</a> · <a href="https://www.oxy.com/link/0f6311f5dafe47e98795b0c1c6f4c917.aspx">ACL 90 PLUS · Table 1 ↗</a> · <a href="https://www.oxy.com/siteassets/documents/chemicals/products/other-essentials/acl_90.pdf">Typical 0.98 g/100 g for granular grades ↗</a></p>'+
    '<p>Only 50% / 0% is solved for every stack. Three tablets also have 0% / 0%, 75% / 0% and 50% / 50%. Other settings estimate the split from those runs using additive restriction losses. Estimates beyond 75% dosing or 50% isolation closure are extrapolations. Pressure excludes static elevation.</p>'+
    '<p><a href="cad/line-'+c.project+'.zip">Loop STEP · 50% / 0% ↓</a> &nbsp; <a href="pipe/'+c.id+'/paraview.zip">ParaView cutaway ↓</a> &nbsp; <a href="'+repo+'/tree/data-'+c.run+'/pipe/'+c.id+'">Hydraulic archive ↗</a> &nbsp; <a href="'+repo+'/actions/runs/'+c.run+'">Solver run ↗</a></p>'
    map.draw(c,s.field,r)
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
  let c,field,response,rate,values,version=0,zoom=1,dx=0,dy=0,drag,unit,ox,oy,alive=true
  const pos=(x,z)=>[ox+x*unit,oy-z*unit]
  const cache=new Map()
  const concentration=i=>values[i+5+response.lo]*response.wa+values[i+5+response.hi]*response.wb
  function render(){
    if(!alive||!c)return
    const dpr=Math.min(2,devicePixelRatio||1)
    const w=canvas.clientWidth,h=canvas.clientHeight
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    ctx.scale(dpr,dpr)
    if(!values)return
    const [, ,sz]=c.step
    const lo=field==='p'?c.low:0
    const range=el('range').value, log=field==='cl'&&range==='log'&&rate>0
    const hi=field==='p'?c.high:field==='u'?c.vmax:(range==='log'?response.peak:range==='main'?response.mixed*2:2*response.branchCl)
    const unitCl=response.mixed*.1
    const logMax=log?Math.log1p(hi/unitCl):1
    const legendValue=t=>log?unitCl*Math.expm1(t*logMax):lo+t*(hi-lo)
    const colorValue=x=>log?Math.log1p(x/unitCl)/logMax:(x-lo)/(hi-lo||1)
    el('units').textContent=field==='p'?'Pressure · Pa relative to outlet':field==='u'?'Velocity magnitude · m/s':'Available · mg/L as Cl₂ · '+(range==='log'?'log scale':'clipped at 2× '+(range==='main'?'outlet':'bypass'))
    el('ticks').innerHTML=[0,.25,.5,.75,1].map(t=>'<span>'+fmt(legendValue(t),3)+'</span>').join('')
    const stride=c.responses.length+5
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
    const strip=el('strip')
    strip.width=Math.round(strip.clientWidth*dpr)
    strip.height=Math.round(strip.clientHeight*dpr)
    const b=strip.getContext('2d')
    const scale=strip.width/15
    ctx.save()
    ctx.beginPath();ctx.rect(0,0,ox+1.7*unit,h);ctx.clip()
    for(let i=0;i<values.length;i+=stride){
      const width=values[i+4],left=values[i]-width/2
      let [x,y]=pos(left,values[i+1]+sz/2)
      const val=field==='cl'?concentration(i):values[i+k]
      const t=Math.round(255*colorValue(val))
      const color=palette[Math.max(0,Math.min(255,t))]
      if(values[i+1]<-.39&&values[i]>.5){
        const py=(.0508-(values[i+1]-c.mainZ)-sz/2)*strip.height/.1016
        b.fillStyle=field==='cl'?palette[Math.min(255,Math.max(0,Math.round(255*val/(2*response.mixed||1))))]:color
        b.fillRect((left-.5)*scale,py,width*scale+.5,sz*strip.height/.1016+.5)
      }
      if(x>w||y>h||x<-unit*width||y<-unit*sz)continue
      ctx.fillStyle=color
      ctx.fillRect(x,y,width*unit+.5,sz*unit+.5)
    }
    ctx.restore()
    ctx.font='600 '+(w<540?10:12)+'px system-ui'
    function label(x,z,txt,align='center',off=0){
      const [a,b]=pos(x,z)
      ctx.fillStyle='#d5e7ed';ctx.textAlign=align
      ctx.fillText(txt,a,b+off)
    }
    label(-.9,-.53,'Pump →','left',17)
    label(1.7,-.53,'Continues →','right',17)
    label(.15,-.53,'4″ main','center',17)
    label(-.5,-.10,'1″ bypass ↑','left',0)
    if(w>=530){
      label(-.5,-.24,'↑','right')
      label(.53,c.returnZ-.08,'↓','left')
      label(-.055,.04,'IN','right',-7)
      label(.065,c.returnZ,'OUT','left',21)
      label(1.1,-.4,'15 m from tee →','center',-6)
    }
    for(const [x,title,y,Z] of [[-.34,'Control',-36,0],[.423,'Isolation',-28,c.returnZ]]){
      const [a,b]=pos(x,Z)
      ctx.strokeStyle='#98b7c7';ctx.beginPath();ctx.moveTo(a,b-5);ctx.lineTo(a,b+y-4);ctx.lineTo(a+8,b+y-4);ctx.stroke()
      label(x+10/unit,Z,title,'left',y)
    }
    canvas.dataset.ready=c.id
  }
  async function draw(info,f,r){
    const token=++version
    if(c?.project!==info.project){zoom=1;dx=dy=0}
    c=info;field=f;response=r;rate=r.rate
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
        if(!values.length||values.length%(5+c.responses.length))throw Error()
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
    for(let i=0;i<values.length;i+=5+c.responses.length){
      if(x<1.7&&Math.abs(x-values[i])<=values[i+4]/2&&Math.abs(z-values[i+1])<=c.step[2]/2){
        el('probe').textContent=fmt(values[i+2],4)+' Pa · '+fmt(values[i+3],4)+' m/s · '+fmt(concentration(i),4)+' mg/L'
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

function longitudinal(el,c,r,exact,field){
  const profile=r.profile, x=c.stations
  const active=r.rate>0, m=r.mixed||1
  const sel=el('distance'), graph=el('trend')
  const peak=Math.max(...profile.map(p=>p[2]))
  const log=peak>4*m
  const yMax=active?peak*1.07:1
  const fy=v=>log?Math.log1p(v/m):v
  const y=v=>100*(1-fy(v)/fy(yMax))
  const path=j=>profile.map((p,i)=>(i?'L':'M')+x[i]*100/15+' '+y(p[j])).join(' ')
  const ticks=[1,.5,0].map(t=>log?m*Math.expm1(t*fy(yMax)):t*yMax)
  graph.setAttribute('viewBox','0 0 100 100')
  graph.setAttribute('preserveAspectRatio','none')
  graph.innerHTML=[0,25,50,75,100].map(v=>'<path stroke="#dce7eb" vector-effect="non-scaling-stroke" d="M0 '+v+' H100"/>').join('')+
    ['#2d60b5','#027a6d','#ba481d'].map((stroke,j)=>'<path d="'+path(j)+'" fill="none" stroke="'+stroke+'" stroke-width="2" vector-effect="non-scaling-stroke"/>').join('')
  el('axis').innerHTML=ticks.map(v=>'<span>'+fmt(v,3)+'</span>').join('')
  el('pass').textContent=(exact?'':'Reference · ')+(active?'15 m · CV '+fmt(100*profile.at(-1)[3],3)+'%':'No release')
  el('stations').innerHTML=[0,3,6,9,12,15].map(v=>'<span>'+v+' m</span>').join('')
  el('scale').textContent=field==='cl'?'Center cut · blue 0 to red ≥ '+fmt(r.mixed*2,4)+' mg/L (2× outlet mean)':'Center cut · '+(field==='p'?'pressure':'speed')+' scale above'
  const seconds=15*Math.PI*.0508**2*3600/c.pump
  el('uniform').textContent=(exact?'':'Profile shows the solved 50% / 0% valves. ')+
    'Drag to inspect full cross-sections every 0.25 m. Mean and CV are flow weighted. '+(log?'The chart uses a log(1 + concentration / outlet mean) scale. ':'')+
    'The cutaway compresses distance. Nominal transit takes '+fmt(seconds,3)+' s. Molecular diffusion alone would spread a tracer about '+fmt(1000*Math.sqrt(2e-9*seconds),2)+' mm RMS in one direction. Turbulence, transverse flow and numerical diffusion also affect the plume.'
  function inspect(){
    const i=Math.round(+sel.value*4)-1
    const [low,mean,high,cv]=profile[i]
    const percent=(100*x[i]/15)+'%'
    el('guide').style.left=el('cursor').style.left=percent
    el('readout').innerHTML=[['From tee',(+sel.value).toFixed(2)+' m'],['Min',fmt(low,4)],['Mean',fmt(mean,4)],['Max',fmt(high,4)],['CV',active?fmt(100*cv,3)+'%':'—']].map(([a,b])=>'<span>'+a+'<b>'+b+'</b></span>').join('')
    sel.setAttribute('aria-valuetext',sel.value+' meters, mean '+fmt(mean,4)+' milligrams per liter')
  }
  sel.oninput=inspect
  for(const plot of [graph,el('strip')]){
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);probe(e)}
    plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))probe(e)}
    function probe(e){
      const box=plot.getBoundingClientRect()
      sel.value=Math.max(.25,Math.min(15,Math.round((e.clientX-box.left)*60/box.width)/4))
      inspect()
    }
  }
  inspect()
}
