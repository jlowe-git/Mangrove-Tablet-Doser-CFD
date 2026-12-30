"""Validate and publish bounded concentration fields from data-only archives."""
from pathlib import Path
import csv,gzip,json,sys,shutil
import numpy as np
from cutaway import section

def dump(path,obj):
    Path(path).write_text(json.dumps(obj,allow_nan=False,separators=(',',':'))+'\n')
def table(path,rows):
    with open(path,'w',newline='') as f:
        w=csv.DictWriter(f,list(rows[0]))
        w.writeheader()
        w.writerows(rows)
def review(c):return max(c['residuals'].values())>1e-4 or c['drift']>.01
def flowcheck(c):
    assert abs(c['qo']/c['flow']-1)<.01 and abs(c['qi']/c['flow']-1)<.01
    return abs(c['qo']/c['qi']-1)*100
def pick(c,target):
    r=min(c['responses'],key=lambda row:abs(row['potential']-target))
    assert abs(r['potential']-target)<1e-6
    return r
sources={}
for dataset in sys.argv[1:]:
    for path in Path(dataset).glob('*/*/response.json'):
        sources[path.parent.name]=path
expected={s[5:].replace(' ','-') for s in json.loads(Path('loop-matrix.json').read_text())}
expected.update(p.parent.name for p in Path('results').glob('*/case.json'))
assert expected<=sources.keys(),sorted(expected-sources.keys())
for group in ['results','pipe']:
    loop=group=='pipe'
    index=[]
    rows=[]
    for key,item in sorted(sources.items()):
        if item.parent.parent.name!=group:continue
        c=json.loads(item.read_text())
        dest=Path(group)/key
        dest.mkdir(exist_ok=True,parents=True)
        assert key==c['id']
        err=flowcheck(c)
        if not loop:c.pop('chlorine',None)
        q=c.get('branch',c['flow'])
        for r in c['responses']:
            assert 0<r['peak']<=9000 and abs(r['recovery']-1)<.001 and r['residual']<.001
            assert 0<r['rate']<=r['potential']*1.00001 and r['rate']/q<9000
        power=pick(c,75*c['area']/21796*q**.65)
        target=pick(c,75)
        flux=pick(c,.035*70906*60*c['area']*1e-6)
        mean=pick(c,345)
        row=dict(project=c['project'],tablets=c['count'],branch_L_min=q,inlet_L_min=c['qi'],outlet_L_min=c['qo'],
            pitch_mm=c['pitch'],cells=c['cells'],min_Pa=c['low'],inlet_Pa=c['dp'],peak_m_s=c['vmax'],
            wetted_mm2=c['area'],TCCA_g_per_100g=1,cap_mg_L_as_Cl2=9000,power_exponent=.65,
            potential_mg_min=power['potential'],released_mg_min=power['rate'],bypass_mg_L=power['rate']/q,
            mixed_mg_L=power['outlet'],peak_mg_L=power['peak'],fixed75_mg_L=target['outlet'],
            Martin_mean_mg_L=mean['outlet'],Martin_flux_mg_L=flux['outlet'],water_error_pct=err,projection_relative_L2=c['projection'],
            worst_recovery_error_pct=100*max(abs(r['recovery']-1) for r in c['responses']),
            pressure_drift_pct=100*c['drift'],review=review(c),hydraulic_run=c['run'],scalar_run=c['transportRun'])
        if loop:
            assert c['controlX']<0<c['isolationX'] and abs(c['outletX']-30.5)<.001
            row.update(pump_m3_h=c['pump'],control_close_pct=c['control'],isolation_close_pct=c['isolation'],
                main_L_min=c['main'],branch_pct=100*q/c['flow'],outlet_CV_pct=power['cv']*100,
                range_pct=power['span']*100,mixed_from_m=power['distance'],
                worst_range_pct=100*max(r['span'] for r in c['responses']))
            print(key,round(q,5),round(power['rate'],5),row['worst_range_pct'],power['distance'],flush=True)
            assert row['worst_range_pct']<=15
            filename='section.gz'
        else:
            filename='saturation.gz'
            with gzip.open(item.parent/filename,'rb') as f:
                assert len(f.read())==2*c['cells']*len(c['responses'])
        shutil.copy2(item.parent/filename,dest/filename)
        index.append(c)
        rows.append(row)
        dump(dest/'case.json',{k:v for k,v in c.items() if k!='id'})
        section(item.parent,dest,c)
    dump(Path(group)/'index.json',index)
    table('pipe/screening.csv' if loop else 'screening.csv',rows)
    print(group,len(index),'review',sum(review(c) for c in index))
