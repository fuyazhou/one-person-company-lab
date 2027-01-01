"use strict";

const fields = {
  name: ["Point name", "Register Name", "Name", "Point"],
  address: ["Address", "Register Address"],
  fc: ["Function code", "FC", "Function"],
  input: ["Input flag", "Read-only Input Register", "Input"],
  type: ["Type", "Data Type"],
  order: ["Byte order", "Order"],
  scale: ["Scale", "Multiplier"],
  offset: ["Offset"],
  id: ["Unit ID", "Slave ID", "Default Unit Number"],
  unit: ["Recorded unit", "Engineering Unit"],
  kind: ["Kind"]
};
const optional = ["id", "unit", "kind"];

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function parseCSV(text) {
  requireValue(text.length <= 1000000, "Use up to 1 MB per map.");
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  const rows = [];
  let row = [], value = "", quoted = false, closed = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (source[i+1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === "," || c === "\n") {
      requireValue(row.length < 100, "Use up to 100 columns.");
      if (row.length || value.trim() || closed || c === ",") row.push(value.trim());
      value = "";
      closed = false;
      if (c === "\n" && row.length) {
        rows.push(row);
        requireValue(rows.length <= 2001, "Use up to 2,000 points.");
        row = [];
      }
    } else if (c === '"' && !value && !closed) quoted = true;
    else {
      requireValue(!closed && c !== '"', "Check CSV quotes in record " + (rows.length + 1));
      value += c;
    }
  }
  requireValue(!quoted, "Unclosed CSV quote.");
  const headers = rows.shift();
  requireValue(headers && headers.every(Boolean), "Supply a header for every column.");
  requireValue(new Set(headers.map(h => h.toLowerCase())).size === headers.length, "Duplicate headers. Give each column a unique name.");
  rows.forEach((r,i) => requireValue(r.length === headers.length, "Wrong column count in record " + (i+2)));
  return {headers, rows};
}

// Compare decimal coefficients without losing precision to binary rounding.
function decimal(value) {
  const parts = /^([+-]?)(\d*\.?\d+|\d+\.)(?:e([+-]?\d+))?$/i.exec(value);
  if (!parts || !Number.isFinite(Number(value))) return null;
  const digits = parts[2].replace(".", "").replace(/^0+/, "");
  if (!digits) return "0";
  if (!Number(value)) return null;
  const sig = digits.replace(/0+$/, "");
  const power = Number(parts[3] || 0) - (parts[2].split(".")[1] || "").length + digits.length - sig.length;
  return (parts[1] === "-" ? "-" : "") + sig + "e" + power;
}

function point(raw, config, active, record) {
  const issues = [];
  const data = {};
  const fc = /^(?:fc\s*)?0?[34]$/i.test(raw.fc) ? Number(raw.fc.slice(-1)) : null;
  const flag = /^(yes|true|1)$/i.test(raw.input) ? 4 : /^(no|false|0)$/i.test(raw.input) ? 3 : null;
  if ((!fc && !flag) || (config.columns.fc && !fc) || (config.columns.input && !flag) ||
      (fc && flag && fc !== flag)) issues.push("Check function code and input flag");
  data.fc = fc || flag;

  let address = /^(\d+|0x[\da-f]+)$/i.test(raw.address) ? Number(raw.address) : NaN;
  if (config.basis === "ref") {
    const prefix = data.fc === 4 ? 30001 : 40001;
    if (address < prefix || address > prefix + 9998) issues.push("Reference conflicts with function or range");
    address -= prefix;
  } else if (config.basis === "one") {
    if (address < 1) issues.push("One-based addresses start at 1");
    address--;
  }
  data.address = address + config.base;
  const type = /^(uint|int|float|u|i|f)\s*(16|32|64)$/i.exec(raw.type);
  const bits = type ? Number(type[2]) : 0;
  if (!type || (bits === 16 && /^f/i.test(raw.type))) issues.push("Check numeric type");
  else data.type = ({u:"UINT",i:"INT",f:"FLOAT"})[type[1][0].toLowerCase()] + bits;
  if (!Number.isInteger(data.address) || data.address < 0 || data.address + bits/16 > 65536)
    issues.push("Check address and register span");
  data.order = raw.order.toUpperCase().replace(/\s/g, "");
  if (!data.order || [...data.order].sort().join("") !== "ABCDEFGH".slice(0,bits/8)) issues.push("Check byte order");
  for (const key of ["scale","offset"]) {
    data[key] = raw[key] || (key === "scale" ? "1" : "0");
    if (!config.columns[key] || decimal(data[key]) === null) issues.push("Check " + key);
  }
  for (const key of active) {
    data[key] = raw[key];
    if (key === "id" && /^\d+$/.test(raw.id) && Number(raw.id) <= 255) data.id = Number(raw.id);
    else if (!raw[key] || key === "id") issues.push("Check " + fields[key][0]);
  }
  return {record, raw, data, issues};
}

function compare(before, after) {
  const active = optional.filter(k => before.columns[k] || after.columns[k]);
  const groups = new Map();
  for (const [side, config] of Object.entries({before, after})) {
    config.rows.forEach((row,i) => {
      const raw = {};
      for (const [key,index] of Object.entries(config.index)) raw[key] = row[index] ?? "";
      const name = raw.name;
      const key = name || Symbol();
      if (!groups.has(key)) groups.set(key,{name, before:[], after:[]});
      groups.get(key)[side].push(point(raw, config, active, i+2));
    });
  }
  const results = [...groups.values()];
  for (const item of results) {
    const {name,before:a,after:b} = item;
    const notes = [];
    if (!name) notes.push("Missing point name");
    for (const [side,rows] of [["Before",a],["After",b]]) {
      if (rows.length > 1) notes.push(side + " duplicate · records " + rows.map(r=>r.record).join(", "));
      for (const r of rows) if (r.issues.length) notes.push(side + " #" + r.record + " · " + r.issues.join(", "));
    }
    if (!name || a.length > 1 || b.length > 1) item.status = "Ambiguous";
    else if (!b.length) item.status = "Missing";
    else if (!a.length) item.status = "Added";
    else if (notes.length) item.status = "Unverified";
    else {
      const left = a[0].data, right = b[0].data;
      for (const key of Object.keys(left)) {
        const normalize = ["scale","offset"].includes(key) ? decimal : String;
        if (normalize(left[key]) !== normalize(right[key]))
          notes.push((key === "address" ? "Zero-based address" : fields[key][0]) + " " + left[key] + " → " + right[key]);
      }
      item.status = notes.length ? "Changed" : "Aligned";
    }
    if (!notes.length) {
      const row = (a[0] || b[0]).data;
      notes.push("FC0" + row.fc + " · address " + row.address + " (zero-based) · " + row.type + " " + row.order);
    }
    item.notes = notes;
  }
  return results.sort((a,b) => Number(a.status === "Aligned") - Number(b.status === "Aligned"));
}
