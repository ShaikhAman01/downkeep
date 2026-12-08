import hashlib
import importlib.util
import re
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_build():
    spec = importlib.util.spec_from_file_location("site_build", ROOT / "site" / "build.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class SiteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.build = load_build()
        cls.temp = tempfile.TemporaryDirectory()
        cls.dist = cls.build.build(Path(cls.temp.name) / "dist")

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_the_site_is_built(self):
        for name in ("index.html", "privacy.html", "terms.html", "404.html", "style.css", "site.js", "_headers", "robots.txt", "sitemap.xml", "icon.svg"):
            self.assertTrue((self.dist / name).is_file(), name)
        landing = (self.dist / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("__VERSION__", landing)
        self.assertIn(self.build.version(), landing)
        logo = ROOT / "src" / "downkeep" / "page" / "icon.svg"
        self.assertEqual(hashlib.sha256(logo.read_bytes()).digest(), hashlib.sha256((self.dist / "icon.svg").read_bytes()).digest())

    def test_every_page_has_the_shared_header_and_footer(self):
        for name in ("index.html", "privacy.html", "terms.html", "404.html"):
            text = (self.dist / name).read_text(encoding="utf-8")
            self.assertNotIn("<!--#", text, name)
            self.assertNotIn("__VERSION__", text, name)
            self.assertIn('<header class="top">', text, name)
            self.assertIn('<footer class="foot">', text, name)
            self.assertIn('href="/privacy"', text, name)

    def test_the_legal_pages_are_in_the_sitemap(self):
        sitemap = (self.dist / "sitemap.xml").read_text(encoding="utf-8")
        for name in ("privacy.html", "terms.html"):
            self.assertIn(f"https://downkeep.shaikhaman.in/{name.removesuffix('.html')}</loc>", sitemap)
            text = (self.dist / name).read_text(encoding="utf-8")
            self.assertRegex(text, r"<title>[^<]+</title>")
            self.assertIn(f'<link rel="canonical" href="https://downkeep.shaikhaman.in/{name.removesuffix(".html")}">', text)
            self.assertIn("Last updated", text)

    def test_there_is_no_demo_or_mockup(self):
        self.assertFalse((self.dist / "demo").exists())
        self.assertFalse((self.dist / "mock").exists())
        for name in ("index.html", "privacy.html", "terms.html", "404.html", "sitemap.xml"):
            self.assertNotIn("/demo/", (self.dist / name).read_text(encoding="utf-8"), name)

    def test_nothing_reaches_outside_the_site(self):
        for name in ("site.js", "style.css"):
            self.assertNotRegex((self.dist / name).read_text(encoding="utf-8"), r"https?://[a-z0-9]", name)

    def test_the_site_is_light_only(self):
        for name in ("style.css", "index.html", "privacy.html", "terms.html", "404.html"):
            self.assertNotIn("prefers-color-scheme", (self.dist / name).read_text(encoding="utf-8"), name)
        self.assertRegex((self.dist / "style.css").read_text(encoding="utf-8"), r"color-scheme:\s*light;")

    def test_headers_keep_scripts_and_requests_to_the_site(self):
        headers = (self.dist / "_headers").read_text(encoding="utf-8")
        policy = re.search(r"Content-Security-Policy: (.+)", headers)[1]
        for part in ("default-src 'none'", "script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'"):
            self.assertIn(part, policy)
        self.assertNotIn("unsafe", policy)
        for name in ("Strict-Transport-Security", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"):
            self.assertIn(f"{name}:", headers)
        for name in ("index.html", "privacy.html", "terms.html", "404.html"):
            text = (self.dist / name).read_text(encoding="utf-8")
            self.assertNotRegex(text, r"<script(?![^>]*\bsrc=)", name)
            self.assertNotRegex(text, r"\sstyle=", name)


if __name__ == "__main__":
    unittest.main()
