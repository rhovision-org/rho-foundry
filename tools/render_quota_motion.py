"""Render an illustrative replay of recorded quota fixture outcomes.
Requires Pillow and DejaVu fonts. No runtime timings are encoded.
"""
import argparse
from pathlib import Path
from functools import cache
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
W, H = 840, 460
BG, PAPER, INK, SOFT, LINE = "#f7f6f0", "#fffefa", "#17233a", "#586171", "#d8d8d1"
BLUE, FREE, HELD, ISSUED = "#294ace", "#d9e2ff", "#cf7848", "#25304b"

# Known controlled sequence in tools/probe_symbolic.py plus its same-revision
# race. A refusal or stale call leaves state unchanged. These frames are
# illustrative transitions, not measurements of latency.
SCENES = [
    ("READY", "Initial allocation", 1_000_000, 0, 0, 0, "STATE"),
    ("CLERK  /  FILL_QUOTA  @ 0", "Not authorized for this goal", 1_000_000, 0, 0, 0, "DENIED"),
    ("MANAGER  /  FILL_QUOTA  @ 0", "Atomic quota update accepted", 750_000, 250_000, 0, 1, "OK"),
    ("MANAGER  /  FILL_QUOTA  @ 0", "Competing old revision refused", 750_000, 250_000, 0, 1, "STALE"),
]

@cache
def font(size, weight="regular"):
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans"
    return ImageFont.truetype(path + ("-Bold.ttf" if weight == "bold" else ".ttf"), size)

def frame(index):
    title, detail, free, held, issued, revision, status = SCENES[index]
    img = Image.new("RGB", (W,H), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((25,25,W-25,H-25), radius=15, fill=PAPER, outline=LINE, width=1)
    def text(x,y,value,size=17,color=INK,weight="regular"):
        d.text((x,y),value,font=font(size,weight),fill=color)
    text(50,46,"RHO FOUNDRY / QUOTA CONTRACT",15,BLUE,"bold")
    text(50,89,"One revised state.",43,INK,"bold")
    text(50,145,title,14,BLUE,"bold")
    text(50,171,detail,17,SOFT)
    text(666,91,"REVISION",13,SOFT)
    text(714,113,str(revision),29,INK,"bold")
    d.rounded_rectangle((50,220,790,270), radius=5, fill=FREE)
    x = 50
    for value,color in ((free,FREE),(held,HELD),(issued,ISSUED)):
        span=round(740*value/1_000_000)
        if span:
            d.rectangle((x,220,x+span-1,270),fill=color);x+=span
    for i,(label,value,color) in enumerate((("FREE",free,FREE),("HELD",held,HELD),("ISSUED",issued,ISSUED))):
        x=50+i*250
        d.rectangle((x,300,x+11,311),fill=color)
        text(x+17,295,label,14,SOFT)
        text(x,318,f"{value:,}",29,INK,"bold")
    d.line((50,373,790,373),fill=LINE)
    colors={"STATE":("#e2e8ff",BLUE),"OK":("#dcefe4","#176248"),"DENIED":("#f8ded2","#7b311b"),"STALE":("#f9ebc7","#7f5816")}
    fill,ink=colors[status]
    d.rounded_rectangle((50,389,155,418),radius=4,fill=fill)
    text(65,394,status,14,ink,"bold")
    text(170,393,"1,000,000 total · held ≤ 250,000",16,SOFT)
    text(720,395,f"{index+1}/4",14,BLUE,"bold")
    return img

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, default=ROOT / "docs/motion")
    args=p.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    frames=[frame(i) for i in range(len(SCENES))]
    sheet=Image.new("RGB",(W*2,H*2),BG)
    for i,image in enumerate(frames):
        sheet.paste(image,((i%2)*W,(i//2)*H))
    sheet.save(args.out/"quota-replay.png",optimize=True)
    frames[0].save(args.out/"quota-replay.gif",save_all=True,append_images=frames[1:],
                   duration=[1600,1600,2200,2200],loop=0,disposal=1,optimize=True)

if __name__ == "__main__":
    main()
