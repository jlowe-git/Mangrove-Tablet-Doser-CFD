"""Write the actual graded cell widths to VTK. No unit-source scaling of reactive fields."""
import gzip,json,zipfile,io,sys
from pathlib import Path
import numpy as np
def section(src,folder,info):
    with np.load(src/'plane.npz') as f:
        a=f['xyz']
        u=f['u']
        p=f['p']
        if 'pump' in info:
            with gzip.open(src/'section.gz','rb') as h:
                data=np.frombuffer(h.read(),dtype='<f4').reshape(len(a),-1)
            fields=data[:,5:].T
        else:
            fields=np.expm1(f['cols']*(np.log1p(9e6)/65535))*.001
    assert fields.shape==(len(info['responses']),len(a))
    assert np.isfinite(fields).all() and fields.min()>=0 and fields.max()<=9000.01
    v=np.linalg.norm(u,axis=1)
    step=np.tile(info['step'],(len(a),1))
    if 'pump' in info:step[:,0]=data[:,4]
    def field(f):
        r=info['responses']
        i=min(range(len(r)),key=lambda j:abs(f-r[j]['potential']))
        assert abs(f-r[i]['potential'])<1e-7
        return fields[i]
    flow=info.get('branch',info['flow'])
    power=field(75*info['area']/21796*flow**.65)
    points=(a[:,None,:]+.5*step[:,None,:]*np.array([[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1]])).reshape(-1,3)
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
    for label,x in [('Pressure_Pa',p),('Speed_m_s',v),('Chlorine_75_mg_L',field(75)),('Chlorine_MartinFlux_mg_L',field(.035*70906*60*info['area']*1e-6)),('Chlorine_MartinMean_mg_L',field(345)),('Chlorine_FlowPower_mg_L',power),('TCCA_equivalent_mg_L',power/.90)]:
        line('SCALARS '+label+' float 1\nLOOKUP_TABLE default')
        values(x)
    with zipfile.ZipFile(folder/'paraview.zip','w',8) as z:
        z.writestr(folder.name+'.vtk',stream.getvalue())
        z.write('tools/para_cut.py','para_cut.py')
        z.write(folder/'case.json','case.json')
        z.writestr('README.txt','Open the .vtk and Apply, or run pvpython para_cut.py to save cutaway states. Chlorine values are mg/L available Cl2 equivalent. The 75 mg/min and Martin assumptions specify unsaturated rates. FlowPower uses exponent 0.65 and 75 mg/min per 217.96 cm² at 1 L/min. Saturation feedback applies at 25 C and 1 g TCCA per 100 g water, 90% available chlorine. No free chlorine speciation. Coordinates in m, upstream valve on dosing leg. For the connected model, zoom around X=0 for the chamber.')
