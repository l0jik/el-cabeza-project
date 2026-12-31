/** Menu, worlds, settings, moves, and watching a replay. */
import { saveFile } from '../app/shell';
import { CREDITS } from '../audio/credits';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Player } from '../core/types';
import { decodeReplay, turnNotation, toLogText, type NotedTurn, type Replay } from '../game/record';
import { hushed, readSettings, set, settings, store, type Settings } from '../app/settings';
import { sidesOf } from '../app/woods';
import type { Levels } from '../audio/sounds';
import { count, LANGUAGES, speak, t } from '../i18n';
import { AVAILABLE, loadWorld, type Shelf } from '../worlds';
import { app, sheet } from './app-context';
import { COMMANDS, keyLabel } from './commands';
import { Icon } from './icons';
import { Button, Copy, Field, Question, Segmented, Sheet, Slider, Switch } from './kit';
import { boardSize, pieceName, resultLine, sideName, titleOf } from './words';
import { LEVEL_TEXT } from './setup';

const close = () => { sheet.value = null; };

export function Menu() {
  const groups = { game: t('Game'), view: t('View'), more: t('More') };
  const list = COMMANDS.filter((c) => c.shown?.() ?? true), s = app(), { computer, level } = settings.value, playing = s.phase.value === 'play';
  return (
    <Sheet title={t('Menu')} onClose={close}>
      {!['setup', 'setout'].includes(s.phase.value) && <button type="button" class="link-row this-game" onClick={() => { s.sound.tick(); sheet.value = 'game'; }}>
        <Icon name="world" /><span class="row-text"><b>{t('This game')}</b><small>{[t(s.world.value?.name ?? ''), t('{size} board', { size: boardSize(s.rules.value) }), titleOf(s.rules.value, s.match.opening)].filter(Boolean).join(' · ')}</small></span><Icon name="next" />
      </button>}
      {(Object.keys(groups) as (keyof typeof groups)[]).map((g) => (
        <section key={g}><h3>{groups[g]}</h3><div class="commands">
          {list.filter((c) => c.group === g).map((c) => (
            <button type="button" key={c.id} disabled={!(c.enabled?.() ?? true)} title={c.tip?.()} onClick={() => { s.sound.tick(); if (!c.stays) close(); c.run(); }}>
              <Icon name={c.icon} /><span>{c.label()}</span>{c.keys && <kbd>{keyLabel(c.keys)}</kbd>}
            </button>
          ))}</div>
          {g === 'view' && <Switch label={t('Show where a piece can go')} on={settings.value.marks !== 'none'} onChange={(on) => s.setMarks(on ? 'next' : 'none')} />}
          {g === 'game' && playing && <div class="menu-foe">
            <Field label={t('Opponent')}><Segmented label={t('Opponent')} value={computer ? level : 'person'} options={[...(['easy', 'medium', 'hard'] as const).map((l) => ({ value: l as string, label: t(LEVEL_TEXT[l].name) })), { value: 'person', label: t('A friend') }]} onChange={(v) => { if (v === 'person') s.setComputer(null); else { s.setLevel(v as 'easy'); if (!computer) s.setComputer(s.turn.value.player === 'dark' ? 'light' : 'dark'); } }} /></Field>
          </div>}
        </section>
      ))}
    </Sheet>
  );
}

export const pictures = import.meta.glob<string>('./thumbs/*.webp', { eager: true, query: '?url', import: 'default' });
export const SHELVES: Record<Shelf, string> = { places: 'Places', objects: 'Materials', print: 'Print' };

