#!/usr/bin/env bash
set -eo pipefail
. /opt/openfoam14/etc/bashrc
id="$2-$3-$4-$5-$6"
mkdir -p "work/$id"
cp -R case/. "work/$id/"
cd "work/$id"
python3 ../../tools/line.py "$@"
# Treat the four valve settings per design as one comparison. On the graded
# outlet a capped standalone V-cycle left inconsistent low-flow pressures.
if [[ "$3" == 3 && "$4" == 1 ]]; then
  sed -i 's/solver GAMG;/solver PCG; maxIter 30; preconditioner { preconditioner GAMG; smoother symGaussSeidel; tolerance 1e-10; relTol 0; nVcycles 1; scaleCorrection false; nPreSweeps 1; nPostSweeps 1; nFinestSweeps 2; nCellsInCoarsestLevel 80; directSolveCoarsest true; }/' system/fvSolution
  echo "Three-tablet low-flow valve sweep with multigrid-preconditioned CG"
else
  sed -i '/solver GAMG;/a\        maxIter 8;' system/fvSolution
fi
checkMesh >log.mesh 2>&1 || { tail -50 log.mesh; exit 1; }
tail -35 log.mesh
grep -q 'Mesh OK' log.mesh
grep -Eq 'Number of regions: +1\b' log.mesh
foamRun >log.solve 2>&1 || { tail -60 log.solve; exit 1; }
# A capped GAMG iteration can leave a measurable flux defect in long pipes.
# Continue the same mesh if the archive checks fail. Converge pressure more
# tightly for the final SIMPLE steps. Keep the original acceptance thresholds.
# Check the transport operator too. It independently reconstructs the port
# discharges from interior faces and verifies the bypass split.
check_water() {
  python3 ../../tools/export.py || return 1
  (cd ../.. && PYTHONPATH=tools python3 -c 'from tcca import operator; from pathlib import Path; import sys; operator(Path(sys.argv[1]))' "out/$id")
}
if ! check_water; then
  sed -i 's/startFrom startTime;/startFrom latestTime;/;s/endTime 240;/endTime 256;/;s/writeInterval 80;/writeInterval 8;/' system/controlDict
  sed -i 's/maxIter 8;/maxIter 300;/;s/maxIter 30;/maxIter 150;/;s/relTol 0.05;/relTol 0.001;/;s/tolerance 1e-8;/tolerance 1e-10;/' system/fvSolution
  foamRun >>log.solve 2>&1 || { tail -60 log.solve; exit 1; }
  test -f 256/phi
  check_water
fi
tail -20 log.solve
cd ../..
if [[ "${WATER_ONLY:-0}" != 1 ]]; then python3 tools/tcca.py "out/$id" "out/$id"; fi
mkdir -p pipe
mv "out/$id" pipe/
