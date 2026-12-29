"""usage: sheet.py DIR OUT.jpg [cols] [cell_width] - tile a folder of captures"""
import sys, glob, os
from PIL import Image, ImageDraw
d, out = sys.argv[1:3]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 3; cw = int(sys.argv[4]) if len(sys.argv) > 4 else 640
f = sorted(glob.glob(d + '/*.jpg')); ims = [Image.open(x).convert('RGB') for x in f]; ch = int(cw * ims[0].height / ims[0].width)
s = Image.new('RGB', (cols * cw, -(-len(f) // cols) * ch))
for i, (p, im) in enumerate(zip(f, ims)):
    x, y = i % cols * cw, i // cols * ch; s.paste(im.resize((cw, ch)), (x, y)); ImageDraw.Draw(s).text((x + 6, y + 4), os.path.basename(p)[:-4], fill='red')
s.save(out, quality=88)
