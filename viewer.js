const $=id=>document.getElementById(id)
const repo='https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD'
const raw='https://raw.githubusercontent.com/jlowe-git/Mangrove-Tablet-Doser-CFD/fields/'
const fmt=(n,d=3)=>n==null?'—':String(+Number(n).toPrecision(d))
const unique=a=>[...new Set(a)]
const options=(a,v)=>a.map(([k,l])=>'<option value="'+k+'" '+(String(k)===String(v)?'selected':'')+'>'+l+'</option>').join('')
const metric=(label,value,unit='')=>'<div class="metric"><small>'+label+'</small><b>'+value+'</b> <span>'+unit+'</span></div>'
const stats=items=>'<div class="stats">'+items.join('')+'</div>'
const view={az:.32,el:.18,zoom:1,panX:0,panY:0,pan:false,source:'auto',rate:75,sol:1,exponent:.65,span:'outlet',field:'p',mode:'half',traces:!matchMedia('(prefers-reduced-motion: reduce)').matches,mark:true}
let projects=[],cases=[],selected,second,renderers=[],generation=0,page=''
const project=id=>projects.find(p=>p.id===id)
const available=id=>cases.filter(c=>c.project===id)
function pick(id,q,n,h){
  return available(id).sort((a,b)=>cost(a)-cost(b))[0]
  function cost(c){return (c.count===n?0:100)+(h===c.pitch?0:10)+Math.abs(c.flow-q)}
}
async function asset(path){
  const info=cases.find(c=>c.id===path.split('/')[0])
  const sources=info?.bundled?['results/']:[raw]
  for(const url of sources){
    try{const r=await fetch(url+path);if(r.ok)return r}catch{}
  }
  throw Error('Could not load '+path)
}
function setHash(hash){
  if(location.hash!=='#'+hash)history.pushState(null,'','#'+hash)
  route()
}
function openCase(c,b){
  setHash('3d/'+c.id+(b?'/'+b.id:'')+'?field='+view.field+'&mode='+view.mode+'&source='+view.source+'&span='+view.span+'&rate='+view.rate+'&sol='+view.sol+'&exponent='+view.exponent)
}
function route(){
  generation++
  renderers.forEach(r=>r.stop());renderers=[]
  const [path,params]=location.hash.slice(1).split('?')
  const [name,id,other]=path.split('/')
  const search=new URLSearchParams(params)
  page=['compare','dose','pipe'].includes(name)?name:'3d'
  for(const k of ['3d','compare','dose','pipe'])$('nav'+k).classList.toggle('active',page===k)
  const [a,b]=({'3d':['FLOW & TRANSPORT','Flow through the doser'],pipe:['CONNECTED SYSTEM','Bypass + Main Line'],compare:['PROJECTS','Compare CFD runs'],dose:['CHLORINE TRANSPORT','Dosing over time']})[page]
  $('heading').textContent=b;$('eyebrow').textContent=a
  $('notice').textContent=''
  if(page==='pipe'){pipePage(search,generation).catch(e=>{if(page==='pipe')$('notice').textContent=e.message});return}
  if(page==='dose'){dosing(search);return}
  if(!cases.length){$('content').innerHTML='<div class="panel">No field index available. <a href="'+repo+'/actions">View run status ↗</a> or explore <a href="#dose">dosing scenarios</a>.</div>';return}
  selected=cases.find(c=>c.id===id)||selected||pick('sharp',1,3,2.4)||cases[0]
  if(page==='compare'){compare();return}
  second=cases.find(c=>c.id===other)
  view.sol=+search.get('sol')===1.2?1.2:1
  view.exponent=+search.get('exponent')>=.05&&+search.get('exponent')<=2?+search.get('exponent'):.65
  if(['auto','mean','custom','power','flux'].includes(search.get('source')))view.source=search.get('source')
  if(['all','outlet'].includes(search.get('span')))view.span=search.get('span')
  if(search.has('rate')&&+search.get('rate')>=0&&+search.get('rate')<=10000)view.rate=+search.get('rate')
  if(['p','u','cl'].includes(search.get('field')))view.field=search.get('field')
  if(['plane','surface','half'].includes(search.get('mode')))view.mode=search.get('mode')
  if(view.mode==='plane')Object.assign(view,{az:0,el:0})
  flow()
}
function projectMenu(cur,id,all=false){
  return '<label>Project<select id="'+id+'">'+options(projects.filter(p=>all||available(p.id).length).map(p=>[p.id,p.name]),cur)+'</select></label>'
}
function controls(c,k){
  const a=available(c.project)
  const select=(title,key,list,unit)=>'<label>'+title+'<select id="'+key+k+'">'+options(unique(list.map(f=>f[key])).sort((x,y)=>x-y).map(m=>[m,(key==='flow'?fmt(m,4):m)+unit]),c[key])+'</select></label>'
  return '<div class="selects">'+projectMenu(c.project,'project'+k)+select('Tablets','count',a,'')+select('Mesh','pitch',a.filter(x=>x.count===c.count),' mm')+select('Bypass flow','flow',a.filter(x=>x.count===c.count&&x.pitch===c.pitch),' L/min')+'</div>'
}
function diagnostics(c){
  const res=Math.max(...Object.values(c.residuals))
  const tr=chamberResponse(c)
  return '<details class="diagnostic"><summary>Run checks · '+(c.model||'laminar')+' · '+c.cells.toLocaleString()+' cells · '+c.iteration+' iterations · '+(res>1e-4||c.drift>.01?'Review convergence':'Screening only')+'</summary><p>Inlet / outlet '+fmt(c.qi,6)+' / '+fmt(c.qo,6)+' L/min · imbalance '+fmt(100*Math.abs(1-c.qo/c.qi))+'% · inlet Re '+Math.round(c.re)+'. Water volume '+fmt(c.volume,5)+' L vs CAD '+fmt(c.reference,5)+' L.</p><p>Last initial residuals '+Object.entries(c.residuals).map(([k,v])=>k+' '+v.toExponential(2)).join(' · ')+'. Inlet pressure change over the last write interval '+fmt(c.drift*100)+'%. Lowest pressure at XYZ ('+c.lowAt.map(x=>x.toFixed(1)).join(', ')+') mm.</p>'+(c.responses?'<p>Scalar recovery '+fmt(100*tr.recovery,6)+'% · relative residual '+tr.residual.toExponential(2)+' · <a href="'+repo+'/actions/runs/'+c.transportRun+'">Saturation transport ↗</a></p>':'')+'<p><a href="'+repo+'/actions/runs/'+c.run+'">Solver job ↗</a> · <a href="'+repo+'/tree/'+(c.bundled?'main/results':'fields')+'/'+c.id+'">Fields &amp; logs ↗</a>'+(c.bundled&&c.responses?' · <a download href="results/'+c.id+'/paraview.zip">ParaView cutaway ↓</a>':'')+' · <a download href="cad/'+c.project+'.zip">CAD ZIP ↓</a></p></details>'
}
function flow(){
  const gen=generation
  if(view.field==='cl')$('heading').textContent='Chlorine through the doser'
  if(!location.hash.includes('?'))history.replaceState(null,'','#3d/'+selected.id+(second?'/'+second.id:'')+'?field='+view.field+'&mode='+view.mode+'&source='+view.source+'&span='+view.span+'&rate='+view.rate+'&sol='+view.sol+'&exponent='+view.exponent)
  const group=second?[selected,second]:[selected]
  const redraw=()=>renderers.forEach(r=>r.render())
  const button=(id,text,active)=>'<button id="'+id+'" aria-pressed="'+!!active+'">'+text+'</button>'
  $('content').innerHTML='<section class="panel hydro"><div class="line tools"><div class="group">'+button('p','Pressure',view.field==='p')+button('u','Speed',view.field==='u')+button('cl','Chlorine',view.field==='cl')+'</div><div class="group">'+button('half','Cutaway',view.mode==='half')+button('surface','Surface',view.mode==='surface')+button('plane','Center plane',view.mode==='plane')+'</div><div class="group">'+button('traces','Flow paths',view.traces)+(view.field==='p'?button('mark','Minimum',view.mark):'')+button('pair',second?'Close split':'Split view',!!second)+'</div></div>'+
    sourceControls(group)+'<div class="viewers '+(second?'split':'')+'">'+group.map((c,k)=>'<div class="model">'+controls(c,k)+'<div class="stage"><canvas id="canvas'+k+'" aria-label="Interactive water field. Drag to orbit. Scroll to zoom."></canvas><div class="stamp">'+project(c.project).name+(c.project==='z'?' · Top → bottom':'')+' <span> / '+fmt(c.flow,4)+' L/min</span></div><span class="message" id="msg'+k+'">Loading cell data…</span><div class="tip" hidden></div><div class="legend"><div class="line"><span>'+ (view.field==='p'?'Relative pressure · Pa':view.field==='cl'?'Added chlorine · mg/L as Cl₂':'Speed · m/s')+'</span></div><div class="ramp"></div><div class="line ticks"></div></div></div>'+
    (view.field==='cl'?chlorStats(c):stats([metric('Minimum pressure',fmt(c.low),'Pa'),metric('Inlet − outlet',fmt(c.dp),'Pa'),metric('Peak speed',fmt(c.vmax),'m/s')]))+describe(c)+diagnostics(c)+'</div>').join('')+'</div>'+
    '<div class="line help"><span>Drag to rotate · Shift-drag to pan · Scroll to zoom · Hover to probe</span><div class="group"><button id="minus" aria-label="Zoom out">−</button><button id="plus" aria-label="Zoom in">+</button>'+button('pan','Pan',view.pan)+'<button id="front">Front</button><button id="reset">Reset</button></div></div></section>'+
    '<div class="callout"><b>Reading the field</b> &nbsp; '+(view.field==='cl'?'The source decreases locally as water approaches saturation. Outlet values are available chlorine before main-line dilution, cyanurate speciation, demand or decay. They do not measure free chlorine.':'Pressure is relative to the outlet. The minimum marker projects the lowest cell in the full volume.')+' Gray outlines show the tablet section. Traces follow velocity with normalized animation speed. Narrow gaps and local extrema need finer meshes.</div>'
  bindSource()
  const updateRange=()=>{
  view.lo=view.field==='p'?Math.min(...group.map(c=>c.low)):0
  view.hi=Math.max(...group.map(c=>view.field==='p'?c.high:view.field==='u'?c.vmax:view.span==='all'?chamberResponse(c).peak:chamberResponse(c).mixed*2))
  document.querySelectorAll('.ticks').forEach(node=>node.innerHTML=[0,.25,.5,.75,1].map(t=>'<span>'+fmt(view.lo+t*(view.hi-view.lo))+'</span>').join(''))
  }
  const fieldData=group.map(c=>readField(c))
  updateRange()
  group.forEach((c,k)=>{
    for(const key of ['project','flow','count','pitch'])$(key+k).onchange=()=>{
      const next=pick($('project'+k).value,+$('flow'+k).value,+$('count'+k).value,+$('pitch'+k).value)
      openCase(k?selected:next,k?next:second)
    }
    fieldData[k].then(g=>{
      if(gen!==generation)return
      $('msg'+k).hidden=true;renderers.push(attach($('canvas'+k),c,g,view,redraw))
    }).catch(e=>{if(gen===generation){$('msg'+k).hidden=false;$('msg'+k).textContent=e.message}})
  })
  for(const key of ['p','u','cl','half','surface','plane'])$(key).onclick=()=>{
    if(key==='p'||key==='u'||key==='cl')view.field=key
    else {view.mode=key;if(key==='plane')Object.assign(view,{az:0,el:0})}
    openCase(selected,second)
  }
  for(const k of ['traces','mark','pan'])if($(k))$(k).onclick=()=>{$(k).setAttribute('aria-pressed',view[k]=!view[k]);redraw()}
  $('pair').onclick=()=>openCase(selected,second?null:pick(projects.find(p=>p.id!==selected.project&&available(p.id).length)?.id,selected.flow,selected.count,selected.pitch)||selected)
  $('plus').onclick=()=>{view.zoom=Math.min(9,view.zoom*1.3);redraw()}
  $('minus').onclick=()=>{view.zoom=Math.max(.4,view.zoom/1.3);redraw()}
  for(const k of ['reset','front'])$(k).onclick=()=>{Object.assign(view,{zoom:1,panX:0,panY:0,az:k==='front'?0:.32,el:k==='front'?0:.18});redraw()}
}

