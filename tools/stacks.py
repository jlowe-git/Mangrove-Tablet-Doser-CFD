"""Build extended water domains. Preserve original tessellation at all existing features."""
import re,zipfile,json,math,io
from pathlib import Path
import cadquery as cq
catalog=json.loads(Path('projects.json').read_text())
for proj in catalog[:2]:
    path=Path('cad/'+proj['id']+'.zip')
    with zipfile.ZipFile(path) as z: parts={k:z.read(k) for k in z.namelist()}
    checks=json.loads(parts['checks.json'])
    base=next(x for x in checks if x['tablets']==3)
    t=proj['tablet']
    top=t['bottom']+3*t['height']
    if proj.get('reverseX') and not base.get('topDown'):
        for key in list(parts):
            if key.endswith('.stl'):
                parts[key]=parts[key].replace(b'solid feed',b'solid TEMP').replace(b'solid exitPort',b'solid feed').replace(b'solid TEMP',b'solid exitPort')
        for c in checks:c['topDown']=True
    stl=parts['water-3.stl'].decode()
    src=Path('/tmp/original.step')
    src.write_bytes(parts['water-3.step'])
    body=cq.importers.importStep(str(src)).val()
    assert abs(body.Volume()/1e6-base['volume_L'])<.01
    checks=[c for c in checks if c['tablets']<=3]
    for n in (5,10):
        delta=(n-3)*t['height']
        solid=cq.Solid.makeCylinder(38.1,delta*1000+.1,cq.Vector(0,0,top*1000-.1))
        new=body.cut(solid).clean()
        assert new.isValid() and len(new.Solids())==1
        removed=(body.Volume()-new.Volume())/1e6
        assert abs(removed-math.pi*38.1**2*delta/1000)<.001
        dst=Path('/tmp/add.step')
        cq.exporters.export(new,str(dst))
        parts[f'water-{n}.step']=dst.read_bytes()
        head,tail=stl.split('solid tablet\n',1)
        def extend(m):
            return m[1]+(f'{top+delta:.10f}' if abs(float(m[2])-top)<1e-7 else m[2])
        newstl=head+'solid tablet\n'+re.sub(r'(vertex[ \t]+\S+[ \t]+\S+[ \t]+)(\S+)',extend,tail)
        assert newstl!=stl
        parts[f'water-{n}.stl']=newstl.encode()
        area=base['patch_mm2']['tablet']+math.pi*76.2*delta*1000
        checks.append(dict(tablets=n,stl_L=base['stl_L']-removed,volume_L=new.Volume()/1e6,
          patch_mm2=dict(base['patch_mm2'],tablet=area),topDown=bool(proj.get('reverseX'))))
    parts['checks.json']=json.dumps(checks,indent=2).encode()
    with zipfile.ZipFile(path,'w',8) as z:
        for k,data in parts.items():z.writestr(k,data)
    for key in ('area','litres'):
        proj[key]=[next((round(c['stl_L'] if key=='litres' else c['patch_mm2']['tablet'],5) for c in checks if c['tablets']==n),None) for n in range(1,11)]
Path('projects.json').write_text(json.dumps(catalog,indent=2,ensure_ascii=False)+'\n')
