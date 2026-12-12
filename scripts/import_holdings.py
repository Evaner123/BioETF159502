#!/usr/bin/env python3
import csv, json, sys
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else "holdings.csv")
out = Path("backend/src/holdings.json")
rows = []
seen = set()
with src.open("r", encoding="utf-8-sig", newline="") as f:
    for r in csv.DictReader(f):
        symbol = (r.get("symbol") or "").strip().upper()
        name = (r.get("name") or symbol).strip()
        raw = (r.get("weight") or "").strip().replace("%", "")
        if not symbol:
            continue
        if symbol in seen:
            raise SystemExit(f"重复代码: {symbol}")
        seen.add(symbol)
        w = float(raw)
        if w > 1:
            w /= 100.0
        if w <= 0:
            raise SystemExit(f"权重必须大于0: {symbol}")
        rows.append({"symbol": symbol, "name": name, "weight": w})

if len(rows) != 151:
    raise SystemExit(f"拒绝生成：当前{len(rows)}只，目标151只。先核验完整清单，不能凑数。")
total = sum(x["weight"] for x in rows)
if not 0.98 <= total <= 1.02:
    raise SystemExit(f"权重合计为{total:.6f}，不在98%-102%范围；请核验来源。")
for x in rows:
    x["weight"] /= total
out.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"已写入 {out}：{len(rows)}只；原始权重合计={total:.6f}；已归一化。")
