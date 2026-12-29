# Icône pour Windows, tirée de src-tauri/icons/icon.png. La plus grande en premier : c'est celle que prend Tauri.
import io, os, struct, sys
from PIL import Image

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src-tauri/icons"))
source = Image.open("icon.png").convert("RGBA")
side = max(source.size)
square = Image.new("RGBA", (side, side))
square.paste(source, ((side - source.width) // 2, (side - source.height) // 2))
sizes, images = (256, 64, 48, 32, 16), []
for n in sizes:
    out = io.BytesIO()
    square.resize((n, n), Image.LANCZOS).save(out, "PNG")
    images.append(out.getvalue())
head, at = struct.pack("<HHH", 0, 1, len(sizes)), 6 + 16 * len(sizes)
for n, data in zip(sizes, images):
    head += struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(data), at)
    at += len(data)
with open("icon.ico", "wb") as f:
    f.write(head + b"".join(images))
