# One-Person Company Lab

[Open the lab](https://fuyazhou.github.io/one-person-company-lab/) · [Sample report](sample/index.html) · [Offline example kit](sample/register-bench-kit.zip)

## Register Bench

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
