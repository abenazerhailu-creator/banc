# Découpe les bancs OpenStreetMap (réponse Overpass) en tuiles de 0,05° pour un chargement à la demande.
import json, math, os, sys, shutil, time
SIZE = 0.05
raw = json.load(open(sys.argv[1]))
out = sys.argv[2]
seen, tiles = set(), {}
for e in raw.get("elements", []):
    if e.get("type") != "node" or e["id"] in seen: continue
    seen.add(e["id"]); t = e.get("tags", {})
    b = {"id": f"osm-{e['id']}", "lat": round(e["lat"], 6), "lng": round(e["lon"], 6)}
    for k in ("backrest", "material", "inscription"):
        if t.get(k): b[k] = t[k]
    key = f"{math.floor(e['lat'] / SIZE)}_{math.floor(e['lon'] / SIZE)}"
    tiles.setdefault(key, []).append(b)
n = len(seen)
print("Bancs :", n, "tuiles :", len(tiles))
if n < 2000: sys.exit("Trop peu de bancs, on garde les anciennes tuiles")
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
for key, lst in tiles.items():
    json.dump(lst, open(f"{out}/{key}.json", "w"), separators=(",", ":"), ensure_ascii=False)
box = [min(b["lat"] for l in tiles.values() for b in l), min(b["lng"] for l in tiles.values() for b in l),
       max(b["lat"] for l in tiles.values() for b in l), max(b["lng"] for l in tiles.values() for b in l)]
json.dump({"size": SIZE, "v": int(time.time()), "count": n, "box": box, "tiles": {k: len(v) for k, v in tiles.items()}},
          open(f"{out}/index.json", "w"), separators=(",", ":"))
