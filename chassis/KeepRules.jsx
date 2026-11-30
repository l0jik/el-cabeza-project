/* Keep these rules, on the end-of-game card (user, of a game's rules:
   "when I'm in the game, there's no way to save this for the future"; of
   the options, C): the rules just played, named, and a button to keep
   them as a preset (themes/presets.js); tapped, the name filled in to
   keep or change, with Cancel and Save; kept, said so and where to find
   it. Rules already kept say so instead of the button. In the card's own
   look: its colours (the theme's COLORS) and its outlined button, as
   Move Log's. */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { savePreset, presetOf, suggestName, withName, NAME_MAX } from "../themes/presets.js";

// A line with the player's own name for the rules in it, shown as it is
// (a component's words aren't looked up again: chassis/i18n-jsx).
const Their = ({ text }) => text;

const MONO = "'IBM Plex Mono', monospace";

// setupNow(): the game's rules as choices (the chassis's). open: the card's
// up (each time it comes up, afresh). colors: the theme's COLORS.
export default function KeepRules({ setupNow, open, colors }) {
  const [mode, setMode] = useState("idle"); // "idle" | "naming" | "kept"
  const [suggested, setSuggested] = useState(""); // the name filled in
  const [name, setName] = useState("");
  const [kept, setKept] = useState(null); // { name, replaced, before }
  const [failed, setFailed] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    setMode("idle");
    setFailed(false);
    let have = null, nm = "";
    try { const sel = setupNow(); have = presetOf(sel); nm = suggestName(sel); } catch (e) { /* nothing to say */ }
    setKept(have ? { name: have.name, before: true } : null);
    setSuggested(nm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // The field as it opens: ready to type over (a mouse: the name chosen
  // whole; a finger: the cursor at its end).
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (mode !== "naming" || !input) return;
    try {
      input.focus({ preventScroll: true });
      const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      if (coarse) { const n = input.value.length; input.setSelectionRange(n, n); } else input.select();
    } catch (e) { /* as it is */ }
  }, [mode]);
  const save = () => {
    let done = null;
    try { done = savePreset(name, setupNow()); } catch (e) { done = null; }
    if (!done) { setFailed(true); return; }
    setKept({ name: done.entry.name, replaced: done.replaced });
    setMode("kept");
  };

  const ink = colors.charcoal, quiet = colors.slate;
  const caps = { fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.14em", textTransform: "uppercase", lineHeight: 1.55 };
  const button = (filled) => ({
    fontFamily: MONO, fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", padding: "10px 14px", cursor: "pointer",
    color: filled ? colors.cream : ink, background: filled ? ink : "transparent", border: `1.5px solid ${ink}`,
  });
  const wrap = { marginTop: 18, paddingTop: 16, borderTop: `1px solid ${colors.slateSoft || quiet}`, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 };

  if (kept && (mode === "kept" || kept.before)) {
    return (
      <div data-testid="victory-keep" data-state="kept" role="status" style={wrap}>
        <p data-testid="victory-kept" style={{ ...caps, margin: 0, color: ink }}>
          <span aria-hidden="true">{"★ "}</span><Their text={withName(kept.replaced ? "Replaced “{name}”." : "Kept as “{name}”", kept.name)} />
        </p>
        {!kept.before && <p style={{ ...caps, margin: 0, fontSize: 9.5, color: quiet }}>In Saved presets when you next set up a game</p>}
      </div>
    );
  }
  if (mode === "naming") {
    return (
      <div data-testid="victory-keep" data-state="naming" style={wrap}>
        <label htmlFor="ec-keep-rules-name" style={{ ...caps, color: quiet }}>Keep these rules as</label>
        <input
          id="ec-keep-rules-name"
          ref={inputRef}
          data-testid="victory-keep-name"
          type="text"
          maxLength={NAME_MAX}
          value={name}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          onChange={(e) => { setName(e.target.value); if (failed) setFailed(false); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
          style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", fontFamily: MONO, fontSize: 13.5, color: ink, background: "transparent", border: `1.5px solid ${ink}`, borderRadius: 0, outline: "none" }}
        />
        {failed && <p data-testid="victory-keep-failed" style={{ ...caps, margin: 0, color: ink }}>Couldn't save — this browser is blocking storage.</p>}
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="ec-btn ec-btn-invert" data-testid="victory-keep-cancel" onClick={() => setMode("idle")} style={button(false)}>Cancel</button>
          <button type="button" className="ec-btn" data-testid="victory-keep-save" onClick={save} style={button(true)}>Save</button>
        </div>
      </div>
    );
  }
  return (
    <div data-testid="victory-keep" data-state="idle" style={wrap}>
      <p data-testid="victory-rules-name" style={{ ...caps, margin: 0, color: quiet }}><Their text={withName("This game: {name}", suggested)} /></p>
      <button type="button" className="ec-btn ec-btn-invert" data-testid="victory-keep-rules" onClick={() => { setName(suggested); setFailed(false); setMode("naming"); }} style={button(false)}>
        <span aria-hidden="true">{"☆ "}</span>Keep these rules
      </button>
    </div>
  );
}
