"""Find translatable units in a page. Shared by extract and build."""
import re
from bs4 import BeautifulSoup, NavigableString, Comment, Tag

BLOCK = {"h1","h2","h3","h4","h5","h6","p","li","figcaption","dt","dd","th","td","caption","label","button","summary","blockquote","option"}
SKIP = {"script","style","svg","noscript","code","pre","video","iframe"}
ATTRS = ["alt","title","aria-label","placeholder"]
META = [("name","description"),("property","og:title"),("property","og:description"),("property","og:image:alt"),("property","og:site_name")]

def norm(s): return re.sub(r"\s+", " ", s).strip()
def has_letters(s): return re.search(r"[A-Za-z]", re.sub(r"<[^>]+>|&[a-z]+;", "", s)) is not None

def excluded(el):
    for a in [el] + list(el.parents):
        if isinstance(a, Tag) and (a.get("data-noi18n") is not None or a.get("id") == "mind" or a.name in SKIP or "lang-menu" in (a.get("class") or [])):
            return True
    return False

def direct_text(el):
    return any(isinstance(c, NavigableString) and not isinstance(c, Comment) and c.strip() for c in el.children)

def units(root):
    out = []
    def walk(el):
        for c in el.children:
            if not isinstance(c, Tag) or c.name in SKIP: continue
            if c.get("data-noi18n") is not None or c.get("id") == "mind" or "lang-menu" in (c.get("class") or []): continue
            if direct_text(c) or (c.name in BLOCK and c.get_text(strip=True)):
                if has_letters(c.decode_contents()): out.append(c)
            else:
                walk(c)
    walk(root)
    return out

def attr_units(soup):
    res = []
    for el in soup.find_all(True):
        if excluded(el): continue
        for a in ATTRS:
            v = el.get(a)
            if isinstance(v, str) and has_letters(v): res.append((el, a))
    for k, v in META:
        m = soup.find("meta", attrs={k: v})
        if m and m.get("content"): res.append((m, "content"))
    t = soup.find("title")
    return res, t
