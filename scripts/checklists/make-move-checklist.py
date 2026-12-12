"""
Printable move-in & move-out inspection checklist (D-086), written to
public/downloads/move-in-move-out-inspection-checklist.pdf and linked from the
move-out and move-in checklist pages.

Rooms and items come from the move-out use case in src/lib/use-cases.ts, which a unit test keeps equal to the
built-in template in src/domain/templates.ts; tests/unit/server/checklist-download.test.ts checks this PDF lists them
too. Statuses, severities and change labels are the app's own (src/domain/labels.ts, D-080). Signatures are by hand.
No legal claims about deposits or local law.

Run from the repository root after changing the rooms, items or wording, and commit the PDF:
    pip install reportlab   # once, any recent version
    python3 scripts/checklists/make-move-checklist.py

Text streams are left uncompressed so the test can read the item labels, and the output is invariant (no
timestamps or random ids), so an unchanged checklist rebuilds byte for byte.
"""

import json
import os
import subprocess
import sys

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import landscape, letter
from reportlab.pdfgen import canvas

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "downloads", "move-in-move-out-inspection-checklist.pdf")
LOGO = os.path.join(ROOT, "public", "logo.png")
PAGE_URL = "inspectalk.app/move-out-inspection-checklist"
TITLE = "Move-in & move-out inspection checklist"

# Brand palette (src/app/globals.css, D-063).
FOREST = HexColor("#102825")
INK = HexColor("#14766e")
MINT = HexColor("#77ddc4")
MINT_WASH = HexColor("#e6f8f3")
GRAPHITE = HexColor("#172421")
PENCIL = HexColor("#586863")
DRAFT = HexColor("#dbe2de")
DRAFT_SOFT = HexColor("#eef2ef")
WHITE = HexColor("#ffffff")

PAGE_W, PAGE_H = landscape(letter)
MARGIN = 36
CONTENT_W = PAGE_W - 2 * MARGIN
FOOTER_H = 24
BOTTOM = MARGIN + FOOTER_H

# Table columns: item, then move-in (condition, photo, notes), then move-out (condition, photo, change, notes).
COLS = [("item", 120), ("in_cond", 62), ("in_photo", 30), ("in_notes", 150),
        ("out_cond", 62), ("out_photo", 30), ("out_change", 110), ("out_notes", 156)]
assert sum(w for _, w in COLS) == CONTENT_W
COL_X = {}
_x = MARGIN
for _name, _w in COLS:
    COL_X[_name] = (_x, _w)
    _x += _w

ROW_H = 22
ROOM_H = 18
TABLE_HEAD_H = 34
EXTRA_ROOMS = 3
BLANK_ROWS_PER_ROOM = 1
EXTRA_ROOM_ROWS = 5


def load_rooms():
    """Rooms and items of the move-out use case, read from the TypeScript source with Node's type stripping."""
    script = (
        "const m = await import(process.argv[1]);"
        "const u = m.USE_CASES.find((x) => x.slug === 'move-out-inspection-checklist');"
        "console.log(JSON.stringify(u.template.rooms));"
    )
    source = os.path.join(ROOT, "src", "lib", "use-cases.ts")
    out = subprocess.run(["node", "--input-type=module", "-e", script, source], check=True, capture_output=True, text=True)
    rooms = json.loads(out.stdout)
    if not rooms or not all(r["items"] for r in rooms):
        sys.exit("No rooms found in src/lib/use-cases.ts")
    return rooms


