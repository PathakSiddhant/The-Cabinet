"""
Turns a character drawn on a flat magenta (#FF00FF) background into a transparent WebP.

    python scripts/cutout.py <in.png> <out.webp> [--size 768]

Pixels close to magenta become transparent, edges get a soft falloff, and the magenta
fringe left on anti-aliased edges is pulled back towards neutral.
"""
import sys
from PIL import Image


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        print(__doc__)
        sys.exit(1)
    src, dst = args[0], args[1]
    size = int(args[args.index("--size") + 1]) if "--size" in args else 768

    im = Image.open(src).convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            # How magenta is this pixel? High red and blue, low green.
            m = min(r, b) - g
            if m > 150:
                px[x, y] = (0, 0, 0, 0)
            elif m > 60:
                a = int(255 * (150 - m) / 90)
                # Remove the magenta cast from the edge pixel.
                spill = m - 60
                px[x, y] = (max(0, r - spill), g, max(0, b - spill), a)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    # Fit into a square canvas with a little breathing room.
    side = max(im.size)
    canvas = Image.new("RGBA", (int(side * 1.06), int(side * 1.06)), (0, 0, 0, 0))
    canvas.paste(im, ((canvas.width - im.width) // 2, canvas.height - im.height - int(side * 0.03)), im)
    canvas = canvas.resize((size, size), Image.LANCZOS)
    canvas.save(dst, "WEBP", quality=88, method=6)
    print(f"Saved {dst} ({size}px)")


if __name__ == "__main__":
    main()
