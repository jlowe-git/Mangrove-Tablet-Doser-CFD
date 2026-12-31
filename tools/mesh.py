"""Cartesian finite-volume screening mesh for closed ASCII water STLs, in metres."""
import numpy as np
from pathlib import Path
from scipy.ndimage import label
import re, json, sys, zipfile, hashlib

def write(name, cls, data, fmt=None):
    path=Path("constant/polyMesh")/name
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open("w") as f:
        f.write(f'FoamFile\n{{\n version 2.0;\n format ascii;\n class {cls};\n object {name};\n}}\n{len(data)}\n(\n')
        if fmt: np.savetxt(f,data,fmt=fmt)
        else: f.write('\n'.join(data))
        f.write('\n)\n')

def raster(tri,h):
    lo=tri.min((0,1))
    hi=tri.max((0,1))
    shape=np.round((hi-lo)/h).astype(int)
    d=(hi-lo)/shape
    origin=lo+d*[0.500031,0.500017,0.500019]
    hits=np.zeros(shape+1,dtype=bool)
    # Cast parallel Y rays, avoiding shared triangle edges and vertices.
    for a,b,c in (tri-origin)/d:
        u,v=b-a,c-a
        det=u[0]*v[2]-u[2]*v[0]
        if abs(det)<1e-11: continue
        i,_,k=np.ceil(np.minimum(np.minimum(a,b),c)).astype(int)
        j,_,l=np.floor(np.maximum(np.maximum(a,b),c)).astype(int)
        if i>j or k>l: continue
        x,z=np.mgrid[i:j+1,k:l+1]
        s=((x-a[0])*v[2]-(z-a[2])*v[0])/det
        t=((z-a[2])*u[0]-(x-a[0])*u[2])/det
        keep=(s>=0)&(t>=0)&(s+t<=1)
        y=np.ceil(a[1]+u[1]*s[keep]+v[1]*t[keep]).astype(int)
        hits[x[keep],y,z[keep]] ^= True
    water=np.bitwise_xor.accumulate(hits,axis=1)
    assert not water[:,-1,:].any(),"Open surface or ambiguous ray. Adjust pitch."
    cc,n=label(water[:-1,:-1,:-1])
    counts=np.bincount(cc.ravel())[1:]
    print('Connected volumes in cells',sorted(counts, reverse=True)[:8])
    return cc==1+counts.argmax(),lo,d

def mesh(w,lo,d,meta):
    edges=meta.get('edges')
    same=meta.get('sameSide',False)
    if same: split=meta['splitZ']
    xyz=np.argwhere(w).astype(np.int32)
    cells=np.full(w.shape,-1,np.int32)
    cells[w]=np.arange(len(xyz))
    strides=np.array([(w.shape[1]+1)*(w.shape[2]+1),w.shape[2]+1,1])
    corners=np.arange(np.prod(np.array(w.shape)+1),dtype=np.int32).reshape(np.array(w.shape)+1)
    start=corners[tuple(xyz.T)]
    inner=[]
    patches={'feed':[],'exitPort':[],'walls':[]}
    for a in range(3):
        b,c=strides[(a+1)%3],strides[(a+2)%3]
        offsets=np.array([0,b,b+c,c],np.int32)
        for sign in [1,-1]:
            nb=np.roll(cells,-sign,axis=a)[w]
            end=xyz[:,a]==(w.shape[a]-1 if sign==1 else 0)
            nb[end]=-1
            off=offsets+strides[a] if sign==1 else offsets[::-1]
            def rows(sel):
                owner=np.flatnonzero(sel).astype(np.int32)
                return np.column_stack([owner,nb[owner],start[owner,None]+off])
            if sign==1: inner.append(rows(nb>=0))
            if a==0:
                if same and sign<0:
                    upper=(lo[2]+(xyz[:,2]+.5)*d[2])>split
                    patches['feed'].append(rows(end&upper))
                    patches['exitPort'].append(rows(end&~upper))
                elif same: end[:]=False
                else: patches['feed' if (sign<0)!=meta.get('reverseX',False) else 'exitPort'].append(rows(end))
            patches['walls'].append(rows((nb<0)&(~end if a==0 else True)))
    f=np.vstack(inner)
    f=f[np.lexsort((f[:,1],f[:,0]))]
    total=len(f)
    write('neighbour','labelList',f[:,1],'%d')
    arrays=[f]
    meta=[]
    ports={}
    for name,parts in patches.items():
        group=np.vstack(parts)
        assert len(group)>0,name
        arrays.append(group)
        kind='wall' if name=='walls' else 'patch'
        meta.append(f'{name}\n{{ type {kind}; nFaces {len(group)}; startFace {total}; }}')
        total+=len(group)
        if name!='walls': ports[name]=group[:,0]
    allrows=np.vstack(arrays)
    used=np.zeros(corners.size,bool)
    used[allrows[:,2:]]=True
    pts=np.column_stack(np.unravel_index(np.flatnonzero(used),corners.shape))
    physical=lo+pts*d
    if edges is not None:physical[:,0]=edges[pts[:,0]]
    write('points','vectorField',physical,'(%.11g %.11g %.11g)')
    write('faces','faceList',(np.cumsum(used,dtype=np.int32)-1)[allrows[:,2:]],'4(%d %d %d %d)')
    write('owner','labelList',allrows[:,0],'%d')
    write('boundary','polyBoundaryMesh',meta)
    if edges is not None:
        # f already has the exact owner/neighbour ordering written to polyMesh.
        # Select the two internal x-normal cuts on the bypass, before any projection.
        centers=(edges[:-1]+edges[1:])*.5
        a,b=f[:,0],f[:,1]
        upper=lo[2]+(xyz[a,2]+.5)*d[2]>-.36
        for key,station in [('bypassIn',-.31),('bypassOut',.31)]:
            cross=(centers[xyz[a,0]]<=station)&(centers[xyz[b,0]]>station)
            ports[key]=np.flatnonzero(cross&upper)
            assert len(ports[key])>0
    np.savez('grid.npz',ijk=xyz,origin=lo+d/2,step=d,**ports)
    return len(ports['feed'])*d[1]*d[2]

