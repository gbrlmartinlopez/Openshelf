#!/usr/bin/env node
// Write the whole public site as static files, for GitHub Pages.
//
//   node hosting/prerender.js <pages-dir>
//
// <pages-dir> is the gh-pages checkout and must already hold data/ (catalog.json,
// apps/, thumbs/ ...). Every address that api/render.js serves on Vercel is written
// as a file: /app/obs-studio -> app/obs-studio.html (GitHub Pages serves it without
// the .html), plus sitemap.xml, feeds, llms.txt, icons, og.png, the static assets in
// hosting/, 404.html and CNAME. Unknown addresses get 404.html, which still loads the
// interactive app, so any in-app route keeps working.
"use strict";
const fs = require("fs");
const path = require("path");

const out = path.resolve(process.argv[2] || "pages");
const DOMAIN = process.env.OPENSHELF_DOMAIN || "openshelf.live";
process.env.OPENSHELF_DATA_DIR = path.join(out, "data");
process.env.OPENSHELF_PUBLIC_DATA_URL = process.env.OPENSHELF_PUBLIC_DATA_URL || "/data/";
delete process.env.VERCEL;
const R = require("./api/render.js");

const write = (rel, body) => {
  const f = path.join(out, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, body);
};

(async () => {
  const t0 = Date.now();
  if (!fs.existsSync(path.join(out, "data", "catalog.json"))) throw new Error(`${out}/data/catalog.json not found`);
  const C = await R.catalog();

  // Static assets (favicons, logo, manifest, robots.txt).
  const here = __dirname;
  for (const f of fs.readdirSync(here)) {
    if (/\.(ico|svg|png|webmanifest|txt)$/.test(f)) fs.copyFileSync(path.join(here, f), path.join(out, f));
  }
  write("CNAME", DOMAIN + "\n");
  write(".nojekyll", "");
  write(`${R.INDEXNOW_KEY}.txt`, R.INDEXNOW_KEY);
  if (process.env.GOOGLE_VERIFICATION_FILE) write(process.env.GOOGLE_VERIFICATION_FILE, `google-site-verification: ${process.env.GOOGLE_VERIFICATION_FILE}`);
  try { write("og.png", await R.ogImage()); } catch { fs.copyFileSync(path.join(here, "logo.png"), path.join(out, "og.png")); }

  // Feeds and machine-readable files.
  write("sitemap.xml", await R.sitemap());
  write("feed.xml", await R.feed());
  write("new.xml", await R.newFeed());
  write("llms.txt", await R.llms(false));
  write("llms-full.txt", await R.llms(true));

  // Pages.
  const paths = ["/", "/browse", "/collections", "/trust", "/about", "/new", "/updates", "/saved", "/submit"];
  for (const c of C.meta.categories) paths.push(`/category/${c.id}`);
  for (const c of R.COLLECTIONS) paths.push(`/collection/${c[0]}`);
  for (const k of C.alts.keys()) paths.push(`/alternatives/${k}`);
  for (const a of C.apps) paths.push(`/app/${a.id}`);
  for (const k of C.pairs) paths.push(`/compare/${k}`);
  let n = 0, missing = 0;
  for (const p of paths) {
    const r = await R.render(p);
    if (r.status !== 200) { missing++; continue; }
    write(p === "/" ? "index.html" : p.slice(1) + ".html", r.html);
    n++;
  }
  write("404.html", (await R.render("/__not_found__")).html);

  // App icons.
  let icons = 0;
  for (const a of C.apps) {
    if (!a.icon) continue;
    try { const b = await R.icon(a.id); if (b) { write(`icon/${a.id}.webp`, b); icons++; } } catch {}
  }
  console.log(`prerendered ${n} pages (${missing} skipped), ${icons} icons in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${out}`);
})().catch((e) => { console.error(e); process.exit(1); });
