#!/usr/bin/env bash
set -eo pipefail
. /opt/openfoam14/etc/bashrc
id="$2-$3-$4-$5-$6"
mkdir -p "work/$id"
cp -R case/. "work/$id/"
cd "work/$id"
python3 ../../tools/line.py "$@"
sed -i '/solver GAMG;/a\        maxIter 8;' system/fvSolution
checkMesh >log.mesh 2>&1 || { tail -50 log.mesh; exit 1; }
tail -35 log.mesh
grep -q 'Mesh OK' log.mesh
grep -Eq 'Number of regions: +1\b' log.mesh
foamRun >log.solve 2>&1 || { tail -60 log.solve; exit 1; }
tail -20 log.solve
python3 ../../tools/export.py
cd ../..
if [[ "${WATER_ONLY:-0}" != 1 ]]; then python3 tools/tcca.py "out/$id" "out/$id"; fi
mkdir -p pipe
mv "out/$id" pipe/
