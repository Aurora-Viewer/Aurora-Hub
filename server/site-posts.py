#!/usr/bin/env python3
"""The posts of the hub, as pages of the website. "update" runs it, on the server.

  posts take <folder> <hub>     asks the hub for its published posts, and keeps them in the folder
  posts write <folder> <site>   writes the posts of the folder in the files of the site

What the hub gives is in docs/SPEC.md, section 7.9. How a post looks is the website's own affair: it
has a page with places to fill, news/.post.html. A site without that page gets no post.

The posts that are kept only change for a good answer. When the hub is away, answers something else,
or says that it has no post at all, the site keeps the posts it has.

Nobody can put more in a page than text: what is not in KEPT below is left out, whatever the hub says.

It needs nothing but Python.
"""

import datetime
import html
import http.client
import json
import os
import re
import sys
import urllib.error
import urllib.request
import zoneinfo
from html.parser import HTMLParser
from pathlib import Path

SITE = "https://auroraviewer.com"
FORMAT = 1
"""The "version" of the hub's list. Another one means something else: a person looks first."""

MOST_LIST = 32 * 1024 * 1024
MOST_PICTURE = 16 * 1024 * 1024
MOST_PREVIEW = 500 * 1024
"""Some of the sites that show a link with its picture take none that is heavier."""
SMALL_SIDE = 800
"""The longest side of the hub's small pictures (src/lib/server/pictures.ts)."""
PATIENCE = 20

MARK = '<meta name="generator" content="Aurora Viewer blog">'
"""In the page of every post: a page of the site without it is never written over."""
DOES_NOT_FIT = 4
"""What "write" ends with when the site's page cannot be filled."""

# What stands around a post, in its language: the same words as the preview of the editor
# (src/lib/i18n, "around").
WORDS = {
    "en": {
        "blog": "Blog", "news": "News", "by": "By ", "team": "The Aurora team",
        "free": "Free to share: you may copy and adapt this text and its pictures, even commercially, "
                "as long as you credit Aurora Viewer (<>). The Aurora Viewer name and logo are not part of "
                "it, and what Second Life residents made stays theirs.",
        "read": "Read in English",
    },
    "fr": {
        "blog": "Blog", "news": "Actualité", "by": "Par ", "team": "L’équipe Aurora",
        "free": "Libre de partage\u00a0: vous pouvez reprendre et adapter ce texte et ses images, même à "
                "des fins commerciales, en citant Aurora Viewer (<>). Le nom et le logo d’Aurora Viewer n’en "
                "font pas partie, et ce que les résidents de Second Life ont créé reste à eux.",
        "read": "Lire en français",
    },
    "ja": {
        "blog": "ブログ", "news": "ニュース", "by": "投稿者：", "team": "Aurora チーム",
        "free": "シェア自由：Aurora Viewer のクレジットを表記すれば、この文章と画像を商用目的も含めて"
                "コピー・改変できます（<>）。Aurora Viewer の名称とロゴは対象に含まれません。Second Life の住人が"
                "制作したものの権利は、それぞれの制作者にあります。",
        "read": "日本語で読む",
    },
}
LICENCE = "https://creativecommons.org/licenses/by/4.0/"
MONTHS = {
    "en": "January February March April May June July August September October November December",
    "fr": "janvier février mars avril mai juin juillet août septembre octobre novembre décembre",
}


class Trouble(Exception):
    """The posts stay as they are, and this says why."""


class NoPlace(Exception):
    """The site's page asks for something else than what a post has, or has no place for its text."""


def note(message):
    print(message, file=sys.stderr)


# ---- What the hub says ---------------------------------------------------------------------------


class NowhereElse(urllib.request.HTTPRedirectHandler):
    """The hub answers itself: an answer from another address is not one."""

    def redirect_request(self, *_):
        return None


def ask(address, accept, most):
    request = urllib.request.Request(address, headers={"Accept": accept, "User-Agent": "aurora-site"})
    with urllib.request.build_opener(NowhereElse).open(request, timeout=PATIENCE) as answer:
        data = answer.read(most + 1)
    if len(data) > most:
        raise Trouble(f"{address} is far too big")
    return data


