"""驗證合成產物，不依賴作業系統字型替代。"""
import base64
import json
import string
import unittest
from pathlib import Path

try:
    from fontTools.pens.boundsPen import BoundsPen
    from fontTools.ttLib import TTFont
except ModuleNotFoundError:
    TTFont = None

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = ROOT / "assets" / "fonts"


@unittest.skipUnless(TTFont, "字型檢查需要fonttools；重建WOFF2另需brotli")
class AngelFontTests(unittest.TestCase):
    def test_source_mapping_and_exclusions(self):
        manifest = json.loads((DIRECTORY / "angel-rain-sources.json").read_text(encoding="utf-8"))
        mapping = manifest["mapping"]
        self.assertEqual(len(mapping), 85)
        for char in string.ascii_letters:
            self.assertEqual(mapping[char], "angel")
        for char in string.digits:
            self.assertEqual(mapping[char], "scifi")
        for char in "#%&*":
            self.assertEqual(mapping[char], "simsun")
        self.assertEqual(set(manifest["excluded"]), set("+-<=>^`|~"))
        self.assertEqual(set(mapping) | set(manifest["excluded"]), set(string.ascii_letters + string.digits + string.punctuation))

    def test_browser_asset_matches_font_and_whitelist(self):
        source = (DIRECTORY / "angel-rain-font.js").read_text(encoding="utf-8")
        asset = json.loads(source.split("window.windingRainFont=", 1)[1].strip().removesuffix(";"))
        manifest = json.loads((DIRECTORY / "angel-rain-sources.json").read_text(encoding="utf-8"))
        self.assertEqual(asset["characters"], manifest["characters"])
        self.assertEqual(base64.b64decode(asset["url"].split(",", 1)[1]), (DIRECTORY / "angel-rain-mono.woff2").read_bytes())

    def test_both_formats_have_uniform_visible_bounds_and_cells(self):
        manifest = json.loads((DIRECTORY / "angel-rain-sources.json").read_text(encoding="utf-8"))
        for extension in ("ttf", "woff2"):
            with self.subTest(extension=extension), TTFont(DIRECTORY / ("angel-rain-mono." + extension)) as font:
                cmap = font.getBestCmap()
                self.assertEqual(set(cmap), {ord(c) for c in manifest["characters"] + " "})
                self.assertEqual(font["head"].unitsPerEm, 1000)
                self.assertEqual(font["hhea"].ascent-font["hhea"].descent+font["hhea"].lineGap, 1000)
                self.assertEqual(font["post"].isFixedPitch, 1)
                glyphs = font.getGlyphSet()
                for code, name in cmap.items():
                    self.assertEqual(font["hmtx"][name][0], 1000)
                    if code == 32:
                        continue
                    pen = BoundsPen(glyphs)
                    glyphs[name].draw(pen)
                    self.assertIsNotNone(pen.bounds, chr(code))
                    for actual, expected in zip(pen.bounds, (100, 100, 900, 900)):
                        self.assertAlmostEqual(actual, expected, delta=1, msg=f"{extension} {chr(code)} bounds {pen.bounds}")


if __name__ == "__main__":
    unittest.main()
