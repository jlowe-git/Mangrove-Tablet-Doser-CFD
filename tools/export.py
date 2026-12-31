"""Publish native cell fields and diagnostics without a graphical ParaView session."""
from pathlib import Path
import json, os, re, gzip
import numpy as np

grid=np.load('grid.npz')
info=json.loads(Path('meta.json').read_text())
ijk=grid['ijk']
n=len(ijk)
check=Path('log.mesh').read_text()
assert 'Mesh OK' in check and re.search(r'Number of regions:\s+1\b',check)
log=Path('log.solve').read_text()
def field(path):
    s=path.read_text().split('internalField',1)[1].split(';',1)[0]
    vals=np.fromstring(s.split('(',1)[1].replace('(',' ').replace(')',' '),sep=' ')
    assert np.isfinite(vals).all()
    return vals.reshape(n,-1)
def flux(path,name):
    s=re.search(r'\b'+name+r'\s*\{([^{}]*)\}',path.read_text()).group(1)
    match=re.search(r'\bvalue\s+uniform\s+([0-9.eE+-]+)',s)
    if match: return float(match[1])*len(grid[name])*60000
    vals=np.fromstring(s.split('(',1)[1].split(')',1)[0],sep=' ')
    assert len(vals)==len(grid[name])
    return float(vals.sum()*60000)
def residual(k):
    return float(re.findall('Solving for '+k+r', Initial residual = ([0-9.eE+-]+)',log)[-1])
times=sorted([p for p in Path('.').glob('*/p') if p.parent.name.isdigit() and int(p.parent.name)],key=lambda p:int(p.parent.name))
last=times[-1].parent
p=field(last/'p').ravel()*998.2
u=field(last/'U')
speed=np.linalg.norm(u,axis=1)
qi=-flux(last/'phi','feed')
qo=flux(last/'phi','exitPort')
dp=float(p[grid['feed']].mean())
prev=float(field(times[-2])[grid['feed']].mean()*998.2)
assert abs(qi/info['flow']-1)<.01 and abs(qo/qi-1)<.01
assert speed.max()<10 and abs(p).max()<1e6
run=os.environ.get('GITHUB_RUN_ID','local')
lowXYZ=grid['origin']+grid['step']*ijk[p.argmin()]
if 'xEdges' in info:
    j=ijk[p.argmin(),0]
    lowXYZ[0]=sum(info['xEdges'][j:j+2])/2
info.update(cells=n,step=grid['step'].tolist(),origin=grid['origin'].tolist(),
            low=float(p.min()),high=float(p.max()),dp=dp,drift=abs(dp-prev)/max(abs(dp),1e-9),
            p01=float(np.percentile(p,1)),p99=float(np.percentile(p,99)),vmax=float(speed.max()),
            lowAt=(1000*lowXYZ).tolist(),
            qi=qi,qo=qo,iteration=int(last.name),residuals={k:residual(k) for k in ('p','Ux','Uy','Uz')},
            run=run,commit=os.environ.get('GITHUB_SHA','local'))
if info.get('model')=='kOmegaSST':info['residuals'].update({k:residual(k) for k in ('k','omega')})
if Path('convergence.json').exists():
    info['convergence']=json.loads(Path('convergence.json').read_text())
    assert info['convergence']['last']['iteration']==info['iteration']
out=Path('../../out')/Path.cwd().name
out.mkdir(exist_ok=True,parents=True)
assert ijk.max()<65536
with gzip.open(out/'water.bin.gz','wb',compresslevel=5) as f:
    for a in [ijk.astype('<u2'),p.astype('<f4'),u.astype('<f4')]: f.write(a.tobytes())
# Reusable transport inputs, in the same cell order as water.bin.gz.
np.savez_compressed(out/'transport.npz',phi=np.fromstring((last/'phi').read_text().split('internalField',1)[1].split(';',1)[0].split('(',1)[1].split(')',1)[0],sep=' '),nut=field(last/'nut').ravel().astype('f4') if (last/'nut').exists() else np.zeros(1))
for filename in ['log.mesh','log.solve']:
    with gzip.open(out/(filename+'.gz'),'wb') as f: f.write(Path(filename).read_bytes())
(out/'case.json').write_text(json.dumps(info,allow_nan=False,indent=2))
print(info)
