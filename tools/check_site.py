"""사이트를 올리기 전에 확인한다. 파이썬 기본 기능만 쓴다. 문제가 하나라도 있으면 종료 코드 1.

python tools/check_site.py [site]
깨진 링크와 앵커, 겹치는 id, 태그 균형, 바깥에서 불러오는 자원, 영상 링크와 근거 자료, 개인정보로 보이는 글, 파일 크기를 센다.
"""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import re
import sys

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else "site").resolve()
BASE = "/Home-interior/"  # GitHub Pages에서 사이트가 놓이는 자리. 404 쪽만 이 주소로 시작하는 링크를 쓴다
LIMIT = 400 * 1024
VOID = set("area base br col embed hr img input link meta source track wbr".split())
# 닫지 않아도 되는 태그라 균형을 세지 않는다
LOOSE = set("p li td th tr thead tbody option dt dd path circle rect line polyline polygon ellipse use stop image".split())
# 공개판에는 영상으로 가는 링크, 영상 이야기, 근거 자료 파일을 두지 않는다
VIDEO = re.compile(r"youtube\.com|youtu\.be|ytimg\.com|유튜브|영상 사례|영상 근거|근거 구간", re.I)
VIDEO_FILE = re.compile(r"(?:ev-\d+-\d+|videos-\d+)\.js")
# 바깥에서 불러와도 되는 것은 전시장 쪽의 지도 그림뿐이다
TILES = ("brands.html", "https://tile.openstreetmap.org/{z}/{x}/{y}.png")
PRIVATE = {
    "이메일": re.compile(r"[\w.+-]+@(?!2x)[\w-]+\.[a-z]{2,}", re.I),
    "전화번호": re.compile(r"(?<![\d.,-])01[016789][- .]?\d{3,4}[- .]\d{4}(?!\d)"),
    "컴퓨터 경로": re.compile(r"(?:[A-Z]:[\\/](?:Users|Home interior)|/home/[a-z]+/|file://)", re.I),
    "작업 파일 이름": re.compile(r"captions/|_workspace|normalize\.py"),
    "키로 보이는 글": re.compile(r"(?:gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{20,}|AIza[\w-]{30,}|-----BEGIN )"),
}


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.ids, self.links, self.loads, self.open, self.bad, self.tiles = [], [], [], [], [], []
        self.feed(text)
        self.bad += [f"닫지 않은 <{t}>" for t in self.open]

    def handle_starttag(self, tag, attrs, closed=False):
        a = dict(attrs)
        if a.get("id"):
            self.ids.append(a["id"])
        if a.get("data-tiles"):
            self.tiles.append(a["data-tiles"])
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])
        if tag in ("img", "script", "iframe", "source", "video", "audio", "embed") and a.get("src"):
            self.loads.append(a["src"])
        if tag == "link" and a.get("href") and a.get("rel") != "canonical":
            self.loads.append(a["href"])
        if not closed and tag not in VOID and tag not in LOOSE:
            self.open.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs, closed=True)

    def handle_endtag(self, tag):
        if tag in VOID or tag in LOOSE:
            return
        if self.open and self.open[-1] == tag:
            self.open.pop()
        else:
            self.bad.append(f"짝이 맞지 않는 </{tag}>")


def main():
    files = sorted(p for p in ROOT.rglob("*") if p.is_file())
    pages = {p: Page(p.read_text(encoding="utf-8")) for p in files if p.suffix == ".html"}
    bad, count = [], 0
    if not (ROOT / "index.html").exists():
        bad.append("index.html이 없습니다")
    for p, g in pages.items():
        name = p.relative_to(ROOT).as_posix()
        bad += [f"{name}: {b}" for b in g.bad[:3]]
        bad += [f"{name}: 허락하지 않은 지도 {x[:80]}" for x in g.tiles if (p.name, x) != TILES]
        bad += [f"{name}: 겹치는 id {i}" for i in sorted({i for i in g.ids if g.ids.count(i) > 1})[:3]]
        for link, load in [(x, False) for x in g.links] + [(x, True) for x in g.loads]:
            u = urlsplit(link)
            if u.scheme in ("http", "https") or link.startswith("//"):
                if load:
                    bad.append(f"{name}: 바깥 자원 {link[:80]}")
                continue
            if u.scheme:
                continue
            count += 1
            path = unquote(u.path)
            to = p if not path else (ROOT / path[len(BASE):] if path.startswith(BASE) else p.parent / path).resolve()
            if to.is_dir():
                to = to / "index.html"
            if not to.exists():
                bad.append(f"{name}: 없는 파일 {link[:80]}")
            elif u.fragment and to in pages and unquote(u.fragment) not in pages[to].ids:
                bad.append(f"{name}: 없는 자리 {link[:80]}")
        # 404 쪽은 어느 깊이의 주소에서든 열리므로 상대 주소를 쓰면 깨진다
        used = re.findall(r'url\("?([^")]+)"?\)', p.read_text(encoding="utf-8"))
        for link in used:
            if link.startswith(("data:", "#")):
                continue
            path = unquote(link)
            if not (ROOT / path[len(BASE):] if path.startswith(BASE) else p.parent / path).exists():
                bad.append(f"{name}: 스타일이 부르는 파일이 없음 {link[:80]}")
        if name == "404.html":
            bad += [f"{name}: 상대 주소 {x[:80]}" for x in used + g.links + g.loads if not x.startswith((BASE, "http", "data:", "#", "mailto:"))]
    for p in files:
        name = p.relative_to(ROOT).as_posix()
        if "shots" in p.relative_to(ROOT).parts:
            bad.append(f"{name}: 영상 장면은 올리지 않습니다")
        if VIDEO_FILE.fullmatch(p.name):
            bad.append(f"{name}: 영상 근거 자료는 올리지 않습니다")
        if p.suffix in (".html", ".js", ".css", ".json", ".webmanifest", ".txt", ".xml"):
            text = p.read_text(encoding="utf-8")
            if p.stat().st_size > LIMIT:
                bad.append(f"{name}: {p.stat().st_size // 1024}KB")
            if re.search(r"""url\(\s*['"]?(?:https?:)?//""", text):
                bad.append(f"{name}: 스타일이 바깥 주소를 부릅니다")
            if m := VIDEO.search(text):
                bad.append(f"{name}: 영상 이야기 {text[max(0, m.start() - 30):m.end() + 20]!r}")
            if p.name != "IWSans-OFL.txt":
                for what, rule in PRIVATE.items():
                    m = rule.search(text)
                    if m:
                        bad.append(f"{name}: {what} {m[0][:12]}…")
    print(f"파일 {len(files)}개 · {sum(p.stat().st_size for p in files) / 2**20:.1f}MB · 쪽 {len(pages)}개 · 안쪽 링크 {count}개 · 문제 {len(bad)}개")
    print("\n".join(bad[:40]))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
