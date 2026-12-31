"""Makes the example values of the demo. Only the SHAPES are real, every value is INVENTED.

    pip install numpy pandas shapely
    python make_demo_data.py

READS   docs/data/fields.js, layers.js    outlines of fields, canals, river and district (Zhanakorgan, Kazakhstan), no values
WRITES  docs/data/attrs.js, series_*.js, district.js, and the example field in layers.js

Each field gets an invented crop rotation, and its satellite curves are simulated from simple season shapes plus random noise.
Some fields get a "problem" (poor growth, a missed irrigation, late flooding), so that the warning rules have something to find.
The rules are the same kind as in the original app: a field is compared with all fields of the same crop at the same time.
No crop map, satellite measurement, water volume or statistic of the real district is used.
"""
import base64
import json
import re
from pathlib import Path

import numpy as np
import pandas as pd
import shapely
import shapely.ops
from shapely.geometry import shape as geom

DEST = Path(__file__).resolve().parents[1] / "docs" / "data"
rng = np.random.default_rng(7)
YEARS = [2023, 2024, 2025]
CLASSES = ["Rice", "Alfalfa", "Other crops", "Fallow / sparse"]
BINS = np.arange(6, 31)                                   # 10-day steps of the year
SEASON = (15, 24)
RICE_YIELD = {2023: 5.0, 2024: 5.3, 2025: 4.8}            # t/ha, invented
NEED = {"Rice": 23000, "Alfalfa": 9500, "Grain maize": 7500, "Winter wheat": 5000, "Safflower": 4500, "Melons": 6000}   # m3/ha, round example values
LAT0, LON0 = 43.75, 67.3
KX, KY = 111320 * np.cos(np.radians(LAT0)), 110950           # metres per degree here


def read_js(name):
    t = (DEST / name).read_text(encoding="utf-8")
    return json.loads(t[re.search(r"\]\s*=\s*", t).end():].strip().rstrip(";"))


def metres(g):
    return shapely.transform(g, lambda q: (q - [LON0, LAT0]) * [KX, KY])


def ll(x, y, nd=5):
    return [round(LON0 + float(x) / KX, nd), round(LAT0 + float(y) / KY, nd)]


def smooth(n=40, size=9000):
    """A smooth random surface, about mean 0 and SD 1: neighbours are alike."""
    k, p, w = rng.normal(0, 1 / size, (n, 2)), rng.uniform(0, 2 * np.pi, n), rng.normal(0, 1, n)
    return lambda x, y: (np.cos(np.outer(x, k[:, 0]) + np.outer(y, k[:, 1]) + p) @ w) * np.sqrt(2 / n)


# ------------------------------------------------------------------ season curves
def rise(d, a, b, w1, w2):
    return 1 / (1 + np.exp(-(d - a) / w1)) - 1 / (1 + np.exp(-(d - b) / w2))


def curves(cls, sub, vigour, shift, year_effect, late, dry):
    """NDVI and the other signals for one year: fields x 10-day steps."""
    n, d = len(cls), BINS * 10 + 5.0
    ndvi, wet = np.zeros((n, len(d))), np.zeros((n, len(d)))
    for i in range(n):
        s = shift[i] + (24 if late[i] else 0)
        if cls[i] == 0:
            v = .12 + .72 * rise(d, 178 + s, 266 + s * .4, 9, 8)
            wet[i] = rise(d, 134 + s, 190 + s, 3, 9)
        elif cls[i] == 1:
            v = .16 + .66 * rise(d, 103 + s * .5, 290, 9, 9)
            for cut in (152, 190, 230, 268):
                v = v - .36 * np.exp(-np.clip(d - cut - s, 0, None) / 11) * (d >= cut + s)
        elif cls[i] == 2:
            a, b = [(160, 250), (95, 172), (125, 205), (165, 240)][sub[i]]
            v = .13 + .60 * rise(d, a + s, b + s, 9, 8)
        else:
            v = .11 + .10 * rise(d, 110, 230, 14, 25)
        k = 1 + .13 * vigour[i] + year_effect
        ndvi[i] = .11 + (v - .11) * np.clip(k, .25, 1.18)
    green = np.clip((ndvi - .1) / .7, 0, 1)
    ndvi = ndvi - .22 * wet * (1 - green) + rng.normal(0, .018, ndvi.shape)
    ndre = .05 + .62 * (ndvi - .05) + rng.normal(0, .015, ndvi.shape)
    ndwi = -.18 - .62 * green + .55 * wet * (1 - green) + rng.normal(0, .02, ndvi.shape)
    vv = -13.5 + 3.4 * green - 8.5 * wet * (1 - green) + rng.normal(0, .5, ndvi.shape)
    air = 14 + 31 * np.exp(-((d - 200) / 62) ** 2)
    lst = air + 5 - 13 * green * (air / 45) - 7 * wet * (1 - green) + rng.normal(0, .9, ndvi.shape)
    m = dry > 0
    for i in np.flatnonzero(m):                           # a missed irrigation: hot surface for a while, slightly weaker plants
        q = (BINS >= dry[i]) & (BINS <= dry[i] + 3)
        lst[i, q] += rng.uniform(6, 10)
        ndvi[i, q] -= .05
    out = {"ndvi": ndvi, "ndre": ndre, "ndwi": ndwi, "vv": vv, "lst": lst}
    for k, share in (("ndvi", .07), ("lst", .14)):        # clouds: no value
        gone = rng.random((n, len(d))) < share
        for q in (("ndvi", "ndre", "ndwi") if k == "ndvi" else ("lst",)):
            out[q] = np.where(gone, np.nan, out[q])
    return out


