"""Exercise the directory and Denison Online on the dev server or built preview."""
import argparse
import json
import subprocess
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright


def routes(request, root, web):
    licenses = request.get(root + "licenses.txt")
    assert licenses.status == 200
    assert licenses.body() == b"\n".join(Path(path).read_bytes() for path in ("LICENSE", "node_modules/three/LICENSE"))
    assert request.get(root + "denison/tour.bin").status == 404
    for alias in ("denison/", "denison/index.html"):
        r = request.get(root + alias + "?ref=map", max_redirects=0)
        assert r.status == 308 and r.headers["location"] in ("/denison?ref=map", root + "denison?ref=map")
    assert request.get(root + "denison/chapel/").status == 404
    manifest = json.loads((web / ".cloudflare-files.json").read_bytes())
    for name, digest in manifest.items():
        path = "" if name == "index.html" else "/" + name
        # Vite preview sets Content-Encoding on GLBs. Compare the actual wire
        # bytes before browser decompression against the staged gzip digests.
        url = root + "denison" + path
        with urlopen(url, timeout=20) as r:
            assert r.status == 200 and r.url == url, name
            data = r.read()
        if not path:
            base = b'<base href="/denison/">'
            assert data.count(base) == 1
            data = data.replace(base, b"")
        assert sha256(data).hexdigest() == digest, name
    chapel = request.get(root + "denison/Swasey-Chapel")
    assert sha256(chapel.body()).hexdigest() == manifest["Swasey-Chapel.html"]
    print(len(manifest), "staged files matched, including both chapel routes", flush=True)


def listing(page, path):
    return page.locator(f'#results li:has(.name[href="{path}"])')


def hrefs(links):
    return links.evaluate_all("links => links.map(link => link.getAttribute('href'))")


def check_brand(page, root, controls):
    home = page.get_by_role("link", name="See My University", exact=True)
    assert home.evaluate("link => link.href") == root
    assert home.locator("img").evaluate("img => img.naturalWidth > 0")
    icon = page.locator('head link[rel="icon"][type="image/svg+xml"]')
    assert icon.get_attribute("href") == home.locator("img").get_attribute("src")
    school = page.locator(".school-mark")
    logo = school.locator('img[alt="Denison"]')
    if logo.count():
        assert logo.evaluate("img => img.naturalWidth > 0")
    else:
        assert school.inner_text() == "Denison"
    left, right = home.bounding_box(), school.bounding_box()
    assert left["x"] >= 0 and left["x"] + left["width"] <= right["x"]
    assert right["width"] > 0 and right["x"] + right["width"] < page.locator(controls).bounding_box()["x"]
    return logo.get_attribute("src") if logo.count() else None