export function Worlds() {
  const s = app(), now = s.world.value, [busy, setBusy] = useState<string | null>(null), opts = s.stage.worldScene?.options ?? [], [, again] = useState(0);
  const go = async (id: string) => {
    if (id === now?.id) { close(); return; }
    setBusy(id);
    try { await s.enter(await loadWorld(id)); close(); } catch (e) { console.error(e); s.failure.value = 'world'; } finally { setBusy(null); }
  };
  return (
    <Sheet title={t('World')} onClose={close} wide>
      {now && <p class="lead">{t(now.about)}</p>}
      {opts.map((o) => <Field key={o.id} label={t(o.label)}><Segmented label={t(o.label)} value={o.value} options={o.choices.map((c) => ({ value: c.value, label: t(c.label) }))} onChange={(v) => { o.set(v); set({ worldOptions: { ...settings.value.worldOptions, [`${now!.id}.${o.id}`]: v } }); s.stage.shade(); s.stage.wake(1); again((n) => n + 1); }} /></Field>)}
      {now?.wooden && <button type="button" class="link-row" data-row="woods" onClick={() => { sheet.value = 'woods'; }}><Icon name="wood" /><span class="row-text"><b>{t('Wood of the pieces')}</b><small>{sideName(now, 'light')} · {sideName(now, 'dark')}</small></span><Icon name="next" /></button>}
      {(Object.keys(SHELVES) as Shelf[]).map((shelf) => {
        const list = AVAILABLE.filter((w) => w.shelf === shelf);
        return list.length ? <section key={shelf}><h3>{t(SHELVES[shelf])}</h3><div class="worlds">
          {list.map((w) => (
            <button type="button" key={w.id} class={`world ${busy === w.id ? 'busy' : ''}`} aria-pressed={w.id === now?.id} disabled={!!busy} onClick={() => { s.sound.tick(); void go(w.id); }}>
              {pictures[`./thumbs/${w.id}.webp`] ? <img src={pictures[`./thumbs/${w.id}.webp`]} alt="" loading="lazy" width={320} height={200} /> : <i />}<span>{t(w.name)}</span>
            </button>
          ))}</div></section> : null;
      })}
    </Sheet>
  );
}

export const FADERS: readonly { id: keyof Levels; label: string }[] = [{ id: 'all', label: 'All sounds' }, { id: 'pieces', label: 'Pieces' }, { id: 'ambience', label: 'The place' }, { id: 'music', label: 'Music' }, { id: 'interface', label: 'Signals' }];

/** What is on, in a world that has music. */
function NowPlaying() {
  const { music } = app().sound, now = music.now.value, track = now?.tracks[now.index];
  if (!now || !track) return null;
  return (
    <div class="row now-playing"><span class="row-text"><b>{track.title}</b>{track.by && <small>{track.by}</small>}</span>
      {now.tracks.length > 1 && <Button kind="bare" icon="back" label={t('The one before')} onClick={() => music.back()} />}
      <Button kind="bare" icon={now.playing ? 'pause' : 'play'} label={now.playing ? t('Pause the music') : t('Play the music')} onClick={() => music.toggle()} />
      {now.tracks.length > 1 && <Button kind="bare" icon="next" label={t('The next one')} onClick={() => music.next()} />}
      {now.tracks.length > 1 && <div class="tracks">{now.tracks.map((x, i) => <button type="button" key={x.url} aria-pressed={i === now.index} onClick={() => music.choose(i)}><span>{x.title}</span>{x.on && <small>{t(x.on)}</small>}</button>)}</div>}
    </div>
  );
}