def configure(q,area,meta,ref,project,count,flow,pitch,volume,stl):
    path=Path('0/U')
    path.write_text(path.read_text().replace('FLOW',str(q)).replace('SPEED',str((-1 if meta.get("reverseX") else 1)*q/area)))
    diameter=(4e-6*ref['patch_mm2']['feed']/np.pi)**.5
    re_in=q*4/(np.pi*diameter*1e-6)
    model='laminar'
    if re_in>=2300:
        model='kOmegaSST'
        fn=Path('constant/momentumTransport')
        fn.write_text(fn.read_text().split('simulationType')[0]+'simulationType RAS;\nRAS { model kOmegaSST; turbulence on; viscosityModel Newtonian; }\n')
        k=1.5*(.05*q/area)**2
        omega=k**.5/(.09**.25*.07*diameter)
        for name,dim,value,wall in [('k','0 2 -2',k,'kqRWallFunction'),('omega','0 0 -1',omega,'omegaWallFunction'),('nut','0 2 -1',0,'nutkWallFunction')]:
            feed='calculated' if name=='nut' else 'fixedValue'
            out='calculated' if name=='nut' else 'zeroGradient'
            Path('0/'+name).write_text(f"""FoamFile
{{ version 2.0; format ascii; class volScalarField; object {name}; }}
dimensions [{dim} 0 0 0 0];
internalField uniform {value};
boundaryField
{{
    feed {{ type {feed}; value uniform {value}; }}
    exitPort {{ type {out}; value uniform {value}; }}
    walls {{ type {wall}; value uniform {value}; }}
}}
""")
    Path('meta.json').write_text(json.dumps(dict(direction="top-down" if meta.get("reverseX") else "forward",model=model,project=project,count=int(count),flow=float(flow),pitch=float(pitch),volume=volume,reference=ref['stl_L'],area=ref['patch_mm2']['tablet'],re=q*4/(np.pi*(4e-6*ref['patch_mm2']['feed']/np.pi)**.5*1e-6),geometry=hashlib.sha256(stl).hexdigest())))

if __name__=='__main__':
    project,count,flow,pitch=sys.argv[1:]
    q=float(flow)/60000
    with zipfile.ZipFile(f'../../cad/{project}.zip') as z:
        stl=z.read(f'water-{int(count)}.stl')
        ref=next(x for x in json.loads(z.read('checks.json')) if x['tablets']==int(count))
    tri=np.fromstring(' '.join(re.findall(r'vertex\s+([^\r\n]+)',stl.decode())),sep=' ').reshape(-1,3,3)
    water,lo,d=raster(tri,float(pitch)*.001)
    volume=float(water.sum()*np.prod(d)*1000)
    print('Grid',water.shape,water.sum(),'volume L',volume,'CAD L',ref['stl_L'])
    assert abs(volume/ref['stl_L']-1)<.05
    meta=next(x for x in json.loads(Path('../../projects.json').read_text()) if x['id']==project)
    area=mesh(water,lo,d,meta)
    print('Inlet area mm2',area*1e6)
    assert abs(area*1e6/ref['patch_mm2']['feed']-1)<.12
    configure(q,area,meta,ref,project,count,flow,pitch,volume,stl)
