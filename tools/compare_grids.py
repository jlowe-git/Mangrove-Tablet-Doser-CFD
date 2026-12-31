"""Report convergence and matched mesh differences without publishing a viewer."""
import json,csv,os,sys
from pathlib import Path

def table(path,rows,first):
    with path.open('w',newline='') as f:
        cols=list(dict.fromkeys(first+[key for r in rows for key in r]))
        writer=csv.DictWriter(f,cols)
        writer.writeheader()
        writer.writerows(rows)

def analyze(root,plan):
    records={}
    profiles=[]
    for job in plan:
        grid=job['mesh']
        key=job['args'][5:].replace(' ','-')
        folder=root/grid/'pipe'/key
        row=dict(case=key,grid=grid,status='missing')
        records[grid,key]=row
        diagnostic=root/grid/'diagnostics'/key/'convergence.json'
        if diagnostic.exists():
            d=json.loads(diagnostic.read_text())
            row.update(status='incomplete',iteration=d['last']['iteration'],flags=' '.join(d['flags']))
        if not (folder/'response.json').is_file():continue
        c=json.loads((folder/'response.json').read_text())
        assert c['id']==key and c['meshVariant']==grid
        assert abs(c['outletX']-c['tee'][1]-15)<1e-6 and c['controlX']<0<c['isolationX']
        check=c['convergence']
        last=check['last']
        power=75*c['area']/21796*c['branch']**.65
        r=min(c['responses'],key=lambda x:abs(x['potential']-power))
        assert abs(r['potential']-power)<1e-6
        assert len(r['profile'])==len(c['stations'])==60
        assert all(0<x['peak']<=9000 and abs(x['recovery']-1)<.001 and x['residual']<.001 for x in c['responses'])
        row.update(status='converged' if check['converged'] else 'review',
                   flags=' '.join(check['flags']),iteration=c['iteration'],cells=c['cells'],
                   pitch_mm=c['pitch'],max_axial_mm=c['maxAxialMm'],
                   dosing_mm2=c['apertures'][0],isolation_mm2=c['apertures'][1],
                   pressure_Pa=c['dp'],pressure_drift_pct=100*c['drift'],
                   max_residual=last['maxResidual'],water_error_pct=100*last['totalError'],
                   imbalance_over_bypass_pct=100*last['balanceOverBypass'],
                   leg_mismatch_pct=100*last['legMismatch'],
                   raw_in_L_min=last['bypassIn'],raw_out_L_min=last['bypassOut'],
                   bypass_L_min=c['branch'],projection_change_pct=100*check['projectionShift'],
                   released_mg_min=r['rate'],outlet_mg_L=r['outlet'],outlet_CV_pct=r['cv']*100,
                   outlet_range_pct=r['span']*100,chlorine_error_pct=100*abs(r['recovery']-1))
        for i,(x,(lo,avg,hi,cv)) in enumerate(zip(c['stations'],r['profile']),1):
            assert abs(x-i*.25)<.05 and 0<=lo<=avg<=hi<=9000.01 and cv>=0
            profiles.append(dict(case=key,grid=grid,status=row['status'],target_m=i*.25,
                                 section_m=x,min_mg_L=lo,mean_mg_L=avg,max_mg_L=hi,CV_pct=100*cv))
    pairs=[]
    for (grid,key),row in records.items():
        if grid=='base':continue
        base=records['base',key]
        out=dict(case=key,grid=grid,base_status=base['status'],test_status=row['status'])
        pairs.append(out)
        if 'pressure_Pa' not in row or 'pressure_Pa' not in base:continue
        for field in ('pressure_Pa','bypass_L_min','released_mg_min','outlet_mg_L',
                      'dosing_mm2','isolation_mm2'):
            if base[field]:out['change_pct_'+field]=100*(row[field]/base[field]-1)
        for field in ('outlet_CV_pct','outlet_range_pct'):
            out['change_points_'+field]=row[field]-base[field]
    table(root/'screening.csv',list(records.values()),['case','grid','status'])
    table(root/'mesh.csv',pairs,['case','grid'])
    table(root/'profiles.csv',profiles,['case','grid'])
    lines=['# 15 m TCCA study','','| Mesh | Converged | Review | Incomplete |','|---|---:|---:|---:|']
    for grid in ['base','fine','tail']:
        statuses=[v['status'] for (g,k),v in records.items() if g==grid]
        ok= statuses.count('converged')
        review=statuses.count('review')
        lines.append(f'| {grid} | {ok} | {review} | {len(statuses)-ok-review} |')
    lines+=['','Mesh differences are relative to the matched 3.2 mm case. Use only converged pairs for comparisons. Two grids alone do not establish grid independence.',
            '', 'Available chlorine equivalents use 1 g TCCA per 100 g water, 90% available chlorine and the default flow-dependent law. Screening only.']
    for grid in ['fine','tail']:
        good=[a for a in pairs if a['grid']==grid and a['base_status']==a['test_status']=='converged']
        if good:
            shift=max(abs(a['change_pct_bypass_L_min']) for a in good)
            lines+=['',f'{grid} compared with base, {len(good)} converged pairs. Maximum absolute relative change in bypass flow was {shift:.3g}%.']
    report='\n'.join(lines)+'\n'
    (root/'summary.md').write_text(report)
    if 'GITHUB_STEP_SUMMARY' in os.environ:
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write(report)
    print(report)

if __name__=='__main__':analyze(Path(sys.argv[1]),json.loads(Path('convergence.json').read_text()))
