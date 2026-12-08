# The widget guide videos (Figma V3 W2a, W2a Android): landscape, the step number and line on the left, the phone
# screenshot on the right with a pulsing ring on the spot to tap. Made from simulator / emulator screenshots.
# Usage: python3 make-steps.py <screenshots folder> <out.mp4> [lock|home|android]
import subprocess, sys, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]
import os
FONT = os.path.join(os.path.dirname(__file__), '../../../../node_modules/@expo-google-fonts/mona-sans/600SemiBold/MonaSans_600SemiBold.ttf')
OW, OH, FPS = 1280, 720, 30
# V3 Paper notebook (src/theme/theme.ts): paper sunk, ink, ink tertiary, green mint, green deep.
CANVAS, INK, MUTED, GBG, GTX = (235,227,208), (42,42,34), (102,98,90), (234,242,223), (36,81,42)
SHADOW = (212,200,174)
# (step number or None, text, source time, tap x, tap y)
# last two: crop width and crop center y (None = around the tap)
D = SRC  # folder of screenshots
shots = [(1,'Hold your lock screen','1a',603,1500,1206,1000),(1,'Tap Customize','1b',603,2433,900,None),
         (2,'Tap Add Widgets','2',603,2067,900,None),(3,'Tap Lockwords','3',411,2313,900,None),(4,'Tap the widget','4',604,1941,900,None),
         (5,'Tap the X','5a',1089,1263,1206,None),(5,'Tap above the list','5b',603,360,1206,700),(5,'Tap Done','5c',987,120,900,None),
         (None,'Done!','6',603,2100,1206,1950)]
WHERE = 'lock'
# Android (Pixel emulator, 1344x2992 screenshots): filled in by `android-shots.json` next to the screenshots.
import json
ANDROID_SHOTS = [tuple(s) for s in json.load(open(f'{SRC}/shots.json'))] if os.path.exists(f'{SRC}/shots.json') else []
if len(sys.argv) > 3 and sys.argv[3] == 'home':
    WHERE = 'home'
    shots = [(1,'Hold your home screen','h1',603,1650,1206,1700),(1,'Tap Edit','h2',210,96,600,None),
             (2,'Tap Add Widget','h3',222,276,600,None),(3,'Search Lockwords','h5',184,759,900,None),
             (4,'Tap the blue Add Widget','h6',430,2370,1206,1900),(5,'Tap Done','h7',981,99,600,None),
             (None,'Done!','h8',330,500,640,520)]
if len(sys.argv) > 3 and sys.argv[3] == 'android':
    WHERE = 'home'
    shots = ANDROID_SHOTS
HOLD, FADE = 3.2, 0.4
PW, PH = 600, 680            # phone picture box
CW = 900; CH = round(CW * PH / PW)
def still(name):
    return Image.open(f'{D}/{name}.png').convert('RGB')
big = ImageFont.truetype(FONT, 64); num = ImageFont.truetype(FONT, 72); small = ImageFont.truetype(FONT, 30)
def wrap(text, font, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if font.getlength(t) <= width: cur = t
        else: lines.append(cur); cur = w
    return lines + [cur]
cards = []
for i,(n,text,t,x,y,CW,ccy) in enumerate(shots):
    img = still(t); CH = round(CW * PH / PW)
    W, H = img.size
    cx = min(max(x - CW//2, 0), W - CW); cy = min(max((ccy or y) - CH//2, 0), H - CH)
    pic = img.crop((cx, cy, cx+CW, cy+CH)).resize((PW, PH), Image.LANCZOS)
    base = Image.new('RGB', (OW, OH), CANVAS)
    # shadow + rounded picture
    px, py = 620, (OH - PH)//2
    sh = Image.new('L', (OW, OH), 0); ImageDraw.Draw(sh).rounded_rectangle((px, py+8, px+PW, py+PH+8), 40, fill=70)
    base.paste(SHADOW, (0,0), sh.filter(ImageFilter.GaussianBlur(14)))
    m = Image.new('L', (PW, PH), 0); ImageDraw.Draw(m).rounded_rectangle((0,0,PW-1,PH-1), 40, fill=255)
    base.paste(pic, (px, py), m)
    d = ImageDraw.Draw(base)
    if n:
        d.ellipse((70, 170, 190, 290), fill=GBG); d.text((130, 230), str(n), font=num, fill=GTX, anchor='mm')
        d.text((210, 230), f'of {max(s[0] or 0 for s in shots)}', font=small, fill=MUTED, anchor='lm')
        ty = 340
    else:
        d.ellipse((70, 170, 190, 290), fill=GBG); d.line([(102,232),(122,254),(160,206)], fill=GTX, width=12, joint='curve')
        ty = 340
    for k, line in enumerate(wrap(text, big, 500)): d.text((70, ty + k*76), line, font=big, fill=INK)
    if not n:
        for k, line in enumerate(wrap(f'Your hard words are on your {WHERE} screen.', small, 480)): d.text((70, ty+100+k*40), line, font=small, fill=MUTED)
    tap = (px + (x - cx) * PW / CW, py + (y - cy) * PH / CH) if n else None
    cards.append((base, tap))
enc = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{OW}x{OH}','-r',str(FPS),'-i','-',
    '-c:v','libx264','-crf','22','-preset','slow','-tune','stillimage','-pix_fmt','yuv420p','-movflags','+faststart',OUT], stdin=subprocess.PIPE)
def render(card, tl):
    base, tap = card; f = base.copy()
    if tap:
        ov = Image.new('RGBA', (OW, OH), (0,0,0,0)); od = ImageDraw.Draw(ov)
        R = 40
        od.ellipse((tap[0]-R, tap[1]-R, tap[0]+R, tap[1]+R), fill=(255,255,255,70), outline=(255,255,255,235), width=5)
        od.ellipse((tap[0]-R-4, tap[1]-R-4, tap[0]+R+4, tap[1]+R+4), outline=(53,109,49,160), width=3)
        u = (tl % 1.4) / 1.4; r = 46 + 50*u; a = int(230*(1-u))
        od.ellipse((tap[0]-r, tap[1]-r, tap[0]+r, tap[1]+r), outline=(255,255,255,a), width=6)
        od.ellipse((tap[0]-r-3, tap[1]-r-3, tap[0]+r+3, tap[1]+r+3), outline=(53,109,49,a//2), width=3)
        f = Image.alpha_composite(f.convert('RGBA'), ov).convert('RGB')
    return f
for i, card in enumerate(cards):
    frames = int(HOLD*FPS)
    for k in range(frames):
        f = render(card, k/FPS)
        if i+1 < len(cards) and k >= frames - int(FADE*FPS):
            a = (k - (frames - int(FADE*FPS))) / int(FADE*FPS)
            f = Image.blend(f, render(cards[i+1], 0), a)
        elif i+1 == len(cards) and k >= frames - int(FADE*FPS):   # loop back to the first card
            a = (k - (frames - int(FADE*FPS))) / int(FADE*FPS)
            f = Image.blend(f, render(cards[0], 0), a)
        enc.stdin.write(f.tobytes())
enc.stdin.close(); enc.wait()
