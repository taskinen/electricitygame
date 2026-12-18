import { t, tr } from '../../i18n';
import type { App, Screen } from '../app';
import { h } from '../dom';
import { icon } from '../icons';
import { ALL_TIPS, TIP_ICON } from '../names';
import { header, section } from '../widgets';

/** One tip as a titled paragraph with its icon. Also used in the level briefing. */
export function tipItem(id: string): HTMLElement {
  return h(
    'div',
    { class: 'tip' },
    icon(TIP_ICON[id] ?? 'info', { size: 24 }),
    h('div', {}, h('h3', {}, tr(`tip.${id}.title`)), h('p', {}, tr(`tip.${id}.text`))),
  );
}

export function helpScreen(app: App): Screen {
  const el = h(
    'main',
    { class: 'screen' },
    header(app, t('help.title'), ''),
    section(
      'help.basics',
      h('p', {}, t('help.basics.1')),
      h('p', {}, t('help.basics.2')),
      h('p', {}, t('help.basics.3')),
      h('p', {}, t('help.basics.4')),
    ),
    section('help.controls', h('p', {}, t('help.controls.text'))),
    section('help.glossary', ...ALL_TIPS.map(tipItem)),
  );
  return { el };
}
