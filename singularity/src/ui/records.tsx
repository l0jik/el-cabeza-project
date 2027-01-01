/** The records of a world that has some: what is on, and what else there is. In the settings, and under the loudspeaker. */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { hushed, set, settings } from '../app/settings';
import { DEFAULT_LEVELS } from '../audio/sounds';
import { t } from '../i18n';
import { app } from './app-context';
import { Button } from './kit';

/** Whoever puts one on wants to hear it: whatever silences it gives way. */
const aloud = (put: () => void) => () => {
  const { levels } = settings.value;
  hushed.value = false;
  if (!levels.all || !levels.music) set({ levels: { ...levels, all: levels.all || DEFAULT_LEVELS.all, music: levels.music || DEFAULT_LEVELS.music } });
  app().sound.unlock();
  put();
};

/** `brief` where there is little room: the one that is on is then told by the list alone. */
export function Records({ brief }: { brief?: boolean }) {
  const { music } = app().sound, now = music.now.value, track = now?.tracks[now.index], several = (now?.tracks.length ?? 0) > 1, list = useRef<HTMLDivElement>(null);
  // A list too long for the screen opens where the one that is on can be seen.
  useLayoutEffect(() => { const l = list.current, on = l?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (l && on) l.scrollTop = on.offsetTop + on.offsetHeight - l.clientHeight; }, []);
  if (!now || !track) return null;
  return (
    <div class={`records ${brief ? 'brief' : 'row'}`}>
      {!(brief && several) && <span class="row-text"><b>{track.title}</b>{track.by && <small>{track.by}</small>}</span>}
      <span class="transport">
        <Button kind="bare" icon="before" label={several ? t('The one before') : t('From the beginning')} onClick={aloud(() => music.back())} />
        <Button kind="bare" icon={now.playing ? 'pause' : 'play'} label={now.playing ? t('Pause the music') : t('Play the music')} onClick={now.playing ? () => music.toggle() : aloud(() => music.toggle())} />
        {several && <Button kind="bare" icon="after" label={t('The next one')} onClick={aloud(() => music.next())} />}
      </span>
      {several && <div class="tracks" ref={list}>{now.tracks.map((x, i) => (
        <button type="button" key={x.url} aria-pressed={i === now.index} onClick={aloud(() => music.choose(i))}><span>{x.title}{brief && x.by && <small>{x.by}</small>}</span>{x.on && <small>{t(x.on)}</small>}</button>
      ))}</div>}
    </div>
  );
}
