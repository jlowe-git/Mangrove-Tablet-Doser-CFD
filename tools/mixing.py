"""Straight-pipe screening extension of the last OpenFOAM section, not another CFD run."""
import numpy as np
import gzip
from scipy.linalg import eigh
from scipy.optimize import brentq
from read_field import concentration

def extension(folder,c):
    n=c['cells']
    d=np.array(c['step'])
    with gzip.open(folder/'water.bin.gz') as f:
        ijk=np.frombuffer(f.read(6*n),dtype='<u2').reshape(n,3).astype(np.int32)
    face=np.flatnonzero(ijk[:,0]==ijk[:,0].max())
    vol=concentration(folder,1)[face].astype(float)
    with np.load(folder/'transport.npz') as data:
        phi=data['phi']
        diffusion=1e-9+np.maximum(0,data['nut'][face].astype(float))/.7
    # Internal faces were ordered by increasing owner then neighbour.
    ids=np.full(ijk.max(0)+2,-1,np.int32)
    ids[tuple(ijk.T)]=np.arange(n)
    links=np.column_stack([ids[tuple((ijk+off).T)] for off in np.eye(3,dtype=int)[::-1]])
    i,ax=np.nonzero(links>=0)
    j=links[i,ax]
    assert len(phi)==len(i)
    q=(np.bincount(j,phi,n)-np.bincount(i,phi,n))[face]
    if np.any(q<=0):return None
    avg=q@vol/q.sum()
    root=np.sqrt(q)
    w=root*(vol-avg)
    cv=np.linalg.norm(w)/(avg*np.sqrt(q.sum()))
    assert np.isclose(cv,c['outletCV'],rtol=1e-5)
    # q_i dC_i/dx = sum_j(Dij * edge width / spacing * (Cj-Ci)).
    loc={tuple(idx):k for k,idx in enumerate(ijk[face])}
    lap=np.zeros((len(q),len(q)))
    for a,idx in enumerate(ijk[face]):
        for axis in (1,2):
            b=loc.get(tuple(idx+np.eye(3,dtype=int)[axis]))
            if b is None:continue
            g=.5*(diffusion[a]+diffusion[b])*d[3-axis]/d[axis]
            lap[a,a]+=g
            lap[b,b]+=g
            lap[a,b]=lap[b,a]=-g
    decay,modes=eigh(lap/np.outer(root,root))
    assert decay[1]>0 and abs(decay[0])<1e-7*decay[-1]
    share=((modes[:,1:].T@w)/(avg*np.sqrt(q.sum())))**2
    def cv_at(x):return float(np.sqrt(share@np.exp(-2*x*decay[1:])))
    assert np.isclose(cv_at(0),cv,rtol=1e-6)
    start=c['outletX']-c['tee'][1]
    extra=0 if cv<=.05 else brentq(lambda x:cv_at(x)-.05,0,1e6)
    return dict(distance=start+extra,cvAt5=cv_at(5-start),cvAt10=cv_at(10-start))
