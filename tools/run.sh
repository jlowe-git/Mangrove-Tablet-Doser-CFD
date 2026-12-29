#!/usr/bin/env bash
set -eo pipefail
cd "$(dirname "$0")/.."
if [[ -e /opt/openfoam14/etc/bashrc ]]; then . /opt/openfoam14/etc/bashrc; fi
[[ "$WM_PROJECT_VERSION" = 14 ]]
id=$1-$2-$3-$4
[[ "$id" =~ ^[a-zA-Z0-9_.-]+$ ]] || exit 2
mkdir -p work
mkdir "work/$id"
cp -R case/. "work/$id/"
cd "work/$id"
python3 ../../tools/mesh.py "$@"
checkMesh >log.mesh 2>&1 || { tail -50 log.mesh; exit 1; }
tail -35 log.mesh
grep -q 'Mesh OK' log.mesh
grep -Eq 'Number of regions: +1\b' log.mesh
foamRun >log.solve 2>&1 || { tail -60 log.solve; exit 1; }
tail -20 log.solve
touch water.foam
python3 ../../tools/export.py
