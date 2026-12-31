"""Build connected loop STEP downloads in millimeters for the baseline apertures."""
import cadquery as cq
from pathlib import Path
import zipfile,tempfile,math
V=cq.Vector
def cylinder(a,b,r):
    length=(V(*b)-V(*a)).Length
    return cq.Solid.makeCylinder(r,length,V(*a),V(*b)-V(*a))
with tempfile.TemporaryDirectory() as tmp:
    source=Path(tmp)/'input.step'
    for project in ('sharp','z'):
        z=project=='z'
        h=-257 if z else 0
        l,r=(-194,214) if z else (-271.2,271.2)
        with zipfile.ZipFile('cad/'+project+'.zip') as cad, zipfile.ZipFile('cad/line-'+project+'.zip','w',8) as out:
            out.writestr('README.txt','Water volumes in mm. Pump at X=-900 mm, tank direction +X. Main at Z=-470 mm. Ports at X=±500 mm. Valve cuts at -340/+423 mm. Return tee center to outlet 15 m. Inlet dosing valve, outlet isolation valve. Default 50% / 0% of area blocked. See tools/line.py for Cartesian discretization.')
            for n in (1,2,3,5,10):
                source.write_bytes(cad.read(f'water-{n}.step'))
                chamber=cq.importers.importStep(str(source)).val()
                if z: chamber=chamber.rotate((0,0,0),(0,0,1),180)
                water=cylinder((-900,0,-470),(15500,0,-470),50.8)
                for x,end,Z in [(-500,l,0),(500,r,h)]:
                    p=(x,0,Z)
                    water=water.fuse(cylinder((x,0,-470),p,12.7))
                    water=water.fuse(cylinder(p,(end,0,Z),12.7))
                    water=water.fuse(cq.Solid.makeSphere(12.7,V(*p),angleDegrees1=-90))
                sleeve=cylinder((-346,0,0),(-334,0,0),14).cut(cylinder((-347,0,0),(-333,0,0),12.7*math.sqrt(.5)))
                water=water.cut(sleeve).fuse(chamber).clean()
                assert water.isValid() and len(water.Solids())==1,(project,n)
                dest=Path(tmp)/f'loop-{n}.step'
                cq.exporters.export(water,str(dest))
                check=cq.importers.importStep(str(dest)).val()
                assert len(check.Solids())==1 and check.isValid()
                print(project,n,check.Volume()*1e-6,flush=True)
                out.write(dest,dest.name)
