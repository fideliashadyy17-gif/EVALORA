"""A tiny read-only file browser for the ABACUS deliverable.

Serves ABACUS_MENTAL_MATH_COMPETITION/ over HTTP so the PDFs can be opened or
downloaded from a browser. Read-only by design: there is no upload, there is no
delete, and no path outside the deliverable folder can be reached.
"""
from __future__ import annotations

import html
import mimetypes
import os
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                    "..", "..", "ABACUS_MENTAL_MATH_COMPETITION")
ROOT = os.path.abspath(ROOT)

PAGE = """<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ABACUS \u2014 {title}</title>
<style>
  :root {{ --ink:#12211c; --soft:#5c6b66; --faint:#8a9793; --ever:#0f3d33;
           --ever2:#14594a; --gold:#b8862b; --rule:#e2e8e5; --bg:#f6f8f7; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; background:var(--bg); color:var(--ink);
          font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; }}
  header {{ background:var(--ever); color:#fff; padding:26px 22px 22px; }}
  .brand {{ font-size:12px; letter-spacing:.16em; text-transform:uppercase;
            color:#d9c48a; font-weight:700; }}
  h1 {{ margin:8px 0 4px; font-size:23px; font-weight:700; letter-spacing:-.01em; }}
  .sub {{ color:#bcd3ca; font-size:14px; }}
  main {{ max-width:900px; margin:0 auto; padding:24px 18px 60px; }}
  h2 {{ font-size:13px; letter-spacing:.1em; text-transform:uppercase; color:var(--soft);
        margin:30px 0 10px; padding-bottom:7px; border-bottom:1px solid var(--rule); }}
  a.row {{ display:flex; align-items:center; gap:13px; padding:13px 15px; margin-bottom:7px;
           background:#fff; border:1px solid var(--rule); border-radius:9px;
           text-decoration:none; color:var(--ink); transition:.13s; }}
  a.row:hover {{ border-color:var(--ever2); box-shadow:0 2px 10px rgba(15,61,51,.09);
                 transform:translateY(-1px); }}
  .ico {{ flex:0 0 34px; height:34px; border-radius:7px; display:grid; place-items:center;
          font-size:11px; font-weight:800; letter-spacing:.04em; }}
  .pdf {{ background:#fdeceb; color:#a8322a; }}
  .md  {{ background:#e8f2ee; color:var(--ever2); }}
  .nm  {{ flex:1 1 auto; min-width:0; }}
  .nm b {{ display:block; font-size:15px; font-weight:600; word-break:break-word; }}
  .nm span {{ font-size:12.5px; color:var(--faint); }}
  .go {{ flex:0 0 auto; font-size:12.5px; color:var(--ever2); font-weight:600; }}
  .note {{ margin-top:26px; padding:15px 17px; background:#fff; border-left:3px solid var(--gold);
           border-radius:0 8px 8px 0; font-size:13.5px; color:var(--soft); }}
  .note b {{ color:var(--ink); }}
  footer {{ text-align:center; font-size:12px; color:var(--faint); padding:0 0 34px; }}
</style></head><body>
<header>
  <div class="brand">EVALORA &nbsp;\u00b7&nbsp; Oak International School</div>
  <h1>ABACUS MENTAL MATH COMPETITION \u2014 2026\u201327</h1>
  <div class="sub">4 grades \u00b7 20 questions per stage \u00b7 320 questions \u00b7 20 PDFs</div>
</header>
<main>{body}</main>
<footer>Read-only view \u00b7 nothing here is published to the competition platform</footer>
</body></html>
"""


def human(n: int) -> str:
    if n < 1024:
        return "%d o" % n
    if n < 1024 * 1024:
        return "%.0f Ko" % (n / 1024)
    return "%.1f Mo" % (n / 1048576)


