"""Hedra talking clip -> packed face video for app/talk-fx/face.ts.

Eleven v4's layout: depth on the top half (gray, 1 = near), normal map on the
bottom half, 512x288 each, with the clip's audio. Depth comes from Depth
Anything V2 Small; normals from that depth plus the clip's fine detail (eyes,
glasses, brows), which the depth model smooths away.

    uv venv -p 3.12 && uv pip install torch transformers pillow numpy scipy
    .venv/bin/python scripts/talk-face/pack.py CLIP.mp4 W:H:X:Y public/talk/OUT.mp4

W:H:X:Y is the ffmpeg crop: 16:9, head about half the width (the welcome
used 622:350:314:100 on Hedra's 1248x704).
Then hold the head still with scripts/talk-face/stabilize.py.
"""
import glob, subprocess, sys, tempfile
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, sobel
from transformers import pipeline

W, H = 512, 288
RELIEF = 5.0  # depth slope -> normal tilt
DETAIL = 3.0  # fine detail -> normal tilt

clip, crop, out = sys.argv[1:4]
tmp = tempfile.mkdtemp()
subprocess.run(["ffmpeg", "-v", "error", "-i", clip, "-vf", f"crop={crop}", f"{tmp}/%05d.png"], check=True)  # 5 digits: names must sort in frame order
files = sorted(glob.glob(f"{tmp}/*.png"))

pipe = pipeline("depth-estimation", model="depth-anything/Depth-Anything-V2-Small-hf", device="mps")
raw = np.stack([
    np.array(Image.fromarray(pipe(Image.open(f).convert("RGB"))["predicted_depth"].squeeze().cpu().numpy()).resize((W, H), Image.BILINEAR))
    for f in files
])
# The model's scale drifts a little per frame: fit each frame to the first
ref = raw[0].ravel()
for i in range(len(raw)):
    a, b = np.polyfit(raw[i].ravel(), ref, 1)
    raw[i] = raw[i] * a + b
lo, hi = np.percentile(raw, 1), np.percentile(raw, 99.7)
z = np.clip((raw - lo) / (hi - lo), 0, 1)
# light temporal smoothing against flicker
z = (np.roll(z, 1, 0) + 2 * z + np.roll(z, -1, 0)) / 4
z[0], z[-1] = (z[0] * 3 + z[1]) / 4, (z[-1] * 3 + z[-2]) / 4

for k, f in enumerate(files):
    zs = gaussian_filter(z[k], 1.2)
    lum = np.asarray(Image.open(f).convert("L").resize((W, H), Image.LANCZOS), np.float32) / 255
    hp = gaussian_filter(lum, 0.6) - gaussian_filter(lum, 5)  # bright = raised
    dx = sobel(zs, 1) * RELIEF + sobel(hp, 1) * DETAIL
    dy = -(sobel(zs, 0) * RELIEF + sobel(hp, 0) * DETAIL)  # image y down -> up
    n = np.stack([-dx, -dy, np.ones_like(zs)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    top = np.repeat((z[k] * 255)[..., None], 3, -1)
    frame = np.concatenate([top, (n * 0.5 + 0.5) * 255], 0)
    Image.fromarray(frame.clip(0, 255).astype(np.uint8)).save(f"{tmp}/p{k:05d}.png")

subprocess.run([
    "ffmpeg", "-v", "error", "-y", "-framerate", "25", "-i", f"{tmp}/p%05d.png", "-i", clip,
    "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23",
    "-preset", "slow", "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", out,
], check=True)
print(out, len(files), "frames")
