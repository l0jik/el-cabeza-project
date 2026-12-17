/* The last game finished on this device, for Watch a replay's LAST GAME
   card (user, of the sheet: "When a game ends and you pull this screen
   up, there should be a button there to say replay, game just played, or
   most recent game, or game you just lost, or some, I don't know,
   something like that. But yeah, give me some options here before we
   make any changes."; the picks: the card at the top of the sheet, the
   last game only, kept on this device, a line saying how it went,
   finished games only; its button "Watch a replay of the last game",
   user: "it just sounds like it means to play it again").

   Kept when a game is won or lost (not one ended by hand or left for a
   New Game, and not a replay playing out): its replay code (engine/
   replay.js, the one Copy Move Log adds), who won and how, how it went
   for you when there was a "you" (against the computer, online), its
   length and when it ended. It stays until the next game is finished:
   through New Game, a reload, another world; and it travels with Save &
   carry, as every el-cabeza: key does (chassis/saves.js). */
export const LAST_GAME_KEY = "el-cabeza:last-game";

export function keepLastGame({ code, winner, why, you, turns, at }) {
  try {
    window.localStorage.setItem(LAST_GAME_KEY, JSON.stringify({ v: 1, code, winner, why, you: you || null, turns, at }));
  } catch (e) { /* nowhere to keep it: the card just doesn't show */ }
}

export function lastGame() {
  try {
    const g = JSON.parse(window.localStorage.getItem(LAST_GAME_KEY) || "null");
    return g && g.v === 1 && typeof g.code === "string" && g.code ? g : null;
  } catch (e) {
    return null;
  }
}

/* How long ago it ended, in the game's language ("3 minutes ago",
   "yesterday"; Intl's own words), or null where Intl can't say it. */
export function endedAgo(at, lang, now = Date.now()) {
  if (!Number.isFinite(at) || typeof Intl === "undefined" || typeof Intl.RelativeTimeFormat !== "function") return null;
  try {
    const rtf = new Intl.RelativeTimeFormat(lang || "en", { numeric: "auto" });
    const s = Math.max(0, Math.round((now - at) / 1000));
    if (s < 45) return rtf.format(0, "second");
    const m = Math.round(s / 60);
    if (m < 60) return rtf.format(-m, "minute");
    const h = Math.round(m / 60);
    if (h < 24) return rtf.format(-h, "hour");
    const d = Math.round(h / 24);
    if (d < 7) return rtf.format(-d, "day");
    return new Date(at).toLocaleDateString(lang || "en", { day: "numeric", month: "short", year: new Date(at).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
  } catch (e) {
    return null;
  }
}
