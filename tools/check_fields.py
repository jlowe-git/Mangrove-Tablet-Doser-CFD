"""Regression checks for archived cell data and flow summaries."""
from read_field import read,concentration
from pathlib import Path
import json,sys
root=Path(sys.argv[1])
cases=json.loads((root/'index.json').read_text())
assert cases and len({c['id'] for c in cases})==len(cases)
for c in cases:
    directory=root/c['id']
    assert json.loads((directory/'case.json').read_text())=={k:v for k,v in c.items() if k!='id'}
    assert abs(c['qo']/c['qi']-1)<.01
    assert abs(c['qi']/c['flow']-1)<.01
    assert abs(c['volume']/c['reference']-1)<.05
    read(directory)
    if 'responses' in c:
        for sol in (1.,1.2):
            arr=concentration(directory,10000,sol)
            assert arr.min()>=0 and arr.max()<=9000*sol+.01
    elif 'chlorine' in c:concentration(directory,1.)
    print(c['id'],c['cells'])
