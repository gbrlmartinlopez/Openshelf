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
    if (/\.(ico|svg|png|webmanifest|txt)$/.test(f) || f === "sw.js") fs.copyFileSync(path.join(here, f), path.join(out, f));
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
  const rawById = new Map(JSON.parse(fs.readFileSync(path.join(out, "data", "catalog.json"), "utf8")).apps.map((a) => [a.id, a]));
  let n = 0, missing = 0;
  for (const p of paths) {
    const r = await R.render(p);
    if (r.status !== 200) { missing++; continue; }
    let html = r.html;
    if (p.startsWith("/app/")) {           // the app's own catalog entry, so its page opens without the full catalog
      const a = rawById.get(p.slice(5));
      if (a) { const j = JSON.stringify(a).replace(/</g, "\\u003c"); html = html.replace("window.OPENSHELF = {", () => "window.OPENSHELF = { app: " + j + ","); }
    }
    write(p === "/" ? "index.html" : p.slice(1) + ".html", html);
    n++;
  }
  write("404.html", (await R.render("/__not_found__")).html);

  // Fast-start data and image files (see bootData / writeImages below).
  const raw = JSON.parse(fs.readFileSync(path.join(out, "data", "catalog.json"), "utf8"));
  write("data/boot.json", JSON.stringify(bootData(raw)));
  const imgs = writeImages(raw);
  console.log(`boot.json written; ${imgs.thumbs} card images, ${imgs.shots} screenshots as files`);

  // App icons.
  let icons = 0;
  for (const a of C.apps) {
    if (!a.icon) continue;
    try { const b = await R.icon(a.id); if (b) { write(`icon/${a.id}.webp`, b); icons++; } } catch {}
  }
  console.log(`prerendered ${n} pages (${missing} skipped), ${icons} icons in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${out}`);
})().catch((e) => { console.error(e); process.exit(1); });

// boot.json: everything the home page needs, small enough to arrive in a second on a slow phone.
// The page shows these apps at once and loads the full catalog.json in the background.
function bootData(cat) {
  const apps = cat.apps, now = Date.now();
  const days = (iso) => (now - new Date(iso).getTime()) / 864e5;
  const pick = new Map();
  const take = (list, n) => { for (const a of list.slice(0, n)) pick.set(a.id, a); };
  const ok = apps.filter((a) => a.level !== "low");
  take([...apps].sort((a, b) => b.stars - a.stars), 260);                                   // icon wall, most trusted
  const byAlt = new Map();                                                                  // "alternative to Photoshop" works at once
  for (const a of apps) for (const n of a.alt || []) { const k = n.toLowerCase(); if (!byAlt.has(k)) byAlt.set(k, []); byAlt.get(k).push(a); }
  for (const l of byAlt.values()) take(l.sort((a, b) => b.stars - a.stars), 4);
  take([...ok].filter((a) => (a.trend || 0) > 0).sort((a, b) => b.trend - a.trend), 80);    // trending
  take([...ok].filter((a) => a.added && days(a.added + "T00:00:00Z") <= 15).sort((a, b) => b.stars - a.stars), 160);  // new
  take([...ok].filter((a) => a.released && days(a.released) <= 22).sort((a, b) => b.stars - a.stars), 120);           // fresh releases
  take([...ok].filter((a) => a.created && days(a.created) < 900).sort((a, b) => b.stars / Math.max(60, days(b.created)) - a.stars / Math.max(60, days(a.created))), 60);
  take([...apps].filter((a) => a.downloads).sort((a, b) => b.downloads - a.downloads), 40);  // top downloads
  for (const c of cat.meta.categories) take(ok.filter((a) => a.cat === c.id && a.level === "high").sort((a, b) => b.stars - a.stars), 3);
  const stats = {};
  for (const os of ["all", "windows", "mac", "linux"]) {
    const l = os === "all" ? apps : apps.filter((a) => a.platforms.includes(os));
    const st = { n: l.length, high: 0, good: 0, caution: 0, low: 0, week: 0, cats: {} };
    for (const a of l) { st[a.level]++; st.cats[a.cat] = (st.cats[a.cat] || 0) + 1; if (a.released && days(a.released) <= 7) st.week++; }
    stats[os] = st;
  }
  // light entries: enough for cards, lists and search; the full entry arrives with catalog.json
  const lite = (a) => {
    const o = { ...a, _lite: 1 };
    delete o.parts; delete o.install;
    o.topics = (a.topics || []).filter((t) => /-alternatives?$/.test(t));
    if (o.desc && o.desc.length > 150) o.desc = o.desc.slice(0, 147).trimEnd() + "…";
    return o;
  };
  return { meta: cat.meta, stats, apps: [...pick.values()].map(lite) };
}

// Card images and screenshots as plain image files, loaded only when they scroll into view,
// instead of megabyte-sized JSON bundles of base64 images.
function writeImages(cat) {
  const dir = path.join(out, "data");
  let thumbs = 0, shots = 0;
  const byBucket = new Map();
  for (const a of cat.apps) if (a.thumb) { const b = a.shard % 16; if (!byBucket.has(b)) byBucket.set(b, []); byBucket.get(b).push(a); }
  for (const [b, list] of byBucket) {
    let t; try { t = JSON.parse(fs.readFileSync(path.join(dir, "thumbs", `${b}.json`), "utf8")); } catch { continue; }
    for (const a of list) {
      const uri = t[a.thumb];
      if (uri && uri.startsWith("data:")) { write(`thumb/${a.id}.webp`, Buffer.from(uri.split(",")[1], "base64")); thumbs++; }
    }
  }
  const ext = (uri) => (uri.match(/^data:image\/(\w+)/) || [, "webp"])[1].replace("jpeg", "jpg");
  for (const f of fs.readdirSync(path.join(dir, "apps"))) {
    if (!f.endsWith(".json")) continue;
    const fp = path.join(dir, "apps", f);
    let d; try { d = JSON.parse(fs.readFileSync(fp, "utf8")); } catch { continue; }
    let changed = false;
    for (const [id, v] of Object.entries(d)) {
      if (!Array.isArray(v.shots)) continue;
      v.shots = v.shots.map((s, i) => {
        if (typeof s !== "string" || !s.startsWith("data:")) return s;
        const rel = `shot/${id}-${i}.${ext(s)}`;
        write(rel, Buffer.from(s.split(",")[1], "base64")); shots++; changed = true;
        return "/" + rel;
      });
    }
    if (changed) fs.writeFileSync(fp, JSON.stringify(d));
  }
  return { thumbs, shots };
}