class Sheet:
    def __init__(self, path, total_pages):
        self.c = canvas.Canvas(path, pagesize=(PAGE_W, PAGE_H), pageCompression=0, invariant=1)
        self.c.setTitle(TITLE)
        self.c.setAuthor("Inspectalk")
        self.c.setSubject("Free printable room-by-room checklist for apartment and rental unit inspections")
        self.c.setCreator("Inspectalk")
        self.total = total_pages
        self.page = 1
        self.y = PAGE_H - MARGIN

    # Page furniture ---------------------------------------------------------------------------------------------
    def footer(self):
        c = self.c
        c.setStrokeColor(DRAFT)
        c.setLineWidth(0.6)
        c.line(MARGIN, MARGIN + 14, PAGE_W - MARGIN, MARGIN + 14)
        c.setFont("Helvetica", 7.5)
        c.setFillColor(PENCIL)
        c.drawString(MARGIN, MARGIN + 3, f"{TITLE}  ·  Free from Inspectalk  ·  {PAGE_URL}")
        c.drawRightString(PAGE_W - MARGIN, MARGIN + 3, f"Page {self.page} of {self.total or '?'}")

    def new_page(self):
        self.footer()
        self.c.showPage()
        self.page += 1
        self.y = PAGE_H - MARGIN

    def ensure(self, height, table_head=False):
        if self.y - height < BOTTOM:
            self.new_page()
            if table_head:
                self.table_head()

    def finish(self):
        self.footer()
        self.c.save()

    # Text helpers -----------------------------------------------------------------------------------------------
    def wrap(self, text, font, size, width):
        words, lines, line = text.split(), [], ""
        for w in words:
            trial = f"{line} {w}".strip()
            if self.c.stringWidth(trial, font, size) <= width:
                line = trial
            else:
                lines.append(line)
                line = w
        if line:
            lines.append(line)
        return lines

    def para(self, text, x, y, width, font="Helvetica", size=9, leading=12, color=GRAPHITE):
        self.c.setFont(font, size)
        self.c.setFillColor(color)
        for line in self.wrap(text, font, size, width):
            self.c.drawString(x, y, line)
            y -= leading
        return y

    def write_line(self, x, y, width, label):
        c = self.c
        c.setFont("Helvetica", 7.5)
        c.setFillColor(PENCIL)
        c.drawString(x, y + 3, label)
        lx = x + c.stringWidth(label, "Helvetica", 7.5) + 6 if label else x
        c.setStrokeColor(PENCIL)
        c.setLineWidth(0.5)
        c.line(lx, y, x + width, y)

    def box(self, x, y, size=8.5):
        self.c.setStrokeColor(GRAPHITE)
        self.c.setLineWidth(0.7)
        self.c.rect(x, y, size, size, stroke=1, fill=0)

    # Sections -----------------------------------------------------------------------------------------------------
    def cover(self):
        c = self.c
        band = 54
        c.setFillColor(FOREST)
        c.rect(0, PAGE_H - band, PAGE_W, band, stroke=0, fill=1)
        c.drawImage(LOGO, MARGIN, PAGE_H - band + 13, width=28, height=28, mask="auto")
        c.setFillColor(WHITE)
        c.setFont("Helvetica-Bold", 15)
        c.drawString(MARGIN + 38, PAGE_H - band + 21, "Inspectalk")
        c.setFillColor(MINT)
        c.setFont("Helvetica-Bold", 8.5)
        c.drawRightString(PAGE_W - MARGIN, PAGE_H - band + 23, "FREE PRINTABLE CHECKLIST")
        self.y = PAGE_H - band - 30

        c.setFillColor(GRAPHITE)
        c.setFont("Helvetica-Bold", 22)
        c.drawString(MARGIN, self.y, TITLE)
        self.y -= 17
        self.y = self.para(
            "Room by room, for an apartment or rental unit. Fill in the move-in columns when the tenant moves in and "
            "the move-out columns when they leave, so each item's condition sits side by side.",
            MARGIN, self.y, 520, size=10, leading=13, color=PENCIL)
        self.y -= 10

        # Details on the left, how to mark on the right.
        top = self.y
        left_w = 400
        fields = [("Property address", None), ("Unit", None), ("Landlord or manager", None), ("Tenant(s)", None)]
        y = top - 6
        for label, _ in fields:
            self.write_line(MARGIN, y, left_w, label)
            y -= 17
        half = (left_w - 16) / 2
        for phase in ("Move-in", "Move-out"):
            self.write_line(MARGIN, y, half, f"{phase} date")
            self.write_line(MARGIN + half + 16, y, half, "Inspected by")
            y -= 17

        lx = MARGIN + left_w + 28
        lw = PAGE_W - MARGIN - lx
        legend_h = top - y + 10
        c.setFillColor(DRAFT_SOFT)
        c.roundRect(lx, top - legend_h + 12, lw, legend_h, 6, stroke=0, fill=1)
        ty = top - 4
        c.setFillColor(GRAPHITE)
        c.setFont("Helvetica-Bold", 9)
        c.drawString(lx + 12, ty, "How to mark it")
        ty -= 14
        notes = [
            ("Condition", "Circle S for Satisfactory, A for Needs attention, or N for Not inspected and write why."),
            ("Severity", "For anything marked A, write cosmetic, minor, moderate or major in the notes."),
            ("Photo", "Tick the box when you've taken a photo. Writing the photo number helps."),
            ("Change", "At move-out, circle New since move-in, Noted at move-in, Improved or No change."),
        ]
        for head, text in notes:
            c.setFont("Helvetica-Bold", 8)
            c.setFillColor(INK)
            c.drawString(lx + 12, ty, head)
            ty = self.para(text, lx + 66, ty, lw - 78, size=8, leading=10.5, color=GRAPHITE) - 3
        self.y = y - 4

    def table_head(self):
        c = self.c
        y = self.y
        # Group labels.
        in_x = COL_X["in_cond"][0]
        in_w = sum(COL_X[k][1] for k in ("in_cond", "in_photo", "in_notes"))
        out_x = COL_X["out_cond"][0]
        out_w = sum(COL_X[k][1] for k in ("out_cond", "out_photo", "out_change", "out_notes"))
        c.setFillColor(FOREST)
        c.rect(in_x, y - 15, in_w - 2, 15, stroke=0, fill=1)
        c.rect(out_x + 2, y - 15, out_w - 2, 15, stroke=0, fill=1)
        c.setFillColor(MINT)
        c.setFont("Helvetica-Bold", 8)
        c.drawString(in_x + 6, y - 10.5, "MOVE-IN")
        c.drawString(out_x + 8, y - 10.5, "MOVE-OUT")
        # Column labels.
        labels = {"item": "Room and item", "in_cond": "Condition", "in_photo": "Photo", "in_notes": "Notes and severity",
                  "out_cond": "Condition", "out_photo": "Photo", "out_change": "Change since move-in",
                  "out_notes": "Notes and severity"}
        c.setFillColor(PENCIL)
        c.setFont("Helvetica-Bold", 7.5)
        for key, text in labels.items():
            x, _w = COL_X[key]
            pad = 8 if key.startswith("out_cond") else 6
            c.drawString(x + (0 if key == "item" else pad), y - 27, text)
        c.setStrokeColor(GRAPHITE)
        c.setLineWidth(0.8)
        c.line(MARGIN, y - TABLE_HEAD_H + 2, PAGE_W - MARGIN, y - TABLE_HEAD_H + 2)
        self.y -= TABLE_HEAD_H

    def room_row(self, name):
        c = self.c
        y = self.y
        c.setFillColor(MINT_WASH)
        c.rect(MARGIN, y - ROOM_H, CONTENT_W, ROOM_H, stroke=0, fill=1)
        c.setFillColor(FOREST)
        c.setFont("Helvetica-Bold", 9.5)
        if name:
            c.drawString(MARGIN + 6, y - 12.5, name)
        else:
            self.write_line(MARGIN + 6, y - 12.5, 260, "Room")
        self.y -= ROOM_H

    def item_row(self, label):
        c = self.c
        y = self.y
        mid = y - ROW_H / 2 - 3
        c.setFillColor(GRAPHITE)
        c.setFont("Helvetica", 9)
        if not label:
            # None: an "Other" row under a listed room; "": an item line in a room the inspector names.
            c.setStrokeColor(DRAFT)
            c.setLineWidth(0.5)
            c.setFillColor(PENCIL)
            c.setFont("Helvetica", 7.5)
            start = MARGIN + 6
            if label is None:
                c.drawString(start, mid, "Other:")
                start += 26
            c.line(start, mid - 1, MARGIN + COL_X["item"][1] - 8, mid - 1)
        else:
            c.drawString(MARGIN + 6, mid, label)
        for key in ("in_cond", "out_cond"):
            x, w = COL_X[key]
            pad = 8 if key == "out_cond" else 6
            c.setFont("Helvetica-Bold", 9)
            c.setFillColor(GRAPHITE)
            for i, letter_ in enumerate(("S", "A", "N")):
                c.drawCentredString(x + pad + 7 + i * 17, mid, letter_)
        for key in ("in_photo", "out_photo"):
            x, w = COL_X[key]
            self.box(x + (w - 9) / 2, mid - 1)
        x, w = COL_X["out_change"]
        c.setFont("Helvetica", 6.6)
        c.setFillColor(PENCIL)
        c.drawString(x + 6, mid + 4.5, "New   Noted at move-in")
        c.drawString(x + 6, mid - 4.5, "Improved   No change")
        # Separators.
        c.setStrokeColor(DRAFT)
        c.setLineWidth(0.5)
        c.line(MARGIN, y - ROW_H, PAGE_W - MARGIN, y - ROW_H)
        for key in ("in_cond", "in_photo", "in_notes", "out_photo", "out_change", "out_notes"):
            c.line(COL_X[key][0], y, COL_X[key][0], y - ROW_H)
        c.setStrokeColor(GRAPHITE)
        c.setLineWidth(0.9)
        c.line(COL_X["out_cond"][0], y, COL_X["out_cond"][0], y - ROW_H)
        self.y -= ROW_H

    def room(self, name, items, other_rows=BLANK_ROWS_PER_ROOM):
        rows = list(items) + [None] * other_rows
        self.ensure(ROOM_H + ROW_H * len(rows), table_head=True)
        self.room_row(name)
        for label in rows:
            self.item_row(label)
        self.y -= 6

    def heading(self, text, sub=None):
        self.c.setFillColor(GRAPHITE)
        self.c.setFont("Helvetica-Bold", 12)
        self.c.drawString(MARGIN, self.y - 12, text)
        self.y -= 16
        if sub:
            self.y = self.para(sub, MARGIN, self.y - 10, CONTENT_W, size=8.5, leading=11, color=PENCIL) + 4
        self.y -= 6

    def notes_and_signatures(self):
        col_w = (CONTENT_W - 24) / 2
        block_h = 16 + 3 * 22 + 16 + 3 * 22 + 30 + 2 * 18 + 10
        self.ensure(30 + block_h)
        self.heading("Notes and signatures",
                     "Sign by hand on the printed copy, at move-in and again at move-out. Each person keeps a copy.")
        top = self.y
        for i, phase in enumerate(("At move-in", "At move-out")):
            x = MARGIN + i * (col_w + 24)
            y = top
            c = self.c
            c.setFillColor(INK)
            c.setFont("Helvetica-Bold", 10)
            c.drawString(x, y - 10, phase)
            y -= 30
            for n in range(3):
                self.write_line(x, y, col_w, "Notes" if n == 0 else "")
                y -= 22
            y -= 4
            half = (col_w - 16) / 2
            c.setFont("Helvetica-Bold", 8.5)
            c.setFillColor(GRAPHITE)
            c.drawString(x, y, "Landlord or manager")
            c.drawString(x + half + 16, y, "Tenant(s)")
            y -= 20
            for label in ("Printed name", "Signature", "Date"):
                self.write_line(x, y, half, label)
                self.write_line(x + half + 16, y, half, label)
                y -= 22
            y -= 2
            c.setFont("Helvetica", 8.5)
            c.setFillColor(GRAPHITE)
            self.box(x, y - 1)
            c.drawString(x + 14, y, "Tenant agrees this checklist shows the unit's condition.")
            y -= 16
            self.box(x, y - 1)
            c.drawString(x + 14, y, "Tenant doesn't agree, because:")
            c.setStrokeColor(PENCIL)
            c.setLineWidth(0.5)
            c.line(x + 150, y - 1, x + col_w, y - 1)
            y -= 18
            c.line(x, y, x + col_w, y)
        self.y = top - block_h

    def voice_box(self):
        h = 62
        self.ensure(h + 30)
        c = self.c
        y = self.y - 6
        c.setFillColor(FOREST)
        c.roundRect(MARGIN, y - h, CONTENT_W, h, 8, stroke=0, fill=1)
        c.setFillColor(MINT)
        c.setFont("Helvetica-Bold", 11)
        c.drawString(MARGIN + 18, y - 22, "Do this walkthrough by voice with Inspectalk")
        self.para(
            "Walk the unit and say what you see. Avery, the AI inspection assistant, files each finding on the right "
            "room and item, you attach photos, and the move-out report puts the move-in condition beside today's. "
            "You review and approve the PDF yourself. Try the free demo at inspectalk.app, no email needed.",
            MARGIN + 18, y - 38, CONTENT_W - 36, size=9, leading=12, color=WHITE)
        self.y = y - h - 14
        self.para(
            "This checklist records the condition of the unit. It isn't legal advice, and rules on inspections and "
            "deposits vary by place, so check what applies where the property is.",
            MARGIN, self.y, CONTENT_W, size=7.5, leading=10, color=PENCIL)
        self.y -= 14


def render(path, rooms, total_pages):
    s = Sheet(path, total_pages)
    s.cover()
    s.table_head()
    for r in rooms:
        s.room(r["name"], r["items"])
    s.ensure(30 + TABLE_HEAD_H + ROOM_H + ROW_H * EXTRA_ROOM_ROWS)
    s.heading("More rooms", "Add the rooms this unit has beyond the list above, like a second bedroom, a laundry room or a balcony.")
    s.table_head()
    for _ in range(EXTRA_ROOMS):
        s.room(None, [""] * EXTRA_ROOM_ROWS, other_rows=0)
    s.notes_and_signatures()
    s.voice_box()
    pages = s.page
    s.finish()
    return pages


def main():
    rooms = load_rooms()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    pages = render(OUT, rooms, None)
    render(OUT, rooms, pages)
    print(f"Wrote {os.path.relpath(OUT, ROOT)}: {pages} pages, {len(rooms)} rooms, "
          f"{sum(len(r['items']) for r in rooms)} items")


if __name__ == "__main__":
    main()