def review(browser, root, output):
    schools = json.loads(subprocess.check_output(
        ["bun", "-e", "import {universities} from './universities.js'; console.log(JSON.stringify(universities))"],
        cwd=Path(__file__).resolve().parent,
    ))
    maps = [school["map"] for school in schools]
    destinations = []
    for school in schools:
        destinations.append(school["map"])
        if school.get("detail") and school.get("landmark"):
            destinations.append(school["detail"])
    errors = []
    page = browser.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.goto(root)
    page.wait_for_selector(".name")
    icon = page.locator('head link[rel="icon"][type="image/svg+xml"]')
    assert icon.get_attribute("href") == page.locator("header .brand img").get_attribute("src")
    assert page.locator('head link[rel="icon"][href="/favicon.ico"]').count() == 1
    assert page.locator("h1").inner_text() == "Explore campuses in 3D"
    assert hrefs(page.locator("#results .name:visible")) == maps
    denison = listing(page, "/denison")
    assert denison.locator(".open").evaluate("el => getComputedStyle(el).backgroundColor") == "rgb(35, 35, 35)"
    assert page.locator("#count").evaluate("el => getComputedStyle(el).backgroundColor") == "rgb(197, 189, 181)"
    assert not page.locator(".hero img").count()
    assert not page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('.glb'))")
    toggle = page.locator("#explore summary")
    cards = page.locator("#destinations a")
    toggle.hover()
    cards.first.wait_for(state="visible")
    assert not toggle.evaluate("el => el === document.activeElement")
    button = toggle.bounding_box()
    menu = page.locator("#destinations").bounding_box()
    page.mouse.move(button["x"] + 5, (button["y"] + button["height"] + menu["y"]) / 2)
    page.wait_for_timeout(350)
    assert cards.first.is_visible()
    cards.first.hover()
    cards.last.hover()
    page.mouse.move(2, 2)
    cards.first.wait_for(state="hidden", timeout=2000)
    toggle.hover()
    page.keyboard.press("Escape")
    assert cards.first.is_hidden()
    page.mouse.move(2, 2)
    toggle.press("Enter")
    assert hrefs(cards) == destinations
    page.keyboard.press("Tab")
    assert cards.first.evaluate("link => link === document.activeElement")
    page.keyboard.press("Escape")
    assert cards.first.is_hidden()
    assert toggle.evaluate("el => el === document.activeElement")
    toggle.click()
    assert cards.first.is_visible()
    cards.last.hover()
    page.mouse.move(2, 2)
    cards.first.wait_for(state="hidden", timeout=2000)
    toggle.hover()
    toggle.click()
    toggle.click()
    assert cards.first.is_visible()
    page.mouse.click(2, 2)
    assert cards.first.is_hidden()
    for w, h in [(320, 568), (390, 844), (720, 860), (768, 1024), (912, 700), (1280, 720), (1440, 900)]:
        page.set_viewport_size(dict(width=w, height=h))
        toggle.hover()
        cards.first.wait_for(state="visible")
        page.wait_for_function("Array.from(document.querySelectorAll('#destinations img')).every(img => img.naturalWidth)")
        page.wait_for_timeout(220)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), w
        assert page.locator("#destinations").evaluate("el => el.scrollWidth <= el.clientWidth"), w
        page.screenshot(path=output / f"navigation-{w}.png", full_page=True)
        page.mouse.move(2, 2)
        cards.first.wait_for(state="hidden", timeout=2000)
        for view in ("grid", "list"):
            page.click("#" + view)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (w, view)
            assert denison.locator(".open").is_visible()
            page.screenshot(path=output / f"{view}-{w}.png", full_page=True)
    toggle.hover()
    page.keyboard.press("/")
    assert cards.first.is_hidden()
    page.keyboard.type("no matches")
    assert page.locator("#empty").is_visible()
    page.click("#empty button")
    page.fill('input[type="search"]', "OHIO granville")
    assert denison.locator(".name").is_visible()
    assert not page.locator("#saved, .save, footer").count()
    page.click("#about")
    for path in maps:
        assert page.locator(f'#project a[href="{path}/licenses.txt"]').is_visible(), path
    page.keyboard.press("Escape")
    denison.locator(".preview").click()
    page.wait_for_selector("#reset")
    canvas = page.locator("canvas")
    page.wait_for_timeout(400)
    original = Image.open(BytesIO(canvas.screenshot())).convert("RGB")

    def difference():
        current = Image.open(BytesIO(canvas.screenshot())).convert("RGB")
        return sum(ImageStat.Stat(ImageChops.difference(original, current)).mean) / 3

    canvas.press("ArrowRight")
    canvas.blur()
    page.wait_for_timeout(300)
    assert difference() > 3
    page.click("#reset")
    page.wait_for_timeout(300)
    assert difference() < .01
    daylight = page.get_by_role("radio", name="Daylight")
    golden = page.get_by_role("radio", name="Golden hour")
    blue = page.get_by_role("radio", name="Blue hour")
    assert daylight.is_checked()
    golden.click()
    assert golden.is_checked()
    page.wait_for_timeout(300)
    assert difference() > 2
    page.locator("#viewer").screenshot(path=output / "preview-golden.png")
    golden.press("ArrowRight")
    assert blue.is_checked()
    page.wait_for_timeout(300)
    assert difference() > 2
    visit = page.get_by_role("link", name="Visit landmark")
    assert visit.get_attribute("href") == "/denison/Swasey-Chapel.html"
    viewer = page.locator("#viewer")
    assert viewer.get_by_role("group", name="Time of day").is_visible()
    assert viewer.get_by_text("Time of day", exact=True).count() == 0
    for w, h in [(1440, 900), (1024, 680), (844, 390), (568, 320), (390, 844), (320, 568)]:
        page.set_viewport_size(dict(width=w, height=h))
        hint = viewer.get_by_text("Drag to rotate").bounding_box()
        reset = viewer.get_by_role("button", name="Reset view").bounding_box()
        close = viewer.get_by_role("button", name="Close preview").bounding_box()
        assert hint["y"] >= close["y"] + close["height"], w
        assert hint["x"] <= close["x"] + close["width"] / 2 <= hint["x"] + hint["width"], w
        assert visit.bounding_box()["x"] + visit.bounding_box()["width"] <= reset["x"], w
        assert viewer.evaluate("el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight"), w
        viewer.screenshot(path=output / f"preview-{w}.png")
    page.set_viewport_size(dict(width=1440, height=900))
    page.click("#viewer button.close")
    denison.locator(".open").click()
    page.wait_for_selector("body.ready", state="attached", timeout=60000)
    assert page.url == root + "denison"
    for width, height in [(320, 568), (390, 844), (768, 1024), (1440, 900)]:
        page.set_viewport_size(dict(width=width, height=height))
        map_logo = check_brand(page, root, ".search")
        header = page.locator("header").bounding_box()
        modes = page.locator("nav").bounding_box()
        assert (header["x"] + header["width"] < modes["x"]
                or header["y"] + header["height"] < modes["y"])
        page.screenshot(path=output / f"map-header-{width}.png",
                        clip=dict(x=0, y=0, width=min(width, 820), height=120))
    page.screenshot(path=output / "denison.png")
    page.click("#walk")
    page.click("#exitwalk")
    page.click("#tour")
    page.wait_for_function("document.querySelector('#seek').valueAsNumber > 0")
    page.focus("canvas")
    page.keyboard.down("Space")
    assert page.get_attribute("#play", "aria-label") == "Play"
    page.keyboard.down("Space")
    page.keyboard.up("Space")
    assert page.get_attribute("#play", "aria-label") == "Play"
    page.press("#leave", "Space")
    assert page.get_attribute("body", "data-mode") == "explore"
    page.fill("#query", "Swasey Chapel")
    page.locator("#list button").first.click()
    assert page.locator("#chapel").get_attribute("href") == "./Swasey-Chapel.html"
    page.click("#chapel")
    page.wait_for_selector("body.ready", state="attached")
    assert page.url == root + "denison/Swasey-Chapel.html"
    for width, height in [(1440, 900), (390, 844), (320, 568)]:
        page.set_viewport_size(dict(width=width, height=height))
        assert check_brand(page, root, "header nav") == map_logo
        page.screenshot(path=output / f"chapel-header-{width}.png",
                        clip=dict(x=0, y=0, width=min(width, 530), height=114))
    page.click(".site-home")
    page.wait_for_url(root)
    page.close()

    phone = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
    phone.on("pageerror", lambda error: errors.append(str(error)))
    phone.goto(root)
    phone.wait_for_selector(".name")
    assert hrefs(phone.locator("#results .name:visible")) == maps
    phone.tap("#explore summary")
    assert hrefs(phone.locator("#destinations a:visible")) == destinations
    phone.tap("#explore summary")
    assert phone.locator("#destinations a").first.is_hidden()
    phone.screenshot(path=output / "directory-mobile.png", full_page=True)
    phone.fill('input[type="search"]', "no matches")
    assert not phone.locator("#results li:visible").count()
    for school in schools:
        phone.fill('input[type="search"]', school["location"])
        row = listing(phone, school["map"])
        assert row.is_visible()
        assert row.locator(".name").inner_text() == school["name"]
        assert row.locator(".preview").is_visible() == bool(school.get("preview"))
        assert row.locator(".open").get_attribute("href") == school["map"]
    phone.fill('input[type="search"]', "Denison")
    phone.tap("#grid")
    mobile_denison = listing(phone, "/denison")
    mobile_denison.locator(".open").tap()
    phone.wait_for_selector("body.ready", state="attached", timeout=60000)
    assert phone.url == root + "denison"
    phone.tap(".site-home")
    phone.wait_for_url(root)
    mobile_denison.get_by_role("button", name="3D preview").tap()
    phone.get_by_role("radio", name="Golden hour").tap()
    assert phone.get_by_role("radio", name="Golden hour").is_checked()
    phone.get_by_role("link", name="Visit landmark").tap()
    phone.wait_for_url(root + "denison/Swasey-Chapel.html")
    phone.close()
    fallback = browser.new_page()
    fallback.route("**/*.glb", lambda route: route.abort())
    fallback.goto(root)
    listing(fallback, "/denison").locator(".preview").click()
    fallback.wait_for_selector("#stage canvas", state="detached")
    fallback.wait_for_function("document.querySelector('#stage img')?.naturalWidth > 0")
    assert fallback.locator("#lighting").is_hidden()
    assert fallback.locator("#reset").is_hidden()
    assert fallback.get_by_text("Drag to rotate").is_hidden()
    assert fallback.locator("#detail").is_visible()
    fallback.close()
    assert not errors, errors
    print("Directory, school licenses, preview, map, walk, tour and chapel passed.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("root", nargs="?", default="http://127.0.0.1:14292/")
    cli.add_argument("--web", type=Path, default=Path("schools/denison"), help="Denison Online web directory")
    args = cli.parse_args()
    root = args.root.rstrip("/") + "/"
    output = Path("work/review") / root.rstrip("/").split("/")[-1].replace(":", "-")
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        request = playwright.request.new_context()
        routes(request, root, args.web)
        request.dispose()
        browser = playwright.chromium.launch(channel="chrome", args=["--enable-gpu"])
        review(browser, root, output)
        browser.close()
