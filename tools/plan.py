import json,os,re
from pathlib import Path
data=json.loads(os.environ.get('INPUT') or '{}') or json.loads(Path('batch.json').read_text())
catalog={p['id']:p for p in json.loads(Path('projects.json').read_text())}
jobs=[]
for block in data.get("groups",[data]):
    ids=list(catalog) if block['project']=='all' else block['project'].split(',')
    def load(k):
        return json.loads(block[k]) if isinstance(block[k],str) else block[k]
    pitch=float(block['pitch'])
    assert 1.5<=pitch<=3
    for i in ids:
        assert i in catalog and re.fullmatch('[a-z][a-z0-9_]*',i)
        for n in load('tablets'):
            assert type(n) is int and n in (1,2,3,5,10)
            if n>len(catalog[i]['area']):
                if block['project']=='all':continue
                raise ValueError("Unsupported tablet count")
            for q in load('rates'):
                assert type(q) in (int,float) and .05<=q<=8.52
                item=dict(project=i,count=n,flow=q,pitch=pitch)
                if item not in jobs: jobs.append(item)
assert 0<len(jobs)<=30
print('matrix='+json.dumps(dict(include=jobs)))
