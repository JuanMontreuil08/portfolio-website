"""Hold the head still in a packed face video (from pack.py).

Hedra's clips sway the head a little while it talks, so the face drifted on
screen and sat somewhere else once the voice ended. This moves every frame
(depth and normals alike) so the head's centre stays where it is in the last
frame, the one left on screen after the voice ends. Audio is copied as is.
With REF (an already held clip, e.g. the welcome) the head is held where it
sits in REF instead, so switching clips in the modal does not move the face.

    python3 scripts/talk-face/stabilize.py IN.mp4 public/talk/OUT.mp4 [public/talk/welcome.mp4]

Needs numpy and scipy. IN and OUT may not be the same file.
"""
import subprocess, sys
import numpy as np
from scipy.ndimage import shift, uniform_filter1d

W, H = 512, 288  # each half of the packed frame
FLAT_NORMAL = (128, 128, 255)

src, out, ref = (sys.argv[1:4] + [None])[:3]


def read(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        check=True, capture_output=True,
    ).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 2 * H, W, 3).copy()


def head_centres(frames):
    """Per frame: the near part of the depth, weighted by nearness."""
    ys, xs = np.mgrid[0:H, 0:W]
    out = []
    for f in frames:
        m = np.clip((f[:H, :, 0] / 255 - 0.35) / 0.65, 0, 1)
        out.append(((m * ys).sum() / m.sum(), (m * xs).sum() / m.sum()))
    return uniform_filter1d(np.array(out), 5, axis=0, mode="nearest")  # mouth noise


frames = read(src)
centres = head_centres(frames)
target = np.median(head_centres(read(ref)), 0) if ref else centres[-1]
moves = target - centres

for f, (dy, dx) in zip(frames, moves):
    for half, fill in ((slice(0, H), (0, 0, 0)), (slice(H, 2 * H), FLAT_NORMAL)):
        for c in range(3):
            f[half, :, c] = shift(f[half, :, c].astype(np.float32), (dy, dx), order=1, cval=fill[c]).round().clip(0, 255)

fps = subprocess.run(
    ["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", src],
    check=True, capture_output=True, text=True,
).stdout.strip()
subprocess.run([
    "ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{2 * H}", "-r", fps, "-i", "-",
    "-i", src, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23",
    "-preset", "slow", "-c:a", "copy", "-shortest", "-movflags", "+faststart", out,
], input=frames.tobytes(), check=True)
print(out, len(frames), "frames, largest move", np.abs(moves).max(0).round(1), "px (y, x)")
