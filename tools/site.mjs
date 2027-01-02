/* The website put together (user, 2027-01-02: "Yes, put the new version on
   the website too, And make it clear which one is which."):

     node tools/site.mjs <dir>

   <dir> has the older game's pages in it, as `npm run build` leaves them in
   dist/, and in <dir>/new/ the new version's, as `npm run build` leaves them
   in singularity/dist/; each game's Android app beside it, if there is one.
   deploy-pages.yml calls this last of all, so nothing of it gets into the
   older app, which is made from the same pages.

   - site/: the site's first page, which says which version is which, and its
     pictures and type (home/). An app that isn't there isn't offered.
   - Each page of the older game says so in its title, whatever the game
     itself writes there later: in a tab, a bookmark, a link's preview.
   - What a link's preview shows: in the new version's own page, for it is the
     one that's sent to people; and in the older one's with the story, which
     has a short address for that too, story/ (user: "give me the same kind of
     easily shareable live link for the old version has the story").
   - The older game as an app from its web page (its manifest) keeps to the
     older game's pages: it would open links to the new version as well. */
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { join } from "path";

const DIR = process.argv[2], SITE = new URL("../site/", import.meta.url).pathname, LIVE = "https://l0jik.github.io/el-cabeza-project/";
const at = (f) => join(DIR, f), stop = (why) => { console.error(why); process.exit(1); };
if (!DIR || !existsSync(at("el-cabeza-standard.html"))) stop(`${DIR}: the older game isn't there (npm run build)`);
if (!existsSync(at("new/index.html"))) stop(`${DIR}/new: the new version isn't there (singularity/, npm run build)`);
/** One place in a file, which must be there once. */
const put = (text, what, by) => { if (text.split(what).length !== 2) stop(`"${what}" is there ${text.split(what).length - 1} times`); return text.replace(what, () => by); };

cpSync(SITE, DIR, { recursive: true });
let first = readFileSync(at("index.html"), "utf8");
first = first.replace(/\n *<p class="app" data-app="([^"]+)">.*<\/p>/g, (line, app) => (existsSync(at(app)) ? line : (console.log(`no ${app} this time: not offered`), "")));
writeFileSync(at("index.html"), first);

const OLDER = " · older version";
const MARK = `<script>(()=>{const s=${JSON.stringify(OLDER)},m=()=>{if(!document.title.endsWith(s))document.title+=s};m();new MutationObserver(m).observe(document.querySelector("title"),{childList:true,characterData:true,subtree:true})})()</script>`;
const pages = readdirSync(DIR).filter((f) => /^el-cabeza-.*\.html$/.test(f));
for (const f of pages) writeFileSync(at(f), put(readFileSync(at(f), "utf8"), "</title>", `${OLDER}</title>${MARK}`));
writeFileSync(at("el-cabeza-nova.webmanifest"), put(readFileSync(at("el-cabeza-nova.webmanifest"), "utf8"), '"scope": "./"', '"scope": "./el-cabeza-"'));

/** What a chat shows of a link: a name, a line, a picture. */
const shown = (name, about, address, picture) => `
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${name}" />
    <meta property="og:description" content="${about}" />
    <meta property="og:url" content="${LIVE}${address}" />
    <meta property="og:image" content="${LIVE}home/${picture}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />`;
writeFileSync(at("new/index.html"), put(readFileSync(at("new/index.html"), "utf8"), "<title>El Cabeza</title>", `<title>El Cabeza</title>
    <meta name="robots" content="noindex, nofollow" />${shown("El Cabeza", "A strategy game of rolling blocks, in your browser: for two players, or against the computer, in twenty worlds.", "new/", "card.jpg")}`));
// (The address the story is sent under, and the page it leads to, from which somebody may send it on.)
const STORY = shown("El Cabeza Nova, with the story", "The older version of the game. Its story begins in 1975, at everyone’s favorite department store.", "story/", "story.jpg");
for (const f of ["story/index.html", "el-cabeza-nova.html"]) writeFileSync(at(f), put(readFileSync(at(f), "utf8"), "</title>", `</title>${STORY}`));
/** What the older game's pages need in browsers that aren't Chrome's kin; it was made in those. (Here and not in the game: the older app, which is never another, would be built anew for it and tell every phone of an update.) */
const elsewhere = (BLACK) => {
  // Firefox draws no shape of a page inside one of its filters, and the way through the television has three such (apps/unifiedTransition.jsx, feImage): left empty they push the whole picture aside, with black at
  // two edges. Black ones leave it in its place, as it is in every other browser.
  addEventListener("error", ({ target: t }) => { if (t.localName === "feImage" && /^#/.test(t.getAttribute("href"))) t.setAttribute("href", BLACK); }, true);
  // Apple's browsers let a sound begin only within seconds of a tap, and full screen, asked for in the same tap, takes even that away. So the title's "Begin" was silent there, and every new place of the story till
  // the next tap, for each makes its sound anew; and the commercial on the television, which keeps to its sound, stood still. Now each tap, before the page itself hears of it, wakes what the page has asked for in
  // vain, and one more, which goes to sleep again: the next sound the page makes is that one. (What was woken in a tap may be woken at any time.)
  const Sound = window.AudioContext, { userAgent } = navigator; if (!Sound || !/AppleWebKit/.test(userAgent) || /Chrome|Android/.test(userAgent)) return;
  const { resume, suspend } = Sound.prototype, asked = new Set(), up = (c) => resume.call(c).catch(() => {}); let spare = null, woken = false;
  Sound.prototype.resume = function () { asked.add(this); return resume.call(this); };
  Sound.prototype.suspend = function () { asked.delete(this); return suspend.call(this); };
  const tap = () => {
    for (const c of asked) if (c.state === "running" || c.state === "closed") asked.delete(c); else up(c);
    const c = (spare ??= new Sound()); if (!woken) resume.call(c).then(() => { if (spare === c) { woken = true; return suspend.call(c); } }).catch(() => {});
  };
  for (const on of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(on, tap, true);
  window.AudioContext = function (...how) { if (!spare || how.length) return new Sound(...how); const c = spare; spare = null; woken = false; up(c); return c; };
  window.AudioContext.prototype = Sound.prototype;
};
for (const f of pages) writeFileSync(at(f), put(readFileSync(at(f), "utf8"), "</title>", `</title><script>(${elsewhere})("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAAAAACwAAAAAAQABAAACAkQBADs=")</script>`));

const gone = [...first.matchAll(/(?:href|src)="([^"#:]+)"/g)].map((m) => m[1].split("?")[0]).filter((f) => !existsSync(at(f.endsWith("/") ? `${f}index.html` : f)));
if (gone.length) stop(`the first page leads to what isn't there: ${gone.join(", ")}`);
console.log(`the site is together: the new version in new/, ${pages.length} pages of the older one marked`);