KEPT = {"p", "h2", "h3", "ul", "ol", "li", "blockquote", "pre", "code", "strong", "em", "s", "a", "br",
        "figure", "img"}
ALONE = {"br", "img"}
SILENT = {"script", "style"}


class Tidy(HTMLParser):
    """Writes a text again, with what a post can have and nothing else."""

    def __init__(self, picture):
        super().__init__(convert_charrefs=True)
        self.picture = picture
        self.parts = []
        self.open = []
        self.silent = 0

    def handle_starttag(self, tag, attrs):
        if tag in SILENT:
            self.silent += 1
        if tag not in KEPT:
            return
        given = {name: value or "" for name, value in attrs}
        if tag == "img":
            self.parts.append(self.picture(given.get("src", ""), given.get("alt", "")))
            return
        more = ""
        if tag == "a":
            if not re.match(r"(https?://|mailto:)", given.get("href", ""), re.I):
                return
            more = f' href="{html.escape(given["href"])}" rel="noopener"'
        elif tag == "ol" and re.fullmatch(r"\d{1,9}", given.get("start", "")):
            more = f' start="{given["start"]}"'
        self.parts.append(f"<{tag}{more}>")
        if tag not in ALONE:
            self.open.append(tag)

    def handle_endtag(self, tag):
        if tag in SILENT:
            self.silent = max(0, self.silent - 1)
        if tag in self.open:
            self.close_to(len(self.open) - 1 - self.open[::-1].index(tag))

    def handle_data(self, data):
        if not self.silent:
            self.parts.append(html.escape(data, quote=False))

    def close_to(self, depth):
        while len(self.open) > depth:
            self.parts.append(f"</{self.open.pop()}>")

    def written(self, text):
        self.feed(text)
        self.close()
        self.close_to(0)
        tidy = "".join(self.parts)
        # A picture that is not there any more leaves nothing behind it.
        tidy = tidy.replace("<figure></figure>", "")
        # A line in italics, alone right under a picture, is what is said of it.
        return re.sub(r"</figure><p><em>((?:(?!</?(?:em|p)>).)*)</em></p>",
                      r"<figcaption>\1</figcaption></figure>", tidy, flags=re.S)


class Pictures:
    """The pictures of the posts, each one fetched once: the hub never changes a picture."""

    def __init__(self, folder, hub):
        self.folder = folder / "pictures"
        self.address = re.compile(rf"{re.escape(hub)}/pictures/([0-9a-f]{{8}}(?:-[0-9a-f]{{4}}){{3}}-[0-9a-f]{{12}})/large")
        self.used = set()

    def find(self, address):
        """Its name here. Nothing when it is not one of the hub's, or is not there any more."""
        match = self.address.fullmatch(address) if isinstance(address, str) else None
        if not match:
            return None
        for size in ("large", "small"):
            file = self.folder / f"{match[1]}-{size}.webp"
            self.used.add(file.name)
            if file.is_file():
                continue
            try:
                data = ask(f"{address.removesuffix('large')}{size}", "image/webp", MOST_PICTURE)
            except urllib.error.HTTPError as refused:
                if refused.code not in (404, 410):
                    raise
                note("A picture of a post is not on the hub any more")
                return None
            # The file says its own length: one that was cut on the way is asked again.
            if data[:4] != b"RIFF" or data[8:12] != b"WEBP" or int.from_bytes(data[4:8], "little") + 8 != len(data):
                raise Trouble("one of its pictures is not whole")
            self.folder.mkdir(parents=True, exist_ok=True)
            replace(file, data)
        return match[1]

    def sweep(self):
        for file in self.folder.glob("*"):
            if file.name not in self.used:
                file.unlink()


def replace(file, data):
    """Another file takes its place: those that are shown share theirs with the version they come from."""
    new = file.with_name(f"{file.name}.new")
    new.write_bytes(data)
    os.replace(new, file)


def shown(name, width, height, says, first=False):
    """A picture in a page, in the size that fits the screen."""
    ratio = min(1, SMALL_SIDE / max(width, height))
    address = f"/news/media/{name}"
    how = 'fetchpriority="high"' if first else 'loading="lazy" decoding="async"'
    return (f'<img src="{address}-large.webp" '
            f'srcset="{address}-small.webp {round(width * ratio)}w, {address}-large.webp {width}w" '
            f'sizes="(max-width: 900px) 100vw, 820px" width="{width}" height="{height}" '
            f'alt="{html.escape(says)}" {how}>')


