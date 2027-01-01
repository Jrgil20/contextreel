#!/usr/bin/env python3
"""Subset the theme fonts to Spanish/English and measure them. Only needed to add or replace a font.

    pip install fonttools brotli
    python scripts/build-fonts.py

Writes <id>.woff2, one licence per family and metrics.json in src/pipeline/visual/fonts/. Kerning and
ligatures are dropped: the composition disables them so that these widths match what Chrome draws.
"""
import io, json, pathlib, urllib.parse, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = pathlib.Path(__file__).resolve().parent.parent / "src/pipeline/visual/fonts"
BASE = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
FONTS = {
    "anton": ("anton/Anton-Regular.ttf", {}),
    "inter": ("inter/Inter[opsz,wght].ttf", {"wght": 800, "opsz": 14}),
    "mono": ("jetbrainsmono/JetBrainsMono[wght].ttf", {"wght": 700}),
    "monoText": ("jetbrainsmono/JetBrainsMono[wght].ttf", {"wght": 500}),
    "geist": ("geist/Geist[wght].ttf", {"wght": 600}),
    "geistText": ("geist/Geist[wght].ttf", {"wght": 500}),
    "serif": ("instrumentserif/InstrumentSerif-Regular.ttf", {}),
    "serifItalic": ("instrumentserif/InstrumentSerif-Italic.ttf", {}),
    "grotesk": ("hankengrotesk/HankenGrotesk[wght].ttf", {"wght": 600}),
    "interTight": ("intertight/InterTight[wght].ttf", {"wght": 800}),
    "interTightText": ("intertight/InterTight[wght].ttf", {"wght": 600}),
    "plexMono": ("ibmplexmono/IBMPlexMono-Medium.ttf", {}),
    "saira": ("sairasemicondensed/SairaSemiCondensed-SemiBold.ttf", {}),
}
# The classic engine uses every weight of Inter. HyperFrames brings its own; the backup renderer uses this one.
VARIABLE = {"interClassic": ("inter/Inter[opsz,wght].ttf", {"opsz": 14, "wght": (400, 900)})}
CHARS = [*range(0x20, 0x7F), *range(0xA0, 0x180), *map(ord, "–—‘’“”•…€™←↑→↓✓×−")]


def fetch(path):
    with urllib.request.urlopen(BASE + urllib.parse.quote(path)) as res:
        return res.read()


metrics = {}
OUT.mkdir(parents=True, exist_ok=True)
for name, (path, axes) in {**FONTS, **VARIABLE}.items():
    font = TTFont(io.BytesIO(fetch(path)))
    if "fvar" in font:
        font = instancer.instantiateVariableFont(font, axes)
        # Reload it: the subsetter needs the remaining variations already packed.
        packed = io.BytesIO()
        font.save(packed)
        font = TTFont(io.BytesIO(packed.getvalue()))
    options = subset.Options(layout_features=[], flavor="woff2", notdef_outline=True)
    tool = subset.Subsetter(options)
    tool.populate(unicodes=CHARS)
    tool.subset(font)
    font.flavor = "woff2"
    font.save(OUT / f"{name}.woff2")
    (OUT / f"{path.split(chr(47))[0]}-OFL.txt").write_bytes(fetch(path.split("/")[0] + "/OFL.txt"))
    if name in VARIABLE:
        continue  # laid out by the browser, never measured
    upm = font["head"].unitsPerEm
    typo = font["OS/2"].fsSelection & 128
    asc = (font["OS/2"].sTypoAscender if typo else font["hhea"].ascent) / upm
    desc = -(font["OS/2"].sTypoDescender if typo else font["hhea"].descent) / upm
    cmap, hmtx = font.getBestCmap(), font["hmtx"]
    metrics[name] = {
        # Where the baseline falls in a CSS box with line-height 1.
        "baseline": round((1 - (asc + desc)) / 2 + asc, 4),
        "cap": round(font["OS/2"].sCapHeight / upm, 4),
        "adv": {chr(code): round(hmtx[glyph][0] / upm, 4) for code, glyph in sorted(cmap.items())},
    }
    print(name, metrics[name]["baseline"], metrics[name]["cap"], len(metrics[name]["adv"]))
(OUT / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8")
