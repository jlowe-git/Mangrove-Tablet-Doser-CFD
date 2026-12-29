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
    assert np.isfinite(u).all() and np.isfinite(p).all()
    assert np.isclose(p.min(),c['low']) and np.isclose(p.max(),c['high'])
    assert np.isclose(np.linalg.norm(u,axis=1).max(),c['vmax'])
    return xyz,p,u

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--csv',type=Path)
    args=parser.parse_args()
    x,p,u=read(args.folder)
    print(len(p),'cells. Pressure range in Pa',p.min(),p.max())
    if args.csv:
        np.savetxt(args.csv,np.column_stack([x,p,u]),delimiter=',',comments='',
                   header='x_m,y_m,z_m,p_Pa,Ux_m_s,Uy_m_s,Uz_m_s',fmt='%.9g')
