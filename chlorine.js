const paper='https://open.clemson.edu/all_theses/3426/'
function benchmark(c){
  return project(c.project).table?.find(row=>Math.abs(row.flow-c.flow)<.00001)
}
function chamberResponse(c,source=view.source,sol=view.sol){
  const potential=source==='auto'?(benchmark(c)?.rate??75*c.area/21796):nominal(c,source,c.flow,view.rate,view.exponent)
  if(!c.responses)return {rate:0,peak:0,mixed:0,potential}
  return tcca(c,potential,sol)
}
function sourceControls(){
  if(view.field!=='cl')return ''
  const power=view.source==='power'
  return '<div class="chem"><label>Dissolution model<select id="basis">'+options([
    ['auto','Project default'],['power','Flow power × area'],['custom','Fixed release target'],['mean','Martin · 345 mg/min'],['flux','Martin · 0.035 mol/m²/s']
  ],view.source)+'</select></label>'+
  (view.source==='custom'||power?'<label>Reference mg/min<input required id="customrate" type="number" min="0" max="10000" step="any" value="'+view.rate+'"></label>':'')+
  (power?'<label>Flow exponent<input required id="powerExp" type="number" min=".05" max="2" step="any" value="'+view.exponent+'"></label>':'')+
  '<label>TCCA at 25 °C · g / 100 g water<select id="sol25">'+options([[1,'1.0 · default'],[1.2,'1.2 · sensitivity case']],view.sol)+'</select></label>'+
  '<label>Color range<select id="span">'+options([['outlet','0 – 2× outlet'],['all','Full range']],view.span)+'</select></label>'+
  '<p>'+(power?'Reference at 1 L/min per 217.96 cm². The exponent is illustrative. ':view.source==='auto'?'Martin uses Table 1 as a target. Other projects use 75 mg/min per 217.96 cm². ':'')+'Saturation slows dissolution at each exposed face. The model caps available chlorine at '+(view.sol*9000).toLocaleString()+' mg/L as Cl₂.</p></div>'
}
function bindSource(){
  for(const [id,key] of [['basis','source'],['customrate','rate'],['span','span'],['powerExp','exponent'],['sol25','sol']]){
    if(!$(id))continue
    $(id).onchange=()=>{
      if(!$(id).checkValidity()){$(id).value=view[key];return}
      view[key]=typeof view[key]==='number'?+$(id).value:$(id).value
      openCase(selected,second)
    }
  }
}
function chlorStats(c){
  const r=chamberResponse(c)
  if(!c.responses)return '<p>TCCA calculation pending.</p>'
  return stats([metric('Target',fmt(r.potential,5),'mg/min'),metric('Released',fmt(r.rate,4),'mg/min'),metric('Outlet',fmt(r.mixed,4),'mg/L'),metric('Peak bound',fmt(r.peak,4),'mg/L')])+(r.beyond?'<p>Beyond the fitted grid. Holding the last response.</p>':'')
}
function describe(c){
  const row=benchmark(c)
  if(!row)return c.project==='lower'?'<div class="context">No bottom plate · The stack rests 19.7 mm below the original seat. The three-tablet stack has 21% more exposed area. Actual release needs measurement.</div>':''
  return '<div class="context"><b>Martin 2020 · Table 1</b> &nbsp; '+row.gpm+' US gpm · '+row.rate.toFixed(2)+' mg/min as Cl₂ · '+row.mgL.toFixed(2)+' mg/L measured. <a href="#dose?project=martin&trial='+row.gpm+'">7-hour scenario ↗</a><br>Approximate chamber, same-side ports. The experimental release sets the nominal target. The TCCA comparison applies additional saturation feedback.</div>'
}
function tableMartin(){
  const m=project('martin')
  if(!m)return ''
  return '<section class="panel pad thesis"><div class="line"><h2>Martin 2020 · One-tablet benchmark</h2><a target="_blank" href="'+paper+'">Clemson thesis ↗</a></div><p>Experiment 2 · one tablet, seven hours, upper inlet and lower outlet on the same side. Release was inferred from measured free chlorine at the outlet. Select a bypass flow to view transport in the 3D analogue.</p><div class="scroll"><table><thead><tr><th>US gpm</th><th>Bypass L/min</th><th>Measured mg/L</th><th>Release mg/min</th><th>Time series</th></tr></thead><tbody>'+
    m.table.map(row=>{
      const c=available('martin').find(r=>r.flow===row.flow)
      return '<tr><td>'+row.gpm.toFixed(2)+'</td><td>'+(c?'<a href="#3d/'+c.id+'?field=cl&mode=plane&source=auto">'+row.flow.toFixed(3)+' ↗</a>':row.flow.toFixed(3))+'</td><td>'+row.mgL.toFixed(2)+'</td><td>'+row.rate.toFixed(2)+'</td><td><a href="#dose?project=martin&trial='+row.gpm+'">7 hours ↗</a></td></tr>'
    }).join('')+'</tbody></table></div><p>The mean source was 345 mg/min. The separate 0.035 mol/m²/s flux comes from the 2D model and gives a different total on a 3D tablet. Concentrations are before dilution in the main.</p></section>'
}