function comparisonValue(c,key){
  if(key==='outlet'||key==='peak'){
    if(!c.responses)return null
    const r=chamberResponse(c,'auto',1)
    return key==='peak'?r.peak:r.mixed
  }
  return c[key]*(key==='drift'?100:1)
}
function metricLink(c,key){
  return '#3d/'+c.id+'?mode=half&field='+(['peak','outlet'].includes(key)?'cl':key==='vmax'?'u':'p')+'&source=auto'
}
function sweep(key){
  const groups=unique(cases.map(c=>c.count+'/'+c.pitch))
  const get=k=>cases.filter(c=>c.count+'/'+c.pitch===k)
  groups.sort((a,b)=>get(b).length-get(a).length)
  const runs=get(groups[0]).filter(c=>comparisonValue(c,key)!=null),palette=['#09806d','#4276ce','#bd7021','#9748ae','#546470']
  const qs=unique(runs.map(c=>c.flow)).sort((a,b)=>a-b)
  if(qs.length<2)return ''
  const v=c=>comparisonValue(c,key)
  const lo=Math.min(0,...runs.map(v)),hi=Math.max(0,...runs.map(v))
  const x=c=>85+705*(c.flow-qs[0])/(qs.at(-1)-qs[0])
  const y=c=>22+155*(hi-v(c))/(hi-lo||1)
  let svg='<svg viewBox="0 0 855 227" aria-label="Comparison against bypass flow">'
  for(const t of [0,.25,.5,.75,1]){
    const h=22+155*t
    svg+='<path d="M85 '+h+'h705" stroke="#dce7e9"/><text x="75" y="'+(h+4)+'" text-anchor="end">'+fmt(hi-t*(hi-lo))+'</text>'
  }
  for(const q of qs)svg+='<text x="'+x({flow:q})+'" y="204" text-anchor="middle" >'+fmt(q,3)+' L/min</text>'
  let legend=''
  projects.forEach((p,i)=>{
    const a=runs.filter(c=>c.project===p.id).sort((a,b)=>a.flow-b.flow)
    if(!a.length)return
    const color=palette[i%palette.length]
    legend+='<b style="color:'+color+'">● '+p.name+'</b> '
    svg+='<polyline fill="none" stroke="'+color+'" stroke-width="2.4" points="'+a.map(c=>x(c)+','+y(c)).join(' ')+'"/>'
    for(const c of a)svg+='<a href="'+metricLink(c,key)+'"><circle fill="'+color+'" cx="'+x(c)+'" cy="'+y(c)+'" r="5" stroke="white" stroke-width="1.5"><title>'+p.name+' · '+c.flow+' L/min · '+fmt(v(c),5)+'</title></circle></a>'
  })
  return '<div class="sweep"><div><h2>'+$('quantity').selectedOptions[0].textContent+'</h2><p>'+runs[0].count+' tablets · '+runs[0].pitch+' mm grid</p>'+legend+'<p>Dots are solved cases. Lines guide the eye.</p></div>'+svg+'</svg></div>'
}

