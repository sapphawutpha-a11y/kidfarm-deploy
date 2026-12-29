/* Phase 5.0 Entry Point (Vite + Strict TypeScript + Phaser 3).
 * Replaces 78 legacy ?v=436 script tags and 10 CSS files with clean ES module imports. */
import './styles/tokens.css';
import './styles/base.css';
import './styles/hud.css';
import './styles/modals.css';
import './styles/arrange.css';
import './styles/fishing.css';
import './styles/mobile.css';

import { Cloud } from './core';
import { bootstrapArt } from './assets';
import { GameController } from './game';

function start(): void {
  const ctl = new GameController();
  ctl.init();
  void ctl.title.show().then(() => ctl.checkCorruptLocalOnBoot());

  const hot = (import.meta as unknown as { hot?: { dispose: (fn: () => void) => void } }).hot;
  hot?.dispose(() => ctl.destroy());

  void bootstrapArt()
    .then(() => {
      ctl.ui.refreshStaticLabels();
      if (ctl.s) ctl.ui.refreshHUD();
    })
    .catch(err => console.error('Initial art bootstrap failed:', err));

  void Cloud.init()
    .then(ok => {
      if (ok) ctl.title.refreshIfVisible();
    })
    .catch(() => null);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
