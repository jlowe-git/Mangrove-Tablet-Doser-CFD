"""Connected, full-flow loop on the native chamber pitch. All coordinates in m."""
from mesh import *
from mesh import configure
import os, sys
_,_,project,count,pump,control,isolation=sys.argv
pump,control,isolation=map(float,(pump,control,isolation))
assert project in ('sharp','z') and pump>0 and 0<=control<100 and 0<=isolation<100
flow=pump*1000/60
variant=os.environ.get('MESH_VARIANT','base')
assert variant in ('base','fine','tail')
pitch=2.6 if variant=='fine' else 3.2
cap=.0325 if variant=='tail' else .065
# Allocate axial cells before stretching. Keep ~308 downstream stations
# on the finer transverse grid, ~588 on the shorter axial grid.
extent={'base':1.70,'fine':1.52,'tail':2.60}[variant]
with zipfile.ZipFile(f'../../cad/{project}.zip') as archive:
    stl=archive.read(f'water-{count}.stl')
    ref=next(c for c in json.loads(archive.read('checks.json')) if c['tablets']==int(count))
tri=np.fromstring(' '.join(re.findall(r'vertex\s+([^\r\n]+)',stl.decode())),sep=' ').reshape(-1,3,3)
# Rotate Z 180 degrees around vertical axis so high port faces upstream.
if project=='z':tri[:,:,:2]*=-1
core,lo,d=raster(tri,pitch*.001)
assert abs(core.sum()*d.prod()*1000/ref['stl_L']-1)<.06
before=np.ceil((lo-[-.90,-.053,-.524])/d).astype(int).clip(0)
after=np.ceil(([extent,.053,0]-lo)/d-core.shape).astype(int).clip(0)
w=np.pad(core,list(zip(before,after)))
lo=lo-before*d
x,y,z=np.ogrid[tuple(slice(0,n) for n in w.shape)]
x,y,z=[p+(v+.5)*s for p,s,v in zip(lo,d,(x,y,z))]
L,R,M=-.5,.5,-.47
H=0 if project=='sharp' else -.257
r=.0127
# Tee risers, straight runs and two sharp 90 degree returns.
w|=(y*y+(z-M)**2<.0508**2)
for X,Z in [(L,0),(R,H)]:
    w|=((x-X)**2+y*y<r*r)&(z>=M)&(z<=Z)
    port=tri[:,:,0].min() if X<0 else tri[:,:,0].max()
    w|=(y*y+(z-Z)**2<r*r)&(x>=min(port,X))&(x<=max(port,X))
    w|=((x-X)**2+y*y+(z-Z)**2<r*r)
# Control upstream, isolation downstream. Closure interpreted as blocked area.
areas=[]
for X,Z,close in [(-.34,0,control),(.423,H,isolation)]:
    cut=abs(x-X)<.006
    bore=y*y+(z-Z)**2
    w[cut&(bore<r*r)&(bore>=r*r*(1-close/100))]=False
    area=(bore<r*r*(1-close/100)).sum()*d[1]*d[2]
    assert area>0
    areas.append(area*1e6)
cc,n=label(w)
print(w.shape,w.sum(),'regions',n,'areas',areas)
assert cc[0].max()==cc[-1].max()>0
w=cc==cc[0].max()
# Keep the full cross-section and grade axial spacing only in the straight run.
edges=lo[0]+np.arange(w.shape[0]+1)*d[0]
i=np.searchsorted(edges,.72)
n=len(edges)-1-i
def widths(g):return np.minimum(d[0]*g**np.arange(1,n+1),cap)
from scipy.optimize import brentq
g=brentq(lambda r:edges[i]+widths(r).sum()-15.5,1.,1.15)
edges[i+1:]=edges[i]+np.cumsum(widths(g))
print('Tail grading',g,'end',edges[-1],flush=True)
assert abs(edges[-1]-R-15)<1e-8 and (np.diff(edges)>0).all()
area=mesh(w,lo,d,dict(edges=edges))
volume=float(w.sum((1,2))@np.diff(edges)*d[1]*d[2]*1000)
ref2=dict(ref,patch_mm2=dict(ref['patch_mm2'],feed=np.pi*50.8**2),stl_L=volume)
configure(flow/60000,area,{},ref2,project,count,flow,pitch,volume,stl)
f=Path('meta.json')
c=json.loads(f.read_text())
c.update(meshVariant=variant,maxAxialMm=1000*float(np.diff(edges).max()),
         axialLayers=int(len(edges)-1-i),pressureSolver='PCG/GAMG',
         pump=pump,control=control,isolation=isolation,apertures=areas,reference=None,
         direction='upper inlet to lower outlet' if project=='z' else 'left to right',
         mainZ=M,returnZ=H,tee=[L,R],outletX=edges[-1],xEdges=edges.tolist(),controlX=-.34,isolationX=.423,
         geometry=hashlib.sha256(np.packbits(w).tobytes()+edges.tobytes()).hexdigest())
f.write_text(json.dumps(c))

# Initialize a through-flowing main without forcing a bypass split.
grid=np.load('grid.npz')
ijk=grid['ijk']
xyz=grid['origin']+ijk*grid['step']
main=xyz[:,2]<-.39
speed=flow/60000/area
def initialize(name,vals,kind,pattern):
    from io import StringIO
    stream=StringIO()
    np.savetxt(stream,vals,fmt=pattern)
    file=Path('0/'+name)
    text=file.read_text()
    file.write_text(re.sub(r'internalField uniform [^;]*;',f'internalField nonuniform List<{kind}>\n{len(vals)}\n(\n'+stream.getvalue()+');',text))
velocity=np.zeros_like(xyz)
velocity[main,0]=speed
initialize('U',velocity,'vector','(%.10g %.10g %.10g)')
xc=.5*(edges[:-1]+edges[1:])
slope=.3164*c['re']**(-.25)*speed**2/(2*.1016)
initialize('p',slope*(edges[-1]-xc[ijk[:,0]]),'scalar','%.11g')
