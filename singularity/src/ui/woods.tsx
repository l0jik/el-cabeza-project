/** What the pieces are cut from, one side at a time. The board behind changes at once. */
import { useState } from 'preact/hooks';
import { settings } from '../app/settings';
import { alike, chooseWood, coloursOf, sidesOf } from '../app/woods';
import type { Player } from '../core/types';
import { t } from '../i18n';
import { woodById, WOODS, type WoodId } from '../scene/woods';
import { app, sheet } from './app-context';
import { Button, Segmented, Sheet } from './kit';
import { sideName } from './words';

const pictures = import.meta.glob<string>('./woods/*.webp', { eager: true, query: '?url', import: 'default' });

export function WoodsSheet() {
  const s = app(), w = s.world.value, { woods } = settings.value, [side, setSide] = useState<Player>(s.you.value ?? 'light');
  if (!w?.wooden) return null;
  const other: Player = side === 'dark' ? 'light' : 'dark', wood = woodById(woods[side]), c = coloursOf(w), close = () => { sheet.value = null; };
  const choices: { id: WoodId; name: string; picture: string }[] = [{ id: null, name: w.sides[side], picture: `own-${side}` }, ...WOODS.map((x) => ({ id: x.id, name: x.name, picture: x.id }))];
  return (
    <Sheet title={t('Wood of the pieces')} onClose={close} wide foot={<Button kind="solid" onClick={close}>{t('Done')}</Button>}>
      <Segmented label={t('Whose pieces')} value={side} options={(['light', 'dark'] as const).map((p) => ({ value: p, label: sideName(w, p), swatch: c[p] }))} onChange={(v) => setSide(v)} />
      <p class="note" aria-live="polite"><b>{t(sidesOf(w)[side])}.</b> {wood ? t(wood.from) : t('The wood this set was made with.')}{alike(c.dark, c.light) && ` ${t('These two look much alike on the board.')}`}</p>
      <div class="woods">{choices.map((x) => (
        <button type="button" key={x.id ?? 'own'} class="world" data-wood={x.id ?? 'own'} aria-pressed={woods[side] === x.id} onClick={() => { s.sound.tick(); chooseWood(side, x.id); }}>
          <img src={pictures[`./woods/${x.picture}.webp`]} alt="" width={400} height={267} />
          <span>{t(x.name)}{x.id && <small><em>{woodById(x.id)!.latin}</em></small>}{x.id && woods[other] === x.id && <small>{t('the other side')}</small>}</span>
        </button>))}</div>
    </Sheet>
  );
}
