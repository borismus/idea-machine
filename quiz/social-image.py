"""The quiz's link-preview image (social.jpg): eight drum kits, two from each band, so it favours none.

    python3 social-image.py social.jpg
"""
import json, random, sys
from PIL import Image, ImageDraw, ImageFont
import os
Q = os.path.dirname(os.path.abspath(__file__)) + '/'
d = json.load(open(Q + 'decks/c84768.json')); rnd = random.Random(11)
pick = []
for b in ['early', 'middle', 'late', 'after']:
    fs = [f for f in d['families'] if f['band'] == b]; rnd.shuffle(fs)
    for f in fs[:2]:
        cs = [c for c in d['cards'] if c['f'] == f['f'] and c.get('pic')]
        own = cs if b == 'after' else ([c for c in cs if c['source'] == 'b'] or cs)
        pick.append(rnd.choice(own))
rnd.shuffle(pick)
W, H = 1600, 900; PAPER, INK, NOTE, GRID = (243, 246, 244), (24, 47, 54), (83, 104, 110), (200, 212, 212)
im = Image.new('RGB', (W, H), PAPER); dr = ImageDraw.Draw(im)
F = lambda s, b=False: ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', s, index=1 if b else 0)
dr.text((40, 34), 'Which 3 would you want?', font=F(48, True), fill=INK)
dr.text((40, 96), 'Portable electric drum kits for playing outdoors, from more than a thousand ideas an LLM came up with', font=F(24), fill=NOTE)
x0, y0, tw, th, g = 40, 146, 371, 338, 12
for k, c in enumerate(pick):
    x, y = x0 + (k % 4) * (tw + g), y0 + (k // 4) * (th + g)
    dr.rounded_rectangle([x, y, x + tw, y + th], 10, fill=(255, 255, 255), outline=GRID, width=2)
    p = Image.open(Q + 'decks/' + c['pic']).convert('RGB'); p.thumbnail((tw - 4, 258))
    im.paste(p, (x + (tw - p.width) // 2, y + 4 + (258 - p.height) // 2))
    dr.line([x + 2, y + 266, x + tw - 2, y + 266], fill=GRID, width=1)
    lines, cur = [], ''
    for w in c['title'].split():
        t = (cur + ' ' + w).strip()
        if dr.textlength(t, font=F(24, True)) > tw - 32: lines.append(cur); cur = w
        else: cur = t
    lines.append(cur)
    for j, l in enumerate(lines[:2]): dr.text((x + 16, y + 276 + 28 * j), l, font=F(24, True), fill=INK)
dr.text((W - 40, H - 16), 'smus.com/idea-machine', font=F(20), fill=(138, 154, 158), anchor='rs')
im.convert("RGB").save(sys.argv[1], quality=86, optimize=True); print([c['title'] for c in pick])