# ------------------------------------------------------------------ warning rules
def against_same_crop(a, cls):
    z = np.full(a.shape, np.nan)
    for c in range(3):
        m = cls == c
        med = np.nanmedian(a[m], axis=0)
        mad = np.nanmedian(np.abs(a[m] - med), axis=0) * 1.4826
        z[m] = (a[m] - med) / np.maximum(mad, 1e-6)
    return z


def first_run(z, hit):
    """First and last step of the first time a field is flagged twice in a row."""
    start, end = np.zeros(len(z), int), np.zeros(len(z), int)
    prev, on = np.zeros(len(z), int), np.zeros(len(z), bool)
    for j, k in enumerate(BINS):
        if SEASON[0] <= k <= SEASON[1]:
            seen, h = ~np.isnan(z[:, j]), hit(z[:, j])
            new = seen & h & (prev > 0) & (start == 0)
            start[new], on[new] = prev[new], True
            end[on & seen & h] = k
            on[seen & ~h] = False
            prev = np.where(seen, np.where(h, k, 0), prev)
    return start, end


def pack(a, lo, hi):
    q = np.where(np.isnan(a), 0, np.clip(np.round((a - lo) / (hi - lo) * 254), 0, 254) + 1)
    return base64.b64encode(np.nan_to_num(q).astype(np.uint8).tobytes()).decode()


def write_js(name, key, obj):
    DEST.mkdir(parents=True, exist_ok=True)
    text = json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    (DEST / name).write_text(f'(window.APP_DATA=window.APP_DATA||{{}})["{key}"]={text};\n', encoding="utf-8")


def ints(v, nd=0):
    return [None if pd.isna(x) else (round(float(x), nd) if nd else int(round(x))) for x in v]