def text(value, most=100_000):
    return value.strip()[:most] if isinstance(value, str) else ""


def size(value):
    return value if isinstance(value, int) and 0 < value < 100_000 else 0


def read_post(post, pictures):
    """A post as it is kept here. Trouble when it is not one."""
    if not isinstance(post, dict):
        raise Trouble("it is not a post")
    slug = text(post.get("slug"))
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug) or len(slug) > 120 or slug == "media":
        raise Trouble("the site cannot have its address")
    try:
        moment = datetime.datetime.fromisoformat(text(post.get("date")))
    except ValueError:
        raise Trouble("it has no date") from None
    if not moment.tzinfo:
        raise Trouble("it has no date")

    def picture(given_sizes):
        def draw(address, says):
            name = pictures.find(address)
            width, height = given_sizes.get(address, (0, 0))
            return shown(name, width, height, says) if name and width and height else ""
        return draw

    languages = {}
    given = post.get("languages")
    for language in WORDS:
        one = given.get(language) if isinstance(given, dict) else None
        if not isinstance(one, dict) or not text(one.get("title")):
            continue
        source = text(one.get("html"), MOST_LIST)
        languages[language] = {
            "title": text(one["title"], 500),
            "summary": text(one.get("summary"), 1000),
            "html": Tidy(picture(sizes_in(source))).written(source),
        }
    if "en" not in languages:
        raise Trouble("it is not in English")

    cover = post.get("cover")
    if isinstance(cover, dict):
        width, height = size(cover.get("width")), size(cover.get("height"))
        name = pictures.find(cover.get("url")) if width and height else None
        cover = name and {"name": name, "width": width, "height": height,
                          "says": text(cover.get("description"), 1000)}
    tags = post.get("tags")
    return {
        "slug": slug,
        "kind": "news" if post.get("kind") == "news" else "blog",
        "date": moment.astimezone(datetime.timezone.utc).isoformat(timespec="seconds"),
        "author": "" if post.get("byTeam") is True else text(post.get("author"), 100),
        "tags": [text(tag, 60) for tag in tags if text(tag)] if isinstance(tags, list) else [],
        "free": post.get("freeToShare") is True,
        "cover": cover or None,
        "languages": languages,
    }


def sizes_in(source):
    """The width and height the hub says of each picture of a text."""
    found = {}

    class Look(HTMLParser):
        def handle_starttag(self, tag, attrs):
            given = dict(attrs)
            width, height = given.get("width") or "", given.get("height") or ""
            if tag == "img" and re.fullmatch(r"\d{1,5}", width) and re.fullmatch(r"\d{1,5}", height):
                found[given.get("src")] = (int(width), int(height))

    look = Look(convert_charrefs=True)
    look.feed(source)
    look.close()
    return found


def kept_in(folder):
    file = folder / "posts.json"
    return json.loads(file.read_text(encoding="utf-8")) if file.is_file() else []


def take(folder, hub):
    folder.mkdir(parents=True, exist_ok=True)
    kept = kept_in(folder)
    before = {post["slug"]: post for post in kept}
    try:
        said = json.loads(ask(f"{hub}/blog/posts.json", "application/json", MOST_LIST))
    except ValueError:
        raise Trouble("The hub did not answer with its posts") from None
    if not isinstance(said, dict) or said.get("version") != FORMAT or not isinstance(said.get("posts"), list):
        raise Trouble("The hub answered with something else than the posts this program knows")
    pictures = Pictures(folder, hub)
    posts = {}
    for one in said["posts"]:
        try:
            post = read_post(one, pictures)
        except Trouble as reason:
            slug = one.get("slug") if isinstance(one, dict) else None
            post = before.get(slug) if isinstance(slug, str) else None
            note(f"A post cannot be shown: {reason}" + (". The site keeps the one it has" if post else ""))
            if not post:
                continue
            # Its pictures stay with it.
            for name in re.findall(r"/news/media/([0-9a-f-]{36})-", json.dumps(post)):
                pictures.used |= {f"{name}-large.webp", f"{name}-small.webp"}
            if post["cover"]:
                name = post["cover"]["name"]
                pictures.used |= {f"{name}-large.webp", f"{name}-small.webp"}
        posts.setdefault(post["slug"], post)
    if not posts and kept:
        raise Trouble("The hub says that it has no post")
    data = json.dumps(list(posts.values()), ensure_ascii=False, indent=1).encode()
    file = folder / "posts.json"
    if not file.is_file() or file.read_bytes() != data:
        replace(file, data)
        note(f"Posts of the hub: {len(posts)}")
    pictures.sweep()


