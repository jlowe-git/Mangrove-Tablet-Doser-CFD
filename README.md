# Mangrove Water · Tablet doser CFD

[Open the viewer](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/) · [Compare Projects](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#compare) · [Dosing over time](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#dose) · [Run CFD](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/workflows/solve.yml) · [Field archive](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/tree/fields)

**Research preview.** The pressure and velocity fields come from OpenFOAM 14. Chlorine release and residual curves come from a separate, uncalibrated mass balance. Use these to plan comparisons and bench measurements. They do not establish safe operating settings or a dose for a drinking water system.

## First sweep

[Summary CSV](screening.csv) · [Flow sweep](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/runs/52562105178) · [Tablet counts](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/runs/52562729911) · [Mesh sensitivity](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/runs/52563488340)

The initial 18 cases span 5,709,038 water cells. Each Project includes three tablets at 0.5, 1 and 1.66 L/min on a nominal 2.4 mm grid, one and two tablets at 1 L/min on the same pitch, and three tablets at 1 L/min on a nominal 2 mm grid. The largest flow imbalance is 0.00285%. Thirteen cases trigger the residual review threshold. Global continuity alone does not demonstrate convergence.

| Three tablets at 1 L/min | Pressure drop at 2.4 mm (Pa) | Pressure drop at 2 mm (Pa) | Change |
| --- | ---: | ---: | ---: |
| Sharp | 2.079 | 2.199 | +5.8% |
| Z | 3.974 | 4.152 | +4.5% |
| Tapered | 1.972 | 1.951 | −1.1% |

These pressure drops exclude elevation. The Z has a smaller port and different flow path, so these runs cannot isolate the effect of the elbow. Mesh sensitivity is comparable to the difference between the CTI-8 variants. Prioritize a finer grid around slots and bushings, a longer or transient solution for the Z and a measured pressure-loss curve before selecting a design.

## Start here

1. Open **Compare**. Select pressure drop, lowest cell pressure, peak speed or pressure drift. Each populated cell opens the corresponding solved field. A dash means that run is absent.
2. In **3D flow**, select a Project, tablet count, mesh and bypass flow. Only stored cases are available. Changing the Project or tablet count can select the nearest available condition. Verify the displayed flow and mesh before comparing.
3. Toggle **Split view** for a common color range and linked camera. Drag to rotate, scroll to zoom and shift-drag to pan. Hover for cell pressure, speed and XYZ in millimeters. Center plane displays the nearest Y layer to the middle of the grid. Cutaway displays the rear half and center section. The gray blocks mark the tablet section when looking into the cut. The white paths integrate the stored velocity direction with nearest-cell sampling. Motion is normalized for visibility. It cannot measure residence time. The global minimum marker may project from outside the visible section.
4. Open **Run checks** for mesh volume, flow balance, pressure drift, residuals, exact job and CAD. Use **Copy view link** to share the case and field or the scenario inputs.
5. In **Dosing over time**, vary main flow, bypass fraction, tablet loading, available chlorine, release law, demand and contact time. Move the time slider or hover over a chart. Export the selected scenario as a minute-by-minute CSV. Use the custom profile for 24 total flows in L/min beginning at midnight. Solar curves are illustrative and repeat daily.

## Project files

| Project | Design | CAD |
| --- | --- | --- |
| CTI-8 · Sharp | Square tee bushing shoulders | [sharp.zip](cad/sharp.zip) |
| Evidence Action · Z | Lower elbow and upper tee with vertical cartridge | [z.zip](cad/z.zip) |
| CTI-8 · Tapered | Experimental transitions into the tee | [tapered.zip](cad/tapered.zip) |

Each ZIP contains a reference STEP model, water-domain STEP and ASCII STL files for 1, 2 and 3 tablets, and CAD checks. The STEP files use millimeters and the STL coordinates are meters. These are design reconstructions. Confirm the assembly, slot clearances, tablet dimensions and wetted area against the actual hardware. The simulated water volume is fully flooded. The domain ends at the two connection ports and excludes the rest of the distribution network.

## Run another case

**On GitHub**, choose [Run doser CFD](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/workflows/solve.yml) → Run workflow → main. Enter a Project ID (`sharp`, `z`, `tapered` or `all`), flows such as `[0.5,1,1.66]`, counts such as `[3]` and pitch in mm. Editing [batch.json](batch.json) on main also triggers a run. Use a single combination to test a new design first.

The matrix limits the current laminar screening workflow to 0.05–1.66 L/min, 1–3 tablets, 1.5–3 mm cells and at most 30 jobs per request. These are workflow limits, not device specifications. Check Reynolds number for each new geometry. Revisit the physics and near-wall resolution before widening the range.

The save job merges successful results into the **fields** branch. Failed jobs keep their diagnostic artifacts and do not replace saved results. Refresh Pages once the save job completes. Raw GitHub caching can delay new results. The public viewer reads the fields branch, with a bundled results snapshot as fallback. The job ID and source commit identify the solver configuration. Repeating an identical Project, count, flow and pitch replaces that entry in the current index. Older versions remain in Git history. Use a new Project ID to preserve direct side-by-side access to an earlier geometry. The full native case including `water.foam` is also available under Actions artifacts for seven days. Download and extract it, then open `water.foam` in ParaView. The viewer itself requires no manual ParaView steps.

**On Ubuntu 24.04 or WSL2**, start in a fresh checkout with Python 3, NumPy, SciPy and OpenFOAM Foundation 14. For example, after pulling main in GitHub Desktop, run the following in Ubuntu. Keep the solver files in the Linux filesystem.

```bash
source /opt/openfoam14/etc/bashrc
sudo apt-get install python3-numpy python3-scipy
mkdir -p ~/OpenFOAM
cd ~/OpenFOAM
git clone https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD.git
cd Mangrove-Tablet-Doser-CFD
bash tools/run.sh sharp 3 1 2.4
python3 tools/read_field.py out/sharp-3-1-2.4 --csv cells.csv
```

For an existing Linux clone, use `git pull --ff-only` in it. Local runs write into `work/` and `out/` only. The script stops if the work directory already exists. Rename it before a repeat. Run `python3 -m http.server 8000 --bind 127.0.0.1` in the repository to view the published results from a local web server. The public viewer reads the archive. To publish a local experiment, reproduce it through the GitHub workflow.

## Add a Project

1. Export a closed, triangulated, water-only ASCII STL for each supported tablet count. Subtract the physical tablet and all other solids. Use meters, Z up, the feed at the global minimum X plane and the exit at the maximum X plane. Each port must be the only water cross-section at that extreme. Use a centered Y section. Other orientations or multiple branches require adapting the patch construction in [mesh.py](tools/mesh.py).
2. Create `cad/new_id.zip` with root entries `water-1.stl`, `water-2.stl`, `water-3.stl`, companion STEP files and `checks.json`. Follow an existing archive. For each count provide `tablets`, `stl_L` and `patch_mm2` containing `feed`, `exitPort` and `tablet`. Verify water volume, unpaired edges, port areas and exposed tablet area independently.
3. Copy an entry in [projects.json](projects.json). Use a unique lowercase ID beginning with a letter, with digits and underscores allowed. Set the display name, note, design type, exposed areas (mm²) and volumes (L) in count order. Set inletZ, outletZ and tablet bottom, height and diameter in meters. The overlay assumes an axial disk stack centered at X=Y=0. Omit the tablet object for another shape.
4. Commit the ZIP and catalog on main. Request one run and inspect the mesh and diagnostics before sweeping. The comparison table and controls populate from the index automatically.

## What the numbers mean

- **Flow.** Steady incompressible laminar water, kinematic viscosity 10⁻⁶ m²/s, density 998.2 kg/m³ for pressure conversion. Prescribed volumetric inlet, fixed zero outlet kinematic pressure, no slip on all solids. SIMPLE uses bounded first-order upwind convection. The saved fields are the last iteration. Inspect the solver log before inferring convergence. No scalar transport equation is solved in OpenFOAM.
- **Pressure.** The normal view uses ρp relative to the outlet. With elevation adds ρg(z_out − z) using the outlet center as datum, also applied to the reported inlet mean using the inlet center. A negative number is relative to that reference. Absolute pressure requires the actual system boundary pressure. A minimum is an interior cell value and can be above the imposed outlet boundary value.
- **Mesh.** A Cartesian finite-volume grid samples the water STL at cell centers. The script keeps the largest face-connected region, requires both ports, checks inlet area, runs checkMesh and rejects a volume discrepancy of 5% or more or a flux mismatch of 1% or more. Local corner losses, partially blocked openings, recirculation, and small clearances can remain mesh-sensitive despite good global checks. Verify with finer wall-conforming grids and a suitable time-dependent model where needed.
- **Run checks.** Review convergence appears if any last initial residual exceeds 10⁻⁴ or if inlet pressure changes by more than 1% over the final write interval. This is a screening flag. Inspect the history and actual flow pattern even when no warning appears.
- **Release.** A fixed bypass fraction converts system flow into branch flow. Reference release is in mg/min of available chlorine as Cl₂ equivalent at 1 L/min and 217.96 cm². It scales with exposed area. The constant, flow-power, shrinking-area power and saturating shrinking-area alternatives are hypotheses. Shrinking area uses remaining inventory fraction raised to 2/3. Available chlorine fraction sets capacity. Change the rate coefficient for formulation-specific behavior. No coefficients were fitted to these devices. Geometry affects this model through water volume and exposed surface only.
- **Delivery.** The initial pool contains zero added chlorine. Each minute a well-mixed volume receives the limited source and drains at bypass flow. The exact constant-source exponential update conserves mass across stock, pool and discharge. Idle release can accumulate until the user-set concentration cap. Delivered mass per minute divided by total L/min gives added mg/L. The volume-weighted mean uses integrated discharge and volume. Minima and maxima use flowing minutes. Residual subtracts lumped demand, floors at zero and applies first-order decay over the selected contact time. It is indexed by departure time. Tank mixing, pipe travel-time variations, pH and chlorine speciation are omitted.
- **Calibration.** Measure system and bypass flows, inlet and outlet pressure, tablet mass loss and free chlorine upstream, at the bypass return and after mixing. Include startup after stagnation. Fit release by formulation and tablet count. Test on independent flow profiles and measure demand and decay separately.

## Archive and validation

Each archived directory holds case.json, compressed mesh and solve logs and water.bin.gz. Decompressed order is N interleaved little-endian uint16 IJK triples, N float32 pressures in Pa and N interleaved float32 velocity triples in m/s. Coordinates in meters equal origin + IJK × step. See [read_field.py](tools/read_field.py). Run `node tests/balance.js` for the chlorine inventory tests and `python3 tools/check_fields.py results` for the bundled field checks.

## Background

The navigation, comparison matrix and linked views take inspiration from [Kamron Soltani’s Venturi viewer](https://kamronsoltani.github.io/Venturi-Redesign/cfd/). [Ashley Caroline Martin’s Clemson thesis](https://open.clemson.edu/all_theses/3426/) provides experimental context. These Projects use different geometries and require their own calibration.
