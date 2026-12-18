import { num, t, tr } from '../../i18n';
import { ENDLESS, LEVELS } from '../../levels';
import { isEndlessOpen, isLevelOpen } from '../../state/progress';
import { save } from '../../state/settings';
import type { App, Screen } from '../app';
import { h } from '../dom';
import { icon } from '../icons';
import { header, stars } from '../widgets';

export function levelsScreen(app: App): Screen {
  const list = h('ol', { class: 'level-list' });

  LEVELS.forEach((level, index) => {
    const open = isLevelOpen(index);
    const record = save.levels[level.id];
    const card = h(
      'button',
      {
        type: 'button',
        class: `level-card${open ? '' : ' locked'}`,
        disabled: !open,
        title: open ? null : t('levels.lockedHint'),
        onclick: () => app.go(`play/${level.id}`),
      },
      h('span', { class: 'level-number' }, String(index + 1)),
      h(
        'span',
        { class: 'level-text' },
        h('span', { class: 'level-name' }, tr(`level.${level.id}.name`)),
        h(
          'span',
          { class: 'level-meta' },
          open
            ? record
              ? t('levels.best', { score: num(record.score) })
              : t('levels.new')
            : t('levels.locked'),
        ),
      ),
      open ? stars(record?.stars ?? 0) : icon('lock'),
    );
    list.append(h('li', {}, card));
  });

  const endlessOpen = isEndlessOpen();
  const best = save.endless;
  const endlessCard = h(
    'button',
    {
      type: 'button',
      class: `level-card endless-card${endlessOpen ? '' : ' locked'}`,
      disabled: !endlessOpen,
      onclick: () => app.go(`play/${ENDLESS.id}`),
    },
    h('span', { class: 'level-number' }, icon('endless')),
    h(
      'span',
      { class: 'level-text' },
      h('span', { class: 'level-name' }, t('level.endless.name')),
      h(
        'span',
        { class: 'level-meta' },
        endlessOpen
          ? best
            ? t('levels.endless.best', { score: num(best.score), days: num(best.days, 1) })
            : t('level.endless.brief')
          : t('levels.endless.locked', { n: LEVELS.length }),
      ),
    ),
    endlessOpen ? null : icon('lock'),
  );

  const el = h(
    'main',
    { class: 'screen' },
    header(app, t('levels.title'), ''),
    list,
    h('div', { class: 'level-list' }, endlessCard),
  );
  return { el };
}
