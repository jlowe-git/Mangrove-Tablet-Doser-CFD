"""Sparse solve for the upwind finite-volume transport operator."""
import numpy as np
import pyamg
from scipy.sparse.linalg import lgmres
def spsolve(A,b):
    A.sort_indices()
    hierarchy=pyamg.ruge_stuben_solver(A,max_levels=14,max_coarse=250,
        presmoother=('gauss_seidel',{'sweep':'symmetric','iterations':2}),
        postsmoother=('gauss_seidel',{'sweep':'symmetric','iterations':2}))
    print(hierarchy,flush=True)
    x,info=lgmres(A,b,M=hierarchy.aspreconditioner(),rtol=1e-9,maxiter=20,inner_m=20)
    print('Iteration status',info,flush=True)
    return x
