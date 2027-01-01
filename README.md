# Register Bench

[Open the tools](https://fuyazhou.github.io/one-person-company-lab/) · [Two-map sample report](sample/index.html) · [Offline example kit](sample/register-bench-kit.zip)

## Modbus Device Library

[Open the workbench](device-library/index.html) or [download the offline library](device-library/DeviceLibrary.zip). Select an [Eastron SDM630-Modbus](device-library/index.html?meter=eastron-sdm630) or [ABB B23](device-library/index.html?meter=abb-b23). Check a synthetic RTU exchange, run fault cases or test an anonymized CSV. Each profile covers three read-only measurements at unit 1. Public register maps and simulated responses cannot establish physical compatibility.

**Edit sample in Studio** opens the selected model’s built-in point map. User frames and CSV files stay in the original tab. Use the profile guide for wiring limits and invalid readings. [Request a profile review](https://fuyazhou.github.io/one-person-company-lab/review/#desk-profile) for a sourced map and worked examples for another model.

If a saved reading differs from what you expected, [discuss feasibility](https://fuyazhou.github.io/one-person-company-lab/review/#desk-custom) without sending logs. To repeat normal and faulty reads on a local simulator, [request an offline replay project](https://fuyazhou.github.io/one-person-company-lab/review/?service=device).

The [RTU and gateway TCP checker](device-library/index.html?view=block) accepts unit IDs 1 through 247 and checks one selected reading within a block. CSV batch checks require single-point RTU pairs at unit 1. Select the required coverage before printing an acceptance report.

See the printable [Eastron guide](meters/eastron-sdm630/index.html) and [ABB guide](meters/abb-b23/index.html).

## Register Studio and offline regression

Reopen map-only project JSON in Studio, [audit direct Ignition paths](registers/tags/index.html) or [compare client evidence](runner/evidence/index.html) with a two-exchange simulator report. Unsupported configurations require manual review.

[Register Bench](runner/index.html) includes an offline [batch runner](runner/index.html#batch), [map comparison replay](runner/index.html#maps) and [local TCP simulator](runner/index.html#simulator). All three require Python 3.10 or later.

1. [Check a register map](registers/index.html) in the editable grid, inspect raw words and export zero-based offsets.
2. [Compare revisions](registers/compare/index.html) to find changes by name and reused addresses. [See a three-signal handover](sample/index.html) and download its CSV or PDF. Confirm conventions, units, mapping and initial values before exporting read vectors. Unresolved rows need manual review.
3. [Run the Python cross-check](runner/index.html) and import its result into the original comparison. Check both the engineering target and the complete signal layout. A stale client can reproduce a predicted value while reading the wrong point.
4. [Inspect a recorded setpoint test](registers/replay/index.html). These exercises use synthetic data. They cannot certify a controller or confirm what your HMI displayed.

## Other tools

- [Production tests](yield/index.html#compare) reconciles two exports from the same batch and route by serial, step and attempt. Add an optional expected serial list to find units missing from both exports. Check held records before interpreting yields.
- [Passive circuit designer](circuits/index.html) computes corner extrema under ideal assumptions and exports a SPICE deck for local verification. [Teach a loaded RC lab](circuits/lesson.html).
- [Genesis](town/pair.html) compares two rule-based fictional economies with paired seeds. Results depend on the programmed assumptions. [Try the 15-minute classroom exercise](town/pair.html?lesson=ownership).

## Independent review

[Prepare a brief](review/index.html) for a scoped pilot. Listed USD prices are indicative. Agree scope, fee, acceptance checks and delivery in writing. Preview a private inquiry in your own email app or copy the text. No message is sent automatically and no order or payment is taken online. Never post project data, contact information or files to a public issue.

Serve this directory with a static web server. The tools use local browser processing and require no account. English opens by default. Language preferences and saved towns may persist locally. GitHub Pages may log requests. Keep private data out of URLs.
