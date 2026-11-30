/* The corner menu: the game's rules at the top left, in every world, in
   the world's own look (chassis/corner-menu.js has the data and the ten
   looks). Closed, a tab with a line summing the game up; a tap opens the
   card (the laws and their settings, each side's pieces, the board, a
   way into the rules); a tap outside it, Escape or the tab again close
   it. A law's name opens its rules card; "Rules" opens the game's. The
   tab sits dimmed till it's wanted (raise-on-tap.js): a mouse over it, or
   on a touch screen a first tap, raises it, and a second tap opens it. */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { openRules } from "./RulesCards.jsx";
import { cornerMenuParts, picSideOf } from "./corner-menu.js";
import { isoPictures, isoPicturesCached } from "../themes/reality-gate.js";
import { useRaise } from "./raise-on-tap.js";
import { useLanguage } from "./i18n.js";
import { fontsHref } from "./font-links.js";
import { savePreset, presetOf, suggestName } from "../themes/presets.js";

// Each look's type, fetched once (a world's own CSS may already have it;
// the den's Caprasimo, for one, comes late): Google's, or the app's copy.
function useFonts(look, fonts) {
  useEffect(() => {
    if (!fonts || typeof document === "undefined") return;
    const id = `cm-fonts-${look}`;
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = fontsHref(fonts);
    document.head.appendChild(link);
  }, [look, fonts]);
}

