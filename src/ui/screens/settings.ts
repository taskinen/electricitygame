import { sound } from '../../audio/sound';
import { t } from '../../i18n';
import type { LanguageSetting, ThemeSetting } from '../../state/save';
import { applyLanguage, applyTheme, persist, resetProgress, save } from '../../state/settings';
import type { App, Screen } from '../app';
import { h } from '../dom';
import { button, header, section, segmented } from '../widgets';

export function settingsScreen(app: App): Screen {
  const resetArea = h('div', { class: 'reset-area' });

  const showReset = () => {
    resetArea.replaceChildren(
      button(t('settings.reset'), () => {
        resetArea.replaceChildren(
          h('p', {}, t('settings.reset.confirm')),
          h(
            'div',
            { class: 'button-row' },
            button(
              t('settings.reset.yes'),
              () => {
                resetProgress();
                resetArea.replaceChildren(h('p', { role: 'status' }, t('settings.reset.done')));
              },
              { kind: 'danger' },
            ),
            button(t('settings.reset.no'), showReset),
          ),
        );
      }),
    );
  };
  showReset();

  const el = h(
    'main',
    { class: 'screen' },
    header(app, t('settings.title'), ''),
    section(
      'settings.language',
      segmented<LanguageSetting>(
        t('settings.language'),
        [
          { value: 'auto', label: t('settings.language.auto') },
          { value: 'fi', label: t('settings.language.fi') },
          { value: 'en', label: t('settings.language.en') },
        ],
        save.settings.language,
        (value) => {
          save.settings.language = value;
          persist();
          applyLanguage();
          app.refresh();
        },
      ),
    ),
    section(
      'settings.theme',
      segmented<ThemeSetting>(
        t('settings.theme'),
        [
          { value: 'auto', label: t('settings.theme.auto') },
          { value: 'light', label: t('settings.theme.light') },
          { value: 'dark', label: t('settings.theme.dark') },
        ],
        save.settings.theme,
        (value) => {
          save.settings.theme = value;
          persist();
          applyTheme();
        },
      ),
    ),
    section(
      'settings.sound',
      segmented<'on' | 'off'>(
        t('settings.sound'),
        [
          { value: 'on', label: t('common.on') },
          { value: 'off', label: t('common.off') },
        ],
        save.settings.sound ? 'on' : 'off',
        (value) => {
          save.settings.sound = value === 'on';
          persist();
          sound.setEnabled(save.settings.sound);
        },
      ),
    ),
    section('settings.reset', resetArea),
  );
  return { el };
}