export function SettingsSheet() {
  const s = app(), v = settings.value, [note, setNote] = useState(''), [asked, setAsked] = useState<string | null>(null), file = useRef<HTMLInputElement>(null);
  const save = () => saveFile(`el-cabeza-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'cabeza-singularity', format: 1, settings: v, game: store.get('singularity:game') }));
  const read = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2_000_000) { setNote(t('That file is too big to be a save.')); return; }
    const text = await f.text();
    try { if (JSON.parse(text)?.app !== 'cabeza-singularity') throw 0; setAsked(text); } catch { setNote(t("That isn't a save from this game.")); }
  };
  const restore = () => {
    const raw = JSON.parse(asked!) as { settings: Settings; game: string | null };
    settings.value = readSettings(JSON.stringify(raw.settings));
    store.set('singularity:game', typeof raw.game === 'string' ? raw.game : null);
    // It is the one to go on with, whatever was played last here.
    store.set('singularity:plain-last', null);
    location.reload();
  };
  return (
    <Sheet title={t('Settings')} onClose={close}>
      <section><h3>{t('Sound')}</h3>{FADERS.map((f) => <Slider key={f.id} label={t(f.label)} value={f.id === 'all' && hushed.value ? 0 : v.levels[f.id]} onChange={(n) => { if (f.id === 'all') hushed.value = false; set({ levels: { ...settings.value.levels, [f.id]: n } }); }} />)}<NowPlaying /></section>
      <section><h3>{t('Help on the board')}</h3>
        <Field label={t('Places a piece can go')} text={t('Outlines show where the piece you chose can land, and curved arrows which way it can turn on the spot. All also lights every square it can reach, fainter with each step further away. You can tap any place it can reach this turn, even with Off, which draws nothing.')}><Segmented label={t('Places a piece can go')} value={v.marks} options={[{ value: 'all', label: t('All') }, { value: 'next', label: t('Next step') }, { value: 'none', label: t('Off') }]} onChange={(marks) => s.setMarks(marks)} /></Field>
        <Switch label={t('Check alert')} text={t('Warns you when your Cabeza could be crushed next turn, against the computer. Red arrows show how, and red crosses the squares that are no safer.')} on={v.checkAlert} onChange={(on) => s.setCheckAlert(on)} />
        <Switch label={t('Piece guide')} text={t('Says what the piece you chose can do.')} on={v.pieceGuide} onChange={(pieceGuide) => set({ pieceGuide })} />
        <Switch label={t('Why not')} text={t("Explains why a move isn't allowed, with a red cross over what is in the way.")} on={v.whyNot} onChange={(whyNot) => set({ whyNot })} />
      </section>
      <section><h3>{t('Language')}</h3><Segmented label={t('Language')} value={v.language} options={LANGUAGES.map((l) => ({ value: l.id, label: l.name }))} onChange={(language) => { set({ language }); void speak(language); }} /></section>
      <section><h3>{t('Picture and animation')}</h3>
        <Field label={t('Animations')} text={t('Full plays everything. Reduced keeps the pieces rolling and stills the rest: rain, traffic, sweeping cameras. The scenery follows when the next world opens.')}><Segmented label={t('Animations')} value={v.motion} options={[{ value: 'full', label: t('Full') }, { value: 'reduced', label: t('Reduced') }, { value: 'auto', label: t('Same as my device') }]} onChange={(motion) => set({ motion })} /></Field>
        <Field label={t('Detail')} text={t('How rich the picture is. Lower runs smoother on a slower device. A change shows when the next world opens.')}><Segmented label={t('Detail')} value={v.quality} options={[{ value: 'auto', label: t('Automatic') }, { value: 'low', label: t('Low') }, { value: 'mid', label: t('Medium') }, { value: 'high', label: t('Full') }]} onChange={(quality) => set({ quality })} /></Field>
        <Switch label={t('Reverse tilt')} text={t('Dragging down tips the board the other way.')} on={v.invertTilt} onChange={(invertTilt) => set({ invertTilt })} />
        <Switch label={t('Show frame rate')} on={v.stats} onChange={(stats) => set({ stats })} />
      </section>
      <section><h3>{t('Save and carry')}</h3><p class="note">{t('Your settings, presets and unfinished game in one file, to keep or to open on another device.')}</p>
        <div class="actions"><Button icon="save" onClick={save}>{t('Download a save')}</Button><Button icon="load" onClick={() => file.current!.click()}>{t('Load a save…')}</Button></div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void read(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
        {note && <p class="warning" role="alert">{note}</p>}
        {asked && <Question title={t('Load this save?')} text={t('It replaces the settings, presets and unfinished game kept in this browser.')} yes={t('Load')} no={t('Cancel')} onNo={() => setAsked(null)} onYes={restore} />}
      </section>
      <section class="about"><h3>{t('About')}</h3>
        <p>{t('El Cabeza was made by Enrique Lindenbaum and Jaime Poniachik before 1977 and published in Argentina in Revista Humor y Juegos in 1987. It is played with its basic rules alone; every other rule here was added later.')}</p>
        <p>{t('This is an unofficial, non-commercial implementation of El Cabeza, the game by Enrique Lindenbaum and Jaime Poniachik, and is not affiliated with or endorsed by them, by Revista Humor y Juegos, or by anyone holding rights in the original game. Music and recordings by others belong to their respective owners; no endorsement by them is implied.')}</p>
        <details><summary>{t('Recordings and music')}</summary><ul class="credits">{CREDITS.map((c, i) => <li key={i}>{t(c.what)}: {c.title && <><cite>{c.title}</cite>, </>}{t(c.by)}. {c.link ? <a href={c.link} target="_blank" rel="noopener">{t(c.licence)}</a> : t(c.licence)}</li>)}</ul></details>
      </section>
    </Sheet>
  );
}

const noted = (n: NotedTurn) => (n.pieces.map((p) => `${pieceName(p.type)} ${p.moves.map((m) => `${m.kind === 'slide' ? '⇢' : ''}${m.arrow}${m.crushes ? ' ×' : ''}${m.pushes.length ? '›' : ''}${m.teleports ? '◌' : ''}`).join(' ')}`).join(', ')) + (n.won === 'goal' ? ' ✦' : '');

export function logText(): string {
  const s = app(), w = s.world.value, names = w ? sidesOf(w) : { dark: 'Dark', light: 'Light' }, r = resultLine(s.status.value, w, null);
  return toLogText(s.match, { ...names, result: s.match.playing ? '' : `${r.title}. ${r.why}`, code: t('Replay code (paste the whole log into Watch a replay):') }, { ...(s.you.value && { you: s.you.value }), ...(w && { world: w.id }), at: Date.now() });
}

export function Moves() {
  const s = app(), m = s.match, w = s.world.value, turns = m.turns.map(turnNotation), rows: (NotedTurn | undefined)[][] = [], end = useRef<HTMLTableRowElement>(null);
  for (let i = 0; i < turns.length; i += 2) rows.push([turns[i], turns[i + 1]]);
  const first: Player = m.turns[0]?.player ?? m.player, other: Player = first === 'dark' ? 'light' : 'dark';
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <Sheet title={t('Moves')} onClose={close} foot={<><Copy text={logText}>{t('Copy the move log')}</Copy><Button kind="solid" icon="play" disabled={!turns.length} onClick={() => { close(); s.watch(); }}>{t('Watch it')}</Button></>}>
      {turns.length ? (
        <table class="moves"><thead><tr><th>#</th>{[first, other].map((p) => <th key={p}><i class={`side ${p}`} />{sideName(w, p)}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} ref={i === rows.length - 1 ? end : null}><th>{i + 1}</th>{r.map((n, k) => <td key={k} class={i * 2 + k === turns.length - 1 ? 'last' : ''}>{n ? noted(n) : ''}</td>)}</tr>)}</tbody></table>
      ) : <p class="note">{t('No moves yet.')}</p>}
    </Sheet>
  );
}

export const TROUBLE: Record<string, string> = {
  'no-moves': 'No moves found. Paste a move log copied from here or from El Cabeza.', damaged: 'Its replay code is damaged or cut short.', 'bad-setup': "The game it describes can't be set out.",
  'three-sides': 'It names more than two sides.', 'same-side': 'One side moves twice in a row in it.', 'bad-turn': "Its first turn doesn't fit the rules.",
};
export function Watch() {
  const s = app(), [text, setText] = useState(''), [bad, setBad] = useState(''), here = s.match.turns.length > 0;
  const kept = useMemo(() => { const code = s.last, r = code ? decodeReplay(code) : null; return code && r && !('error' in r && !('turns' in r)) ? { code, r: r as Replay } : null; }, []);
  const go = (code?: string) => {
    const why = s.watch(code);
    if (why) { setBad(t(TROUBLE[why] ?? TROUBLE['no-moves']!)); return; }
    close();
    if (s.cut !== null) s.say(t("Turn {n} doesn't fit the rules. The turns before it can be watched.", { n: s.cut + 1 }), 6000);
  };
  return (
    <Sheet title={t('Watch a replay')} onClose={close} foot={<Button kind="solid" disabled={!text.trim()} onClick={() => go(text)}>{t('Watch')}</Button>}>
      {here && <button type="button" class="link-row" onClick={() => go()}><Icon name="play" /><span class="row-text"><b>{t('The game on the board')}</b><small>{count(s.match.turns.length, '{n} turn', '{n} turns')}</small></span><Icon name="next" /></button>}
      {kept && !(here && !s.match.playing) && <button type="button" class="link-row" onClick={() => go(kept.code)}><Icon name="moves" /><span class="row-text"><b>{t('The last finished game')}</b><small>{resultLine(kept.r.result, s.world.value, kept.r.meta.you ?? null).title} · {count(kept.r.turns.length, '{n} turn', '{n} turns')}</small></span><Icon name="next" /></button>}
      <label class="field"><span class="row-text"><b>{t('Or paste a move log')}</b><small>{t('Logs copied from the original El Cabeza work too.')}{s.phase.value === 'play' && here ? ` ${t('Watching another game ends the one on the board.')}` : ''}</small></span>
        <textarea rows={6} spellcheck={false} value={text} onInput={(e) => { setText(e.currentTarget.value); setBad(''); }} /></label>
      {bad && <p class="warning" role="alert"><Icon name="danger" size={16} />{bad}</p>}
    </Sheet>
  );
}
