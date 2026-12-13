import json, glob, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bs4 import BeautifulSoup
from units import units, attr_units, norm
R = os.path.join(os.path.dirname(__file__), "..", "..")
pages = ["index.html"] + sorted(glob.glob("projects/*.html", root_dir=R))
seen = {}
for p in pages:
    soup = BeautifulSoup(open(os.path.join(R, p), encoding="utf-8").read(), "html.parser")
    for u in units(soup.body):
        seen.setdefault(norm(u.decode_contents()), p)
    ats, t = attr_units(soup)
    for el, a in ats: seen.setdefault(norm(el[a]), p)
    if t: seen.setdefault(norm(t.get_text()), p)
json.dump(seen, open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(len(seen), sum(len(k.split()) for k in seen))
