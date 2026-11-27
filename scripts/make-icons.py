"""Draw the app icons: a baseball on a golf tee over a green.

Writes, from the repository root:
  assets/ios-light.png                iOS icon (1024, opaque)
  assets/images/icon.png              default icon (1024, opaque)
  assets/adaptive-icon.png            Android adaptive foreground (1024, inside the safe zone)
  assets/adaptive-icon-monochrome.png Android themed icon (1024, white on transparent)
  assets/images/favicon.png           web favicon (48)

The Android adaptive background is the solid color in app.json
(android.adaptiveIcon.backgroundColor), the same as PURPLE_BOTTOM.

Needs Pillow: python3 -m pip install pillow
    python3 scripts/make-icons.py
"""

import math

from PIL import Image, ImageChops, ImageDraw

SCALE = 4  # draw at 4x, then scale down for smooth edges
SIZE = 1024

PURPLE_TOP = (90, 73, 184)
PURPLE_BOTTOM = (63, 47, 143)  # #3F2F8F, the brand tint
GREEN = (22, 163, 74)
GREEN_DARK = (15, 118, 54)
RED = (229, 72, 77)
BALL = (250, 249, 245)
BALL_SHADE = (220, 222, 230)
TEE = (246, 238, 222)
TEE_SHADE = (214, 198, 170)
SHADOW = (12, 90, 42)


def px(v):
    return round(v * SCALE)


def box(cx, cy, rx, ry):
    return [px(cx - rx), px(cy - ry), px(cx + rx), px(cy + ry)]


def line(draw, points, width, fill):
    """A polyline with round ends."""
    draw.line([(px(x), px(y)) for x, y in points], fill=fill, width=px(width), joint="curve")
    r = px(width) / 2
    for x, y in (points[0], points[-1]):
        draw.ellipse([px(x) - r, px(y) - r, px(x) + r, px(y) + r], fill=fill)


def gradient():
    n = SIZE * SCALE
    im = Image.new("RGBA", (n, n))
    d = ImageDraw.Draw(im)
    for y in range(n):
        t = y / (n - 1)
        c = tuple(round(PURPLE_TOP[i] * (1 - t) + PURPLE_BOTTOM[i] * t) for i in range(3))
        d.line([(0, y), (n, y)], fill=c + (255,))
    return im


def draw_baseball(im, cx, cy, r, mono=None):
    """In mono, the ball is one color and the seams are cut out of it."""
    d = ImageDraw.Draw(im)
    if mono:
        d.ellipse(box(cx, cy, r, r), fill=mono)
    else:
        d.ellipse(box(cx, cy, r, r), fill=BALL_SHADE)
        d.ellipse(box(cx - r * 0.03, cy - r * 0.03, r * 0.96, r * 0.96), fill=BALL)

    # Seams on their own layer, clipped to the ball
    seams = Image.new("RGBA", im.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(seams)
    width = r * 0.055
    for side in (-1, 1):
        radius = r * 0.95
        ox = cx + side * r * 1.32
        base = 180 if side > 0 else 0

        def point(deg):
            a = math.radians(base + deg)
            return ox + radius * math.cos(a), cy + radius * math.sin(a), a

        line(sd, [point(-48 + 96 * k / 40)[:2] for k in range(41)], width, RED)
        # V-shaped stitches along the seam
        for k in range(1, 8):
            x, y, a = point(-42 + 84 * k / 8)
            nx, ny = math.cos(a), math.sin(a)
            tx, ty = -ny, nx
            length = r * 0.13
            for sign in (-1, 1):
                end = (
                    x + sign * nx * length * 0.55 + tx * length * 0.45 * side,
                    y + sign * ny * length * 0.55 + ty * length * 0.45 * side,
                )
                line(sd, [(x, y), end], width * 0.8, RED)

    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).ellipse(box(cx, cy, r, r), fill=255)
    seam_alpha = ImageChops.multiply(seams.getchannel("A"), mask)
    if mono:
        im.putalpha(ImageChops.subtract(im.getchannel("A"), seam_alpha))
    else:
        im.paste(seams, (0, 0), seam_alpha)


def draw_tee(im, cx, top, ball_r, bottom, mono=None):
    d = ImageDraw.Draw(im)
    face, shade = (mono, mono) if mono else (TEE, TEE_SHADE)
    cup_w = ball_r * 0.62
    neck_w = ball_r * 0.17
    cup_h = ball_r * 0.36
    # Cup: wide at the top, under the ball
    d.polygon(
        [
            (px(cx - cup_w), px(top)),
            (px(cx + cup_w), px(top)),
            (px(cx + neck_w), px(top + cup_h)),
            (px(cx - neck_w), px(top + cup_h)),
        ],
        fill=face,
    )
    # Stem with a pointed end
    d.rounded_rectangle(
        [px(cx - neck_w), px(top + cup_h - 4), px(cx + neck_w), px(bottom)],
        radius=px(neck_w * 0.4),
        fill=face,
    )
    if not mono:
        # Shade on the right side of the stem
        d.rectangle([px(cx + neck_w * 0.35), px(top + cup_h), px(cx + neck_w), px(bottom)], fill=shade)


def draw_scene(im, cx, ball_cy, ball_r, green_cy, green_rx, green_ry, mono=None):
    """Mono (Android themed icon) leaves out the green and keeps a gap
    between the ball and the tee, so the silhouette reads as a ball on a tee."""
    d = ImageDraw.Draw(im)
    if not mono:
        d.ellipse(box(cx, green_cy + green_ry * 0.12, green_rx, green_ry), fill=GREEN_DARK)
        d.ellipse(box(cx, green_cy, green_rx * 0.97, green_ry * 0.9), fill=GREEN)
    tee_top = ball_cy + ball_r * 0.86
    tee_bottom = green_cy - green_ry * 0.25
    if not mono:
        # Where the tee goes into the ground
        d.ellipse(box(cx, tee_bottom + 4, ball_r * 0.3, ball_r * 0.07), fill=SHADOW)
    draw_tee(im, cx, tee_top, ball_r, tee_bottom, mono)
    if mono:
        gap = ball_r * 1.08
        d.ellipse(box(cx, ball_cy, gap, gap), fill=(0, 0, 0, 0))
    draw_baseball(im, cx, ball_cy, ball_r, mono)


def finish(im, path, size=SIZE, opaque=False):
    out = im.resize((size, size), Image.LANCZOS)
    if opaque:
        out = out.convert("RGB")
    out.save(path, optimize=True)


def main():
    # Full icon: the green stays inside the rounded corners of the iOS mask
    icon = gradient()
    draw_scene(icon, 512, 375, 250, 862, 360, 86)
    finish(icon, "assets/ios-light.png", opaque=True)
    finish(icon, "assets/images/icon.png", opaque=True)
    finish(icon, "assets/images/favicon.png", size=48, opaque=True)

    # Android adaptive foreground: content inside the central safe zone
    # (a circle of 66% of the width), on a transparent background
    n = SIZE * SCALE
    fg = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    draw_scene(fg, 512, 430, 158, 712, 235, 52)
    finish(fg, "assets/adaptive-icon.png")

    mono = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    draw_scene(mono, 512, 430, 158, 712, 235, 52, mono=(255, 255, 255, 255))
    finish(mono, "assets/adaptive-icon-monochrome.png")


if __name__ == "__main__":
    main()
