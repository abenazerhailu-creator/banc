# Classement des communes : lit la réponse Overpass (tags de chaque commune suivis de son nombre de bancs)
import json, sys, time
raw = json.load(open(sys.argv[1]))
out, cur = [], None
for e in raw.get("elements", []):
    if e.get("type") == "area":
        t = e.get("tags", {})
        cur = {"name": t.get("name", ""), "fr": t.get("name:fr") or "", "nl": t.get("name:nl") or "", "en": t.get("name:en") or ""}
        try: cur["pop"] = int(str(t.get("population", "")).replace(" ", "").replace(".", ""))
        except ValueError: pass
    elif e.get("type") == "count" and cur:
        cur["benches"] = int(e.get("tags", {}).get("nodes", 0)); out.append(cur); cur = None
out = [c for c in out if c["name"] and c["benches"] > 0]
out.sort(key=lambda c: -c["benches"])
print("Communes :", len(out))
if len(out) < 10: sys.exit("Trop peu de communes")
json.dump({"v": int(time.time()), "communes": out}, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":"))