# ------------------------------------------------------------------ main
def main():
    layers = read_js("layers.js")
    polys = [metres(geom(f["geometry"])) for f in read_js("fields.js")["features"]]
    canals = [q for f in layers["canals"]["features"] for q in shapely.get_parts(metres(geom(f["geometry"])))]
    river = shapely.union_all([metres(geom(f["geometry"])).buffer(0) for f in layers["river"]["features"]])
    n, ha = len(polys), np.array([p.area for p in polys]) / 1e4
    mid = np.array([p.representative_point().coords[0] for p in polys])
    x, y = mid.T
    canal = shapely.distance(shapely.points(mid), shapely.union_all(canals))
    soil, damp, luck, far = smooth()(x, y), smooth(size=6000)(x, y), smooth(size=4000)(x, y), smooth(size=7000)(x, y)
    tail = 1 / (1 + np.exp(-(far + np.clip(canal, 0, 3000) / 1500 - .9)))                 # 0 = good water supply, 1 = poor
    hand = np.clip(.75 + .35 * damp + rng.normal(0, .15, n), .05, 2.5)

    # crop rotation: alfalfa stays for years, rice likes the head of the canal, fallow is at the end
    cls = np.zeros((3, n), int)
    for k in range(3):
        score = np.c_[.95 - 1.0 * tail - .3 * damp, .45 + .2 * soil, .40 - .3 * soil, -.75 + 1.7 * tail - .3 * luck] + rng.gumbel(0, .45, (n, 4))
        if k:
            score[cls[k - 1] == 1, 1] += .85
            score[cls[k - 1] == 0, 0] += .3
            score[cls[k - 1] == 3, 3] += .5
        cls[k] = score.argmax(axis=1)
    sub = rng.choice(4, (3, n), p=[.3, .3, .25, .15])     # other crops: maize, wheat, safflower, melons
    salt = (soil < -1.25) & (rng.random(n) < .6)          # patches that are weak in every year

    attrs = {"years": YEARS, "classes": CLASSES, "bins": BINS.tolist(), "season": SEASON, "riceYield": RICE_YIELD, "need": NEED,
             "id": [str(1000 + i) for i in range(n)], "area": ints(ha, 2), "lon": ints(LON0 + x / KX, 4), "lat": ints(LAT0 + y / KY, 4),
             "canal": ints(canal), "hand": ints(hand, 2), "elev": [170] * n, "y": {}}
    water, harvest, pct_all = {}, {}, []
    for j, yr in enumerate(YEARS):
        c = cls[j]
        vig = .55 * soil + .35 * luck - .7 * tail + .35 + rng.normal(0, .55, n) - np.where(salt, 2.6, 0)
        bad = rng.random(n) < .025
        vig = np.where(bad, vig - rng.uniform(2.2, 4, n), vig)
        late = (c == 0) & (rng.random(n) < .03 + .10 * tail)
        dry = np.where((c < 3) & (rng.random(n) < .02 + .05 * tail), rng.integers(16, 21, n), 0)
        g = curves(c, sub[j], vig, rng.normal(0, 4.5, n), [0, .02, -.03][j], late, dry)
        s = (BINS >= SEASON[0]) & (BINS <= SEASON[1])
        full = pd.DataFrame(g["ndvi"]).interpolate(axis=1, limit_direction="both").to_numpy()
        vigour = full[:, s].mean(axis=1)
        pct, yld = np.full(n, np.nan), np.full(n, np.nan)
        for k in range(3):
            pct[c == k] = pd.Series(vigour[c == k]).rank(pct=True).to_numpy() * 100
        r = c == 0
        yld[r] = RICE_YIELD[yr] * vigour[r] / np.average(vigour[r], weights=ha[r])
        pct_all.append(pct)
        weak = first_run(against_same_crop(g["ndvi"], c), lambda z: z < -2.4)
        hot = first_run(against_same_crop(g["lst"], c), lambda z: z > 2.4)
        etc = np.select([r, c == 1, c == 2], [780 + 520 * vigour, 420 + 900 * vigour, 260 + 850 * vigour], 210 + 200 * vigour)
        midw = np.select([r, c == 1, c == 2], [1750 + 700 * vigour, etc * 1.12, etc * 1.10], 0)
        low, high = np.where(r, midw * .72, midw * .95), np.where(r, midw * 1.30, midw * 1.05)
        attrs["y"][yr] = {
            "cls": c.tolist(), "prob": ints(np.clip(100 - rng.gamma(1.4, 7, n), 41, 100)), "pct": ints(pct), "yld": ints(yld, 1), "ndvi": ints(vigour, 2),
            "etc": ints(etc), "low": ints(low), "mid": ints(midw), "high": ints(high), "wapor": ints(etc * rng.normal(.95, .08, n)),
            "flood": ints(np.where(r, np.where(late, rng.integers(157, 170, n), rng.integers(130, 148, n)), np.nan)),
            "weak": [q.tolist() for q in weak], "hot": [q.tolist() for q in hot], "late": late.astype(int).tolist(),
            "dbl": ((c == 2) & (sub[j] == 1) & (rng.random(n) < .12)).astype(int).tolist(), "last": f"{yr}-10-28",
            "peer": {v: [[None if np.isnan(q) else round(float(q), 3) for q in np.nanmedian(a[c == k], axis=0)] for k in range(4)] for v, a in g.items()}}
        lims = {"ndvi": (-.3, 1), "ndre": (-.3, 1), "ndwi": (-1, .6), "vv": (-30, 0), "lst": (0, 65)}
        write_js(f"series_{yr}.js", f"s{yr}", {"lims": lims, "data": {v: pack(a, *lims[v]) for v, a in g.items()}})

        # district totals, million m3: the need is the sum of the fields, delivery and losses are set by hand
        tot = lambda v, k: float((v * ha)[c == k].sum() / 1e5)
        need = [tot(midw, k) for k in range(3)]
        rate, cover = [17, 15, 18][j], [.86, .93, .81][j]
        got = sum(need) * cover
        months, share = [4, 5, 6, 7, 8, 9], np.array([.06, .18, .22, .27, .20, .07])
        give = share * np.array([1.2, 1.1, 1.0, .78, .70, 1.0]) * cover
        give *= cover / give.sum()
        a = [float(ha[c == k].sum()) for k in range(3)]
        water[yr] = {"intake": round(got / (1 - rate / 100), 2), "loss": round(got / (1 - rate / 100) - got, 2), "rate": rate, "delivered": round(got, 2),
                     "need": [round(sum(tot(v, k) for k in range(3)), 2) for v in (low, midw, high)], "used": [round(tot(etc, k), 2) for k in range(3)],
                     "needCrop": [round(v, 2) for v in need], "area": [round(v) for v in a], "official": [round(v * f, -1) for v, f in zip(a, ([.97, 1.02, .95], [.95, 1.04, .98], [.98, 1.01, .93])[j])],
                     "months": months, "mNeed": [round(v * sum(need), 2) for v in share], "mDelivered": [round(v * sum(need), 2) for v in give]}
        rows = {"Rice": (a[0], RICE_YIELD[yr])}
        for k, (name, t) in enumerate((("Grain maize", 5.5), ("Winter wheat", 2.4), ("Safflower", 1.2), ("Melons", 24.0))):
            rows[name] = (float(ha[(c == 2) & (sub[j] == k)].sum()), round(t * [1, 1.06, .95][j], 1))
        harvest[yr] = {k: [round(v[0]), v[1], round(round(v[0]) * v[1])] for k, v in rows.items()}
        print(yr, "ha", [round(v) for v in a], "weak", (weak[0] > 0).sum(), "hot", (hot[0] > 0).sum(), "late", late.sum(), water[yr]["need"], water[yr]["delivered"])

    always = (cls < 3).all(axis=0) & (np.nan_to_num(np.array(pct_all), nan=100) <= 15).all(axis=0)
    attrs["always"] = always.astype(int).tolist()

    # canal sections to inspect: invented, at random places on canals beside fields
    sites, points = [], shapely.points(mid)
    for _ in range(4000):
        c = canals[rng.integers(len(canals))]
        size = rng.uniform(700, 2200)
        if c.length < size or len(sites) == 24:
            continue
        a = rng.uniform(0, c.length - size)
        part = shapely.ops.substring(c, a, a + size)
        m = part.interpolate(.5, normalized=True)
        if any(np.hypot(m.x - q["xy"][0], m.y - q["xy"][1]) < 3500 for q in sites):
            continue
        band = shapely.distance(points, part) < 300
        farm = ha[band].sum()
        if farm < 25:
            continue
        rice, land_, share = (ha * (cls == 0).mean(axis=0))[band].sum(), rng.uniform(25, 60), rng.integers(52, 84)
        lo, la = ll(m.x, m.y)
        sites.append({"xy": (m.x, m.y), "lat": la, "lon": lo, "km": round(size / 1000, 1), "land": round(land_), "wet": round(land_ * share / 100), "share": int(share), "all3": int(share * rng.uniform(.4, .8)),
                      "fields": int(band.sum()), "fieldHa": round(farm), "riceHa": round(rice), "marked": int(rng.random() < .3), "river": round(part.distance(river)),
                      "lines": [[ll(*q) for q in part.simplify(5).coords]]})
    sites = sorted(({k: v for k, v in q.items() if k != "xy"} for q in sites), key=lambda q: -q["wet"])
    curve = [[40, 100, 34.0], [100, 300, 26.0], [300, 700, 17.0], [700, 1500, 11.0], [1500, 3000, 8.0]]

    # a good first field to open: rice, a warning in the last year, middle size
    d = attrs["y"][2025]
    ok = [i for i in range(n) if d["cls"][i] == 0 and d["hot"][0][i] and ha[i] > 5 and canal[i] < 400 and d["prob"][i] > 80]
    example = ok[0] if ok else 0
    write_js("attrs.js", "attrs", attrs)
    write_js("district.js", "district", {"water": water, "harvest": harvest, "hot": {"total": len(sites), "sites": sites, "curve": curve}})
    write_js("layers.js", "layers", layers | {"example": example})
    print(n, "fields", round(ha.sum()), "ha; weak every year", always.sum(), "; example field", attrs["id"][example])


if __name__ == "__main__":
    main()
