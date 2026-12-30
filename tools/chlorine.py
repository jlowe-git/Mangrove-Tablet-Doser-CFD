"""One-way, steady finite-volume scalar transport on the archived OpenFOAM mesh."""
from pathlib import Path
import gzip,json,sys,os,subprocess,tempfile
import numpy as np
from scipy.sparse import csr_matrix,diags
from transport_solver import spsolve

def inputs(folder,c):
    path=folder/'transport.npz'
    if not path.exists():
        # One-time migration of the original laminar cases, before face flux archiving.
        assert c.get('model','laminar')=='laminar'
        print('Reading archived phi',folder.name,flush=True)
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(['gh','run','download',str(c['run']),'--repo',os.environ['GITHUB_REPOSITORY'],
                            '--name','foam-'+folder.name,'--dir',tmp],check=True,timeout=100)
            fn=next(Path(tmp).glob('**/'+str(c['iteration'])+'/phi'))
            raw=fn.read_text().split('internalField',1)[1].split(';',1)[0]
            phi=np.fromstring(raw.split('(',1)[1].split(')',1)[0],sep=' ')
            np.savez_compressed(path,phi=phi,nut=np.zeros(1))
    data=np.load(path)
    return data['phi'],data['nut'].astype(float)

def solve(folder):
    c=json.loads((folder/'case.json').read_text())
    if 'xEdges' in c:
        raise ValueError('Use tools/tcca.py for the graded pipeline.')
    proj=next(p for p in json.loads(Path('projects.json').read_text()) if p['id']==c['project'])
    t=proj['tablet']
    n=c['cells']
    d=np.array(c['step'])
    phi,nut=inputs(folder,c)
    with gzip.open(folder/'water.bin.gz','rb') as f:
        ijk=np.frombuffer(f.read(n*6),dtype='<u2').reshape(-1,3).astype('i4')
    xyz=ijk*d+c['origin']
    ids=np.full(ijk.max(0)+3,-1,np.int32)
    ids[tuple((ijk+1).T)]=np.arange(n)
    links=[]
    weights=np.zeros(n)
    for axis in range(3):
        area=d.prod()/d[axis]
        for sign in [-1,1]:
            off=np.eye(3,dtype=int)[axis]*sign
            nb=ids[tuple((ijk+1+off).T)]
            if sign==1:
                i=np.flatnonzero(nb>=0)
                links.append(np.column_stack((i,nb[i],np.full(len(i),axis))).astype('i4'))
            # Identify water faces abutting the disk stack, including wetted undersides.
            wall=np.flatnonzero(nb<0)
            x,y,z=(xyz[wall]+d*off).T
            disk=(x*x+y*y<(t['diameter']/2)**2)&(z>=t['bottom'])&(z<t['bottom']+t['height']*c['count'])
            weights[wall[disk]]+=area
    pairs=np.vstack(links)
    a,b,axis=pairs[np.lexsort((pairs[:,1],pairs[:,0]))].T
    assert len(phi)==len(a) and weights.sum()>0 and np.isfinite(phi).all()
    # OpenFOAM owner->neighbour flux is positive outward. End planes have one port face per cell.
    net=np.bincount(a,phi,n)-np.bincount(b,phi,n)
    feed=ijk[:,0]==0
    outlet=ijk[:,0]==ijk[:,0].max()
    if c.get('direction')=='top-down':feed,outlet=outlet,feed
    if proj.get('sameSide'):
        outlet=feed&(xyz[:,2]<proj['splitZ'])
        feed=feed&~outlet
    qout=np.where(outlet,np.maximum(-net,0),0)
    assert abs(qout.sum()*60000/c['qo']-1)<.01 and abs(net[feed].sum()*60000/c['qi']-1)<.01
    diff=1e-9
    if nut.size==n:diff=diff+np.maximum(0,(nut[a]+nut[b])*.5)/.7
    conductance=diff*d.prod()/d[axis]**2
    forward=np.maximum(0,phi)+conductance
    reverse=np.maximum(0,-phi)+conductance
    diag=np.bincount(a,forward,n)+np.bincount(b,reverse,n)+qout
    A=diags(diag,format='csr')-csr_matrix((np.r_[forward,reverse],(np.r_[b,a],np.r_[a,b])),shape=(n,n))
    # Unit total input (1 mg/min, concentration in mg/L). Inflow adds no chlorine.
    rhs=weights/weights.sum()/60000
    print(folder,n,'cells,',weights.sum()*1e6,'mm2 stair-step surface',flush=True)
    value=spsolve(A.tocsr(),rhs)
    residual=float(np.linalg.norm(A@value-rhs,1)/rhs.sum())
    balance=float(qout@value*60000)
    print('Recovery',balance,'range',value.min(),value.max(),'scaled residual',residual,flush=True)
    assert np.isfinite(value).all() and value.min()>-1e-6 and abs(balance-1)<.001 and residual<.001
    value=np.maximum(value,0)
    with gzip.open(folder/'chlorine.bin.gz','wb',compresslevel=5) as f:f.write(value.astype('<f4').tobytes())
    c['chlorine']=dict(unitRate=1,peak=float(value.max()),p98=float(np.percentile(value,98)),
      meanOutlet=float(qout@value/qout.sum()),recovery=balance,residual=residual,sourceCells=int(np.count_nonzero(weights)),
      diffusivity=1e-9,ScT=.7,solver="AMG-LGMRES",job=os.environ.get('GITHUB_RUN_ID','local'))
    if 'pump' in c:
        def cut(X,upper):
            sel=(axis==0)&(xyz[a,0]<=X)&(xyz[b,0]>X)
            sel&=(xyz[a,2]>-.36) if upper else (xyz[a,2]<-.36)
            return float(phi[sel].sum()*60000)
        q1=cut(-.31,True)
        q2=cut(.31,True)
        main=cut(.31,False)
        print('Branch in/out and main',q1,q2,main)
        avg=c['chlorine']['meanOutlet']
        cv=float(np.sqrt(qout@(value-avg)**2/qout.sum())/avg)
        c.update(branch=q2,branchIn=q1,main=main,outletCV=cv,splitMismatch=abs(main+q2-c['qi'])/c['qi'])
        assert abs(q2+main-c['qi'])<.01*c['qi']
    (folder/'case.json').write_text(json.dumps(c,allow_nan=False,indent=2))

if __name__=='__main__':solve(Path(sys.argv[1]))
