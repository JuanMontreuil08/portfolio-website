"""Colour map for app/talk-fx/face.ts (public/talk/colors.jpg).

Like Eleven v4's V4-16-9_2.png, a soft field of diagonal light streaks; ours in
Stanford cardinal reds (#8C1515).

    python3 scripts/talk-face/colors.py public/talk/colors.jpg
"""
import sys, numpy as np
from PIL import Image, ImageFilter
rng = np.random.default_rng(7)
W, H = 1024, 512
base = Image.fromarray((rng.random((H // 64, W // 64)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
a = np.asarray(base, np.float32) / 255
# streaks: smear along a diagonal by averaging shifted copies
acc = np.zeros_like(a)
n = 160
for i in range(n):
    acc += np.roll(np.roll(a, i * 3, 1), -i, 0)
a = acc / n
a = (a - a.min()) / (a.max() - a.min())
a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14)), np.float32) / 255
stops = np.array([[0.0, 0x3d, 0x07, 0x07], [0.4, 0x8c, 0x15, 0x15], [0.75, 0xc7, 0x42, 0x34], [1.0, 0xf2, 0xa5, 0x8e]], np.float32)
out = np.zeros((H, W, 3), np.float32)
for c in range(3):
    out[..., c] = np.interp(a, stops[:, 0], stops[:, c + 1])
Image.fromarray(out.astype(np.uint8)).save(sys.argv[1], quality=85)
