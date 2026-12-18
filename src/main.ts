import './styles/tokens.css';
import './styles/app.css';
import './styles/scene.css';
import { sound } from './audio/sound';
import { startOffline } from './state/offline';
import { applyLanguage, applyTheme, onDeviceThemeChange, save } from './state/settings';
import { App } from './ui/app';

applyLanguage();
applyTheme();
sound.setEnabled(save.settings.sound);

const root = document.getElementById('app');
if (root) {
  new App(root);
  onDeviceThemeChange();
  startOffline();
}
