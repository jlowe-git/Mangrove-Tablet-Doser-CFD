const paper='https://open.clemson.edu/all_theses/3426/'
function benchmark(c){
  return project(c.project).table?.find(row=>Math.abs(row.flow-c.flow)<.00001)
}
function release(c){
  const row=benchmark(c)
  if(view.source==='custom')return view.rate
  if(view.source==='mean')return 345
  if(view.source==='flux')return .035*70906*60*c.area/1e6
  if(row)return row.rate
  return 75*c.area/21796
}
function sourceControls(group){
  if(view.field!=='cl')return ''
  const mixed=group.some(c=>!!benchmark(c))&&group.some(c=>!benchmark(c))
  return '<div class="chem"><label>Release assumption<select id="basis">'+options([
    ['auto','Project default'],['custom','Fixed total release'],['mean','Martin · 345 mg/min'],['flux','Martin · 0.035 mol/m²/s']
  ],view.source)+'</select></label>'+
  (view.source==='custom'?'<label>mg/min as Cl₂<input id="customrate" type="number" min="0" max="10000" step="any" value="'+view.rate+'"></label>':'')+
  '<label>Color range<select id="span">'+options([['outlet','0 – 2× outlet'],['all','Full range']],view.span)+'</select></label>'+
  '<p>'+(view.source==='auto'?(mixed?'Different defaults. Choose fixed release to isolate geometry. ': '')+'Martin uses Table 1 at each flow. Other Projects assume 75 mg/min per 217.96 cm².':view.source==='flux'?'Thesis 2D flux applied to actual 3D area. This is a sensitivity test.':view.source==='mean'?'One-tablet experimental mean applied as a fixed total to each case.':'The same available chlorine release is imposed in each pane.')+' '+(view.span==='all'?'':'Higher values saturate the color scale. Hover for the cell value.')+'</p></div>'
}
function bindSource(){
  for(const [id,key] of [['basis','source'],['customrate','rate'],['span','span']]){
    if(!$(id))continue
    $(id).onchange=()=>{
      if(id==='customrate'&&(!$(id).checkValidity()||!$(id).value)){$(id).value=view.rate;return}
      view[key]=key==='rate'?+$(id).value:$(id).value
      openCase(selected,second)
    }
  }
}
function chlorStats(c){
  const d=c.chlorine,rate=release(c)
  return stats([metric('Release',fmt(rate,5),'mg/min'),metric('Outlet · flow weighted',d?fmt(d.meanOutlet*rate,4):'—','mg/L'),metric('Peak cell',d?fmt(d.peak*rate,4):'—','mg/L')])
}
function describe(c){
  const row=benchmark(c)
  if(!row)return c.project==='lower'?'<div class="context">No bottom plate · The stack rests 19.7 mm below the original seat. The three-tablet stack has 21% more exposed area. Actual release needs measurement.</div>':''
  return '<div class="context"><b>Martin 2020 · Table 1</b> &nbsp; '+row.gpm+' US gpm · '+row.rate.toFixed(2)+' mg/min as Cl₂ · '+row.mgL.toFixed(2)+' mg/L measured. <a href="#dose?project=martin&trial='+row.gpm+'">7-hour scenario ↗</a><br>Approximate chamber, same-side ports. The experiment supplies the default source, so the outlet comparison is not independent validation.</div>'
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
