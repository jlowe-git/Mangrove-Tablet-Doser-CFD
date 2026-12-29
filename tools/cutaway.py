"""Export the nearest central Y layer for the viewer and ParaView."""
import gzip,json,zipfile,io,sys
from pathlib import Path
import numpy as np
from read_field import read,concentration
def section(folder,web=False):
    info=json.loads((folder/'case.json').read_text())
    xyz,p,u=read(folder)
    cl=concentration(folder,1)
    y=np.unique(xyz[:,1])
    mask=xyz[:,1]==y[np.argmin(abs(y))]
    if info['project']=='z' and not web:
        assert info['direction']=='top-down'
        assert xyz[xyz[:,0]==xyz[:,0].max(),2].mean()>-.02 and u[xyz[:,0]==xyz[:,0].max(),0].mean()<0
    a=xyz[mask]
    u=u[mask]
    p=p[mask]
    cl=cl[mask]
    v=np.linalg.norm(u,axis=1)
    if web:
        with gzip.open(folder/'section.gz','wb') as f:f.write(np.column_stack([a[:,0],a[:,2],p,v,cl]).astype('<f4').tobytes())
    step=np.array(info['step'])
    points=(a[:,None,:]+.5*step*np.array([[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1]])).reshape(-1,3)
    stream=io.BytesIO()
    def line(s):stream.write((s+'\n').encode())
    n=len(a)
    line('# vtk DataFile Version 3.0\n'+folder.name+' center cutaway, m\nBINARY\nDATASET POLYDATA')
    def values(x):
        stream.write(x.astype('>f4').tobytes())
        line('')
    line(f'POINTS {4*n} float')
    values(points)
    line(f'POLYGONS {n} {5*n}')
    stream.write(np.column_stack([np.full(n,4),np.arange(4*n).reshape(-1,4)]).astype('>i4').tobytes())
    line(f'\nCELL_DATA {n}\nVECTORS U float')
    values(u)
    for label,x in [('Pressure_Pa',p),('Speed_m_s',v),('Chlorine_75_mg_L',75*cl),('Chlorine_MartinFlux_mg_L',.035*70906*60*info['area']*1e-6*cl),('Chlorine_MartinMean_mg_L',345*cl),('Chlorine_per_mg_min',cl)]:
        line('SCALARS '+label+' float 1\nLOOKUP_TABLE default')
        values(x)
    with zipfile.ZipFile(folder/'paraview.zip','w',8) as z:
        z.writestr(folder.name+'.vtk',stream.getvalue())
        z.write('tools/para_cut.py','para_cut.py')
        z.write(folder/'case.json','case.json')
        z.writestr('README.txt','Extract all files. Open the .vtk in ParaView and Apply. Or run pvpython para_cut.py to create three cutaway states. Concentrations use 75 mg/min total, Martin flux applied to the stack area, or Martin mean 345 mg/min. Multiply Chlorine_per_mg_min by your release in mg/min to change it. No decay or demand.')
    return info
if __name__=='__main__':
    folder=Path(sys.argv[1])
    section(folder,'pump' in json.loads((folder/'case.json').read_text()))
