# Register Bench

[Product directory](https://fuyazhou.github.io/one-person-company-lab/products/) · [Open the tools](https://fuyazhou.github.io/one-person-company-lab/) · [Two-map sample report](https://fuyazhou.github.io/one-person-company-lab/sample/) · [Offline example kit](https://fuyazhou.github.io/one-person-company-lab/sample/register-bench-kit.zip)

## Reproduce two checks

- [SunSpec model 122](https://fuyazhou.github.io/one-person-company-lab/sample/model-122/) · Download the paired CSV and choose **Open paired CSV** in the linked Modbus Proof tool. Correcting `WAval` from var to W gives **PASS**. Choose **Swap runs** to see **FAIL** even though both readings are 1234.5.
- [Inventory ID matching](https://fuyazhou.github.io/one-person-company-lab/station-review/id-match/) · Paste the two spreadsheets’ ID columns into the checker as text, without headers. Compare the counts with the result workbook. Expect 5,250 IDs in both files, 250 only in A and 350 only in B.

The Modbus reply and inventory records are synthetic. These checks cannot verify hardware behavior or establish which inventory values are correct.

## Modbus Device Library

[Open the workbench](https://fuyazhou.github.io/one-person-company-lab/device-library/) or [download the offline library](https://fuyazhou.github.io/one-person-company-lab/device-library/DeviceLibrary.zip). Select an [Eastron SDM630-Modbus](https://fuyazhou.github.io/one-person-company-lab/device-library/?meter=eastron-sdm630) or [ABB B23](https://fuyazhou.github.io/one-person-company-lab/device-library/?meter=abb-b23). Check a synthetic RTU exchange, run fault cases or test an anonymized CSV. Each profile covers three read-only measurements at unit 1. Public register maps and simulated responses cannot establish physical compatibility.

**Edit sample in Studio** opens the selected model’s built-in point map. User frames and CSV files stay in the original tab. Use the profile guide for wiring limits and invalid readings. [Request a profile review](https://fuyazhou.github.io/one-person-company-lab/review/#desk-profile) for a sourced map and worked examples for another model.

If a saved reading differs from what you expected, [discuss feasibility](https://fuyazhou.github.io/one-person-company-lab/review/#desk-custom) without sending logs. To repeat normal and faulty reads on a local simulator, [request an offline replay project](https://fuyazhou.github.io/one-person-company-lab/review/?service=device).

The [RTU and gateway TCP checker](https://fuyazhou.github.io/one-person-company-lab/device-library/?view=block) accepts unit IDs 1 through 247 and checks one selected reading within a block. CSV batch checks require single-point RTU pairs at unit 1. Select the required coverage before printing an acceptance report.

See the printable [Eastron guide](https://fuyazhou.github.io/one-person-company-lab/meters/eastron-sdm630/) and [ABB guide](https://fuyazhou.github.io/one-person-company-lab/meters/abb-b23/).

## Register Studio and offline regression

Reopen map-only project JSON in Studio, [audit direct Ignition paths](https://fuyazhou.github.io/one-person-company-lab/registers/tags/) or [compare client evidence](https://fuyazhou.github.io/one-person-company-lab/runner/evidence/) with a two-exchange simulator report. Unsupported configurations require manual review.

[Register Bench](https://fuyazhou.github.io/one-person-company-lab/runner/) includes an offline [batch runner](https://fuyazhou.github.io/one-person-company-lab/runner/#batch), [map comparison replay](https://fuyazhou.github.io/one-person-company-lab/runner/#maps) and [local TCP simulator](https://fuyazhou.github.io/one-person-company-lab/runner/#simulator). All three require Python 3.10 or later.

1. [Check a register map](https://fuyazhou.github.io/one-person-company-lab/registers/) in the editable grid, inspect raw words and export zero-based offsets.
2. [Compare revisions](https://fuyazhou.github.io/one-person-company-lab/registers/compare/) to find changes by name and reused addresses. [See a three-signal handover](https://fuyazhou.github.io/one-person-company-lab/sample/) and download its CSV or PDF. Confirm conventions, units, mapping and initial values before exporting read vectors. Unresolved rows need manual review.
3. [Run the Python cross-check](https://fuyazhou.github.io/one-person-company-lab/runner/) and import its result into the original comparison. Check both the engineering target and the complete signal layout. A stale client can reproduce a predicted value while reading the wrong point.
4. [Inspect a recorded setpoint test](https://fuyazhou.github.io/one-person-company-lab/registers/replay/). These exercises use synthetic data. They cannot certify a controller or confirm what your HMI displayed.

## Other tools

- [Production tests](https://fuyazhou.github.io/one-person-company-lab/yield/#compare) reconciles two exports from the same batch and route by serial, step and attempt. Add an optional expected serial list to find units missing from both exports. Check held records before interpreting yields.
- [Passive circuit designer](https://fuyazhou.github.io/one-person-company-lab/circuits/) computes corner extrema under ideal assumptions and exports a SPICE deck for local verification. [Teach a loaded RC lab](https://fuyazhou.github.io/one-person-company-lab/circuits/lesson.html).
- [Genesis](https://fuyazhou.github.io/one-person-company-lab/town/pair.html) compares two rule-based fictional economies with paired seeds. Results depend on the programmed assumptions. [Try the 15-minute classroom exercise](https://fuyazhou.github.io/one-person-company-lab/town/pair.html?lesson=ownership).

## Independent review

[Prepare a brief](https://fuyazhou.github.io/one-person-company-lab/review/) for a scoped pilot. Agree on scope, fees, acceptance checks and delivery in writing. Preview a private inquiry in your own email app or copy the text. No message is sent automatically and no order or payment is taken online. Never post project data, contact information or files to a public issue.

To run locally, serve this directory with a static web server such as `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/`. The tools use local browser processing and require no account. English opens by default. Language preferences and saved towns may persist locally. GitHub Pages may log requests. Keep private data out of URLs.