# ---- What the site shows -------------------------------------------------------------------------

HOLE = re.compile(r"\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}")
PART = re.compile(r"\{\{#(\w+)\}\}\n?(.*?)\{\{/\1\}\}\n?", re.S)


def fill(page, values):
    """Fills the places of a page: {{word}}, {{{html}}}, and {{#part}}…{{/part}}, which is there as many
    times as there are such things, or not at all."""

    def known(name):
        if name not in values:
            raise NoPlace(f"nothing is called {name}")
        return values[name]

    def part(match):
        found = known(match[1])
        many = found if isinstance(found, list) else [found] if found else []
        return "".join(fill(match[2], {**values, **(one if isinstance(one, dict) else {})}) for one in many)

    def hole(match):
        value = str(known(match[1] or match[2]))
        # What was written in a post is never taken for a place to fill.
        return (value if match[1] else html.escape(value)).replace("{{", "&#123;&#123;")

    return HOLE.sub(hole, PART.sub(part, page))


def day_of(post):
    """The day it was in Paris: the hour the hub publishes at."""
    moment = datetime.datetime.fromisoformat(post["date"])
    try:
        return moment.astimezone(zoneinfo.ZoneInfo("Europe/Paris")).date()
    except zoneinfo.ZoneInfoNotFoundError:
        return moment.date()


def day_in(language, day):
    if language == "ja":
        return f"{day.year}年{day.month}月{day.day}日"
    month = MONTHS[language].split()[day.month - 1]
    if language == "fr":
        return f"{'1er' if day.day == 1 else day.day} {month} {day.year}"
    return f"{month} {day.day}, {day.year}"


def article(post, language, both, others):
    """What the page has for one language of a post."""
    words, said, cover = WORDS[language], post["languages"][language], post["cover"]
    licence = f'<a href="{LICENCE}" rel="license noopener">CC BY 4.0</a>'
    return {
        "language": language,
        # With two languages in the page, the site shows the one of the visitor.
        "block": [{"hidden": " hidden" if language != "en" else ""}] if both else [],
        "kind": words[post["kind"]],
        "day": day_of(post).isoformat(),
        "day_words": day_in(language, day_of(post)),
        "title": said["title"],
        "by": words["by"] + (post["author"] or words["team"]),
        "cover": [{"picture": shown(cover["name"], cover["width"], cover["height"], cover["says"], True)}]
        if cover else [],
        "html": said["html"],
        "tags": [{"words": " · ".join(post["tags"])}] if post["tags"] else [],
        "free": [{"licence": html.escape(words["free"], quote=False).replace("&lt;&gt;", licence)}]
        if post["free"] else [],
        "others": [{"address": address, "in": other, "read": WORDS[other]["read"]} for other, address in others],
    }


def preview_of(post, folder):
    """The picture of a link to the post."""
    cover = post["cover"]
    if not cover:
        return {"preview": f"{SITE}/assets/img/og-image.jpg", "preview_width": 1200, "preview_height": 630}
    width, height, which = cover["width"], cover["height"], "large"
    if (folder / "pictures" / f"{cover['name']}-large.webp").stat().st_size > MOST_PREVIEW:
        ratio, which = min(1, SMALL_SIDE / max(width, height)), "small"
        width, height = round(width * ratio), round(height * ratio)
    return {"preview": f"{SITE}/news/media/{cover['name']}-{which}.webp",
            "preview_width": width, "preview_height": height}


