#!/usr/bin/env python3
"""Build single-file HTML outputs (dist/artifact_build.html & dist/index.html)
from modular ES sources and verify JavaScript syntax with `node --check`.
"""

import os
import re
import shutil
import subprocess
import tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(ROOT, "src")
PWA_DIR = os.path.join(ROOT, "pwa")
DIST_DIR = os.path.join(ROOT, "dist")

JS_ORDER = [
    "garment-art.js",
    "starter-data.js",
    "vision-engine.js",
    "ai-engine.js",
    "storage.js",
    "qrcode.js",
    "github-sync.js",
    "notion-importer.js",
    "batch-ops.js",
    "app.js",
]

DARK_TOKEN_BLOCK = """
  --background: #141312;
  --content: #1C1A18;
  --card: #1F1D1B;
  --sidebar: #181615;
  --border: #2F2B27;
  --card-border: #2F2B27;
  --foreground: #F2EFE9;
  --muted-foreground: #A69F95;
  --placeholder: #726C63;
  --primary: #E4D8C7;
  --primary-foreground: #1A1816;
  --secondary: #282522;
  --secondary-foreground: #F2EFE9;
  --accent: #C7895A;
  --link: #D7A074;
  --success: #4AA878;
  --warning: #DE9A3E;
  --error: #E0665E;
"""

STANDALONE_THEME_CSS = f"""
:root {{
  --background: #F6F4F0;
  --content: #EDEAE3;
  --card: #FFFFFF;
  --sidebar: #EFECE6;
  --border: #E2DDD3;
  --card-border: #E2DDD3;
  --foreground: #1F1D1A;
  --muted-foreground: #6C665E;
  --placeholder: #9A938A;
  --primary: #2B2623;
  --primary-foreground: #FAF8F5;
  --secondary: #EFECE6;
  --secondary-foreground: #1F1D1A;
  --accent: #A3663B;
  --link: #7D4E2D;
  --success: #2F7D57;
  --warning: #B5741E;
  --error: #B8423B;
}}
:root.dark {{
{DARK_TOKEN_BLOCK}
}}
@media (prefers-color-scheme: dark) {{
  :root:not(.light) {{
{DARK_TOKEN_BLOCK}
  }}
}}
"""

PWA_HEAD_TAGS = """<link rel="manifest" href="./manifest.webmanifest" />
  <meta name="theme-color" content="#F6F4F0" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="素衣阁" />
  <link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png" />"""

PWA_SW_SCRIPT = """<script>
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  </script>"""


def strip_esm_syntax(code: str) -> str:
    # Remove single-line and multi-line import statements
    code = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*\n?", "", code, flags=re.MULTILINE)
    # Strip leading `export ` before declarations
    code = re.sub(r"^export\s+(?=(async\s+function|function|const|let|var|class)\b)", "", code, flags=re.MULTILINE)
    return code


def build():
    os.makedirs(DIST_DIR, exist_ok=True)

    with open(os.path.join(SRC_DIR, "template.html"), "r", encoding="utf-8") as f:
        template = f.read()

    with open(os.path.join(SRC_DIR, "styles.css"), "r", encoding="utf-8") as f:
        styles_raw = f.read()

    js_parts = []
    for fname in JS_ORDER:
        path = os.path.join(SRC_DIR, fname)
        with open(path, "r", encoding="utf-8") as f:
            raw = f.read()
        cleaned = strip_esm_syntax(raw)
        js_parts.append(f"// --- {fname} ---\n{cleaned}")

    bundled_js = "(function () {\n'use strict';\n\n" + "\n\n".join(js_parts) + "\n\n})();\n"

    # Syntax check bundled JS using node --check
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
        tmp.write(bundled_js)
        tmp_path = tmp.name
    try:
        res = subprocess.run(["node", "--check", tmp_path], capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"JavaScript syntax error in bundle:\n{res.stderr}")
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

    # 1. Artifact build (no :root color fallback and no external PWA assets!)
    artifact_css = styles_raw.replace("/* STANDALONE_THEME_TOKENS */", "").strip()
    artifact_html = (
        template.replace("/* PWA_META_PLACEHOLDER */", '<link rel="icon" href="data:," />')
        .replace("/* PWA_SW_PLACEHOLDER */", "")
        .replace("/* INLINE_CSS_PLACEHOLDER */", artifact_css)
        .replace("/* INLINE_JS_PLACEHOLDER */", bundled_js)
    )

    artifact_path = os.path.join(DIST_DIR, "artifact_build.html")
    with open(artifact_path, "w", encoding="utf-8") as f:
        f.write(artifact_html)

    # 2. Standalone portable PWA build (includes light/dark tokens + PWA meta & SW)
    standalone_css = styles_raw.replace("/* STANDALONE_THEME_TOKENS */", STANDALONE_THEME_CSS.strip()).strip()
    standalone_html = (
        template.replace("/* PWA_META_PLACEHOLDER */", PWA_HEAD_TAGS)
        .replace("/* PWA_SW_PLACEHOLDER */", PWA_SW_SCRIPT)
        .replace("/* INLINE_CSS_PLACEHOLDER */", standalone_css)
        .replace("/* INLINE_JS_PLACEHOLDER */", bundled_js)
    )

    standalone_path = os.path.join(DIST_DIR, "index.html")
    with open(standalone_path, "w", encoding="utf-8") as f:
        f.write(standalone_html)

    # 3. Copy PWA static assets into dist/
    copied = []
    if os.path.isdir(PWA_DIR):
        for fname in sorted(os.listdir(PWA_DIR)):
            src = os.path.join(PWA_DIR, fname)
            if os.path.isfile(src):
                shutil.copy2(src, os.path.join(DIST_DIR, fname))
                copied.append(fname)

    print("Built successfully:")
    print(f"  - {artifact_path} ({len(artifact_html)} bytes, {artifact_html.count(chr(10)) + 1} lines)")
    print(f"  - {standalone_path} ({len(standalone_html)} bytes, {standalone_html.count(chr(10)) + 1} lines)")
    if copied:
        print(f"  - PWA assets copied: {', '.join(copied)}")


if __name__ == "__main__":
    build()
