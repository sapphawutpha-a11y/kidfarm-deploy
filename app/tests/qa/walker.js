// injected helper: walk player tile-by-tile with real input (touch flags = same path as keyboard)
window.QA = {
  walkTo(tx, ty, timeoutMs = 25000) {
    return new Promise(res => {
      const sc = MPG.Ctl.scene, TS = 16, I = MPG.Input;
      const cur = () => [Math.floor(sc.player.x / TS), Math.floor((sc.player.y - 2) / TS)];
      let path = MPG.Map.findPath(sc.map, cur(), [tx, ty], sc.extraSolid ? new Set([...sc.extraSolid].map(k => { const [x, y] = k.split(',').map(Number); return y * sc.map.W + x; })) : null);
      if (!path) return res({ ok: false, why: 'nopath', at: cur() });
      const t0 = performance.now(); let lastProg = t0, lastPos = [sc.player.x, sc.player.y];
      const clear = () => { for (const k in I.touch) I.touch[k] = false; };
      const step = () => {
        if (MPG.UI.isBlocking()) { clear(); while (MPG.UI.dialogQueue) MPG.UI.advanceDialog(); if (MPG.UI.modalOpen) MPG.UI.closeModal(); }
        if (!path.length) { clear(); return res({ ok: true, at: cur(), room: sc.room }); }
        const [nx, ny] = path[0];
        const c = cur();
        if (Math.abs(nx - c[0]) + Math.abs(ny - c[1]) > 1) { // door jump expected
          if (sc.teleporting) return requestAnimationFrame(step);
          if (c[0] === nx && c[1] === ny) { path.shift(); return requestAnimationFrame(step); }
        }
        const gx = nx * TS + 8, gy = ny * TS + 12;
        const dx = gx - sc.player.x, dy = gy - sc.player.y;
        clear();
        if (Math.abs(dx) < 2.5 && Math.abs(dy) < 2.5 && c[0] === nx && c[1] === ny) { path.shift(); return requestAnimationFrame(step); }
        if (Math.abs(dx) >= 2.5) I.touch[dx > 0 ? 'right' : 'left'] = true;
        else I.touch[dy > 0 ? 'down' : 'up'] = true;
        if (Math.abs(dy) >= 2.5 && Math.abs(dx) < 2.5) I.touch[dy > 0 ? 'down' : 'up'] = true;
        const now = performance.now();
        if (Math.hypot(sc.player.x - lastPos[0], sc.player.y - lastPos[1]) > 1) { lastProg = now; lastPos = [sc.player.x, sc.player.y]; }
        if (now - lastProg > 2500 && !sc.teleporting) { clear(); return res({ ok: false, why: 'stuck', at: cur(), next: [nx, ny], room: sc.room }); }
        if (now - t0 > timeoutMs) { clear(); return res({ ok: false, why: 'timeout', at: cur() }); }
        requestAnimationFrame(step);
      };
      step();
    });
  },
  face(dx, dy) { const p = MPG.Ctl.scene.player; p.face = { x: dx, y: dy }; p.dir = dx ? 2 : dy < 0 ? 1 : 0; },
  clearUI() { let i = 0; while (MPG.UI.dialogQueue && i++ < 60) MPG.UI.advanceDialog(); if (MPG.UI.modalOpen) MPG.UI.closeModal(); while (MPG.UI.dialogQueue && i++ < 120) MPG.UI.advanceDialog(); },
  toasts() { return [...document.querySelectorAll('.toast')].map(x => x.textContent); },
};
