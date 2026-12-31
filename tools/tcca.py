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

def operator(folder):
    c=json.loads((folder/'case.json').read_text())
    proj=next(p for p in json.loads(Path('projects.json').read_text()) if p['id']==c['project'])
    t=proj['tablet']
    n=c['cells']
    d=np.array(c['step'])
    phi,nut=inputs(folder,c)
    with gzip.open(folder/'water.bin.gz','rb') as f:
        ijk=np.frombuffer(f.read(n*6),dtype='<u2').reshape(-1,3).astype('i4')
    xyz=ijk*d+c['origin']
    if 'xEdges' in c:
        edges=np.array(c['xEdges'])
        xyz[:,0]=((edges[:-1]+edges[1:])/2)[ijk[:,0]]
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
    # Restore exact continuity for a bounded scalar. Leave outlet fluxes fixed.
    # Apply a least-squares projection of the very small continuity defect,
    # with pressure correction pinned at the feed and all walls impermeable.
    from scipy.sparse.linalg import cg
    import pyamg
    def project():
        defect=net+qout
        defect[feed]=0
        weights=np.ones(len(a))
        if 'xEdges' in c:
            width=np.diff(edges)[ijk[:,0]]
            weights=np.where(axis==0,2*d[0]/(width[a]+width[b]),width[a]/d[0])
        degree=np.bincount(a,weights,n)+np.bincount(b,weights,n)
        L=diags(degree,format='csr')-csr_matrix((np.r_[weights,weights],(np.r_[b,a],np.r_[a,b])),shape=(n,n))
        idx=np.flatnonzero(~feed)
        L=L[idx][:,idx].tocsr()
        ml=pyamg.ruge_stuben_solver(L,max_coarse=150)
        dp=np.zeros(n)
        dp[idx],status=cg(L,defect[idx],M=ml.aspreconditioner(),rtol=1e-10,maxiter=200)
        corr=weights*(dp[a]-dp[b])
        err=np.linalg.norm(defect[idx]-L@dp[idx],1)/qout.sum()
        print('Projection',status,err,'relative flux correction',np.linalg.norm(corr)/np.linalg.norm(phi),flush=True)
        assert err<1e-7
        c['projection']=float(np.linalg.norm(corr)/np.linalg.norm(phi))
        return phi-corr
    phi=project()
    diff=1e-9
    if nut.size==n:diff=diff+np.maximum(0,(nut[a]+nut[b])*.5)/.7
    conductance=diff*d.prod()/d[axis]**2
    if 'xEdges' in c:
        dx=np.diff(edges)[ijk[:,0]]
        conductance*=np.where(axis==0,2*d[0]/(dx[a]+dx[b]),dx[a]/d[0])
    forward=np.maximum(0,phi)+conductance
    reverse=np.maximum(0,-phi)+conductance
    diag=np.bincount(a,forward,n)+np.bincount(b,reverse,n)+qout
    A=diags(diag,format='csr')-csr_matrix((np.r_[forward,reverse],(np.r_[b,a],np.r_[a,b])),shape=(n,n))
    branch=c['flow']
    if 'pump' in c:
        def cut(X,upper):
            sel=(axis==0)&(xyz[a,0]<=X)&(xyz[b,0]>X)
            sel&=(xyz[a,2]>-.36) if upper else (xyz[a,2]<-.36)
            return float(phi[sel].sum()*60000)
        branch=cut(.31,True)
        main=cut(.31,False)
        c.update(branch=branch,branchIn=cut(-.31,True),main=main)
        if 'convergence' in c:
            audit=c['convergence']
            raw=audit['last']['bypassOut']
            audit['projectionShift']=abs(branch-raw)/max(abs(raw),1e-12)
            if audit['projectionShift']>=.01:
                audit['converged']=False
                audit['flags'].append('projection changes bypass by >=1%')
        assert branch>0 and abs(c['branchIn']/branch-1)<.001
        assert abs((main+branch)/c['qi']-1)<.01
    return c,xyz,A.tocsr(),weights/weights.sum()/60000,qout

