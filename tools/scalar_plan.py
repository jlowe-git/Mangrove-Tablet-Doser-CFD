import json,os
from pathlib import Path
runs=json.loads(Path('archive/index.json').read_text())
if os.environ.get('EVENT')=='workflow_run' and any(str(r['run'])==os.environ['HYDRAULICS'] for r in runs):
    runs=[r for r in runs if str(r['run'])==os.environ['HYDRAULICS']]
else:runs=[r for r in runs if not r.get('chlorine')]
groups=[' '.join(r['id'] for r in runs[i:i+2]) for i in range(0,len(runs),2)]
print('matrix='+json.dumps({'cases':groups}))
print('size='+str(len(groups)))
