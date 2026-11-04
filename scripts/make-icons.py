from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1] / "public"
image = Image.new("RGB", (1024, 1024), "#172d29")
draw = ImageDraw.Draw(image)
scale = 2
for x, top, bottom in [(112, 175, 321), (151, 148, 347), (361, 148, 347), (400, 175, 321)]:
    draw.line([(x * scale, top * scale), (x * scale, bottom * scale)], fill="#f5f5ee", width=20 * scale)
    for y in (top, bottom):
        draw.ellipse(((x - 10) * scale, (y - 10) * scale, (x + 10) * scale, (y + 10) * scale), fill="#f5f5ee")
draw.line([(112 * scale, 247 * scale), (188 * scale, 247 * scale)], fill="#f5f5ee", width=20 * scale)
draw.line([(327 * scale, 247 * scale), (400 * scale, 247 * scale)], fill="#f5f5ee", width=20 * scale)
draw.polygon([(x * scale, y * scale) for x, y in [(288, 98), (157, 275), (242, 275), (220, 414), (355, 226), (266, 226)]], fill="#d5ef7e")
for size, filename in [(180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
    image.resize((size, size), Image.Resampling.LANCZOS).save(root / filename)
maskable = Image.new("RGB", (512, 512), "#172d29")
maskable.paste(image.resize((384, 384), Image.Resampling.LANCZOS), (64, 64))
maskable.save(root / "icon-maskable.png")