def pages_of(post, page, folder):
    """The pages of a post: English and French share one, and Japanese has its own, next to it."""
    address = f"/news/{post['slug']}/"
    languages = post["languages"]
    both, japanese = "fr" in languages, "ja" in languages
    groups = [(address, ["en", "fr"] if both else ["en"], [("ja", f"{address}ja/")] if japanese else [])]
    if japanese:
        groups.append((f"{address}ja/", ["ja"], [("en", f"{address}?lang=en")]
                       + ([("fr", f"{address}?lang=fr")] if both else [])))
    for where, here, others in groups:
        first = languages[here[0]]
        yield where, fill(page, {
            "title": first["title"],
            "title_en": first["title"],
            "title_fr": languages[here[-1]]["title"],
            "summary": first["summary"] or first["title"],
            "url": SITE + where,
            "published": post["date"],
            **preview_of(post, folder),
            "articles": [article(post, one, both and one != "ja", others) for one in here],
        })


def card_of(post):
    """A post in the lists of the site (assets/js/site.js)."""
    english, french, cover = post["languages"]["en"], post["languages"].get("fr"), post["cover"]
    card = {"url": f"/news/{post['slug']}/", "kind": post["kind"], "date": day_of(post).isoformat(),
            "title": english["title"], "summary": english["summary"]}
    if french:
        card |= {"title_fr": french["title"], "summary_fr": french["summary"]}
    if cover:
        ratio = min(1, SMALL_SIDE / max(cover["width"], cover["height"]))
        card["cover"] = {"src": f"/news/media/{cover['name']}-small.webp",
                         "w": round(cover["width"] * ratio), "h": round(cover["height"] * ratio)}
    return card


def write(folder, site):
    posts, news = kept_in(folder), site / "news"
    template = news / ".post.html"
    if not posts:
        return
    if not template.is_file():
        note("This version of the site has no page for the posts of the hub")
        return
    page = template.read_text(encoding="utf-8")
    if MARK not in page or "{{{html}}}" not in page:
        raise NoPlace("it has no place for the text, or not the mark of a post")

    cards, pages = [], {}
    for post in posts:
        there = news / post["slug"] / "index.html"
        if there.parent.exists() and MARK not in (there.read_text(encoding="utf-8") if there.is_file() else ""):
            note(f"A post is left out: the site has a page of its own at news/{post['slug']}/")
            continue
        pages |= dict(pages_of(post, page, folder))
        cards.append((post["date"], card_of(post)))

    for address, content in pages.items():
        file = site / address.strip("/") / "index.html"
        file.parent.mkdir(parents=True, exist_ok=True)
        replace(file, content.encode())
    media = news / "media"
    media.mkdir(exist_ok=True)
    for picture in (folder / "pictures").glob("*.webp"):
        if not (media / picture.name).exists():
            os.link(picture, media / picture.name)

    # The posts the site has by itself stay in its list, unless the hub has the same.
    listed = news / "posts.json"
    try:
        own = json.loads(listed.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        own = []
    taken = {card["url"] for _, card in cards}
    cards += [(str(card.get("date")), card) for card in own if card.get("url") not in taken]
    cards.sort(key=lambda one: (one[0], one[1]["url"]), reverse=True)
    replace(listed, (json.dumps([card for _, card in cards], ensure_ascii=False, indent=2) + "\n").encode())

    sitemap = site / "sitemap.xml"
    if sitemap.is_file():
        lines = sitemap.read_text(encoding="utf-8")
        new = [f"  <url><loc>{SITE}{address}</loc></url>\n" for address in pages
               if f"<loc>{SITE}{address}</loc>" not in lines]
        replace(sitemap, lines.replace("</urlset>", "".join(new) + "</urlset>").encode())


def main(arguments):
    if len(arguments) != 3 or arguments[0] not in ("take", "write"):
        sys.exit(__doc__)
    what, folder, other = arguments
    try:
        if what == "take":
            take(Path(folder), other.rstrip("/"))
        else:
            write(Path(folder), Path(other))
    except NoPlace as place:
        note(f"news/.post.html cannot be filled: {place}")
        sys.exit(DOES_NOT_FIT)
    except (Trouble, OSError, http.client.HTTPException) as reason:
        sys.exit(f"{type(reason).__name__}: {reason}")


if __name__ == "__main__":
    main(sys.argv[1:])
