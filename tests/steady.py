import sys
sys.path.insert(0,'tools')
from steady import assess,boundary,internal
r=dict(iteration=240,dpPa=5.,bypassIn=.075,bypassOut=.075,totalError=1e-6,
       balanceOverBypass=.001,legMismatch=.001,maxResidual=.00001)
good=[dict(r,iteration=n) for n in (160,200,240)]
assert not assess(good)
assert assess(good[1:])
for key,val in dict(dpPa=6.,bypassOut=.074,bypassIn=-.075,totalError=.01,
                   balanceOverBypass=.01,legMismatch=.01,maxResidual=.0001).items():
    assert key in assess([good[0],dict(good[1],**{key:val}),r]),key
assert 'insufficient history' in assess([dict(r,iteration=n) for n in (40,80,120)])
assert boundary('feed { value uniform -1e-5; }','feed',2)<0
assert abs(boundary('exitPort { value nonuniform List<scalar> 2 ( 1e-5 2e-5 ); }','exitPort',2)-1.8)<1e-8
assert list(internal('internalField nonuniform List<scalar> 2 ( 1 -1 );'))==[1,-1]
print('Convergence and raw flux unit tests passed')
