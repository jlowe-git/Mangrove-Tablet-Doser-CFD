"""Read exported cutaways using VTK's own reader before deployment."""
from pathlib import Path
import zipfile, tempfile, json, numpy as np
from vtkmodules.vtkIOLegacy import vtkPolyDataReader
from vtkmodules.util.numpy_support import vtk_to_numpy
paths=list(Path('pipe').glob('*/paraview.zip'))+list(Path('results').glob('*/paraview.zip'))
assert len(paths)>=56
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'view.vtk'
    for item in paths:
        with zipfile.ZipFile(item) as z:
            meta=json.loads(z.read('case.json'))
            path.write_bytes(z.read(item.parent.name+'.vtk'))
        reader=vtkPolyDataReader()
        reader.SetFileName(str(path))
        reader.ReadAllScalarsOn()
        reader.Update()
        out=reader.GetOutput()
        assert out.GetNumberOfCells()>100
        arrays=out.GetCellData()
        def value(key):
            a=vtk_to_numpy(arrays.GetArray(key))
            assert np.isfinite(a).all()
            return a
        p=value('Pressure_Pa')
        u=value('U')
        assert np.allclose(value('Speed_m_s'),np.linalg.norm(u,axis=1),rtol=2e-6)
        assert np.allclose(value('Chlorine_75_mg_L'),75*value('Chlorine_per_mg_min'))
        assert value('Chlorine_MartinFlux_mg_L').min()>=0
        if meta['project']=='z':
            xyz=vtk_to_numpy(out.GetPoints().GetData()).reshape(-1,4,3).mean(axis=1)
            x,y,z=xyz.T
            if 'pump' in meta:
                upper=(x<-.17)&(x>-.19)&(abs(z)<.01)
                lower=(x>.18)&(x<.2)&(abs(z+.257)<.01)
                sign=1
            else:
                upper=x>.18
                lower=x<-.20
                sign=-1
            for mask in (upper,lower):
                assert mask.any() and u[mask,0].mean()*sign>0,item
print(len(paths),'ParaView cutaways read, with Z inlet and outlet velocities checked')
