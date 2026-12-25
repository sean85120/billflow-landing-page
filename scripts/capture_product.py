"""Run the real 請款通 dashboard on made-up slips and save the page's product images.

Needs a checkout of construction-invoice-ocr with a venv holding
requirements-deploy.txt, httpx and playwright, plus LibreOffice for the 請款單.
Every name, number and price below is invented. Only loopback URLs are accepted.

  <venv>/bin/python scripts/capture_product.py --app <checkout>/quote-integrator \
      --fonts node_modules/@expo-google-fonts --out src/assets/product
"""

from __future__ import annotations

import argparse
import io
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx
import pypdfium2
from PIL import Image, ImageChops, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

PROJECT = "D115-08"
USER = "demo"
CLOSING = "2026/11/30"
PRICES = """貨品編號,項目,規格,單價,換算依據
BAA11-00000,鋼筋續接器 #11,組,190,
BAA10-00000,鋼筋續接器 #10,組,160,
BAA10-00001,鋼筋續接器 #10-單車牙,組,160,
BAA08-00000,鋼筋續接器 #8,組,120,
BAA08-00001,鋼筋續接器 #8-單車牙,組,120,
BBB10-00000,錨錠續接器 #10 T頭,組,110,
BBB08-00000,錨錠續接器 #8 T頭,組,95,
BFR15-00000,運費補貼（不足15噸）,噸,400,
"""
SLIPS = [
    ("10427", "115/11/04", "3F A區柱", [("10", "full", "3.6", 48), ("10", "half", "2.4", 36), ("8", "t", "1.8", 24)]),
    ("10431", "115/11/07", "3F B區梁", [("8", "full", "4.2", 60), ("8", "half", "2.8", 40), ("11", "full", "5.0", 18)]),
    ("10436", "115/11/12", "4F A區柱", [("10", "full", "3.6", 52), ("10", "t", "2.0", 20)]),
    ("10440", "115/11/18", "4F C區牆", [("10", "full", "3.6", 44), ("8", "full", "3.2", 56), ("8", "half", "2.4", 30)]),
]
TICKETS = [
    ("115/11/07", ["10427", "10431"], 20480, 7940),
    ("115/11/12", ["10436"], 23310, 7930),
]
DRAFT = "10440"
SUBTOTAL, TAX, TOTAL = 37364, 1868, 39232


class Pen:
    def __init__(self, fonts: Path, size: tuple[int, int]) -> None:
        self.image = Image.new("RGB", size, "white")
        self.draw = ImageDraw.Draw(self.image)
        self.print_face = str(next(fonts.glob("noto-sans-tc/500Medium/*.ttf")))
        self.hand_face = str(next(fonts.glob("iansui/400Regular/*.ttf")))

    def text(self, x: int, y: int, text: str, size: int, hand: bool = False) -> None:
        face = ImageFont.truetype(self.hand_face if hand else self.print_face, size)
        self.draw.text((x, y), text, fill="#14235a" if hand else "#111111", font=face)

    def line(self, *xy: int, width: int = 3) -> None:
        self.draw.line(xy, fill="#111111", width=width)


def symbol(pen: Pen, kind: str, x0: int, x1: int, y: int) -> None:
    def arrow(x: int, way: int) -> None:
        pen.line(x, y, x - way * 36, y - 24, width=3)
        pen.line(x, y, x - way * 36, y + 24, width=3)

    pen.line(x0, y, x1, y)
    if kind in ("full", "half"):
        arrow(x1, 1)
    if kind == "full":
        arrow(x0, -1)
    if kind == "t":
        pen.draw.rectangle((x0, y - 20, x0 + 14, y + 20), fill="#111111")


