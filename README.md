# Mangrove Water · Tablet doser CFD

This branch runs the [15 m convergence and mesh study](CONVERGENCE.md). Its stopping rules and mesh settings supersede the earlier fixed-iteration runs described below. The public viewer remains separate.

[Open the viewer](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/) · [Compare Projects](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#compare) · [Dosing over time](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#dose) · [Run CFD](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/workflows/solve.yml) · [Field archive](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/tree/fields)

**Research preview.** OpenFOAM 14 provides water pressures, velocities and face fluxes. The 3D chlorine tab solves steady passive transport using those fluxes. The time-series tab uses a separate well-mixed mass balance. Dissolution slows as adjacent water saturates. Use these to plan comparisons and bench measurements. They do not establish safe operating settings or a dose for a drinking water system.

## Historical tracer preview

[Interactive file](preview15.html) · [Cutaways](preview15.svg) · [All 32 profiles](preview15-all.csv) · [Fit checks](preview15-checks.csv)

The preview is independent of the new CFD study. It uses all 32 cases on the original geometry with both restrictions downstream. The static figure and [four baseline curves](preview15.csv) use three tablets and 50% / 0% settings. The interactive version links to each original archive. The source IDs in the check table refer to the hydraulic runs. The last water section supplies 776 cells for the sharp geometry and 792 for the Z. Its tracer field is normalized under the assumed axial speed profile. The first 1.2 m in the strip samples the archived center cut every sixth column. The profile beyond the join uses the full disk.

The offline file advances U(y,z) ∂C/∂x = D_eff ∇²⊥C over the original transverse grid. The same transfer leaves one cell and enters its neighbor. No transfer crosses the wall. U follows a one-seventh power law normalized to the nominal mean. The value of D_eff is fitted to the earlier 5 m CV estimate. At 10 m the two slow baseline cases differ from the historical estimates by about 4 percentage points and the fast cases by about 0.5 points. This compares two approximations, not measured data. Run `node tests/preview15.cjs` for flux conservation, step-size sensitivity and CSV checks. This view is a relative tracer sensitivity study only. It does not simulate the corrected restrictions or TCCA kinetics.

## Bypass + Main Line

[Open the loop](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#pipe) · [All connected cases](pipe/screening.csv) · [CTI-8 STEP](cad/line-sharp.zip) · [Evidence Action Z STEP](cad/line-z.zip)

The Z inlet is now the upper tee. Flow leaves through the lower elbow. The isolated Z model uses the right-hand inlet, so its inlet velocity points toward negative X. A 180° rotation about Z faces that same inlet upstream in the connected model. The original ten Z fields have been replaced. Both sharp and Z now support 1, 2, 3, 5 and 10 disks. The individual chamber comparison adds the two larger stacks at 1 L/min. The combined loop has all five counts at both pump flows.

### Boundary conditions and geometry

The 4-inch main (101.6 mm assumed bore) runs from −900 to +15500 mm at elevation −470 mm. The two risers are 1 m apart, with 400 mm before the first tee and 15 m after the return. The 1-inch bypass (25.4 mm assumed bore) connects to the original device bores. The 12 mm long dosing restriction is at X = −340 mm, upstream of the chamber. The isolation restriction sits at X = +423 mm on the outlet leg. The model prescribes 1 or 10 m³/h, zero relative pressure at the outlet and stationary no-slip walls. No pump curve, imposed pump pressure, check valve, tank, main throttling valve or absolute site pressure is assumed.

[Geometry code](tools/line.py) joins the chamber's water STL to pipe primitives on a nominal 3.2 mm Cartesian grid near the chamber. Downstream of X ≈ 720 mm, axial cell lengths increase gradually up to 65 mm while the cross-sectional resolution stays fixed. The connected runs start with 240 SIMPLE iterations. The three-tablet valve sweep at 1 m³/h uses conjugate gradients with a multigrid preconditioner and up to 30 pressure iterations per step. The other cases use up to eight multigrid cycles per pressure solve. A failed hydraulic check triggers 16 more steps with tighter tolerances and higher iteration limits. The inlet and outlet flow checks retain their 1% limit. Pressure drift compares the last two outputs, 80 steps apart for the initial run and eight for the continued run. These time windows differ, so drift cannot be compared directly between the two groups. The warm start initializes velocity in the main only. Flow splits are solved by OpenFOAM. The 25 °C setting applies to solubility. Water viscosity and density retain their earlier hydraulic values. [CAD code](tools/combined_cad.py) uses the same nominal dimensions and the chamber STEP. Grid snapping changes the actual valve areas and pipe lengths slightly. STEP downloads include the 50% / 0% setup. The screening model uses steady OpenFOAM 14 with k-ω SST throughout the connected domain, even where a slow bypass may be laminar. Check sensitivity to mesh, inlet development, turbulence treatment, orifice resolution and solver duration. The pressure field excludes elevation. Small pressure differences and release hot spots are especially uncertain.

### What changes when a valve moves

Each stack has a fully coupled hydraulic calculation at 50% / 0% closure. Three-tablet cases add 0% / 0%, 75% / 0% and 50% / 50%. Closing 50% blocks half the ideal circular area, leaving 70.7% of the bore diameter. This is an assumed restriction geometry. Measure valve position versus flow and pressure loss to calibrate a real valve.

Other settings use the ratio R = (Qmain / Qbranch)² from the same project's three-tablet CFD at the selected pump flow. Dosing-valve resistance is linearly interpolated in [closure / (100 − closure)]² between the 0%, 50% and 75% anchors. The change in R from 50% / 0% to 50% / 50% sets the isolation coefficient in the same coordinate. These approximate additive losses scale each stack's baseline R. Qbranch = Qpump / (1 + √R). Values beyond the last anchors are extrapolated. Closing either valve completely stops bypass delivery. No trapped-water or restart simulation is attempted. The cutaway stays on the labeled reference run whenever the split is estimated.

### TCCA and chlorine at 25 °C

The default uses 1 g trichloroisocyanuric acid (TCCA) per 100 g water from [PubChem, Ullmann entry](https://pubchem.ncbi.nlm.nih.gov/compound/6909#section=Solubility). [OxyChem, Table 1](https://www.oxy.com/link/0f6311f5dafe47e98795b0c1c6f4c917.aspx) gives 1.2 g per 100 g water for ACL 90 PLUS. The [ACL 90 PLUS sales sheet](https://www.oxy.com/siteassets/documents/chemicals/products/other-essentials/acl_90.pdf) lists a typical 0.98 g per 100 g for granular and regular grades. The 1.0 setting approximates that value. Use 1.2 as a sensitivity case. The grade and tablet formulation need confirmation. With approximately 1 kg of water per litre and no volume correction, these correspond to 10 or 12 g of product per litre of feed water. A 90% available chlorine fraction gives an approximate ceiling S of 9,000 or 10,800 mg/L as Cl₂. This is a fixed-temperature screening assumption, with no extrapolation to other temperatures.

Available chlorine equivalent and free chlorine residual are different quantities. TCCA contributes cyanurate. The pH, cyanurate equilibrium and water demand matter for free chlorine. See [Wahman, review](https://pmc.ncbi.nlm.nih.gov/articles/PMC6178841/). No free chlorine speciation or disinfection validation is implied. The connected runs use zero inlet chlorine and no chemical decay.

**Nominal dissolution.** The flow-dependent option uses F₀ = Fref × (A / 21796 mm²) × (Qb / 1 L/min)ⁿ. A is the exposed CAD area of the stack and Qb is bypass flow. The adjustable defaults, 75 mg/min as Cl₂ and n = 0.65, carry forward the time-series assumptions. They are illustrative parameters. Fit them with measured release, flow, tablet area, temperature and chemistry. The fixed option uses a single target across all tablets. The Martin 345 mg/min mean and 0.035 mol/m²/s surface flux remain sensitivity targets. The original measurements are displayed separately. Changing tablet count can alter flow, exposed area and local saturation.

**Local feedback.** [Transport code](tools/tcca.py) uses the actual OpenFOAM face fluxes after a minimum-norm continuity correction with fixed outlet flux. The finite-volume equation uses first-order upwind advection, molecular diffusivity 10⁻⁹ m²/s and turbulent diffusivity νt / 0.7. Each exposed tablet face contributes F₀ × its fraction of wetted mesh area × (1 − Ccell/S). The last factor is implicit in the transport matrix. Saturated water limits the source, so mass retained in the stack never enters the calculated delivered dose. Ccell is a near-wall cell average. Surface kinetics, solubility feedback and the numerical mass-transfer layer need laboratory and mesh checks.

The viewer interpolates bounded solutions at neighboring nominal release rates, including explicit solutions for the standard flow law, 75, 345 and the Martin flux. Since the normalized equation depends on F₀/S, the second solubility uses scaled normalized inputs and concentrations. Interpolation is linear between bracketing solutions and zero at zero target. Outside the grid the last response is held and flagged. For estimated valve positions the response uses the 50% / 0% field with nominal input scaled by Qreference/Qestimated. Delivered mass scales back with Qestimated/Qreference. This assumes unchanged dimensionless exchange. The cutaway and diagnostics stay on the reference flow. These extrapolations are particularly uncertain near shutoff.

**Downstream concentration.** Measure distance from the center of the return tee along the main to the outlet 15 m away (16.4 m of pipe overall). Report the nearest resolved section every 0.25 m and the actual station coordinate in [profiles.csv](pipe/profiles.csv). Extrema use all water cells including the wall layer. Mean and coefficient of variation (CV) use positive axial velocities with equal areas, and outward face fluxes in the final cell layer. The range divided by the mean and the CV are descriptive. No uniformity target determines the length or excludes a case. The center cutaway compresses axial distance. Its colors can clip near the injection point. The graph uses full cross-sections, so it can show larger extremes than the center cut. For intermediate source rates, plotted section statistics are interpolations between the adjacent solutions.

Flow carries mass downstream. Molecular diffusion and modeled turbulent diffusion redistribute it across the main, together with any transverse velocity from the tee. For a reference scale, nominal travel time is length × bore area / imposed flow. The molecular-only one-coordinate RMS displacement is √(2Dt), with D = 10⁻⁹ m²/s. These estimates exclude turbulent mixing, velocity variation and numerical diffusion from first-order upwinding. The steady field alone cannot attribute the plume width to one mechanism.

### Reproduce the study

The full set of 32 connected cases uses [loop-matrix.json](loop-matrix.json) and the CAD archives above. With OpenFOAM Foundation 14, Python, NumPy, SciPy and PyAMG installed, run `bash tools/line.sh line z 3 10 50 0` from a clean checkout. The arguments are device, tablets, pump m³/h, inlet dosing closure and outlet isolation closure. The field archive contains the water solution and inputs to regenerate the scalar solves. Run `python tools/tcca.py pipe/z-3-10-50-0 response` from the repository root with the archived case folder in place. The viewer uses compressed cutaway response arrays and summary records. The ParaView ZIP contains a VTK cutaway and a pvpython script to save four concentration views plus pressure and speed.

The staging workflows use the tcca-study branch. For another complete sweep use Pipe study with the full matrix. The study.json and transport-batch.json files hold the last partial requests. Regenerate STEP if dimensions change. The transport-batch.json list groups standalone IDs or hydraulic run ID and artifact index pairs separated by a colon. Change this list for the required cases and run Saturation transport while the water artifacts are available. Keep the resulting data branches. For repeated cases, the last archive in the list supersedes earlier results for the same case ID. Update bundle.json with the checked CAD run and ordered response runs. The assembly workflow validates the 15 m length and concentration profiles, checks conservation, reads the VTKs, tests the interface and stages a checked snapshot. Review the summary CSV and merge that commit for publication.

## Earlier chamber study (historical, before Z reversal)

[Compare the lowered stack with the original](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#3d/lower-3-4.391078-2.4/sharp-3-4.391078-2.4?field=cl&mode=plane&source=custom&rate=75) · [Martin at 1.16 US gpm](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#3d/martin-1-4.391078-2.4?field=cl&mode=plane&source=auto) · [Seven-hour benchmark](https://jlowe-git.github.io/Mangrove-Tablet-Doser-CFD/#dose?project=martin&trial=1.16)

The original expanded archive contained 44 hydraulic cases on five Projects, 12,714,535 water cells in total. Twenty runs use the turbulence model. The largest inlet–outlet mismatch is 0.00305% and the largest change in pressure drop over the last 80 iterations is 0.34%. **37 of 44 runs still trip the residual review flag.** Treat them as screening results. Longer and time-dependent solutions, mesh refinement and comparison to measurements are needed before interpreting fine differences.

The original low-flow sweep is retained. [sweep.json](sweep.json) records the full additional batch. [screening.csv](screening.csv) lists hydraulic and transport diagnostics, explicitly including the imposed source used for the displayed default chlorine results. The additional three-tablet design comparisons use 3.142, 4.391, 6.927 and 8.517 L/min **through the bypass**. Measure the actual split at the site. These values come from a laboratory range and do not establish a design limit or a typical field flow.

**No-plate geometry.** The sharp tee has a 50 mm internal radius. With the support removed, the flat face of a horizontal disk cannot reach the deepest point. Its 38.1 mm radius gives a centerline-to-seat distance of √(50² − 38.1²) ≈ 32.38 mm. The model uses 32.36 mm to avoid a CAD tangency. This moves the stack 19.71 mm below the 12.65 mm seat and exposes the underside. The sleeve and openings stay fixed. Disk tilt, shifting and erosion are outside this model. The tiny contact clearance is below mesh resolution. The wetted area for three tablets rises from 217.96 cm² to 263.57 cm². This is a geometric change. The release effect needs experimental calibration. At 4.391 L/min, pressure drop changes from 20.85 Pa to 21.74 Pa (4.3%). A 5.8% mesh effect on the reference at 1 L/min warrants caution when interpreting this small change.

**Martin analogue.** [Ashley C. Martin (2020), Clemson thesis 3426](https://open.clemson.edu/all_theses/3426/), Experiment 2, Table 1, Appendix B and §4.3 are the sources. One tablet, same-side high inlet and low outlet, an inlet at 11 inches and 0.742 inch bore follow the study. Both model ports use that bore. The 101.6 mm internal diameter, 420 mm chamber height, outlet center at 25.4 mm, tablet seat at 38.1 mm, CTI cartridge and 76.2 × 24 mm disk are reconstruction choices. This is not an exact copy of the laboratory apparatus.

| US gpm | Bypass L/min | Measured free chlorine at outlet, mg/L | Inferred mg/min as Cl₂ |
|---:|---:|---:|---:|
|0.44|1.665581|193.65|322.08|
|0.83|3.141892|114.64|359.67|
|1.16|4.391078|94.17|412.92|
|1.83|6.927304|49.06|339.37|
|2.25|8.517177|34.10|290.02|

The small difference between the displayed modeled outlet and the measurements comes from rounded reported flows and mass rates. The inlet in our scalar model has zero added chlorine. The experimental rates are inferred from the outlet, so a match cannot independently validate dissolution. The 345 mg/min option applies the reported experimental mean to every case. The 0.035 mol/(m² s) option transfers the thesis’s 2D flux as Cl₂ equivalent to the 3D wetted area. Multiplication by 70,906 mg/mol and 60 s/min gives about 1,535 mg/min on this CAD disk. Martin’s 2D model quoted a different equivalent of 1,916 mg/min. Neither number should replace the measured release in a field estimate.

For the seven-hour presets, each point sets its own fixed release and branch flow. The bypass is 100% of the displayed stream to report the undiluted effluent, with zero initial added chlorine, zero demand and no decay. An illustrative 400 g, 65% available-chlorine inventory avoids premature depletion during each test. The experiment's startup transient and the remaining tablet mass are not fitted.

## First sweep (historical, before Z reversal)

[Summary CSV](screening.csv) · [Flow sweep](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/runs/52562105178) · [Tablet counts](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/runs/52562729911) · [Mesh sensitivity](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/runs/52563488340)

The initial 18 cases span 5,709,038 water cells. Each Project includes three tablets at 0.5, 1 and 1.66 L/min on a nominal 2.4 mm grid, one and two tablets at 1 L/min on the same pitch, and three tablets at 1 L/min on a nominal 2 mm grid. The largest flow imbalance is 0.00285%. Thirteen cases trigger the residual review threshold. Global continuity alone does not demonstrate convergence.

| Three tablets at 1 L/min | Pressure drop at 2.4 mm (Pa) | Pressure drop at 2 mm (Pa) | Change |
| --- | ---: | ---: | ---: |
| Sharp | 2.079 | 2.199 | +5.8% |
| Z | 3.974 | 4.152 | +4.5% |
| Tapered | 1.972 | 1.951 | −1.1% |

The Z has a smaller port and different flow path, so these runs cannot isolate the effect of the elbow. Mesh sensitivity is comparable to the difference between the CTI-8 variants. Prioritize a finer grid around slots and bushings, a longer or transient solution for the Z and a measured pressure-loss curve before selecting a design.

## Start here

1. Open **Compare**. Select pressure drop, lowest cell pressure, peak speed or pressure drift. Each populated cell opens the corresponding solved field. A dash means that run is absent.
2. In **3D flow**, select a Project, tablet count, mesh and bypass flow. Only stored cases are available. Changing the Project or tablet count can select the nearest available condition. Verify the displayed flow and mesh before comparing.
3. Toggle **Split view** for a common color range and linked camera. Drag to rotate, scroll to zoom and shift-drag to pan. Hover for cell pressure, speed, added chlorine in the chlorine view and XYZ in millimeters. Center plane displays the nearest Y layer to the middle of the grid. Cutaway displays the rear half and center section. The gray blocks mark the tablet section when looking into the cut. The white paths integrate the stored velocity direction with nearest-cell sampling. Motion is normalized for visibility. It cannot measure residence time. The global pressure minimum marker may project from outside the visible section.
4. Open **Run checks** for mesh volume, flow balance, pressure drift, residuals, exact job and CAD. Use **Copy view link** to share the case and field or the scenario inputs.
5. In **Dosing over time**, vary main flow, bypass fraction, tablet loading, available chlorine, release law, demand and contact time. Move the time slider or hover over a chart. Export the selected scenario as a minute-by-minute CSV. Use the custom profile for 24 total flows in L/min beginning at midnight. Solar curves are illustrative and repeat daily.

## Project files

| Project | Design | CAD |
| --- | --- | --- |
| CTI-8 · Sharp | Square tee bushing shoulders | [sharp.zip](cad/sharp.zip) |
| Evidence Action · Z | Upper tee inlet and lower elbow outlet | [z.zip](cad/z.zip) |
| CTI-8 · Tapered | Experimental transitions into the tee | [tapered.zip](cad/tapered.zip) |
| CTI-8 · No plate | Low stack on the tee floor | [lower.zip](cad/lower.zip) |
| Martin 2020 · Cange | Same-side laboratory analogue | [martin.zip](cad/martin.zip) |

The sharp and Z ZIPs also include 5- and 10-tablet water domains. The Martin ZIP contains one tablet only. The other ZIPs contain a reference STEP model, water-domain STEP and ASCII STL files for 1, 2 and 3 tablets, and CAD checks. The STEP files use millimeters and the STL coordinates are meters. These are design reconstructions. Confirm the assembly, slot clearances, tablet dimensions and wetted area against the actual hardware. The simulated water volume is fully flooded. The domain ends at the two connection ports and excludes the rest of the distribution network.

## Run another case

**On GitHub**, choose [Run doser CFD](https://github.com/jlowe-git/Mangrove-Tablet-Doser-CFD/actions/workflows/solve.yml) → Run workflow → main. Enter a Project ID (`sharp`, `z`, `tapered`, `lower`, `martin` or `all`), flows such as `[0.5,1,1.66]`, counts such as `[3]` and pitch in mm. Editing [batch.json](batch.json) on main also triggers a run. Use a single combination to test a new design first.

The matrix limits the screening workflow to 0.05–8.52 L/min, 1, 2, 3, 5 or 10 tablets as available, 1.5–3 mm cells and at most 30 jobs per request. These are workflow limits, not device specifications. Check Reynolds number for each new geometry. Revisit the physics and near-wall resolution before widening the range.

The save job merges successful hydraulic results into the **fields** branch. Failed jobs keep their diagnostic artifacts and do not replace saved results. The Transport chlorine workflow then computes the saturation responses. A manual dispatch of that workflow fills missing fields. Refresh Pages once both archive jobs complete. Raw GitHub caching can delay new results. The public viewer reads the fields branch, with a bundled results snapshot as fallback. The job ID and source commit identify the solver configuration. Repeating an identical Project, count, flow and pitch replaces that entry in the current index. Older versions remain in Git history. Use a new Project ID to preserve direct side-by-side access to an earlier geometry. The full native case including `water.foam` is also available under Actions artifacts for seven days. Download and extract it, then open `water.foam` in ParaView. The viewer itself requires no manual ParaView steps. A failed installation times out after five minutes so it can be retried on a fresh runner.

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

1. Export a closed, triangulated, water-only ASCII STL for each supported tablet count. Subtract the physical tablet and all other solids. Use meters, Z up, the feed at the global minimum X plane and the exit at the maximum X plane. Each port must be the only water cross-section at that extreme. For two ports on the minimum X plane set sameSide true and splitZ to an elevation between the low outlet and high inlet. Use a centered Y section. Other orientations or multiple branches require adapting the patch construction in [mesh.py](tools/mesh.py).
2. Create `cad/new_id.zip` with root entries `water-1.stl`, `water-2.stl`, `water-3.stl`, companion STEP files and `checks.json`. Follow an existing archive. For each count provide `tablets`, `stl_L` and `patch_mm2` containing `feed`, `exitPort` and `tablet`. Verify water volume, unpaired edges, port areas and exposed tablet area independently.
3. Copy an entry in [projects.json](projects.json). Use a unique lowercase ID beginning with a letter, with digits and underscores allowed. Set the display name, note, design type, exposed areas (mm²) and volumes (L) in count order. Set tablet bottom, height and diameter in meters. The overlay assumes an axial disk stack centered at X=Y=0. Different tablet shapes require corresponding source masking and overlay code.
4. Commit the ZIP and catalog on main. Request one run and inspect the mesh and diagnostics before sweeping. The comparison table and controls populate from the index automatically.

## What the numbers mean

- **Flow.** Steady incompressible water, kinematic viscosity 10⁻⁶ m²/s, density 998.2 kg/m³ for pressure conversion. Prescribed volumetric inlet, fixed zero outlet kinematic pressure, no slip on all solids. SIMPLE uses bounded first-order upwind convection. The saved fields are the last iteration. Inspect the solver log before inferring convergence. Inlet Reynolds number below 2,300 uses laminar flow. The new higher-Re runs use k–ω SST RANS with 5% inlet turbulence, 0.07 bore diameters as a length scale and wall functions. This switch is an engineering assumption. Transition, near-wall transport and high-Re recirculation need finer meshes and validation.
- **Pressure.** The viewer uses ρp relative to the imposed outlet pressure. Absolute pressure requires the actual system boundary pressure. A minimum is an interior cell value and can be above the imposed outlet boundary value.
- **Mesh.** A Cartesian finite-volume grid samples the water STL at cell centers. The script keeps the largest face-connected region, requires both ports, checks inlet area, runs checkMesh and rejects a volume discrepancy of 5% or more or a flux mismatch of 1% or more. Local corner losses, partially blocked openings, recirculation, and small clearances can remain mesh-sensitive despite good global checks. Verify with finer wall-conforming grids and a suitable time-dependent model where needed.
- **Run checks.** Review convergence appears if any last initial residual exceeds 10⁻⁴ or if inlet pressure changes by more than 1% over the final write interval. This is a screening flag. Inspect the history and actual flow pattern even when no warning appears.
- **Release.** A fixed bypass fraction converts system flow into branch flow. Reference release is in mg/min of available chlorine as Cl₂ equivalent at 1 L/min and 217.96 cm². It scales with exposed area. The constant, flow-power, shrinking-area power and saturating shrinking-area alternatives are hypotheses. Shrinking area uses remaining inventory fraction raised to 2/3. Available chlorine fraction sets capacity. Change the rate coefficient for formulation-specific behavior. No coefficients were fitted to these devices. Geometry affects this model through water volume and exposed surface only.
- **Delivery.** The initial pool contains zero added chlorine. Each minute a well-mixed volume receives the limited source and drains at bypass flow. The exact constant-source exponential update conserves mass across stock, pool and discharge. Idle release can accumulate until the user-set concentration cap. Delivered mass per minute divided by total L/min gives added mg/L. The volume-weighted mean uses integrated discharge and volume. Minima and maxima use flowing minutes. Residual subtracts lumped demand, floors at zero and applies first-order decay over the selected contact time. It is indexed by departure time. Tank mixing, pipe travel-time variations, pH and chlorine speciation are omitted.
- **Calibration.** Measure system and bypass flows, inlet and outlet pressure, tablet mass loss and free chlorine upstream, at the bypass return and after mixing. Include startup after stagnation. Fit release by formulation and tablet count. Test on independent flow profiles and measure demand and decay separately.

## Response archives

The raw water file after gzip decompression stores N little-endian uint16 IJK triples, N float32 pressures in Pa and N float32 velocity triples. X edges in the connected case override the nominal pitch. Use [read_field.py](tools/read_field.py) for physical coordinates. For a bundled chamber case, `python tools/read_field.py results/sharp-3-1-2.4 --rate 75 --sol 1 --csv chamber.csv` exports the saturation-limited concentration. Each row in saturation.gz is a block of N uint16 values encoding log(1 + 1000 C), scaled to 65535 at 9,000 mg/L. The older chlorine.bin.gz is a historical unit source and is not used for the TCCA displays. Integrated cases retain full pressure, velocity and flux archives. Rerun the transport code for new concentrations. The time-series tab integrates a separate stirred chamber with finite inventory. Flow laws include an unsaturated fraction. Fixed inputs remain limited by the pool cap and stock. The cap uses the lower of the optional user cap and the selected solubility times available chlorine.

## Background

The navigation, comparison matrix and linked views take inspiration from [Kamron Soltani’s Venturi viewer](https://kamronsoltani.github.io/Venturi-Redesign/cfd/). [Ashley Caroline Martin’s Clemson thesis](https://open.clemson.edu/all_theses/3426/) provides experimental context. These Projects use different geometries and require their own calibration.
