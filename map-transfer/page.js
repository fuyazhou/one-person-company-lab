"use strict";

const $ = selector => document.querySelector(selector);
const sample = [
  `Register Name,Address,Function Code,Type,Byte Order,Scale,Offset,Unit ID
"Air, inlet",30001,04,INT16,AB,.1,0,7
Power,40003,03,FLOAT32,AB CD,1,0,7
Flow,30005,04,UINT16,AB,.01,2,7
Hours,40007,03,UINT32,CD AB,1,0,7`,
  `Name,Address,Input,Type,Order,Scale,Offset,Slave ID
"Air, inlet",0,yes,I16,AB,.10,,7
Power,2,no,F32,CDAB,1,0,7
Flow,5,no,U16,AB,.1,0,7
Pressure,8,yes,U16,AB,1,0,7`
];
let report;
function invalidate() {
  report = null;
  $("#rows").replaceChildren();
  $("#save").disabled = true;
  $("#status").textContent = "Compare both maps to refresh the report.";
}
function editor(title) {
  const root = $("#editor").content.firstElementChild.cloneNode(true);
  $(".pair").append(root);
  const get = selector => root.querySelector(selector);
  get("h2").textContent = title;
  const text = get("textarea"), file = get('[type=file]'), error = get(".error");
  text.setAttribute("aria-label", title + " CSV");
  const controls = {};
  let table, revision = 0, sampleBasis = false;
  for (const [key, [label]] of Object.entries(fields)) {
    const wrapper = document.createElement("label");
    wrapper.textContent = label;
    controls[key] = document.createElement("select");
    controls[key].className = key;
    wrapper.append(controls[key]);
    get(".fields").append(wrapper);
  }
  function update() {
    revision++;
    invalidate();
    $("#mode").textContent = "Working maps";
    error.textContent = "";
    let next;
    try {
      if (text.value) next = parseCSV(text.value);
    } catch (e) { error.textContent = e.message; }
    const headers = next?.headers || [];
    if (!table || JSON.stringify(table.headers) !== JSON.stringify(headers)) {
      get(".basis").value = "";
      get(".base").value = "0";
      for (const [key, aliases] of Object.entries(fields)) {
        const select = controls[key];
        select.replaceChildren(new Option("Unmapped", ""));
        if (["scale","offset"].includes(key)) select.add(new Option(key === "scale" ? "Default 1" : "Default 0","default"));
        const matches = [];
        headers.forEach((header,i) => {
          select.add(new Option(header, String(i)));
          if (aliases.some(a => a.toLowerCase() === header.toLowerCase())) matches.push(i);
        });
        if (matches.length === 1) select.value = String(matches[0]);
        if (matches.length > 1) select.options[0].text = "Choose column";
      }
    }
    table = next;
  }
  text.oninput = event => {
    // Identical headers do not establish a shared addressing convention.
    if (sampleBasis || event.data === text.value || ["insertFromPaste","insertFromDrop"].includes(event.inputType)) {
      get(".basis").value = "";
      get(".base").value = "0";
    }
    sampleBasis = false;
    update();
  };
  root.oninput = event => {
    if (event.target !== text && event.target !== file) {
      $("#mode").textContent = "Working maps";
      invalidate();
      error.textContent = "";
    }
  };
  get(".open").onclick = () => file.click();
  file.onchange = async () => {
    const source = file.files[0];
    if (!source) return;
    file.value = "";
    reset("");
    const current = revision;
    try {
      requireValue(source.size <= 1000000, "Use up to 1 MB per map.");
      const csv = new TextDecoder("utf-8",{fatal:true}).decode(await source.arrayBuffer());
      if (current === revision) reset(csv);
    } catch (e) {
      if (current === revision) error.textContent = e.message;
    }
  };
  function reset(csv,basis="") {
    table = null;
    text.value = csv;
    update();
    sampleBasis = Boolean(basis);
    get(".basis").value = basis;
    get("details").open = false;
  }
  function read() {
    if (!table) {
      update();
      if (!error.textContent) error.textContent = "Supply a CSV map.";
      return;
    }
    try {
      const basis = get(".basis").value, base = get(".base").value.trim();
      requireValue(table.rows.length, "Add at least one point.");
      requireValue(basis, "Choose an address basis.");
      requireValue(/^[+-]?\d+$/.test(base) && Math.abs(Number(base)) <= 65535, "Use a signed integer base from −65535 to 65535.");
      const index = {}, columns = {}, used = new Set();
      for (const [key,select] of Object.entries(controls)) {
        const value = select.value;
        index[key] = value === "" || value === "default" ? -1 : Number(value);
        if (index[key] >= 0) {
          requireValue(!used.has(value), "Map each column only once.");
          used.add(value);
          columns[key] = table.headers[index[key]];
        } else {
          requireValue(select.options[0].text !== "Choose column" || value, "Choose a column for " + fields[key][0]);
          columns[key] = value === "default" ? "(default)" : null;
        }
      }
      requireValue(columns.name, "Map the point name column.");
      error.textContent = "";
      return {rows:table.rows, index, columns, basis, base:Number(base),
        ignored:table.headers.filter((_,i)=>!used.has(String(i)))};
    } catch (e) {
      error.textContent = e.message;
      get("details").open = true;
    }
  }
  return {reset,read};
}
const before = editor("Before transfer"), after = editor("After transfer");
function run() {
  invalidate();
  const a = before.read(), b = after.read();
  if (!a || !b) {
    $("#status").textContent = "Check the highlighted map errors.";
    return;
  }
  const results = compare(a,b);
  const counts = {};
  for (const result of results) {
    counts[result.status] = (counts[result.status] || 0) + 1;
    const article = document.createElement("article");
    const badge = document.createElement("b");
    badge.textContent = result.status;
    if (result.status === "Aligned") badge.className = "same";
    const name = document.createElement("strong");
    name.textContent = result.name || "(unnamed)";
    const notes = document.createElement("p");
    notes.textContent = result.notes.join("\n");
    article.append(badge,name,notes);
    $("#rows").append(article);
  }
  const excluded = optional.filter(k=>!a.columns[k] && !b.columns[k]).map(k=>fields[k][0]);
  const scope = excluded.length ? " · Excluded " + excluded.join(", ") : "";
  const ignored = a.ignored.length + b.ignored.length;
  $("#status").textContent = Object.entries(counts).map(([k,v])=>v+" "+k.toLowerCase()).join(" · ") +
    scope + (ignored ? " · Unmapped columns " + ignored : "");
  const settings = ({columns,basis,base,ignored}) => ({columns,basis,base,ignored});
  report = {review:$("#mode").textContent, scope:"Mapped fields only. Addresses are zero-based. No device test.",
    before:settings(a), after:settings(b), excluded, counts, results};
  $("#save").disabled = false;
}
$("#save").onclick = () => {
  if (!report) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
  link.download = "map-transfer.json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
$("#run").onclick = () => {
  run();
  if (report) $("#results").scrollIntoView({block:"nearest"});
};
$("#clear").onclick = () => { before.reset(""); after.reset(""); };
$("#sample").onclick = () => {
  before.reset(sample[0],"ref");
  after.reset(sample[1],"zero");
  $("#mode").textContent = "Synthetic example";
  run();
};
$("#sample").click();