function compare(){
  const rates=unique(cases.map(c=>c.flow)).sort((a,b)=>a-b)
  let html='<section class="panel pad"><div class="line"><h2>Project × bypass flow</h2><select id="quantity" aria-label="Comparison metric">'+options([['low','Minimum pressure · Pa'],['dp','Pressure drop · Pa'],['vmax','Peak speed · m/s'],['outlet','Chlorine at outlet · mg/L'],['peak','Peak cell chlorine · mg/L'],['drift','Change in pressure drop · %']],'low')+'</select></div><p>Open a result to inspect the 3D field. <a href="#3d/lower-3-4.391078-2.4/sharp-3-4.391078-2.4?field=cl&mode=plane&source=custom&rate=75&span=outlet">Compare plate removal at equal release ↗</a></p><div id="sweep"></div><div class="scroll"><table><thead><tr><th>Project</th><th>Tablets</th><th>Mesh</th>'+rates.map(q=>'<th>'+fmt(q,4)+' L/min</th>').join('')+'<th>Files</th></tr></thead><tbody>'
  for(const p of projects){
    for(const pair of unique(available(p.id).map(c=>c.count+'/'+c.pitch)).sort((a,b)=>parseInt(a)-parseInt(b)||a.localeCompare(b))){
      const [n,h]=pair.split('/').map(Number)
      html+='<tr><td><b>'+p.name+'</b><small>'+p.note+' · '+p.type+'</small></td><td>'+n+'</td><td>'+h+' mm</td>'+rates.map(q=>{
        const c=cases.find(x=>x.project===p.id&&x.flow===q&&x.count===n&&x.pitch===h)
        return '<td>'+(c?'<a class="cell" data-id="'+c.id+'" href="#3d/'+c.id+'"></a>':'—')+'</td>'
      }).join('')+'<td><a download href="cad/'+p.id+'.zip">CAD ↓</a></td></tr>'
    }
  }
  $('content').innerHTML=html+'</tbody></table></div><p>Minimum pressure is a local cell value. Pressure drop uses the inlet plane mean relative to the outlet. Chlorine uses each project’s nominal target with 1 g TCCA per 100 g water at 25 °C. Compare equal targets in Split view.</p><a href="'+repo+'/tree/fields">All saved fields and solver logs ↗</a></section>'+tableMartin()
  $('quantity').onchange=()=>{const key=$('quantity').value
    $('sweep').innerHTML=sweep(key)
    document.querySelectorAll('.cell').forEach(e=>{const c=cases.find(x=>x.id===e.dataset.id);e.href=metricLink(c,key);e.textContent=fmt(comparisonValue(c,key),4)+' ↗'
      if(Math.max(...Object.values(c.residuals))>1e-4||c.drift>.01)e.insertAdjacentHTML('beforeend','<small class="review status">Review convergence</small>')})
  }
  $('quantity').onchange()
}

async function start(){
  projects=await (await fetch('projects.json?v=8')).json()
  const runs=new Map()
  await Promise.all(['results/',raw].map(async base=>{
    try{
      const r=await fetch(base+'index.json?v='+Math.floor(Date.now()/60000),{cache:'no-cache',signal:AbortSignal.timeout(6500)})
      if(!r.ok)return
      for(const c of await r.json()){
        if(!project(c.project)||(c.project==='z'&&c.direction!=='top-down'))continue
        const old=runs.get(c.id),bundled=base==='results/'
        if(old?.responses&&!c.responses)continue
        if(!old||Number(old.run)<Number(c.run)||(c.run===old.run&&(Number(c.transportRun||0)>Number(old.transportRun||0)||(c.transportRun===old.transportRun&&bundled))))runs.set(c.id,{...c,bundled})
      }
    }catch{}
  }))
  cases=[...runs.values()].sort((a,b)=>a.id.localeCompare(b.id))
  $('share').onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);$('share').textContent='Link copied';setTimeout(()=>$('share').textContent='Copy view link',1400)}
    catch{prompt('View link',location.href)}
  }
  window.onhashchange=route
  route()
}
start().catch(e=>{$('notice').textContent=e.message})
