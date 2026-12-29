const $=id=>document.getElementById(id)
const repo='https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD'
const raw='https://raw.githubusercontent.com/jlowe-git/Mangrove-Tablet-Doser-CFD/fields/'
const fmt=(n,d=3)=>n==null?'—':String(+Number(n).toPrecision(d))
const unique=a=>[...new Set(a)]
const options=(a,v)=>a.map(([k,l])=>'<option value="'+k+'" '+(String(k)===String(v)?'selected':'')+'>'+l+'</option>').join('')
const metric=(label,value,unit='')=>'<div class="metric"><small>'+label+'</small><b>'+value+'</b> <span>'+unit+'</span></div>'
const stats=items=>'<div class="stats">'+items.join('')+'</div>'
const view={az:.32,el:.18,zoom:1,panX:0,panY:0,pan:false,field:'p',mode:'half',traces:!matchMedia('(prefers-reduced-motion: reduce)').matches,mark:true}
let projects=[],cases=[],selected,second,renderers=[],generation=0,page='',base=raw
const project=id=>projects.find(p=>p.id===id)
const available=id=>cases.filter(c=>c.project===id)
function pick(id,q,n,h){
  return available(id).sort((a,b)=>cost(a)-cost(b))[0]
  function cost(c){return (c.count===n?0:100)+(h===c.pitch?0:10)+Math.abs(c.flow-q)}
}
async function asset(path){
  for(const url of unique([base,raw,'results/'])){
    try{const r=await fetch(url+path,{cache:'no-cache'});if(r.ok){base=url;return r}}catch{}
  }
  throw Error('Could not load '+path)
}
function setHash(hash){
  if(location.hash==='#'+hash)route()
  else location.hash=hash
}
function openCase(c,b){
  setHash('3d/'+c.id+(b?'/'+b.id:'')+'?field='+view.field+'&mode='+view.mode)
}
function route(){
  generation++
  renderers.forEach(r=>r.stop());renderers=[]
  const [path,params]=location.hash.slice(1).split('?')
  const [name,id,other]=path.split('/')
  const search=new URLSearchParams(params)
  page=['compare','dose'].includes(name)?name:'3d'
  for(const k of ['3d','compare','dose'])$('nav'+k).classList.toggle('active',page===k)
  const [a,b]=({'3d':['HYDRAULICS','Flow through the doser'],compare:['PROJECTS','Compare CFD runs'],dose:['CHLORINE TRANSPORT','Dosing over time']})[page]
  $('heading').textContent=b;$('eyebrow').textContent=a
  $('notice').textContent=''
  if(page==='dose'){dosing(search);return}
  if(!cases.length){$('content').innerHTML='<div class="panel">No field index available. <a href="'+repo+'/actions">View run status ↗</a> or explore <a href="#dose">dosing scenarios</a>.</div>';return}
  selected=cases.find(c=>c.id===id)||selected||pick('sharp',1,3,2.4)||cases[0]
  if(page==='compare'){compare();return}
  second=cases.find(c=>c.id===other)
  if(['p','u','head'].includes(search.get('field')))view.field=search.get('field')
  if(['plane','surface','half'].includes(search.get('mode')))view.mode=search.get('mode')
  if(view.mode==='plane')Object.assign(view,{az:0,el:0})
  flow()
}
function projectMenu(cur,id,all=false){
  return '<label>Project<select id="'+id+'">'+options(projects.filter(p=>all||available(p.id).length).map(p=>[p.id,p.name]),cur)+'</select></label>'
}
function controls(c,k){
  const a=available(c.project)
  const select=(title,key,list,unit)=>'<label>'+title+'<select id="'+key+k+'">'+options(unique(list.map(f=>f[key])).sort((x,y)=>x-y).map(m=>[m,m+unit]),c[key])+'</select></label>'
  return '<div class="selects">'+projectMenu(c.project,'project'+k)+select('Tablets','count',a,'')+select('Mesh','pitch',a.filter(x=>x.count===c.count),' mm')+select('Bypass flow','flow',a.filter(x=>x.count===c.count&&x.pitch===c.pitch),' L/min')+'</div>'
}
function diagnostics(c){
  const res=Math.max(...Object.values(c.residuals))
  return '<details class="diagnostic"><summary>Run checks · '+c.cells.toLocaleString()+' cells · '+c.iteration+' iterations · '+(res>1e-4||c.drift>.01?'Review convergence':'Screening only')+'</summary><p>Inlet / outlet '+fmt(c.qi,6)+' / '+fmt(c.qo,6)+' L/min · imbalance '+fmt(100*Math.abs(1-c.qo/c.qi))+'% · inlet Re '+Math.round(c.re)+'. Water volume '+fmt(c.volume,5)+' L vs CAD '+fmt(c.reference,5)+' L.</p><p>Last initial residuals '+Object.entries(c.residuals).map(([k,v])=>k+' '+v.toExponential(2)).join(' · ')+'. Inlet pressure change over the last write interval '+fmt(c.drift*100)+'%. Minimum without elevation at XYZ ('+c.lowAt.map(x=>x.toFixed(1)).join(', ')+') mm.</p><p><a href="'+repo+'/actions/runs/'+c.run+'">Solver job ↗</a> · <a href="'+repo+'/tree/fields/'+c.id+'">Fields &amp; logs ↗</a> · <a download href="cad/'+c.project+'.zip">CAD ZIP ↓</a></p></details>'
}
function flow(){
  const gen=generation
  if(!location.hash.includes('?'))history.replaceState(null,'','#3d/'+selected.id+(second?'/'+second.id:'')+'?field='+view.field+'&mode='+view.mode)
  const group=second?[selected,second]:[selected]
  const redraw=()=>renderers.forEach(r=>r.render())
  const button=(id,text,active)=>'<button id="'+id+'" aria-pressed="'+!!active+'">'+text+'</button>'
  $('content').innerHTML='<section class="panel hydro"><div class="line tools"><div class="group">'+button('p','Pressure',view.field==='p')+button('head','With elevation',view.field==='head')+button('u','Speed',view.field==='u')+'</div><div class="group">'+button('half','Cutaway',view.mode==='half')+button('surface','Surface',view.mode==='surface')+button('plane','Center plane',view.mode==='plane')+'</div><div class="group">'+button('traces','Flow paths',view.traces)+button('mark','Minimum',view.mark)+button('pair',second?'Close split':'Split view',!!second)+'</div></div>'+
    '<div class="viewers '+(second?'split':'')+'">'+group.map((c,k)=>'<div class="model">'+controls(c,k)+'<div class="stage"><canvas id="canvas'+k+'" aria-label="Interactive water field. Drag to orbit. Scroll to zoom."></canvas><div class="stamp">'+project(c.project).name+' <span> / '+c.flow+' L/min</span></div><span class="message" id="msg'+k+'">Loading cell data…</span><div class="tip" hidden></div><div class="legend"><div class="line"><span>'+ (view.field==='p'?'Relative pressure · Pa':view.field==='head'?'Static pressure · Pa':'Speed · m/s')+'</span></div><div class="ramp"></div><div class="line ticks"></div></div></div>'+
    stats([metric('Minimum pressure',view.field==='head'?'…':fmt(c.low),'Pa'),metric('Inlet − outlet',view.field==='head'?'…':fmt(c.dp),'Pa'),metric('Peak speed',fmt(c.vmax),'m/s')])+diagnostics(c)+'</div>').join('')+'</div>'+
    '<div class="line help"><span>Drag to rotate · Shift-drag to pan · Scroll to zoom · Hover to probe</span><div class="group"><button id="minus" aria-label="Zoom out">−</button><button id="plus" aria-label="Zoom in">+</button>'+button('pan','Pan',view.pan)+'<button id="front">Front</button><button id="reset">Reset</button></div></div></section>'+
    '<div class="callout"><b>Reading the field</b> &nbsp; Steady laminar water flow. '+(view.field==='head'?'Static pressure includes ρg(z_out − z) with Z up, relative to the outlet center.':'Pressure excludes elevation head.')+' Gray outlines show the tablet section. The minimum marks the lowest cell in the whole volume, projected onto this view. White traces follow velocity with normalized animation speed. Narrow gaps and local extrema need finer meshes.</div>'
  const updateRange=()=>{
  view.lo=view.field==='p'?Math.min(...group.map(c=>c.low)):0
  view.hi=Math.max(...group.map(c=>view.field==='p'?c.high:c.vmax))
  document.querySelectorAll('.ticks').forEach(node=>node.innerHTML=[0,.25,.5,.75,1].map(t=>'<span>'+fmt(view.lo+t*(view.hi-view.lo))+'</span>').join(''))
  }
  const fieldData=group.map(c=>readField(c))
  if(view.field!=='head')updateRange()
  else Promise.all(fieldData).then(data=>{
    if(gen!==generation)return
    view.lo=Math.min(...data.map(g=>g.alt[g.hmin]))
    view.hi=Math.max(...data.map(g=>g.alt[g.hmax]))
    document.querySelectorAll('.ticks').forEach(node=>node.innerHTML=[0,.25,.5,.75,1].map(t=>'<span>'+fmt(view.lo+t*(view.hi-view.lo))+'</span>').join(''))
    redraw()
  }).catch(()=>{})
  group.forEach((c,k)=>{
    for(const key of ['project','flow','count','pitch'])$(key+k).onchange=()=>{
      const next=pick($('project'+k).value,+$('flow'+k).value,+$('count'+k).value,+$('pitch'+k).value)
      openCase(k?selected:next,k?next:second)
    }
    fieldData[k].then(g=>{
      if(gen!==generation)return
      if(view.field==='head'){
        const meta=project(c.project)
        const labels=$('canvas'+k).closest('.model').querySelectorAll('.metric b')
        labels[0].textContent=fmt(g.alt[g.hmin],5)
        labels[1].textContent=fmt(c.dp+998.2*9.80665*(meta.outletZ-meta.inletZ),5)
      }
      $('msg'+k).hidden=true;renderers.push(attach($('canvas'+k),c,g,view,redraw))
    }).catch(e=>{if(gen===generation){$('msg'+k).hidden=false;$('msg'+k).textContent=e.message}})
  })
  for(const key of ['p','u','head','half','surface','plane'])$(key).onclick=()=>{
    if(key==='p'||key==='u'||key==='head')view.field=key
    else {view.mode=key;if(key==='plane')Object.assign(view,{az:0,el:0})}
    openCase(selected,second)
  }
  for(const k of ['traces','mark','pan'])$(k).onclick=()=>{$(k).setAttribute('aria-pressed',view[k]=!view[k]);redraw()}
  $('pair').onclick=()=>openCase(selected,second?null:pick(projects.find(p=>p.id!==selected.project&&available(p.id).length)?.id,selected.flow,selected.count,selected.pitch)||selected)
  $('plus').onclick=()=>{view.zoom=Math.min(9,view.zoom*1.3);redraw()}
  $('minus').onclick=()=>{view.zoom=Math.max(.4,view.zoom/1.3);redraw()}
  for(const k of ['reset','front'])$(k).onclick=()=>{Object.assign(view,{zoom:1,panX:0,panY:0,az:k==='front'?0:.32,el:k==='front'?0:.18});redraw()}
}
function compare(){
  const rates=unique(cases.map(c=>c.flow)).sort((a,b)=>a-b)
  let html='<section class="panel pad"><div class="line"><h2>Project × bypass flow</h2><select id="quantity" aria-label="Comparison metric">'+options([['low','Minimum pressure · Pa'],['dp','Pressure drop · Pa'],['vmax','Peak speed · m/s'],['drift','Change in pressure drop · %']],'low')+'</select></div><p>Open a result to inspect the full 3D field. Use Split view to link two runs.</p><div class="scroll"><table><thead><tr><th>Project</th><th>Tablets</th><th>Mesh</th>'+rates.map(q=>'<th>'+q+' L/min</th>').join('')+'<th>Files</th></tr></thead><tbody>'
  for(const p of projects){
    for(const pair of unique(available(p.id).map(c=>c.count+'/'+c.pitch)).sort()){
      const [n,h]=pair.split('/').map(Number)
      html+='<tr><td><b>'+p.name+'</b><small>'+p.note+' · '+p.type+'</small></td><td>'+n+'</td><td>'+h+' mm</td>'+rates.map(q=>{
        const c=cases.find(x=>x.project===p.id&&x.flow===q&&x.count===n&&x.pitch===h)
        return '<td>'+(c?'<a class="cell" data-id="'+c.id+'" href="#3d/'+c.id+'"></a>':'—')+'</td>'
      }).join('')+'<td><a download href="cad/'+p.id+'.zip">CAD ↓</a></td></tr>'
    }
  }
  $('content').innerHTML=html+'</tbody></table></div><p>Minimum pressure is a local cell value. Pressure drop uses the inlet plane mean relative to the outlet. Values exclude hydrostatic head.</p><a href="'+repo+'/tree/fields">All saved fields and solver logs ↗</a></section>'
  $('quantity').onchange=()=>{const key=$('quantity').value
    document.querySelectorAll('.cell').forEach(e=>{const c=cases.find(x=>x.id===e.dataset.id);e.textContent=fmt(c[key]*(key==='drift'?100:1),4)+' ↗'
      if(Math.max(...Object.values(c.residuals))>1e-4||c.drift>.01)e.insertAdjacentHTML('beforeend','<small class="review status">Review convergence</small>')})
  }
  $('quantity').onchange()
}

async function start(){
  projects=await (await fetch('projects.json?v=2')).json()
  try {cases=await (await asset('index.json?v='+Math.floor(Date.now()/60000))).json()}catch{}
  $('share').onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);$('share').textContent='Link copied';setTimeout(()=>$('share').textContent='Copy view link',1400)}
    catch{prompt('View link',location.href)}
  }
  window.onhashchange=route
  route()
}
start().catch(e=>{$('notice').textContent=e.message})
