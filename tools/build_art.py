#!/usr/bin/env python3
"""Rebuild every picture in assets/ from the original Python script.

    pip install numpy pygame pillow playwright
    playwright install chromium
    python tools/build_art.py path/to/daisy_bouquet.py
"""
import base64, importlib.util, io, json, os, sys
from pathlib import Path

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
FRAMES = 72
# when each of the 12 flowers starts to open (the front one goes first)
DELAY = [.20, .26, .17, .13, .23, .09, .15, .06, .18, .03, .11, .0]


def random_values(script):
    """Replay the script's random numbers, so the flowers land in the same places."""
    spec = importlib.util.spec_from_file_location("bouquet", script)
    db = importlib.util.module_from_spec(spec)
    sys.modules["bouquet"] = db
    spec.loader.exec_module(db)
    import pygame
    pygame.init()
    pygame.display.set_mode((1, 1), pygame.HIDDEN)
    scene = db.Painter(db.WIDTH, db.HEIGHT).scene
    out, tau = {}, db.TAU

    def put(name, values):
        out[name] = base64.b64encode(np.asarray(values, np.float32).ravel().tobytes()).decode()

    petals, knots, shade, turn, floret = [], [], [], [], []
    for i, daisy in enumerate(scene.daisies):
        r = np.random.default_rng((db.SEED, i))
        for count, *_ in db.PETAL_ROWS:
            r.uniform(-.2, .2, count); r.uniform(0, tau); r.uniform(.88, 1.06, count); r.normal(0, 6.5, count)
            r.uniform(.84, 1.16, count); r.normal(0, 15, count); r.uniform(-.16, .16, count); r.uniform(0, tau, count)
        n = len(daisy.petals)
        petals.append(daisy.petals); knots.append(r.uniform(-1, 1, (n, 2, 12))); shade.append(r.uniform(.9, 1.04, (n, 1, 1)))
        turn.append(r.uniform(0, tau)); floret.append(r.uniform(.62, 1.15, (db.FLORETS, 1)))
    put("petals", petals); put("knots", knots); put("shade", shade); put("discTurn", turn); put("floret", floret)
    put("stems", [*scene.stems, *scene.extras])

    rng = np.random.default_rng((db.SEED, 80))
    grain = []
    for _ in range(len(scene.stems) + len(scene.extras)):
        g = np.random.default_rng(rng.integers(1 << 30))
        grain.append([.72 + .28 * g.random(), *g.uniform(-1, 1, 7)])
    put("grain", grain)
    blossoms = []
    for _, _, count in db.BLOSSOMS:
        for way in db.unit(rng.normal(0, 1, (count, 3)) + (0, -.3, .8)):
            blossoms.append([*way, rng.uniform(0, tau), rng.uniform(0, tau), rng.uniform(.6, 1.1)])
    put("blossoms", blossoms)
    put("satin", [np.random.default_rng((db.SEED, 90 + i)).uniform(0, tau, 4) for i in range(5)])
    put("motes", np.column_stack([scene.mote_place, scene.mote_light, scene.mote_size]))
    put("sparks", np.column_stack([scene.sparkle_place, scene.sparkle_light, scene.sparkle_reach]))
    put("drift", np.column_stack([scene.drift_x, scene.drift_y, scene.drift_front,
                                  scene.drift_shape[:, -1, 0, 1] * 2, scene.drift_spin.reshape(22, 9)]))
    return out


# a tiny page that runs engine.js and hands back pictures
PAGE = r"""
const W=1080,H=1920,CW=4,CH=6, FONT='Consolas,"JetBrains Mono","Courier New","DejaVu Sans Mono",Menlo,monospace';
const CHARS=[...new Set(" dayseyedaisybloomsunlightstemleafsatinribbon·**+·/\\|_-=()[]<>^v~'`\",.:;+*LJTYV7rjilcoxzbdpq")].sort();
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d',{willReadFrequently:true})]};
const ATLAS=new Uint8Array(CHARS.length*CW*CH);
{const [c,g]=mk(CW,CH);g.font='bold 7px '+FONT;g.fillStyle='#fff';
 CHARS.forEach((s,i)=>{g.clearRect(0,0,CW,CH);g.fillText(s,0,5);const d=g.getImageData(0,0,CW,CH).data;
  for(let k=0;k<CW*CH;k++)ATLAS[i*CW*CH+k]=d[k*4+3]})}
let E;
const [L,lg]=mk(W,H),[G,gg]=mk(270,480),[B,bg]=mk(W,H),[S,sg]=mk(640,320),[F,fg]=mk(592,1152);
function render(open){
  E.build(open);const px=new ArrayBuffer(W*H*4),halo=new ArrayBuffer(270*480*4);
  E.frame({t:0,wind:0,grow:1,bare:true,light:1,glow:1},new Uint32Array(px),new Uint8ClampedArray(halo));
  lg.putImageData(new ImageData(new Uint8ClampedArray(px),W,H),0,0);
  gg.putImageData(new ImageData(new Uint8ClampedArray(halo),270,480),0,0);
}
window.finished=data=>{
  E=createEngine(data,ATLAS,CHARS);render();
  const letters=L.toDataURL('image/webp',.82), glow=G.toDataURL('image/webp',.85);
  const px=new ArrayBuffer(W*H*4);E.sprites(new Uint32Array(px));
  sg.putImageData(new ImageData(new Uint8ClampedArray(px),W,H),0,0);
  return{letters,glow,petals:S.toDataURL('image/webp',.9)};
};
window.frame=open=>{
  render(open);bg.globalCompositeOperation='source-over';bg.fillStyle='#000';bg.fillRect(0,0,W,H);bg.drawImage(G,0,0,W,H);
  bg.globalCompositeOperation='lighten';bg.drawImage(L,0,0);
  fg.imageSmoothingQuality='high';fg.drawImage(B,96,96,888,1728,0,0,592,1152);
  return F.toDataURL('image/png');
};
"""


def decode(uri):
    return base64.b64decode(uri.split(",", 1)[1])


def ease(x):
    x = max(0.0, min(1.0, x))
    return .5 * x ** 3 * (x * (6 * x - 15) + 10) + .5 * x * x * (3 - 2 * x)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    data = random_values(sys.argv[1])
    assets = ROOT / "assets"
    (assets / "bloom").mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.set_content("<!doctype html><meta charset=utf-8>")
        page.add_script_tag(content=(ROOT / "tools" / "engine.js").read_text(encoding="utf-8"))
        page.add_script_tag(content=PAGE)
        for name, uri in page.evaluate("d => finished(d)", data).items():
            (assets / f"{name}.webp").write_bytes(decode(uri))
        for n in range(FRAMES):
            t = n / (FRAMES - 1)
            uri = page.evaluate("o => frame(o)", [ease((t - d) / (1 - d)) for d in DELAY])
            im = Image.open(io.BytesIO(decode(uri))).convert("RGB")
            im = im.crop((10, 8, 592, 644)).resize((495, 541), Image.LANCZOS)
            im.save(assets / "bloom" / f"{n:02d}.webp", quality=55, method=6)
            print(f"\rbloom frame {n + 1}/{FRAMES}", end="", flush=True)
        browser.close()
    particles = {k: data[k] for k in ("drift", "motes", "sparks")}
    (ROOT / "js" / "data.js").write_text(
        "/* Positions of the drifting petals, golden motes and sparkles (32-bit floats, base64).\n"
        "   Written by tools/build_art.py. */\nconst PARTICLES = " + json.dumps(particles, indent=1) + ";\n",
        encoding="utf-8")
    print("\ndone")


if __name__ == "__main__":
    main()
