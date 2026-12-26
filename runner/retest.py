"""Offline cross-check for Register Bench vector plans. Standard library, Python 3.10+.

This runs an in-memory read model, never a PLC or physical serial port. No files
are sent. Keep output private. Review it against the exact original map pair.
"""
import argparse
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import struct

FORMATS = {"int16": "h", "uint16": "H", "int32": "i", "uint32": "I", "float32": "f", "bool": "B"}
READ = {"coil": 1, "discrete": 2, "holding": 3, "input": 4}
MAX_BYTES = 12 * 1024 * 1024

def require(test, message):
    if not test:
        raise ValueError(message)

def number(x):
    require(type(x) in (int, float) and math.isfinite(x), "Expected a finite number")
    return x

def layout(tag):
    kind, order = tag["type"], tag["order"]
    bit = kind == "bool"
    require((READ[tag["area"]] < 3) == bit, "Area and type disagree")
    fmt = ">" + FORMATS[kind]
    size = struct.calcsize(fmt)
    orders = {1: ("AB",), 2: ("AB", "BA"), 4: ("ABCD", "BADC", "CDAB", "DCBA")}
    require(order in orders[size] and tag["width"] == (size + 1)//2, "Invalid layout")
    scale = number(tag["scale"])
    require(1e-12 <= scale <= 1e12 and (not bit or scale == 1), "Invalid scale")
    return fmt, [ord(x)-65 for x in order[:size]], scale

def encode(tag):
    fmt, order, scale = layout(tag)
    x = number(tag["initial"]) / scale
    if tag["type"] == "float32" and x == 0 and str(tag["source"]["raw"]["initial"]).strip().startswith("-"):
        x = -0.0
    if tag["type"] != "float32":
        require(abs(round(x)-x) <= 2*math.ulp(x), "Fractional integer")
        x = round(x)
    if tag["type"] == "bool":
        require(x in (0, 1), "Invalid bit")
    raw = struct.pack(fmt, x)
    require(x == 0 or struct.unpack(fmt, raw)[0] != 0, "Value underflow")
    data = bytes(raw[i] for i in order)
    return [data[i:i+2] for i in range(0, len(data), 2)]

def image(points, side):
    cells = {}
    for row in points:
        tag = row[side]
        if tag is None or tag.get("hex") is None:
            continue
        require(not tag["source"]["missing"] and "initial" not in tag["source"]["inferred"],
                "Map contains unresolved inputs")
        start = tag["address"]
        require(type(start) is int and 0 <= start < 65536, "Invalid map address")
        for i, word in enumerate(encode(tag)):
            key = tag["unitId"], tag["area"], start+i
            require(key not in cells and start+i < 65536, "Overlapping or out-of-range address")
            cells[key] = word
    return cells

def replay(plan):
    require(plan["schema"] == "modbus-retest/v1", "Use a new vector export")
    require(0 < len(plan["points"]) <= 1024 and 0 < len(plan["vectors"]) <= 4096,
            "No runnable vectors or plan too large")
    maps = {side: image(plan["points"], side) for side in ("before","after")}
    seen = set()
    for v in plan["vectors"]:
        require(v["observed"] is None and v["id"] not in seen, "Use an unfilled plan with unique IDs")
        seen.add(v["id"])
        fmt, order, scale = layout(v)
        require(v["fc"] == READ[v["area"]], "Only matching read functions are supported")
        start = v["offset"]
        require(type(start) is int and 0 <= start < 65536, "Invalid read address")
        bank = maps[v["map"]]
        chunks = [bank[v["unitId"], v["area"], start+i] for i in range(v["width"])]
        wire = b"".join(chunks)
        raw = bytes(wire[order.index(i)] for i in range(len(order)))
        value = number(struct.unpack(fmt, raw)[0] * scale)
        v["observed"] = {"client": "Register Bench Python / in-memory simulation v1",
                         "at": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
                         "words": [word.hex().upper() for word in chunks], "value": value}
    return plan

def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "Duplicate key in input")
    return result

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        with args.plan.open("rb") as src:
            data = src.read(MAX_BYTES+1)
        require(len(data)<=MAX_BYTES, "File exceeds 12 MiB")
        result = replay(json.loads(data.decode("utf-8-sig"), object_pairs_hook=unique))
        payload = json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(",",":")).encode()
        require(len(payload)<=MAX_BYTES, "Result exceeds 12 MiB")
        with args.output.open("xb") as dest:
            dest.write(payload)
        print(len(result["vectors"]), "simulated reads. Import the result into Compare maps for review.")
    except FileExistsError:
        parser.error("Output already exists. Choose another filename.")
    except (ValueError, OSError, TypeError, LookupError, struct.error, OverflowError, AttributeError, RecursionError):
        parser.error("Could not simulate. Check the unfilled plan, map fields and file paths.")

if __name__ == "__main__":
    main()