def slip_page(fonts: Path, no: str, date: str, floor: str, lines: list) -> Image.Image:
    pen = Pen(fonts, (1650, 1160))
    pen.text(640, 60, "施工驗收單", 66)
    pen.text(1240, 78, f"NO.{no}", 46)
    pen.text(110, 190, "工程名稱：示範河岸住宅新建工程", 36)
    pen.text(110, 262, f"簽收日期：{date}", 40)
    pen.text(860, 262, f"施工樓層：{floor}", 40)
    xs = [100, 250, 880, 1080, 1290, 1550]
    top, head, step = 350, 80, 96
    bottom = top + head + step * 5
    for i in range(7):
        y = top if i == 0 else top + head + step * (i - 1)
        pen.line(xs[0], y, xs[-1], y)
    for x in xs:
        pen.line(x, top, x, bottom)
    for x, label in ((130, "號數"), (262, "品名"), (930, "尺寸"), (1135, "數量"), (1370, "備註")):
        pen.text(x, top + 16, label, 38)
    for i, (size, kind, length, qty) in enumerate(lines):
        y = top + head + step * i
        pen.text(135, y + 22, f"#{size}", 42)
        symbol(pen, kind, 510, 730, y + step // 2)
        pen.text(935, y + 16, length, 50, hand=True)
        pen.text(1140, y + 16, str(qty), 50, hand=True)
    pen.text(110, bottom + 50, "工地簽收：", 40)
    pen.text(330, bottom + 36, "示範工務所", 56, hand=True)
    return pen.image


def ticket_page(fonts: Path, date: str, slips: list[str], total: int, empty: int) -> Image.Image:
    pen = Pen(fonts, (1650, 2000))
    pen.text(690, 70, "地磅單", 66)
    rows = [("日期", date), ("簽單單號", " ".join(slips)), ("總重", f"{total} kg"), ("空重", f"{empty} kg"), ("淨重", f"{total - empty} kg")]
    for i, (label, value) in enumerate(rows):
        y = 230 + i * 92
        pen.text(400, y, label, 44)
        pen.text(760, y, value, 48)
        pen.line(380, y + 76, 1270, y + 76, width=2)
    return pen.image


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def ok(res: httpx.Response) -> httpx.Response:
    if res.status_code >= 400:
        raise SystemExit(f"{res.request.url} -> {res.status_code} {res.text[:300]}")
    return res


def roc_to_ad(text: str) -> str:
    year, month, day = text.split("/")
    return f"{int(year) + 1911}/{month}/{day}"


def seed(client: httpx.Client, scan: Path) -> bytes:
    api = f"/api/projects/{PROJECT}"
    ok(client.post("/api/projects", json={"code": PROJECT, "name": "示範河岸住宅新建工程", "short": "示範營造", "issuer": "示範續接有限公司", "tax_id": "12345678", "tel": "02-0000-0000", "fax": ""}))
    ok(client.post(f"{api}/pricing/import", files={"file": ("price.csv", PRICES.encode(), "text/csv")}))
    ok(client.post(f"{api}/uploads", files={"file": (scan.name, scan.read_bytes(), "application/pdf")}))
    deadline = time.monotonic() + 900
    while (job := ok(client.get(f"{api}/uploads")).json()["jobs"][0])["status"] not in ("completed", "failed"):
        if time.monotonic() > deadline:
            raise SystemExit("OCR timed out")
        time.sleep(2)
    if job["status"] == "failed":
        raise SystemExit(f"OCR failed: {job['error']}")
    queue = ok(client.get(f"{api}/review")).json()
    slips = {s["page_no"]: s for s in queue["slips"]}
    print("OCR", [(s["slip_no"], s["suggested_date"], [(n["size"], n["symbol_key"], n["qty"]) for n in s["lines"]]) for s in slips.values()])
    for page, (no, date, floor, lines) in enumerate(SLIPS, start=1):
        if no == DRAFT:
            continue
        body = {"mark": "Y", "slip_no": no, "slip_date": roc_to_ad(date), "floor": floor, "doc_no": "", "lines": [{"row_no": i, "size": f"#{s}", "symbol_key": k, "length_m": float(m), "qty": q} for i, (s, k, m, q) in enumerate(lines, start=1)]}
        ok(client.put(f"{api}/review/slips/{slips[page]['id']}", json=body))
    for ticket, (date, nos, total, empty) in zip(sorted(queue["tickets"], key=lambda t: t["page_no"]), TICKETS, strict=True):
        ok(client.put(f"{api}/review/tickets/{ticket['id']}", json={"mark": "Y", "ticket_date": roc_to_ad(date), "slip_nos": ",".join(nos), "total_kg": total, "empty_kg": empty, "net_kg": total - empty}))
    print("posted", ok(client.post(f"{api}/review/post")).json())
    summary = ok(client.get(f"{api}/ledger", params={"closing": CLOSING})).json()["summary"]
    got = (summary["subtotal"], summary["tax"], summary["total"])
    if got != (SUBTOTAL, TAX, TOTAL):
        raise SystemExit(f"totals {got} != {(SUBTOTAL, TAX, TOTAL)}")
    print("totals", got)
    return ok(client.post(f"{api}/export/billing", json={"closing": CLOSING, "owner": "示範營造"})).content


def save(png: bytes, target: Path) -> None:
    Image.open(io.BytesIO(png)).convert("RGB").save(target, quality=86, method=6)


def shoot(base: str, password: str, out: Path) -> None:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 1360, "height": 860}, device_scale_factor=2, locale="zh-TW")
        page.goto(f"{base}/login")
        page.fill("#login-username", USER)
        page.fill("#login-password", password)
        page.click("button[type=submit]")
        page.wait_for_url(lambda url: "/login" not in url)
        for name, width, height, review_top in (("", 1360, 756, 0), ("-phone", 430, 900, 560)):
            page.set_viewport_size({"width": width, "height": height})
            page.goto(f"{base}/review?project={PROJECT}")
            page.locator("#review-list .review-card").first.wait_for()
            page.wait_for_function("() => [...document.images].every(i => i.complete && i.naturalWidth)")
            page.evaluate("y => window.scrollTo(0, y)", review_top)
            save(page.screenshot(), out / f"review{name}.webp")
            page.goto(f"{base}/ledger?project={PROJECT}")
            page.fill("#closing-input", CLOSING)
            page.keyboard.press("Enter")
            page.locator("#ledger-table .tabulator-row").first.wait_for()
            page.wait_for_timeout(1000)
            page.evaluate("() => document.activeElement.blur()")
            save(page.screenshot(), out / f"ledger{name}.webp")
        browser.close()


