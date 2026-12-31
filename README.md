# Daisy Bouquet in Letters 🌼

A bunch of daisies that bloom in your browser. Look closely and you'll see they're made of words: *daisy*, *sunlight*, *stem*, *leaf*, *satinribbon*.

![The bouquet blooming](docs/bloom.gif)

Hi, I'm Efad. This is how this little thing came together, including the parts that went wrong.

## Try it

Open `index.html`, or visit the GitHub Pages link once you've turned it on. No installs, no frameworks, just HTML, CSS and JavaScript.

| Do this | What happens |
|---|---|
| `R` or **re-bloom** | watch them open again |
| `W` or **wind** | gentle sway on or off |
| `Space` or **animate** | pause everything |
| `Z` or tap the flowers | full size, so you can read the letters |
| `S` or **save png** | download a picture (works on the hosted page) |
| `H` | hide the buttons |

## How I built it, step by step

I didn't do this alone. I built it with an AI (Claude): I made a rough version  , explained how i want it , tried each version on my own devices, and complained until it was right.

### 1. Started from a Python script
It all began with reel (i was lwky hocked) , downloaded`daisy_bouquet.py`, a script credited to **diamondart.dev** that paints one still picture of a bouquet out of letters. I wanted it alive in a browser.

My first try was from a rough shapes of flowers and soft animation(did that animation using ai written description ) . It worked, but it didn't look like the original. Once learning from the actual script anf tought claude to copy its animations , things got much better(hell yeah).

### 2. Rebuilt the flowers in JavaScript
The flowers aren't drawings btw . Each petal is a curved 3D surface, and millions of tiny points get lit and shaded (yes look well u will see them): a warm key light, a cool fill light, soft shadows. Stems, leaves and the ribbon bow are made the same way.

### 3. Turned the picture into letters
The image is cut into a grid of tiny cells. Each cell picks a letter from a word that matches what's there (petal, pollen, stem, ribbon). Where there's a sharp edge, it picks a character shaped like that edge, such as `/ \ | _`. A soft glow goes on top.

### 4. Fought the lag
It crawled on my Chromebook (so laggy), because it redrew every letter on every frame. The fix was obvious in hindsight: paint the bouquet once, then only move the small things (petals, sparkles, wind). (now it works just fine)

### 5. Made it actually bloom
The first "bloom" was just a fade-in. Real flowers don't do that. So the petals were rebuilt to start as closed green buds and unfold, outer ones first, each daisy on its own timing.

### 6. Broke it, twice
- To load faster on phones, I ended up with flat, cartoon-looking petals. Smooth, but ugly. i rather pass it.
- Then the bloom became a video, and for me the animation just didn't show up. Out it went too.

What worked: 72 small pictures of the real letter-art bloom, prepared ahead of time and played at 24 a second. Nothing heavy to calculate on your phone.

## What's in here

```
index.html          the page
css/style.css       how it looks
js/app.js           bloom, wind, particles, buttons
js/data.js          where the petals and sparkles float
assets/             the finished artwork
assets/bloom/       72 bloom frames
tools/engine.js     the 3D flowers, lighting and letter maker
tools/build_art.py  rebuilds everything in assets/
docs/               pictures for this page
```

## Rebuilding the art (optional)

You only need this if you want to change the flowers. You'll also need your own copy of `daisy_bouquet.py`, which isn't included here.

```bash
pip install numpy pygame pillow playwright
playwright install chromium
python tools/build_art.py path/to/daisy_bouquet.py
```

Then play with `tools/engine.js`: move a flower, recolour the ribbon, change the words. Run the command again to see it. Letter shapes depend on the fonts on your computer, so tiny differences are normal.


## Credit

The bouquet design and the letter-art idea come from `daisy_bouquet.py` by **diamondart.dev**. This is a browser version of it. made by efad(eftakhermahmud8 on github)

## License
MIT, see [LICENSE](LICENSE).
