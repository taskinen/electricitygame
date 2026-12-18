/** Screen switching. The address hash is the route, so the back button works. */

import { levelById } from '../levels';
import { gameScreen } from './screens/game';
import { helpScreen } from './screens/help';
import { levelsScreen } from './screens/levels';
import { settingsScreen } from './screens/settings';
import { titleScreen } from './screens/title';

export interface Screen {
  el: HTMLElement;
  /** Stop timers and listeners. */
  destroy?(): void;
}

export class App {
  private readonly root: HTMLElement;
  private current: Screen | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    window.addEventListener('hashchange', () => this.render());
    this.render();
  }

  /** Go to a route: '', 'levels', 'settings', 'help' or 'play/<level id>'. */
  go(route: string): void {
    const hash = `#/${route}`;
    if (location.hash === hash || (route === '' && location.hash === '')) this.render();
    else location.hash = hash;
  }

  /** Draw the current screen again, for example after a language change. */
  refresh(): void {
    this.render();
  }

  private render(): void {
    const route = location.hash.replace(/^#\/?/, '');
    this.current?.destroy?.();
    this.current = this.screenFor(route);
    this.root.replaceChildren(this.current.el);
    window.scrollTo(0, 0);
  }

  private screenFor(route: string): Screen {
    if (route === 'levels') return levelsScreen(this);
    if (route === 'settings') return settingsScreen(this);
    if (route === 'help') return helpScreen(this);
    if (route.startsWith('play/')) {
      const level = levelById(route.slice(5));
      if (level) return gameScreen(this, level);
    }
    return titleScreen(this);
  }
}
