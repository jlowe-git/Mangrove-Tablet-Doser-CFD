"""Decode the public archive for analysis. Requires NumPy only."""
import argparse,gzip,json
from pathlib import Path
import numpy as np

def read(folder):
    c=json.loads((folder/'case.json').read_text())
    n=c['cells']
    data=gzip.decompress((folder/'water.bin.gz').read_bytes())
    assert len(data)==22*n
    ijk=np.frombuffer(data,dtype='<u2',count=n*3).reshape(n,3)
    p=np.frombuffer(data,dtype='<f4',count=n,offset=6*n)
    u=np.frombuffer(data,dtype='<f4',count=n*3,offset=10*n).reshape(n,3)
    xyz=ijk*c['step']+c['origin']
    if 'xEdges' in c:
        edges=np.array(c['xEdges'])
        xyz[:,0]=((edges[:-1]+edges[1:])/2)[ijk[:,0]]
    assert np.isfinite(u).all() and np.isfinite(p).all()
    assert np.isclose(p.min(),c['low']) and np.isclose(p.max(),c['high'])
    assert np.isclose(np.linalg.norm(u,axis=1).max(),c['vmax'])
    return xyz,p,u

def concentration(folder,rate,sol=1.):
    """Cell mg/L as Cl2 for an imposed total release in mg/min."""
    c=json.loads((folder/'case.json').read_text())
    if not np.isfinite(rate) or rate<0:raise ValueError("Use nonnegative mg/min")
    if c.get('responses'):
        if sol not in (1.,1.2):raise ValueError("Choose solubility 1.0 or 1.2")
        series=c['responses']
        a=np.frombuffer(gzip.decompress((folder/'saturation.gz').read_bytes()),dtype='<u2').reshape(len(series),c['cells'])
        decode=lambda x:np.expm1(x.astype(float)*np.log1p(9e6)/65535)*.001
        ref=rate/sol
        j=int(np.searchsorted([r['potential'] for r in series],ref))
        if j==len(series):raise ValueError("Beyond response library")
        x0=series[j-1]['potential'] if j else 0.
        alpha=(ref-x0)/(series[j]['potential']-x0)
        return np.minimum(9000*sol,sol*(alpha*decode(a[j])+((1-alpha)*decode(a[j-1]) if j else 0)))
    cl=np.frombuffer(gzip.decompress((folder/'chlorine.bin.gz').read_bytes()),dtype='<f4')
    assert len(cl)==c['cells'] and np.isfinite(cl).all() and cl.min()>=0
    assert np.isclose(cl.max(),c['chlorine']['peak']) and abs(c['chlorine']['recovery']-1)<.001
    return cl*rate

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--csv',type=Path)
    parser.add_argument('--rate',type=float,help="Include added chlorine at this nominal source, mg/min")
    parser.add_argument('--sol',type=float,default=1.,choices=[1.,1.2])
    args=parser.parse_args()
    x,p,u=read(args.folder)
    print(len(p),'cells. Pressure range in Pa',p.min(),p.max())
    if args.csv:
        arrays=[x,p,u]
        header='x_m,y_m,z_m,p_Pa,Ux_m_s,Uy_m_s,Uz_m_s'
        if args.rate is not None:
            arrays.append(concentration(args.folder,args.rate,args.sol))
            header+=',Cl2_added_mg_L'
        np.savetxt(args.csv,np.column_stack(arrays),delimiter=',',comments='',header=header,fmt='%.9g')
