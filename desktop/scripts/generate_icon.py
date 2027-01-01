"""Generate Windows icon assets from the same geometry as build/icon.svg.
Requires Pillow. Run from any directory with python scripts/generate_icon.py.
"""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
size = 1024
scale = size / 256
def box(values):
    return tuple(round(v * scale) for v in values)
def rounded(draw, coords, radius, fill):
    draw.rounded_rectangle(box(coords), radius=round(radius*scale), fill=fill)
def line(draw, points, fill, width):
    pts=[(round(x*scale),round(y*scale)) for x,y in points]
    draw.line(pts, fill=fill, width=round(width*scale), joint="curve")
    r=width/2
    for x,y in (points[0],points[-1]):
        draw.ellipse(box((x-r,y-r,x+r,y+r)),fill=fill)

image=Image.new("RGBA",(size,size))
gradient=Image.new("RGBA",(size,size))
pixels=gradient.load()
for y in range(size):
    for x in range(size):
        t=(x+y)/(2*(size-1))
        pixels[x,y]=tuple(round(a+(b-a)*t) for a,b in zip((144,167,138),(81,108,84)))+(255,)
mask=Image.new("L",(size,size))
rounded(ImageDraw.Draw(mask),(8,8,248,248),54,255)
image.paste(gradient,(0,0),mask)
d=ImageDraw.Draw(image)
rounded(d,(48,59,208,210),22,"#f7f7f4")
rounded(d,(48,59,208,105),22,"#dbe5d6")
d.rectangle(box((48,85,208,99)),fill="#dbe5d6")
line(d,[(82,48),(82,75)],"#f7f7f4",12)
line(d,[(174,48),(174,75)],"#f7f7f4",12)
for y,end in ((123,109),(145,99),(167,91)):
    line(d,[(73,y),(end,y)],"#71886d",8)
d.ellipse(box((125,120,191,186)),fill="#71886d")
line(d,[(142,153),(153,164),(175,140)],"#ffffff",9)
image.resize((256,256),Image.Resampling.LANCZOS).save(root/"build"/"icon.png")
image.save(root/"build"/"icon.ico",format="ICO",sizes=[(n,n) for n in (16,24,32,48,64,128,256)])
