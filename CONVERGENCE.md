# 15 m hydraulic convergence study

The workflow in [convergence.yml](.github/workflows/convergence.yml) runs the 32 original connected cases and 12 matched sensitivity cases in [convergence.json](convergence.json). It does not deploy to Pages. CAD, flows, valve placement and the 25 °C TCCA model are unchanged.

## Stopping rules

All pressure solves use PCG with the same GAMG preconditioner. Each run writes a checkpoint every 40 SIMPLE iterations and restarts from the latest fields. Earliest acceptance is iteration 240. The ceiling is 1,200. The last three samples span 80 iterations. At all three, require the following.

- The maximum initial residual of p, Ux, Uy, Uz, k and omega over the ten steps ending at that checkpoint is below 0.0001.
- Both inlet and outlet flow agree with the imposed flow within 1%, and the inlet–outlet imbalance is under 1% of the inlet.
- Inlet–outlet imbalance and the difference between the two bypass cuts are each under 1% of the smaller absolute bypass flow.
- The pressure drop and both bypass flows are positive. For each quantity, the range over all three checkpoints is below 1% of the latest value.

The two bypass measurements sum raw internal face fluxes at x = −0.31 and +0.31 m above the main. Pressure is the average feed pressure relative to the zero-pressure outlet. The solver history is in convergence.csv in each case directory. Error columns are fractions. The aggregated screening.csv reports percentages. The transport correction must change the bypass discharge by less than 1% for a case to remain marked converged. Cases reaching the ceiling without convergence are marked for review. Archive and transport checks can still reject invalid fields.

## Mesh and outputs

- Base, 32 cases. Nominal 3.2 mm upstream, maximum 65 mm axial cells downstream.
- Fine, eight three-tablet cases. Nominal 2.6 mm resolves the chamber, valves, tees and main more finely. The downstream axial limit is unchanged. Both devices and pump flows use 50% inlet closure and either 0% or 50% outlet closure. Check the actual open areas in the output because snapping to a Cartesian grid changes them.
- Tail, four three-tablet cases. Hold the 3.2 mm grid near the doser and cap axial cell length downstream at 32.5 mm for 50% / 0% closure. All outlets remain 15 m from the return tee.

The final job writes screening.csv, profiles.csv, mesh.csv and summary.md to the data branch for this run. The raw water fields are separate short-term artifacts. Profiles use the default area and flow power law, with 60 sections per case. Mesh changes are relative to the matched base case. Interpret a pair only when both runs converge. These checks measure numerical stability, not field performance.
