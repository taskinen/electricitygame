import { t } from '../../i18n';
import { ENDLESS, LEVELS } from '../../levels';
import { applyUpdate, offlineState, onOfflineChange } from '../../state/offline';
import { hasProgress, isEndlessOpen, nextLevelId, totalStars } from '../../state/progress';
import type { App, Screen } from '../app';
import { h } from '../dom';
import { icon } from '../icons';
import { logo } from '../logo';
import { button } from '../widgets';

export function titleScreen(app: App): Screen {
  // A new version is offered here and nowhere else, so it never interrupts a level.
  const notice = h('div', { class: 'title-notice', 'aria-live': 'polite' });
  const showNotice = () => {
    const { updateReady, offlineReady } = offlineState();
    if (updateReady) {
      notice.replaceChildren(
        h('span', {}, t('title.update')),
        button(t('title.updateNow'), applyUpdate, { kind: 'primary' }),
      );
    } else {
      notice.replaceChildren(offlineReady ? t('title.offlineReady') : '');
    }
  };
  showNotice();
  const stopListening = onOfflineChange(showNotice);
  const endlessOpen = isEndlessOpen();
  const el = h(
    'main',
    { class: 'screen title-screen' },
    h(
      'div',
      { class: 'title-hero' },
      logo(180),
      h('h1', { class: 'wordmark' }, t('app.title')),
      h('p', { class: 'tagline' }, t('app.tagline')),
    ),
    h(
      'nav',
      { class: 'title-menu' },
      button(
        hasProgress() ? t('title.continue') : t('title.play'),
        () => app.go(`play/${nextLevelId()}`),
        {
          icon: 'play',
          kind: 'primary',
        },
      ),
      button(t('title.levels'), () => app.go('levels'), { icon: 'list' }),
      button(t('title.endless'), () => app.go(`play/${ENDLESS.id}`), {
        icon: endlessOpen ? 'endless' : 'lock',
        disabled: !endlessOpen,
      }),
      endlessOpen
        ? null
        : h('p', { class: 'hint' }, t('levels.endless.locked', { n: LEVELS.length })),
      button(t('title.help'), () => app.go('help'), { icon: 'help' }),
      button(t('title.settings'), () => app.go('settings'), { icon: 'settings' }),
    ),
    hasProgress()
      ? h(
          'p',
          { class: 'title-progress' },
          icon('star', { size: 16, filled: true }),
          ` ${totalStars()} / ${LEVELS.length * 3}`,
        )
      : null,
    notice,
  );
  return { el, destroy: stopListening };
}