def render(path: str) -> str:
    """Build the index for `path`, relative to ROOT."""
    full = os.path.join(ROOT, path)
    parts = ['<a class="row" href="/"><span class="ico md">\u2191</span>'
             '<span class="nm"><b>Racine \u2014 tous les dossiers</b></span></a>'] if path else []

    body = []
    if not path:
        # The home page is built from what is actually on disk, so it cannot
        # drift from the delivery the way a hard-coded list did.
        sections = [
            ("REVISED_QUESTION_PAPERS", "\u00c9preuves",
             "16 sujets \u00b7 4 niveaux \u00d7 4 tours \u00b7 20 questions par tour"),
            ("CONFIDENTIAL_ANSWER_KEYS", "Corrig\u00e9s confidentiels",
             "4 corrig\u00e9s \u00b7 80 questions chacun"),
            ("PREVIOUS_APPROVED", "Version pr\u00e9c\u00e9demment approuv\u00e9e",
             "Les 20 PDF remplac\u00e9s, conserv\u00e9s intacts"),
            ("ORIGINAL_BACKUP", "Premi\u00e8re livraison",
             "Les 21 PDF d'origine, conserv\u00e9s intacts"),
        ]
        for folder, title, sub in sections:
            if not os.path.isdir(os.path.join(ROOT, folder)):
                continue
            body.append("<h2>%s</h2>" % html.escape(title))
            body.append(
                '<a class="row" href="/browse?p=%s"><span class="ico md">\u25b8</span>'
                '<span class="nm"><b>%s/</b><span>%s</span></span>'
                '<span class="go">Ouvrir</span></a>'
                % (urllib.parse.quote(folder), html.escape(folder), html.escape(sub))
            )
        if os.path.exists(os.path.join(ROOT, "DELIVERY_REPORT.md")):
            body.append("<h2>Rapport de livraison</h2>")
            body.append(
                '<a class="row" href="/file?p=DELIVERY_REPORT.md"><span class="ico md">MD</span>'
                '<span class="nm"><b>DELIVERY_REPORT.md</b>'
                '<span>Comptes, contr\u00f4les qualit\u00e9 et corrections</span></span>'
                '<span class="go">Lire</span></a>'
            )
    else:
        entries = sorted(os.listdir(full))
        pdfs = [e for e in entries if e.lower().endswith(".pdf")]
        others = [e for e in entries if not e.lower().endswith(".pdf")]
        if pdfs:
            body.append("<h2>Documents PDF \u2014 ouvrir ou t\u00e9l\u00e9charger</h2>")
            for name in pdfs:
                f = os.path.join(full, name)
                size = human(os.path.getsize(f))
                label = name
                href = "/file?p=%s" % urllib.parse.quote(os.path.join(path, name))
                body.append(
                    '<a class="row" href="%s" target="_blank">'
                    '<span class="ico pdf">PDF</span>'
                    '<span class="nm"><b>%s</b><span>%s</span></span>'
                    '<span class="go">Ouvrir \u2197</span></a>'
                    % (href, html.escape(label), size)
                )
        if others:
            body.append("<h2>Autres</h2>")
            for name in others:
                body.append(
                    '<a class="row" href="/file?p=%s" target="_blank">'
                    '<span class="ico md">MD</span>'
                    '<span class="nm"><b>%s</b></span><span class="go">Lire</span></a>'
                    % (urllib.parse.quote(os.path.join(path, name)), html.escape(name))
                )

    body.append(
        '<div class="note"><b>Comment t\u00e9l\u00e9charger :</b> cliquez sur un document '
        'pour l\'ouvrir dans un nouvel onglet, puis utilisez la fl\u00e8che de '
        't\u00e9l\u00e9chargement du lecteur PDF de votre navigateur. '
        'Le remplissage de la barre d\'adresse <code>?download=1</code> force le '
        't\u00e9l\u00e9chargement direct.</div>'
    )
    return PAGE.format(title="Rapport AOC" if path else "Accueil",
                       body="\n".join(parts + body))


class Handler(BaseHTTPRequestHandler):
    server_version = "AbacusFiles/1.0"

    def _safe(self, rel: str) -> str | None:
        rel = rel.lstrip("/")
        full = os.path.abspath(os.path.join(ROOT, rel))
        if not full.startswith(ROOT + os.sep) and full != ROOT:
            return None
        return full

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        target = (qs.get("p") or [""])[0]
        download = (qs.get("download") or [""])[0] == "1"

        if parsed.path == "/browse":
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(render(target).encode())
            return

        if parsed.path == "/file":
            full = self._safe(target)
            if not full or not os.path.isfile(full):
                self.send_error(404, "Fichier introuvable")
                return
            size = os.path.getsize(full)
            ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
            name = os.path.basename(full)
            disp = "attachment" if download else "inline"
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(size))
            self.send_header(
                "Content-Disposition",
                '%s; filename="%s"' % (disp, name.replace('"', "")),
            )
            self.send_header("Cache-Control", "public, max-age=600")
            self.end_headers()
            with open(full, "rb") as fh:
                while chunk := fh.read(64 * 1024):
                    self.wfile.write(chunk)
            return

        # root
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(render("").encode())

    def log_message(self, fmt: str, *args) -> None:
        pass  # keep the log quiet; only errors matter here


if __name__ == "__main__":
    os.chdir(ROOT)
    srv = ThreadingHTTPServer(("0.0.0.0", 8000), Handler)
    print("Serving %s on 0.0.0.0:8000" % ROOT, flush=True)
    srv.serve_forever()
