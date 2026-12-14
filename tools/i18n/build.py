"""Build the French and German copies of the site from the English pages.

English pages are the source. Run after any English change:  python3 tools/i18n/build.py
Text is replaced unit by unit from fr.json / de.json (keyed by the English HTML of each unit).
The 'Beyond work' section (#mind) is left in English on purpose.
"""
import json, os, re, sys, glob
from bs4 import BeautifulSoup
sys.path.insert(0, os.path.dirname(__file__))
from units import units, attr_units, norm

R = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
LANGS = {"en": ("English", "EN"), "fr": ("Français", "FR"), "de": ("Deutsch", "DE")}
LABEL = {"en": "Language", "fr": "Langue", "de": "Sprache"}
SITE = "https://ckatsambas.github.io/"
GLOBE = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
         '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>')

def pages():
    return ["index.html"] + sorted("projects/" + os.path.basename(p) for p in glob.glob(os.path.join(R, "projects", "*.html")))

def rel(frm_lang, page, to_lang):
    """Link from page `page` in frm_lang to the same page in to_lang."""
    depth = page.count("/") + (0 if frm_lang == "en" else 1)
    return "../" * depth + ("" if to_lang == "en" else to_lang + "/") + page

def menu_html(lang, page):
    items = "".join(
        f'<li><a href="{rel(lang, page, l)}" hreflang="{l}" lang="{l}"{" aria-current=\"true\"" if l == lang else ""}>{name}<small>{code}</small></a></li>'
        for l, (name, code) in LANGS.items())
    return (f'<div class="lang-menu"><button class="lang-btn" type="button" aria-haspopup="true" aria-expanded="false" '
            f'aria-label="{LABEL[lang]}">{GLOBE}<span>{LANGS[lang][1]}</span></button><ul class="lang-list" hidden>{items}</ul></div>')

def head_links(page):
    return "".join(f'<link rel="alternate" hreflang="{l}" href="{SITE}{"" if l == "en" else l + "/"}{page}">' for l in LANGS) + \
        f'<link rel="alternate" hreflang="x-default" href="{SITE}{page}">'

def fix_en(page):
    """Insert or refresh the menu, hreflang links and lang.js in an English page, editing text only."""
    p = os.path.join(R, page); s = open(p, encoding="utf-8").read()
    s = re.sub(r'<div class="lang-menu">.*?</ul></div>', "", s, flags=re.S)
    s = re.sub(r'(<a href="[^"]*#contact">[^<]*</a>)', lambda m: m.group(1) + "\n      " + menu_html("en", page), s, count=1)
    s = re.sub(r'<link rel="alternate" hreflang[^>]*>', "", s)
    s = s.replace("</head>", head_links(page) + "\n</head>", 1)
    js = ("" if "/" not in page else "../") + "assets/lang.js"
    s = re.sub(r'<script src="[./]*assets/lang\.js[^"]*" defer></script>\n?', "", s)
    s = s.replace("</body>", f'<script src="{js}" defer></script>\n</body>', 1)
    open(p, "w", encoding="utf-8").write(s)

def is_page(v): return "portals/" not in v and (v.split("#")[0].split("?")[0].endswith(".html") or v.startswith("#"))
def is_rel(v): return not re.match(r"^(https?:|mailto:|tel:|data:|/|#|javascript:)", v)

def build(lang, page, tr, missing):
    soup = BeautifulSoup(open(os.path.join(R, page), encoding="utf-8").read(), "html.parser")
    soup.html["lang"] = lang
    for u in units(soup.body):
        k = norm(u.decode_contents())
        if k in tr:
            u.clear(); u.append(BeautifulSoup(tr[k], "html.parser"))
        else: missing.add(k)
    ats, t = attr_units(soup)
    for el, a in ats:
        k = norm(el[a]); el[a] = tr.get(k, el[a])
        if k not in tr: missing.add(k)
    if t:
        k = norm(t.get_text()); t.string = tr.get(k, t.get_text())
    m = soup.select_one(".lang-menu"); m.replace_with(BeautifulSoup(menu_html(lang, page), "html.parser"))
    for el in soup.find_all(True):
        for a in ("href", "src", "poster"):
            v = el.get(a)
            if isinstance(v, str) and is_rel(v) and not (a == "href" and is_page(v)):
                el[a] = "../" + v
    og = soup.find("meta", attrs={"property": "og:url"})
    out = os.path.join(R, lang, page); os.makedirs(os.path.dirname(out), exist_ok=True)
    html = str(soup)
    open(out, "w", encoding="utf-8").write(html if html.lstrip().lower().startswith("<!doctype") else "<!doctype html>\n" + html)

if __name__ == "__main__":
    for page in pages(): fix_en(page)
    for lang in ("fr", "de"):
        tr = json.load(open(os.path.join(os.path.dirname(__file__), lang + ".json"), encoding="utf-8"))
        missing = set()
        for page in pages(): build(lang, page, tr, missing)

        print(lang, "untranslated:", len(missing))
        for k in sorted(missing): print("   ", k[:100])
