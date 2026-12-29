#!/usr/bin/env bash
set -eo pipefail
. /opt/openfoam14/etc/bashrc
id="$2-$3-$4-$5-$6"
mkdir -p "work/$id"
cp -R case/. "work/$id/"
cd "work/$id"
python3 ../../tools/line.py "$@"
checkMesh >log.mesh 2>&1 || { tail -50 log.mesh; exit 1; }
tail -35 log.mesh
grep -q 'Mesh OK' log.mesh
grep -Eq 'Number of regions: +1\b' log.mesh
foamRun >log.solve 2>&1 || { tail -60 log.solve; exit 1; }
tail -20 log.solve
python3 ../../tools/export.py
cd ../..
python3 tools/chlorine.py "out/$id"
mkdir -p pipe
mv "out/$id" pipe/
