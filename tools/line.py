"""Connected, full-flow loop on the native chamber pitch. All coordinates in m."""
from mesh import *
from mesh import configure
import sys
_,_,project,count,pump,control,isolation=sys.argv
pump,control,isolation=map(float,(pump,control,isolation))
assert project in ('sharp','z') and pump>0 and 0<=control<100 and 0<=isolation<100
flow=pump*1000/60
pitch=3.2
with zipfile.ZipFile(f'../../cad/{project}.zip') as archive:
    stl=archive.read(f'water-{count}.stl')
    ref=next(c for c in json.loads(archive.read('checks.json')) if c['tablets']==int(count))
tri=np.fromstring(' '.join(re.findall(r'vertex\s+([^\r\n]+)',stl.decode())),sep=' ').reshape(-1,3,3)
# Rotate Z 180 degrees around vertical axis so high port faces upstream.
if project=='z':tri[:,:,:2]*=-1
core,lo,d=raster(tri,pitch*.001)
assert abs(core.sum()*d.prod()*1000/ref['stl_L']-1)<.06
before=np.ceil((lo-[-.90,-.053,-.524])/d).astype(int).clip(0)
after=np.ceil(([1.70,.053,0]-lo)/d-core.shape).astype(int).clip(0)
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
# Short centered restrictions on outlet leg. Closure interpreted as blocked area.
areas=[]
for X,close in [(.34,control),(.423,isolation)]:
    cut=abs(x-X)<.006
    bore=y*y+(z-H)**2
    w[cut&(bore<r*r)&(bore>=r*r*(1-close/100))]=False
    area=(bore<r*r*(1-close/100)).sum()*d[1]*d[2]
    assert area>0
    areas.append(area*1e6)
cc,n=label(w)
print(w.shape,w.sum(),'regions',n,'areas',areas)
assert cc[0].max()==cc[-1].max()>0
w=cc==cc[0].max()
area=mesh(w,lo,d,{})
volume=float(w.sum()*d.prod()*1000)
ref2=dict(ref,patch_mm2=dict(ref['patch_mm2'],feed=np.pi*50.8**2),stl_L=volume)
configure(flow/60000,area,{},ref2,project,count,flow,pitch,volume,stl)
f=Path('meta.json')
c=json.loads(f.read_text())
c.update(pump=pump,control=control,isolation=isolation,apertures=areas,reference=None,
         direction='upper inlet to lower outlet' if project=='z' else 'left to right',
         mainZ=M,returnZ=H,tee=[L,R],outletX=lo[0]+d[0]*w.shape[0],
         geometry=hashlib.sha256(np.packbits(w).tobytes()).hexdigest())
f.write_text(json.dumps(c))
