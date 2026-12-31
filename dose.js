const laws={total:'Fixed total release · mg/min',shrink:'Shrinking surface × flow power',sat:'Saturating flow × shrinking surface',power:'Flow power · fixed area',reference:'Constant release while flowing'}
const profiles={cloud:'Solar · passing clouds',solar:'Solar · clear sky',steady:'Constant flow',cycle:'Two hours on / off',custom:'Custom hourly flow'}
const defaults={
  project:'sharp',count:3,profile:'cloud',hours:24,flow:150,split:1,law:'shrink',rate:75,grams:200,percent:90,exponent:.65,half:.5,idle:0,limit:10800,sol:1,
  inlet:0,demand:.2,contact:30,decay:.1,custom:'0,0,0,0,0,0,20,35,70,115,120,90,150,145,60,90,30,10,0,0,0,0,0,0'
}
let lastScenario
function dosing(query){
  const trials=project('martin').table
  const trial=trials.find(x=>x.gpm===+query.get('trial'))
  if(trial)query=new URLSearchParams({project:'martin',flow:trial.flow,count:1,split:100,profile:'steady',law:'total',rate:trial.rate,hours:7,grams:400,percent:90,demand:0,inlet:0,contact:0,decay:0})
  const s={...defaults,...(query.size?{}:lastScenario)}
  if(!query.size&&selected&&(!lastScenario||selected.project!==lastScenario.project)){s.project=selected.project;s.count=selected.count;s.flow=selected.flow*100}
  if(!query.size&&selected&&(!lastScenario||selected.project!==lastScenario.project)&&benchmark(selected)){
    const r=benchmark(selected)
    Object.assign(s,{project:'martin',flow:r.flow,count:1,split:100,profile:'steady',law:'total',rate:r.rate,hours:7,grams:400,demand:0,contact:0,decay:0})
  }
  const choose=(label,id,choices)=>{
    const a=Object.entries(choices)
    if(Object.hasOwn(choices,query.get(id)))s[id]=query.get(id)
    return '<label>'+label+'<select id="'+id+'">'+options(a,s[id])+'</select></label>'
  }
  const number=(label,id,min,max,step='any')=>{
    const v=Number(query.get(id))
    if(query.has(id)&&Number.isFinite(v)&&v>=min&&v<=max)s[id]=v
    return '<label>'+label+'<input type="number" id="'+id+'" step="'+step+'" min="'+min+'" max="'+max+'" required value="'+s[id]+'"></label>'
  }
  if(project(query.get('project')))s.project=query.get('project')
  $('content').innerHTML='<div class="callout amber"><b>Uncalibrated scenario.</b> The curves use CAD volume, exposed tablet area and assumed kinetics. This time series uses a well-mixed chamber independently of the 3D field. Values are available chlorine equivalents. Free residual requires cyanurate chemistry and demand data.</div>'+
    '<div class="layout"><form class="panel pad" id="inputs"><div class="line"><h2>Scenario</h2><button type="button" id="restore">Reset</button></div>'+
    projectMenu(s.project,'project',true)+'<label id="trialRow">Martin · 7 h benchmark<select id="trial"><option value="">Load a test flow…</option>'+options(trials.map(r=>[r.gpm,r.gpm+' US gpm · '+r.rate+' mg/min']),'')+'</select></label>'+choose('System flow profile','profile',profiles)+
    '<label id="customRow">24 hourly flows · L/min<textarea rows="3" id="custom"></textarea></label>'+
    '<div class="twocol">'+number('Peak L/min','flow',0,5000)+number('Bypass %','split',0,100)+number('Hours','hours',1,168,1)+number('Tablets','count',1,10,1)+'</div>'+
    choose('Dissolution law','law',laws)+number('Reference release · mg/min as Cl₂','rate',0,10000)+
    '<div class="twocol">'+number('g per tablet','grams',1,5000)+number('Available Cl₂ %','percent',0,100)+number('Flow exponent','exponent',.05,2)+number('Half-rate L/min','half',.01,100)+'</div>'+
    '<label>TCCA · g per 100 g water at 25 °C<select id="sol">'+options([[1,'1.0 · default'],[1.2,'1.2 · sensitivity case']],+query.get('sol')===1.2?1.2:s.sol)+'</select></label><p id="dose-cap"></p>'+
    '<details><summary>Stagnation &amp; chlorine demand</summary><div class="twocol">'+number('Idle release %','idle',0,100)+number('Optional lower cap mg/L','limit',.1,10800)+number('Inlet mg/L','inlet',0,100)+number('Demand mg/L','demand',0,100)+number('Contact min','contact',0,10000)+number('Decay per h','decay',0,10)+'</div></details></form>'+
    '<div class="panel pad output"><div class="line"><h2>Simulated delivery</h2><button id="csv">Export CSV ↓</button></div><div id="out"></div></div></div>'
  $('custom').value=query.get('custom')??s.custom
  $('trial').onchange=()=>{if($('trial').value)setHash('dose?project=martin&trial='+$('trial').value)}
  $('restore').onclick=()=>{lastScenario={...defaults};setHash('dose')}
  $('inputs').onsubmit=e=>e.preventDefault()
  let result
  function update(){
    const isMartin=$('project').value==='martin'
    $('trialRow').hidden=!isMartin
    $('count').max=project($('project').value).area.length
    if(+$('count').value>+$('count').max)$('count').value=$('count').max
    $('count').readOnly=isMartin
    const countOk=project($('project').value).area[+$('count').value-1]!=null
    $('count').setCustomValidity(countOk?'':'Select 1, 2, 3, 5 or 10 tablets.')
    if(!countOk){$('out').textContent='Select 1, 2, 3, 5 or 10 tablets.';$('csv').disabled=true;return}
    $('rate').parentElement.firstChild.textContent=$('law').value==='total'?'Fixed total · mg/min as Cl₂':'Reference release · mg/min as Cl₂'
    $('customRow').hidden=$('profile').value!=='custom'
    $('flow').disabled=$('profile').value==='custom'
    $('half').disabled=$('law').value!=='sat'
    $('exponent').disabled=!['power','shrink'].includes($('law').value)
    $('csv').disabled=true
    if(!$('inputs').checkValidity()){$('out').textContent='Check the highlighted input limits.';return}
    const vals={}
    for(const key in defaults)vals[key]=typeof defaults[key]==='string'?$(key).value:+$(key).value
    const custom=vals.custom.trim().split(/[\s,]+/).map(Number)
    if(vals.profile==='custom'&&(custom.length!==24||custom.some(x=>!Number.isFinite(x)||x<0||x>5000))){
      $('out').textContent='Enter 24 hourly flows between 0 and 5,000 L/min, beginning at midnight.';return
    }
    const meta=project(vals.project)
    const cfg={...vals,custom,area:meta.area[vals.count-1],volume:meta.litres[vals.count-1]}
    $('dose-cap').textContent='Effective cap '+fmt(Math.min(cfg.limit,100*cfg.sol*cfg.percent),5)+' mg/L as available Cl₂. Solubility and saturation feedback apply before delivery.'
    result=scenario(cfg)
    const ref=cfg.law==='total'?scenario({...cfg,rate:345},'total'):scenario(cfg,'reference')
    lastScenario=vals
    history.replaceState(null,'','#dose?'+new URLSearchParams(vals))
    $('csv').disabled=false
    const range=a=>a[0]===null?'—':a.map(x=>fmt(x)).join(' – ')
    const matching=available(vals.project).filter(c=>c.count===vals.count)
    const max=Math.max(0,...matching.map(c=>c.flow))
    const row=trials.find(r=>isMartin&&vals.law==='total'&&vals.profile==='steady'&&Math.abs(r.flow-vals.flow*vals.split/100)<.00001&&r.rate===vals.rate)
    $('out').innerHTML=(row?'<div class="context">Martin Table 1 · '+row.gpm+' US gpm · '+row.mgL.toFixed(2)+' mg/L measured at the bypass outlet. Release is imposed from the test mean. The startup curve and stock assumptions are illustrative.</div>':'')+stats([metric('Delivered min – max',range(result.rate),'mg/min'),metric('Added min – max',range(result.dose),'mg/L'),metric('After demand · min – max',range(result.residual),'mg/L')])+
    '<p>Flowing minutes only · '+fmt(result.litres/1000,4)+' m³ pumped · '+fmt(result.delivered/1000,4)+' g delivered · '+fmt(result.mean)+' mg/L volume-weighted dose.</p>'+
    '<div class="graphkey"><b>Selected scenario</b> &nbsp; <span>┄ '+(vals.law==='total'?'345 mg/min reference':'Constant-release reference')+'</span></div><div id="charts"></div>'+
    '<div class="line"><label for="clock" id="time"></label><input type="range" min="0" max="'+(result.rows.length-1)+'" value="'+Math.min(720,Math.floor(result.rows.length/2))+'" id="clock"></div><p id="instant"></p>'+
    '<div class="callout">Peak bypass '+fmt(result.peak)+' L/min · '+(matching.length?'Saved CFD flows '+unique(matching.map(c=>c.flow)).sort((a,b)=>a-b).map(x=>fmt(x,4)).join(', ')+' L/min.':'No matching CFD runs.')+(result.peak>max?' Peak exceeds the saved range.':'')+' The scenario uses a fixed bypass fraction. It does not interpolate CFD fields.</div>'+
    '<details><summary>How the scenario works</summary><p>Initial exposed area '+fmt(cfg.area/100,5)+' cm² and mixed volume '+fmt(cfg.volume,5)+' L. Fixed total release bypasses area and velocity scaling up to the saturation limit. Flow-dependent release slows by the remaining unsaturated fraction of the mixed chamber. Reference release for the remaining laws is defined at 1 L/min and 217.96 cm². Flow power uses (Qᵦ / 1 L/min)ⁿ. The saturating law uses Qᵦ(1 + K)/(Qᵦ + K) with flows expressed in L/min. Shrinking surface multiplies release by the remaining mass fraction to the power ⅔.</p><p>A one-minute mixed-volume balance tracks available chlorine left in the tablets, dissolved in the housing and discharged into the main. The idle fraction allows buildup during stops. The cap limits pool concentration. After-demand chlorine equals max(0, inlet + added dose − demand) times exp(−decay × contact hours). A gap means no water delivered. Each daily profile repeats.</p></details>'
    const charts=[['flow','System flow','L/min','#3979cc'],['delivered','Delivered chlorine','mg/min','#087f76'],['dose','Added dose','mg/L','#087f76'],['residual','Estimated free residual','mg/L','#087f76']]
    $('charts').innerHTML=charts.map(([key,title,unit,color])=>{
      const a=result.rows,b=ref.rows
      const peak=Math.max(1e-9,...a.map(r=>r[key]),...b.map(r=>r[key]))
      function path(rows){
        let move=true,d=''
        rows.forEach((r,i)=>{
          if(r[key]==null){move=true;return}
          d+=(move?'M':'L')+(55+610*i/(a.length-1)).toFixed(2)+' '+(92-78*r[key]/peak).toFixed(2)
          move=false
        })
        return d
      }
      return '<div class="chart"><strong>'+title+' · '+unit+'</strong><svg viewBox="0 0 680 115" role="img" aria-label="'+title+' versus elapsed hours">'+[0,.5,1].map(t=>'<path d="M55 '+(92-78*t)+'h610" stroke="#dfe8eb"/><text x="49" y="'+(96-78*t)+'" text-anchor="end">'+fmt(t*peak)+'</text>').join('')+[0,.25,.5,.75,1].map(t=>'<text x="'+(55+t*610)+'" y="110" text-anchor="middle">'+fmt(t*vals.hours)+'h</text>').join('')+
      (key==='flow'?'':'<path d="'+path(b)+'" stroke="#b07233" stroke-width="2" stroke-dasharray="5 4" fill="none"/>')+
      '<path d="'+path(a)+'" stroke="'+color+'" fill="none" stroke-width="2.4"/><line y1="6" y2="94" stroke="#14374d" class="cursor"/></svg></div>'
    }).join('')
    function read(){
      const i=+$('clock').value,r=result.rows[i],x=55+610*i/(result.rows.length-1)
      document.querySelectorAll('.cursor').forEach(el=>{el.setAttribute('x1',x);el.setAttribute('x2',x)})
      $('time').textContent='Day '+(1+Math.floor(i/1440))+' · '+String(Math.floor(i/60)%24).padStart(2,'0')+':'+String(i%60).padStart(2,'0')
      $('instant').textContent='Bypass '+fmt(r.bypass)+' L/min · Released '+fmt(r.release)+' mg/min · Delivered '+fmt(r.delivered)+' mg/min · Residual '+fmt(r.residual)+' mg/L · Stock '+fmt(r.stock/1000)+' g as Cl₂'
    }
    $('clock').oninput=read;read()
    document.querySelectorAll('.chart svg').forEach(svg=>svg.onpointermove=e=>{
      const b=svg.getBoundingClientRect()
      $('clock').value=Math.round((result.rows.length-1)*((e.clientX-b.left)/b.width*680-55)/610);read()
    })
  }
  $('inputs').oninput=update;update()
  $('csv').onclick=()=>{
    const data=['minute_start,flow_Lmin,bypass_Lmin,released_mgmin,delivered_mgmin,added_mgL,residual_mgL,stock_end_mg,pool_end_mg',...result.rows.map(r=>Object.values(r).join(','))]
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data.join('\n')],{type:'text/csv'}));a.download=lastScenario.project+'-scenario.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
}
