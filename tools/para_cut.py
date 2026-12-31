"""Run with pvpython from an extracted folder."""
from pathlib import Path
from paraview.simple import OpenDataFile, GetActiveViewOrCreate, Show, ColorBy, Render, SaveState
root=Path(__file__).resolve().parent
src=OpenDataFile(str(next(root.glob('*.vtk'))))
view=GetActiveViewOrCreate('RenderView')
rep=Show(src,view)
view.CameraParallelProjection=1
view.CameraPosition=[0,-5,0]
view.CameraFocalPoint=[0,0,0]
view.CameraViewUp=[0,0,1]
view.ViewSize=[1600,800]
view.ResetCamera()
for name in ('Pressure_Pa','Speed_m_s','Chlorine_75_mg_L','Chlorine_FlowPower_mg_L','Chlorine_MartinFlux_mg_L','Chlorine_MartinMean_mg_L'):
    ColorBy(rep,('CELLS',name))
    rep.RescaleTransferFunctionToDataRange(True,False)
    rep.SetScalarBarVisibility(view,True)
    Render(view)
    SaveState(str(root/(name+'.pvsm')))
