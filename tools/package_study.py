"""Validate and bundle a series of pipe-study runs, latest override wins."""
import csv,json,sys,shutil,os
from pathlib import Path
from cutaway import section
from mixing import extension
import numpy as np
def dump(path,obj):
    Path(path).write_text(json.dumps(obj,allow_nan=False,indent=2)+'\n')
def table(path,rows):
    with open(path,'w',newline='') as f:
        w=csv.DictWriter(f,list(rows[0]))
        w.writeheader()
        w.writerows(rows)
def review(c):return max(c['residuals'].values())>1e-4 or c['drift']>.01
def flowcheck(c):
    assert abs(c['qo']/c['flow']-1)<.01 and abs(c['qi']/c['flow']-1)<.01
    assert abs(c['chlorine']['recovery']-1)<.001
    return abs(c['qo']/c['qi']-1)*100
stand=[]
rows=[]
with open('screening.csv') as f:header=next(csv.reader(f))
catalog=json.loads(Path('projects.json').read_text())
for path in sorted(Path('results').glob('*/case.json')):
    folder=path.parent
    c=json.loads(path.read_text())
    if c['project'] in ('sharp','z'):
        section(folder)
    stand.append(dict(c,id=folder.name))
    cl=c['chlorine']
    m=next((x for x in catalog[-1]['table'] if abs(x['flow']-c['flow'])<1e-5),None) if c['project']=='martin' else None
    rate=m['rate'] if m else c['area']*75/21796
    vals=[c['project'],c['count'],c['flow'],c['pitch'],c.get('model','laminar'),c['cells'],c['re'],c['volume'],c['qi'],c['qo'],flowcheck(c),c['dp'],c['low'],c['high'],c['vmax'],100*c['drift'],
          *(c['residuals'].get(k,'') for k in ('p','Ux','Uy','Uz','k','omega')),str(review(c)).lower(),c['run'],
          'Martin_table_1' if m else 'assumed_area',rate,rate*cl['meanOutlet'],rate*cl['peak'],cl['recovery'],cl['residual'],cl['job']]
    assert len(vals)==len(header)
    rows.append(dict(zip(header,vals)))
assert len(stand)>=48
dump('results/index.json',stand)
table('screening.csv',rows)
print('Standalone',len(stand),sum(review(c) for c in stand),'flagged')
cases={}
for dataset in sys.argv[1:]:
    for path in Path(dataset).glob('pipe/*/case.json'):
        cases[path.parent.name]=path.parent
index=[]
summary=[]
for key,folder in sorted(cases.items()):
    c=section(folder,True)
    cl=c['chlorine']
    err=flowcheck(c)
    assert c['branch']>0 and c['branchIn']>0 and c['main']>0
    dest=Path('pipe')/key
    dest.mkdir(exist_ok=True,parents=True)
    for name in ('section.gz','paraview.zip','case.json'):
        shutil.copy2(folder/name,dest/name)
    mix=extension(folder,c)
    index.append(dict(c,id=key,mix=mix))
    summary.append(dict(project=c['project'],tablets=c['count'],pump_m3_h=c['pump'],control_close_pct=c['control'],
      isolation_close_pct=c['isolation'],in_L_min=c['qi'],branch_in_L_min=c['branchIn'],branch_out_L_min=c['branch'],
      main_between_tees_L_min=c['main'],out_L_min=c['qo'],bypass_pct=100*c['branch']/c['qi'],outlet_CV_pct=c['outletCV']*100,
      est_CV_pct_5m=100*mix['cvAt5'] if mix else None,est_CV_pct_10m=100*mix['cvAt10'] if mix else None,
      est_metres_to_5pct_CV=mix['distance'] if mix else None,
      inlet_Pa=c['dp'],low_Pa=c['low'],peak_m_s=c['vmax'],area_mm2=c['area'],fixed75_mg_L=75*cl['meanOutlet'],
      Martin_flux_mg_L=.035*70906*60*c['area']*1e-6*cl['meanOutlet'],Martin_mean_mg_L=345*cl['meanOutlet'],
      cells=c['cells'],imbalance_pct=err,branch_error_pct=abs(c['branch']/c['branchIn']-1)*100,
      recovery=cl['recovery'],pressure_drift_pct=c['drift']*100,review=review(c),run=c['run']))
    print(key,c['branch'],c['branchIn'],c['outletCV'],err,flush=True)
assert set(json.loads(Path('loop-matrix.json').read_text())).issubset({'line '+key.replace('-',' ') for key in cases})
dump('pipe/index.json',index)
table('pipe/screening.csv',summary)
print('Loops',len(index),sum(review(c) for c in index),'flagged')