def mixing_profile(xyz,u,v,qout):
    # Contiguous full water sections downstream of the junction, in X order.
    start=np.searchsorted(xyz[:,0],.55)
    x,first,N=np.unique(xyz[start:,0],return_index=True,return_counts=True)
    assert np.all(N==N[0])
    sub=v[start:].reshape(len(x),-1)
    weights=np.maximum(u[start:,0].reshape(sub.shape),0).astype(float)
    weights[-1]=qout[start:].reshape(sub.shape)[-1]
    avg=np.sum(sub*weights,axis=1)/weights.sum(1)
    cv=np.sqrt(np.sum(weights*(sub-avg[:,None])**2,axis=1)/weights.sum(1))/avg
    span=np.ptp(sub,axis=1)/avg
    return x-.5,span,cv,sub.min(1),avg,sub.max(1)

def solve(folder,dest):
    from read_field import read
    c,xyz,A,rhs,out=operator(folder)
    c['id']=folder.name
    c['transportRun']=os.environ.get('GITHUB_RUN_ID','local')
    loop='pump' in c
    q=c['branch'] if loop else c['flow']
    default=75*c['area']/21796
    rates=[.25,1,4,10,25,45,75,150,345,800,1800,4000,10000,16000,
           default*q**.65,.035*70906*60*c['area']/1e6]
    if not loop:rates.append(default)
    rates=sorted(set(rates))
    dest.mkdir(exist_ok=True,parents=True)
    _,p,u=read(folder)
    yy=np.unique(xyz[:,1])
    mask=xyz[:,1]==yy[np.argmin(abs(yy))]
    records=[]
    cols=[]
    vtk={}
    if loop:
        edges=np.array(c['xEdges'])
        cols=[xyz[mask,0],xyz[mask,2],p[mask],np.linalg.norm(u[mask],axis=1),np.diff(edges)[np.searchsorted(edges,xyz[mask,0])-1]]
    for i,f in enumerate(rates):
        # Robin law. v is available chlorine in mg/L. The diagonal sink
        # reduces each face's release as the adjacent water approaches saturation.
        S=9000.
        mat=A+diags(rhs*f/S,format='csr')
        v=spsolve(mat,rhs*f)
        if not np.isfinite(v).all() or v.min()<-1e-4 or v.max()>S+.01:
            raise ValueError((f,v.min(),v.max()))
        v=v.clip(0,S)
        source=f*60000*(rhs@(1-v/S))
        mass=60000*(out@v)
        residual=float(np.linalg.norm(mat@v-rhs*f,1)*60000/max(source,1e-20))
        rec=dict(potential=float(f),rate=float(source),outlet=float(mass/(60000*out.sum())),
                 peak=float(v.max()),recovery=float(mass/source),residual=residual)
        print(folder.name,rec,flush=True)
        assert source>0 and source<=f*1.000001 and source<=q*S*1.001 and abs(mass/source-1)<.001 and residual<.001
        if loop:
            x,span,cv,low,avg,high=mixing_profile(xyz,u,v,out)
            # Report the nearest resolved sections, including the last cell at the outlet.
            j=np.array([np.argmin(abs(x-target)) for target in np.arange(.25,15.01,.25)])
            assert np.all(np.diff(j)>0) and j[-1]==len(x)-1
            c['stations']=x[j].round(6).tolist()
            rec.update(span=float(span[-1]),cv=float(cv[-1]),
                profile=np.column_stack([low[j],avg[j],high[j],cv[j]]).round(10).tolist())
            print('Outlet span, CV',rec['span'],rec['cv'],flush=True)
            cols.append(v[mask])
        else:
            # 16-bit log representation preserves the low concentration range.
            cols.append(np.rint(np.log1p(v*1000)*(65535/np.log1p(S*1000))).clip(0,65535).astype('<u2'))
        records.append(rec)
    c['responses']=records
    if loop:
        with gzip.open(dest/'section.gz','wb') as f:f.write(np.column_stack(cols).astype('<f4').tobytes())
        np.savez_compressed(dest/'plane.npz',xyz=xyz[mask],p=p[mask],u=u[mask])
    else:
        with gzip.open(dest/'saturation.gz','wb') as f:
            for col in cols:f.write(col.tobytes())
        np.savez_compressed(dest/'plane.npz',xyz=xyz[mask],p=p[mask],u=u[mask],cols=np.array([v[mask] for v in cols]))
    (dest/'response.json').write_text(json.dumps(c,allow_nan=False))

if __name__=='__main__':solve(Path(sys.argv[1]),Path(sys.argv[2]))
