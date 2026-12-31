"""Run the connected SIMPLE calculation in restartable 40-step intervals."""
import csv,json,re,subprocess,sys
from pathlib import Path
import numpy as np

LIMIT=1200
STRIDE=40
FIELDS=('p','Ux','Uy','Uz','k','omega')
HISTORY=Path('convergence.csv')
PRESSURE="""solver PCG;
        maxIter 30;
        preconditioner
        {
            preconditioner GAMG;
            smoother symGaussSeidel;
            tolerance 1e-10;
            relTol 0;
            nVcycles 1;
            scaleCorrection false;
            nPreSweeps 1;
            nPostSweeps 1;
            nFinestSweeps 2;
            nCellsInCoarsestLevel 80;
            directSolveCoarsest true;
        }"""

def internal(text):
    field=text.split('internalField',1)[1].split(';',1)[0]
    return np.fromstring(field.split('(',1)[1].split(')',1)[0],sep=' ')

def boundary(text,key,n):
    part=re.search(r'\b'+key+r'\s*\{([^{}]*)\}',text).group(1)
    value=re.search(r'\bvalue\s+uniform\s+([0-9.eE+-]+)',part)
    if value:return float(value[1])*n*60000
    vals=np.fromstring(part.split('(',1)[1].split(')',1)[0],sep=' ')
    assert len(vals)==n
    return float(vals.sum()*60000)

def checkpoint(n,grid,flow,log,stride):
    path=Path(str(n))
    text=(path/'phi').read_text()
    phi=internal(text)
    qi=-boundary(text,'feed',len(grid['feed']))
    qo=boundary(text,'exitPort',len(grid['exitPort']))
    a,b=[float(phi[grid[key]].sum()*60000) for key in ('bypassIn','bypassOut')]
    qb=max(min(abs(a),abs(b)),1e-12)
    dp=float(internal((path/'p').read_text())[grid['feed']].mean()*998.2)
    residuals={}
    for k in FIELDS:
        vals=re.findall('Solving for '+k+r', Initial residual = ([0-9.eE+-]+)',log)
        assert len(vals)>=min(stride,10),(k,n,len(vals))
        residuals[k]=max(map(float,vals[-10:]))
    row=dict(iteration=n,dpPa=dp,inlet=qi,outlet=qo,bypassIn=a,bypassOut=b,
             totalError=max(abs(qi/flow-1),abs(qo/flow-1),abs(qo/qi-1)),
             balanceOverBypass=abs(qo-qi)/qb,legMismatch=abs(a-b)/qb,
             maxResidual=max(residuals.values()),**residuals)
    if not all(np.isfinite(v) for v in row.values()):raise ValueError(row)
    return row

def assess(rows):
    window=rows[-3:]
    flags=[]
    if len(window)<3 or rows[-1]['iteration']<240:flags.append('insufficient history')
    for key in ('dpPa','bypassIn','bypassOut'):
        v=[r[key] for r in window]
        if min(v)<=0 or (max(v)-min(v))>=.01*abs(v[-1]):flags.append(key)
    for key,tol in [('totalError',.01),('balanceOverBypass',.01),('legMismatch',.01),('maxResidual',1e-4)]:
        if max(r[key] for r in window)>=tol:flags.append(key)
    return flags

def main(smoke):
    solution=Path('system/fvSolution')
    original=solution.read_text()
    assert original.count('solver GAMG;')==1
    solution.write_text(original.replace('solver GAMG;',PRESSURE))
    control=Path('system/controlDict')
    template=control.read_text().replace('startFrom startTime;', 'startFrom latestTime;')
    grid=np.load('grid.npz')
    flow=json.loads(Path('meta.json').read_text())['flow']
    rows=[]
    stride,limit=(1,2) if smoke else (STRIDE,LIMIT)
    for n in range(stride,limit+1,stride):
        control.write_text(template.replace('endTime 240;',f'endTime {n};')
                           .replace('writeInterval 80;',f'writeInterval {stride};'))
        with open('log.solve','ab') as out:
            start=out.tell()
            proc=subprocess.run(['foamRun'],stdout=out,stderr=subprocess.STDOUT)
        with open('log.solve','rb') as stream:
            stream.seek(start)
            log=stream.read().decode(errors='replace')
        if proc.returncode or not (Path(str(n))/'phi').exists():
            print(log[-3500:])
            raise RuntimeError(f'foamRun did not finish step {n}')
        row=checkpoint(n,grid,flow,log,stride)
        rows.append(row)
        flags=assess(rows)
        with HISTORY.open('a',newline='') as f:
            w=csv.DictWriter(f,fieldnames=list(row))
            if len(rows)==1:w.writeheader()
            w.writerow(row)
        summary=dict(converged=not flags,flags=flags,last=row,limit=limit,stride=stride)
        Path('convergence.json').write_text(json.dumps(summary,allow_nan=False,indent=2))
        print('CHECK',json.dumps(summary,allow_nan=False),flush=True)
        # Keep the final pair for export even when each process resets purgeWrite.
        if n>2*stride:
            from shutil import rmtree
            obsolete=Path(str(n-2*stride))
            if obsolete.is_dir() and (obsolete/'phi').is_file():rmtree(obsolete)
        if not flags:break
    if smoke:assert [r['iteration'] for r in rows]==[1,2]

if __name__=='__main__':main('--smoke' in sys.argv)
