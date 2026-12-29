import json,os,re
from pathlib import Path
data=json.loads(os.environ.get('INPUT') or '{}') or json.loads(Path('batch.json').read_text())
projects=[p['id'] for p in json.loads(Path('projects.json').read_text())]
ids=projects if data['project']=='all' else [data['project']]
assert all(i in projects and re.fullmatch('[a-z][a-z0-9_]*',i) for i in ids)
def parse(k):
    return json.loads(data[k]) if isinstance(data[k],str) else data[k]
rates=parse('rates')
counts=parse('tablets')
pitch=float(data['pitch'])
assert isinstance(rates,list) and isinstance(counts,list) and rates and counts
assert all(type(x) in (int,float) and .05<=x<=1.66 for x in rates)
assert len(set(rates))==len(rates) and len(set(counts))==len(counts)
assert all(type(i) is int and i in [1,2,3] for i in counts) and 1.5<=pitch<=3
assert len(ids)*len(counts)*len(rates)<=30
print('matrix='+json.dumps(dict(project=ids,flow=rates,count=counts,pitch=[pitch])))
