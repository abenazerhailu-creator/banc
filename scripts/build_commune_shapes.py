# Contours des communes (Overpass « out tags geom ») → data/communes-geo.json, léger et simplifié.
# L'app s'en sert pour savoir, sans réseau, dans quelle commune on se trouve (bandeau du haut).
import json, sys, time

def key(p): return (round(p[0], 7), round(p[1], 7))

def rings(ways):
    """Assemble des morceaux de frontière (listes de points [lng, lat]) en anneaux fermés."""
    ways = [w[:] for w in ways if len(w) >= 2]
    out = []
    while ways:
        ring = ways.pop()
        grew = True
        while key(ring[0]) != key(ring[-1]) and grew:
            grew = False
            for i, w in enumerate(ways):
                if key(w[0]) == key(ring[-1]): ring += w[1:]
                elif key(w[-1]) == key(ring[-1]): ring += w[::-1][1:]
                elif key(w[-1]) == key(ring[0]): ring = w[:-1] + ring
                elif key(w[0]) == key(ring[0]): ring = w[::-1][:-1] + ring
                else: continue
                ways.pop(i); grew = True; break
        if key(ring[0]) == key(ring[-1]) and len(ring) >= 4: out.append(ring)
    return out

def simplify(pts, tol):
    """Douglas-Peucker (en degrés)."""
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = (dx * dx + dy * dy) ** 0.5
    best, idx = 0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        d = abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / n if n else ((p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2) ** 0.5
        if d > best: best, idx = d, i
    if best <= tol: return [a, b]
    return simplify(pts[:idx + 1], tol)[:-1] + simplify(pts[idx:], tol)

def simplify_ring(r, tol=0.00012):  # ~10 m
    half = len(r) // 2  # couper en deux pour garder un anneau fermé
    s = simplify(r[:half + 1], tol)[:-1] + simplify(r[half:], tol)
    return [[round(x, 5), round(y, 5)] for x, y in s]

raw = json.load(open(sys.argv[1]))
out = []
for e in raw.get("elements", []):
    if e.get("type") != "relation": continue
    t = e.get("tags", {})
    outer = [[[p["lon"], p["lat"]] for p in m["geometry"]] for m in e.get("members", [])
             if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("geometry")]
    rs = [simplify_ring(r) for r in rings(outer)]
    rs = [r for r in rs if len(r) >= 4]
    if not rs or not t.get("name"): continue
    out.append({"name": t["name"], "fr": t.get("name:fr") or "", "nl": t.get("name:nl") or "", "en": t.get("name:en") or "", "rings": rs})
print("Contours de communes :", len(out), "·", sum(len(r) for c in out for r in c["rings"]), "points")
if len(out) < 10: sys.exit("Trop peu de communes")
json.dump({"v": int(time.time()), "communes": out}, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":"))
