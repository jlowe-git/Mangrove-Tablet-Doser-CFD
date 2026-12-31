const colors=['#315ee8','#2097fd','#26dac4','#d0e880','#ffad42','#fa554b']
const palette=Array.from({length:256},(_,i)=>{
  const t=i/255*(colors.length-1), a=Math.min(colors.length-2,Math.floor(t))
  return 'rgb('+[1,3,5].map(k=>{
    const c=j=>parseInt(colors[j].slice(k,k+2),16)
    return Math.round(c(a)+(t-a)*(c(a+1)-c(a)))
  }).join(',')+')'
})
const cache=new Map()
async function readField(c){
  const g=await hydraulic(c)
  if(view.field!=='cl')return g
  if(!c.responses)throw Error('Saturation calculation pending for this run.')
  const r=chamberResponse(c)
  if(!g.sat){
    const res=await asset(c.id+'/saturation.gz?job='+c.transportRun)
    let b=await res.arrayBuffer()
    const bytes=c.cells*2*c.responses.length
    if(b.byteLength!==bytes)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    if(b.byteLength!==bytes)throw Error('Unexpected TCCA field size')
    g.sat=new Uint16Array(b)
  }
  const cl=new Float32Array(c.cells),scale=Math.log1p(9000000)/65535
  for(let i=0;i<c.cells;i++){
    const a=Math.expm1(g.sat[i+r.lo*c.cells]*scale)*.001
    const b=Math.expm1(g.sat[i+r.hi*c.cells]*scale)*.001
    cl[i]=Math.min(r.cap,r.wa*a+r.wb*b)
  }
  return {...g,cl}
}
async function hydraulic(c){
  if(cache.has(c.id))return cache.get(c.id)
  const res=await asset(c.id+'/water.bin.gz?run='+c.run)
  const data=await res.arrayBuffer()
  const buffer=new Uint8Array(data)[0]===31 && data.byteLength!==22*c.cells ?
    await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():data
  const n=c.cells
  if(buffer.byteLength!==22*n)throw Error('Unexpected field size')
  const ijk=new Uint16Array(buffer,0,n*3)
  const f=new Float32Array(buffer.slice(6*n)), speed=new Float32Array(n)
  const dims=[0,0,0]
  for(let i=0;i<3*n;i++)dims[i%3]=Math.max(dims[i%3],ijk[i]+1)
  const [nx,ny,nz]=dims, sy=nz+2,sx=sy*(ny+2)
  const table=new Int32Array(sx*(nx+2))
  const key=(x,y,z)=>(x+1)*sx+(y+1)*sy+z+1
  const pos=i=>[ijk[i*3],ijk[i*3+1],ijk[i*3+2]]
  let min=0
  const meta=project(c.project)
  for(let i=0;i<n;i++){
    table[key(...pos(i))]=i+1
    const j=n+3*i
    speed[i]=Math.hypot(f[j],f[j+1],f[j+2])
    if(f[i]<f[min])min=i
  }
  const surface=[],half=[],plane=[],seeds=[]
  const mid=Math.floor(ny/2)
  for(let i=0;i<n;i++){
    const [x,y,z]=pos(i), k=key(x,y,z)
    const wall=!table[k-1]||!table[k+1]||!table[k-sy]||!table[k+sy]||!table[k-sx]||!table[k+sx]
    if(wall)surface.push(i)
    if(y===mid)plane.push(i)
    if((wall&&y>mid)||y===mid)half.push(i)
    if(((x===(meta.reverseX?nx-1:0)&&(!meta.sameSide||c.origin[2]+z*c.step[2]>meta.splitZ)&&i%3===0)||i%2603===0)&&speed[i]>c.vmax*.008)seeds.push(i)
  }
  // Geometry follows U. Tracer animation uses normalized distance, not elapsed time.
  const paths=[]
  for(const seed of seeds){
    const r=pos(seed), line=[]
    for(let j=0;j<650;j++){
      let i=table[key(...r.map(Math.round))]-1
      if(!(i>=0)||speed[i]<c.vmax*.001)break
      line.push(r.slice())
      for(let a=0;a<3;a++)r[a]+=.66*f[n+i*3+a]/speed[i]*c.step[0]/c.step[a]
    }
    if(line.length>10)paths.push(line)
  }
  const result={dims,pos,min,surface,half,plane,paths,f,speed}
  if(cache.size>=3)cache.delete(cache.keys().next().value)
  cache.set(c.id,result)
  return result
}
function attach(canvas,c,g,view,repaint){
  const ctx=canvas.getContext('2d'), box=canvas.parentElement
  const base=document.createElement('canvas'), b=base.getContext('2d')
  const tip=box.querySelector('.tip')
  let tracks=[],pick=[],map,r,w,h,drag=null,last=0,raf
  function render(){
    w=canvas.clientWidth; h=canvas.clientHeight
    if(!w||!h)return
    r=Math.min(2,devicePixelRatio||1)
    canvas.width=base.width=Math.round(w*r);canvas.height=base.height=Math.round(h*r)
    b.scale(r,r)
    const {dims,pos,min,f,speed}=g, {az,el,zoom,mode,field,lo,hi}=view
    const [cx,sx,cy,sy]=[Math.cos(az),Math.sin(az),Math.cos(el),Math.sin(el)]
    const scale=Math.min((w-62)/(dims[0]*c.step[0]),(h-98)/(dims[2]*c.step[2]))*zoom
    const side=scale*Math.max(...c.step)
    map=([i,j,k])=>{
      const x=(i-(dims[0]-1)/2)*c.step[0]*scale,y=(j-(dims[1]-1)/2)*c.step[1]*scale,z=(k-(dims[2]-1)/2)*c.step[2]*scale
      const depth=y*cx-x*sx
      return [w/2+view.panX+x*cx+y*sx,h/2+view.panY-z*cy-depth*sy,depth*cy-z*sy]
    }
    const rate=1
    pick=g[mode].map(i=>[...map(pos(i)),i]).sort((a,b)=>b[2]-a[2])
    const d=Math.max(1.1,side*1.32)
    for(const [x,y,,i] of pick){
      const v=field==='p'?f[i]:field==='cl'?g.cl[i]*rate:speed[i]
      b.fillStyle=palette[Math.round(255*Math.min(1,Math.max(0,(v-lo)/Math.max(1e-12,hi-lo))))]
      b.fillRect(x-d/2,y-d/2,d,d)
    }
    tracks=g.paths.map(l=>l.map(r=>mode==='plane'&&Math.abs(r[1]-Math.floor(dims[1]/2))>1.5?null:mode==='half'&&r[1]<Math.floor(dims[1]/2)?null:map(r)))
    // Show the measured tablet cross-section at y=0. Clip the white paths to water.
    const tablet=project(c.project).tablet
    if(tablet&&mode!=='surface'&&(mode==='plane'||cx>0)){
      for(let i=0;i<c.count;i++){
        const z=tablet.bottom+tablet.height*i
        b.beginPath()
        for(const [x,t] of [[-1,0],[1,0],[1,1],[-1,1]]){
          const pt=map([x*tablet.diameter/2,0,z+t*tablet.height].map((v,j)=>(v-c.origin[j])/c.step[j]))
          b.lineTo(pt[0],pt[1])
        }
        b.closePath();b.fillStyle='#263949';b.fill();b.strokeStyle='#c7d3df';b.lineWidth=1;b.stroke()
      }
    }
    if(view.mark&&field==='p'){
      const [x,y]=map(pos(min))
      const dx=x+155<w?1:-1,dy=y>h/2?-1:1
      b.beginPath();b.arc(x,y,6,0,Math.PI*2)
      b.lineWidth=1.6;b.strokeStyle='#fff';b.stroke()
      b.beginPath();b.moveTo(x,y);b.lineTo(x+dx*28,y+dy*36);b.lineTo(x+dx*56,y+dy*36);b.stroke()
      b.fillStyle='#fff';b.font='bold 12px system-ui';b.textAlign=dx<0?'right':'left'
      const label='MIN  '+fmt(c.low)+' Pa'
      const len=b.measureText(label).width
      b.fillStyle='#081a2fe8';b.fillRect(x+dx*32-(dx<0?len:0)-4,y+dy*36-22,len+8,20)
      b.fillStyle='white';b.fillText(label,x+dx*32,y+dy*36-7)
    }
    draw(performance.now())
  }
  function draw(t){
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(base,0,0)
    if(!view.traces)return
    ctx.save()
    ctx.scale(r,r);ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=1.35;ctx.lineCap='round';ctx.beginPath()
    tracks.forEach((l,i)=>{
      for(let j=Math.floor((t*.044+i*17)%44);j<l.length;j+=44){
        if(!l[j])continue
        ctx.moveTo(...l[j].slice(0,2))
        for(let k=j+1;k<Math.min(j+5,l.length)&&l[k];k++)ctx.lineTo(l[k][0],l[k][1])
      }
    })
    ctx.stroke()
    ctx.restore()
    if(view.mode!=='surface'&&project(c.project).tablet){
      // Redraw the solid section over any paths projected from behind.
      const t=project(c.project).tablet
      if(view.mode==='half'&&Math.cos(view.az)<=0)return
      ctx.beginPath()
      for(const [x,z] of [[-1,0],[1,0],[1,1],[-1,1]]){
        const q=map([x*t.diameter/2,0,t.bottom+z*t.height*c.count].map((v,j)=>(v-c.origin[j])/c.step[j]))
        ctx.lineTo(r*q[0],r*q[1])
      }
      ctx.closePath();ctx.save();ctx.clip();ctx.drawImage(base,0,0);ctx.restore()
    }
  }
  function animate(t){
    if(view.traces&&t-last>36&&!document.hidden){draw(t);last=t}
    raf=requestAnimationFrame(animate)
  }
  function probe(e){
    const x=e.offsetX,y=e.offsetY,limit=Math.max(1.5,view.zoom*2)
    for(let j=pick.length-1;j>=0;j--){
      const a=pick[j],i=a[3]
      if(Math.abs(x-a[0])>limit||Math.abs(y-a[1])>limit)continue
      tip.style.left=Math.max(5,Math.min(w-204,x+14))+'px'
      tip.style.top=Math.max(8,y-84)+'px'
      tip.textContent=(view.field==='cl'&&g.cl?fmt(g.cl[i],4)+' mg/L as Cl₂\n':'')+fmt(g.f[i])+' Pa  ·  '+fmt(g.speed[i])+' m/s\n'+g.pos(i).map((v,k)=>((c.origin[k]+v*c.step[k])*1000).toFixed(1)).join(', ')+' mm'
      tip.hidden=false;return
    }
    tip.hidden=true
  }
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);tip.hidden=true}
  canvas.onpointerup=canvas.onpointercancel=()=>drag=null
  canvas.onpointerleave=()=>tip.hidden=true
  canvas.onpointermove=e=>{
    if(!drag){probe(e);return}
    const dx=e.clientX-drag[0],dy=e.clientY-drag[1]
    if(e.shiftKey||view.pan){view.panX+=dx;view.panY+=dy}
    else {view.az+=dx/135;view.el=Math.min(1.54,Math.max(-1.54,view.el+dy/135))}
    drag=[e.clientX,e.clientY];repaint()
  }
  canvas.onwheel=e=>{e.preventDefault();view.zoom=Math.max(.4,Math.min(9,view.zoom*Math.exp(-e.deltaY*.001)));repaint()}
  const watch=new ResizeObserver(render);watch.observe(canvas);render();animate(0)
  return {render,stop(){watch.disconnect();cancelAnimationFrame(raf)}}
}