// below: the px its top stands at instead of its own (out from under the
// replay's bar), or null. Straight there, no glide: it comes up as a
// replay starts playing, so a glide began over the bar.
// onChangeRules: Change rules on the card (where the rules can be chosen:
// the chassis's askChangeRules), or null.
// pieceLook: the world's own pieces ({ buildPieceVisual, EDGE_RADIUS }),
// for a picture of each kind on the card, or null.
// setupNow: the game's rules as choices (the chassis's), where they may be
// kept as a preset (Save as preset on the card), or null.
export default function CornerMenu({ look, rules, extra = null, audio = null, below = null, onChangeRules = null, setupNow = null, pieceLook = null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  /* Save as preset (corner-menu.js saveBlock; themes/presets.js): "link",
     "form" (the name filled in, to keep or change) or "done" (saved),
     back to the link as the card closes. The rules already kept say so:
     read as the card opens, and again once saved. */
  const [saveMode, setSaveMode] = useState("link");
  const saveModeRef = useRef("link");
  saveModeRef.current = saveMode;
  const [saveInfo, setSaveInfo] = useState({ name: "", saved: null, replaced: false, failed: false });
  useEffect(() => {
    if (!open) { setSaveMode("link"); return; }
    if (!setupNow || rules.standard) return;
    let kept = null;
    try { kept = presetOf(setupNow()); } catch (e) { /* none, then */ }
    setSaveInfo((v) => ({ ...v, saved: kept ? kept.name : null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const commitSave = () => {
    const input = ref.current && ref.current.querySelector(".cm-save-name");
    const name = ((input && input.value) || "").trim() || saveInfo.name;
    let done = null;
    try { done = savePreset(name, setupNow()); } catch (e) { done = null; }
    if (!done) { setSaveInfo((v) => ({ ...v, name: input ? input.value : v.name, failed: true })); return; }
    setSaveInfo({ name: done.entry.name, saved: done.entry.name, replaced: done.replaced, failed: false });
    setSaveMode("done");
  };
  const lift = useRaise(ref, open);
  // (Its lines are made in the language: made again when it changes.)
  useLanguage();
  /* Each kind's picture (user: "badge-size avatars to indicate what each
     piece looked like and not just the name"): drawn once for the world
     and its kinds, in the side that stands out on the card, while nothing
     else is asked of the screen (or straight away, the card opened first),
     and kept (reality-gate.js isoPictures, as the Lab's read-out). */
  const kinds = rules.pieces.map((p) => p.type), kindsKey = kinds.join(",");
  const dark = picSideOf(look) === "dark", picKey = `cm-${look}`;
  const [pics, setPics] = useState(() => (pieceLook && kinds.length ? isoPicturesCached(picKey, kinds, dark) : null));
  useEffect(() => {
    if (!pieceLook || !pieceLook.buildPieceVisual || !kinds.length) return undefined;
    const have = isoPicturesCached(picKey, kinds, dark);
    if (have) { setPics(have); return undefined; }
    setPics(null);
    let live = true;
    const draw = () => { if (!live) return; const p = isoPictures(picKey, pieceLook, kinds, { dark }); if (live) setPics(p); };
    if (open) { draw(); return () => { live = false; }; }
    const idle = typeof window !== "undefined" && window.requestIdleCallback;
    const id = idle ? window.requestIdleCallback(draw, { timeout: 4000 }) : setTimeout(draw, 800);
    return () => { live = false; if (idle) window.cancelIdleCallback(id); else clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picKey, dark, kindsKey, pieceLook, open]);
  // (Not on the standard game: there's Standard Cabeza for that.)
  const save = setupNow && !rules.standard ? { mode: saveMode, ...saveInfo } : null;
  const parts = cornerMenuParts(look, rules, extra, !!onChangeRules, pics, save);
  const { tab, css, fonts } = parts;
  // While a name is being typed the card's markup holds still (a picture
  // arriving, a count changing), so the field isn't made again under the
  // fingers; it catches up once the form's done.
  const frozenRef = useRef(null);
  if (saveMode === "form" && !saveInfo.failed) { if (!frozenRef.current) frozenRef.current = parts.card; } else frozenRef.current = null;
  const card = saveMode === "form" && frozenRef.current ? frozenRef.current : parts.card;
  useFonts(look, fonts);
  // The field as the form opens: in view, ready to type over (a mouse:
  // the name chosen whole; a finger: the cursor at its end).
  useLayoutEffect(() => {
    if (!open || saveMode !== "form") return;
    const root = ref.current, input = root && root.querySelector(".cm-save-name");
    if (!input) return;
    const form = root.querySelector('[data-testid="corner-menu-save-form"]');
    if (form && form.scrollIntoView) form.scrollIntoView({ block: "nearest" });
    try {
      input.focus({ preventScroll: true });
      const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      if (coarse) { const n = input.value.length; input.setSelectionRange(n, n); } else input.select();
    } catch (e) { /* as it is */ }
  }, [open, saveMode]);

  const shut = () => { setOpen(false); if (audio && audio.playDockClose) audio.playDockClose(); };
  /* The card fitted to the screen as it opens (user: "The bottom of the
     menu circled in red is cut off"): as tall as the room from where it
     stands (under the tab, however tall the phone's size of words makes
     that, and however far down a camera's notch puts it) to the screen's
     foot, the rest a scroll inside it; and as much wider as the words are
     bigger (--cm-tz: the phone's size of words, measured, the app passing
     its large font on), so a piece's name and count keep to a line. */
  useLayoutEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    const fit = () => {
      const root = ref.current, card = root && root.querySelector(".cm-card");
      if (!card) return;
      const probe = document.createElement("span");
      probe.textContent = "0";
      probe.style.cssText = "position:absolute;visibility:hidden;font-size:100px;line-height:1";
      root.appendChild(probe);
      const tz = Math.max(1, Math.min(2, (parseFloat(getComputedStyle(probe).fontSize) || 100) / 100));
      probe.remove();
      root.style.setProperty("--cm-tz", tz.toFixed(3));
      const top = Math.max(0, card.getBoundingClientRect().top);
      const shell = document.documentElement.classList.contains("ec-shell");
      card.style.maxHeight = shell
        ? `calc(${Math.round(window.innerHeight - top)}px - var(--ec-shell-bottom, 120px) - 10px)`
        : `calc(${Math.round(window.innerHeight - top - 14)}px - env(safe-area-inset-bottom, 0px))`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) shut(); };
    // (Escape closes the menu first, before anything under it; with a
    // preset's name being typed, just that.)
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (saveModeRef.current === "form") setSaveMode("link"); else shut();
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The markup is the look's; what was pressed is read off it.
  const onClick = (e) => {
    const t = e.target.closest && e.target.closest("[data-cm]");
    if (!t) return;
    const what = t.getAttribute("data-cm");
    if (what === "tab") {
      if (open) shut();
      else if (lift.firstTapRaises(e)) return;
      else { setOpen(true); if (audio && audio.playDockOpen) audio.playDockOpen(); }
    } else if (what === "rules") { setOpen(false); openRules("game"); }
    else if (what === "law") { setOpen(false); openRules("moves", t.getAttribute("data-law")); }
    else if (what === "extra" && extra && extra.onClick) { setOpen(false); extra.onClick(); }
    else if (what === "change" && onChangeRules) { setOpen(false); onChangeRules(); }
    else if (what === "save" && setupNow) {
      let name = "";
      try { name = suggestName(setupNow()); } catch (e) { /* theirs to name */ }
      setSaveInfo((v) => ({ ...v, name, failed: false }));
      setSaveMode("form");
    } else if (what === "save-cancel") setSaveMode("link");
    else if (what === "save-go" && setupNow) commitSave();
  };
  // Enter in the name keeps it.
  const onKeyDown = (e) => {
    if (e.key === "Enter" && e.target && e.target.classList && e.target.classList.contains("cm-save-name")) { e.preventDefault(); if (setupNow) commitSave(); }
  };

  return (
    <div
      ref={ref}
      className={`cm cm-${look}`}
      data-testid="corner-menu"
      data-look={look}
      data-open={open ? "true" : "false"}
      data-raised={lift.raised ? "true" : "false"}
      data-pics={pics ? "true" : "false"}
      onPointerDown={lift.onPointerDown}
      onClick={onClick}
      onKeyDown={onKeyDown}
      style={below != null ? { top: below } : undefined}
    >
      <style>{css}</style>
      <button
        type="button"
        className="cm-tab"
        data-cm="tab"
        data-testid="corner-menu-tab"
        aria-expanded={open}
        dangerouslySetInnerHTML={{ __html: tab }}
      />
      {open && (
        <div
          className="cm-card"
          data-testid="corner-menu-card"
          role="dialog"
          aria-label="This game's rules"
          dangerouslySetInnerHTML={{ __html: card }}
        />
      )}
    </div>
  );
}