def statement(xlsx: bytes, fonts: Path, work: Path, out: Path) -> None:
    kai = next(fonts.glob("lxgw-wenkai-tc/400Regular/*.ttf")).resolve().parent
    conf = work / "fonts.conf"
    conf.write_text(f'<?xml version="1.0"?><fontconfig><include>/etc/fonts/fonts.conf</include><dir>{kai}</dir><match target="pattern"><test name="family"><string>標楷體</string></test><edit name="family" mode="assign" binding="strong"><string>LXGW WenKai TC</string></edit></match></fontconfig>')
    book = work / "statement.xlsx"
    book.write_bytes(xlsx)
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(work), str(book)], check=True, env={**os.environ, "FONTCONFIG_FILE": str(conf)}, stdout=subprocess.DEVNULL)
    pdf = pypdfium2.PdfDocument(work / "statement.pdf")
    for index in range(len(pdf)):
        image = pdf[index].render(scale=2.6).to_pil().convert("RGB")
        box = ImageChops.difference(image, Image.new("RGB", image.size, "white")).getbbox()
        if box:
            pad = 40
            image.crop((box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad)).save(out / f"statement-{index + 1}.webp", quality=88, method=6)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--app", type=Path, required=True)
    ap.add_argument("--fonts", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()
    app, out = args.app.resolve(), args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="capture-"))
    password = os.urandom(12).hex()
    env = {**os.environ, "CAPTURE_PASSWORD": password}
    db = work / "system.db"
    pages = [slip_page(args.fonts, *slip) for slip in SLIPS] + [ticket_page(args.fonts, *t) for t in TICKETS]
    scan = work / "115年11月簽單.pdf"
    pages[0].save(scan, save_all=True, append_images=pages[1:], resolution=150)
    subprocess.run([sys.executable, "dashboard_cli.py", "user-add", "--db", str(db), "--username", USER, "--password-env", "CAPTURE_PASSWORD"], cwd=app, env=env, check=True)
    port = free_port()
    base = f"http://127.0.0.1:{port}"
    server = subprocess.Popen([sys.executable, "dashboard_cli.py", "--db", str(db), "--port", str(port)], cwd=app)
    try:
        with httpx.Client(base_url=base, headers={"Origin": base}, timeout=120, trust_env=False) as client:
            for _ in range(60):
                try:
                    if client.get("/healthz").status_code == 200:
                        break
                except httpx.TransportError:
                    pass
                time.sleep(0.5)
            client.post("/login", data={"username": USER, "password": password})
            if not client.cookies:
                raise SystemExit("login failed")
            xlsx = seed(client, scan)
        shoot(base, password, out)
        statement(xlsx, args.fonts, work, out)
    finally:
        server.terminate()
        server.wait()
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
