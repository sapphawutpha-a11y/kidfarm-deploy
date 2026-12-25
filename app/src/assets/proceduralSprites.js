/* eslint-disable */
// @ts-nocheck
/* Auto-converted from legacy js/game/sprites.js + sprites2.js (Phase 5.0).
 * Provides procedural 4x storybook fallback sprites with zero window.MPG globals. */
import { CROPS, FISH } from '../core';
import { ART_SCALE, ArtPackKeys, SpriteCanvases } from './artRegistry';

const _localMPG = {
  ART_SCALE,
  CROPS,
  FISH,
  ArtPack: null,
  ArtPackKeys,
  SpriteCanvases,
  Sprites: null,
  Sprites2: null,
};

export function initProceduralSprites(artPack) {
  _localMPG.ArtPack = artPack || {};
  const root = { MPG: _localMPG };
/* 4x HD Storybook Canvas Sprites + AI ArtPack Loader.
 * Warm pastel kawaii aesthetic matching title.jpg (outline #5b3848, soft cel-shading, ground shadows).
 * All canvases are rendered at ART_SCALE (4x) logical dimensions so world coordinates stay 100% intact. */
(function (root) {
  const MPG = (root.MPG = root.MPG || {});
  const S = (MPG.ART_SCALE = 4);

  const PAL = {
    line: '#5b3848', lineSoft: '#8a5a6a', white: '#ffffff', cream: '#fff6e6', pink: '#ff9ec4', blush: '#ffb3cf', red: '#ff5a6e', yellow: '#ffd84a',
    orange: '#ffa24a', beak: '#ffc23a', eye: '#3a2230',
    grassA: '#9ed97e', grassB: '#8bc96b', grassHi: '#bceaa0', path: '#f2d7a4', pathDot: '#dfc085', water: '#78ccf2', waterDeep: '#56b5e3', waterHi: '#d4f3ff',
    soil: '#cfa370', till: '#9c6b43', tillWet: '#6e472b', wood: '#e4b57c', woodDark: '#be8954', straw: '#f2dc94', strawDot: '#dabf66',
    wall: '#ffebd9', wallLine: '#e4bfa1', leaf: '#64be68', leafHi: '#95df88', trunk: '#a67046', stone: '#d4cfe3',
  };

  function painter(lw, lh) {
    const c = document.createElement('canvas');
    c.width = Math.round(lw * S);
    c.height = Math.round(lh * S);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.scale(S, S);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    const api = {
      c, g, w: lw, h: lh,
      px(x, y, col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); return api; },
      rect(x, y, rw, rh, col) { g.fillStyle = col; g.fillRect(x, y, rw, rh); return api; },
      rrect(x, y, rw, rh, r, fill, stroke, sw) {
        const rr = Math.min(r || 1, rw / 2, rh / 2);
        g.beginPath();
        g.moveTo(x + rr, y);
        g.arcTo(x + rw, y, x + rw, y + rh, rr);
        g.arcTo(x + rw, y + rh, x, y + rh, rr);
        g.arcTo(x, y + rh, x, y, rr);
        g.arcTo(x, y, x + rw, y, rr);
        g.closePath();
        if (fill) { g.fillStyle = fill; g.fill(); }
        if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw || 0.75; g.stroke(); }
        return api;
      },
      ellipse(cx, cy, rx, ry, fill, stroke, sw) {
        g.beginPath();
        g.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
        if (fill) { g.fillStyle = fill; g.fill(); }
        if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw || 0.75; g.stroke(); }
        return api;
      },
      shadow(cx, cy, rx, ry, a) {
        g.save();
        g.fillStyle = `rgba(62, 36, 52, ${a != null ? a : 0.22})`;
        g.beginPath();
        g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
        return api;
      },
      gradV(y0, y1, c0, c1) {
        const gr = g.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, c0); gr.addColorStop(1, c1);
        return gr;
      },
      gradR(x0, y0, r0, x1, y1, r1, c0, c1) {
        const gr = g.createRadialGradient(x0, y0, r0, x1, y1, r1);
        gr.addColorStop(0, c0); gr.addColorStop(1, c1);
        return gr;
      },
      line(x0, y0, x1, y1, col, lw0) {
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
        g.strokeStyle = col || PAL.line; g.lineWidth = lw0 || 0.7; g.stroke();
        return api;
      },
      // Clean crisp silhouette outline via offscreen shadow-dilation (fast, smooth at 4x HD)
      outline(col, thick) {
        const t = (thick || 0.65) * S;
        const src = document.createElement('canvas');
        src.width = c.width; src.height = c.height;
        const sg = src.getContext('2d', { willReadFrequently: true });
        sg.drawImage(c, 0, 0);

        const sil = document.createElement('canvas');
        sil.width = c.width; sil.height = c.height;
        const mg = sil.getContext('2d', { willReadFrequently: true });
        mg.drawImage(src, 0, 0);
        mg.globalCompositeOperation = 'source-in';
        mg.fillStyle = col || PAL.line;
        mg.fillRect(0, 0, sil.width, sil.height);

        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, c.width, c.height);
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]];
        for (const [dx, dy] of dirs) g.drawImage(sil, dx * t, dy * t);
        g.drawImage(src, 0, 0);
        g.restore();
        return api;
      },
      dots(col, n, seed, r) {
        let rr = seed || 1;
        g.fillStyle = col;
        for (let i = 0; i < n; i++) {
          rr = (rr * 9301 + 49297) % 233280; const x = (rr % (lw * 10)) / 10;
          rr = (rr * 9301 + 49297) % 233280; const y = (rr % (lh * 10)) / 10;
          g.beginPath(); g.arc(x, y, r || 0.55, 0, Math.PI * 2); g.fill();
        }
        return api;
      },
    };
    return api;
  }

  // ---------- Chickens (4x HD fluffy cel-shaded) ----------
  const BREED_COL = {
    native:  { body: '#f5bc78', hi: '#ffe0ae', shade: '#d98f4a', wing: '#e39952', head: '#f7c482' },
    leghorn: { body: '#ffffff', hi: '#ffffff', shade: '#dfe0ef', wing: '#ececf8', head: '#ffffff' },
    rir:     { body: '#cf6c4e', hi: '#eb8d6c', shade: '#9e442c', wing: '#b5543a', head: '#d67355' },
    silkie:  { body: '#faf4ff', hi: '#ffffff', shade: '#dcd0ee', wing: '#eee4fa', head: '#faf4ff' },
    golden:  { body: '#ffe052', hi: '#fff6a6', shade: '#e09e18', wing: '#f5be2c', head: '#ffe873' },
  };

  function hen(breed, frame, rooster) {
    const col = BREED_COL[breed];
    const p = painter(18, 18);
    const bob = frame ? 0.8 : 0;
    const g = p.g;

    // Fluffy tail
    if (rooster) {
      p.ellipse(3.3, 8.2 + bob, 2.8, 3.8, '#4a6484');
      p.ellipse(2.5, 6.4 + bob, 2.1, 3.0, '#3e8c6e');
      p.ellipse(4.1, 7.2 + bob, 1.5, 2.4, '#6aa690');
    } else {
      p.ellipse(3.3, 10.2 + bob, 2.3, 2.5, col.shade);
      p.ellipse(3.6, 9.6 + bob, 1.8, 1.8, col.wing);
    }

    // Feet
    const fL = frame ? 6.2 : 7.0, fR = frame ? 10.6 : 9.4;
    p.line(fL, 14.5, fL - 0.5, 16.4, PAL.orange, 1.1);
    p.line(fR, 14.5, fR + 0.5, 16.4, PAL.orange, 1.1);

    // Plump round body with radial shading
    const bodyGrad = p.gradR(6.8, 8.8 + bob, 0.8, 8.2, 11.2 + bob, 6.8, col.hi, col.body);
    p.ellipse(8.2, 11.2 + bob, 5.8, 4.9, bodyGrad);
    // Soft underside shade
    g.save();
    g.beginPath(); g.ellipse(8.2, 11.2 + bob, 5.8, 4.9, 0, 0, Math.PI * 2); g.clip();
    p.ellipse(8.5, 15.2 + bob, 5.8, 2.4, col.shade);
    g.restore();

    // Silkie extra fluff puffs
    if (breed === 'silkie') {
      p.ellipse(5.5, 9.2 + bob, 2.5, 2.1, '#ffffff');
      p.ellipse(10.2, 13.0 + bob, 2.6, 1.9, '#ffffff');
    }

    // Feathered wing
    p.ellipse(7.7, 11.6 + bob, 3.1, 2.2, col.wing, col.shade, 0.45);
    p.ellipse(7.2, 11.0 + bob, 1.7, 1.0, col.hi);

    // Head
    const headGrad = p.gradR(11.2, 4.8 + bob, 0.5, 12.0, 6.2 + bob, 4.0, col.hi, col.head);
    p.ellipse(12.0, 6.2 + bob, 3.5, 3.4, headGrad);
    if (breed === 'silkie') {
      p.ellipse(11.8, 3.6 + bob, 2.8, 1.6, '#ffffff');
      p.ellipse(10.8, 3.9 + bob, 1.5, 1.2, '#ffffff');
    }

    // Scalloped comb & wattle
    const comb = breed === 'golden' ? '#ff7436' : PAL.red;
    p.ellipse(11.3, 2.4 + bob, 1.2, 1.4, comb);
    p.ellipse(12.7, 2.2 + bob, 1.1, 1.5, comb);
    if (rooster) {
      p.ellipse(10.1, 2.8 + bob, 1.0, 1.2, comb);
      p.ellipse(13.8, 2.5 + bob, 1.0, 1.3, comb);
      p.ellipse(14.3, 8.5 + bob, 0.9, 1.3, comb);
    } else {
      p.ellipse(14.2, 8.0 + bob, 0.7, 0.9, comb);
    }

    // Cute beak
    g.beginPath();
    g.moveTo(14.7, 5.2 + bob); g.lineTo(17.1, 6.1 + bob); g.lineTo(14.7, 7.1 + bob); g.closePath();
    g.fillStyle = PAL.beak; g.fill();
    g.strokeStyle = '#d98a1e'; g.lineWidth = 0.35; g.stroke();

    // Sparkling kawaii eye + blush
    p.ellipse(13.1, 5.8 + bob, 0.9, 1.15, PAL.eye);
    p.ellipse(13.35, 5.35 + bob, 0.35, 0.4, '#ffffff');
    p.ellipse(12.4, 7.3 + bob, 1.1, 0.65, 'rgba(255,140,175,0.65)');

    p.outline(PAL.line, 0.55);

    // Subtle ground shadow (drawn behind after outline)
    const out = painter(18, 18);
    out.shadow(8.8, 16.5, 5.6, 1.6, 0.2);
    out.g.drawImage(p.c, 0, 0, 18, 18);

    // Golden shimmer sparkles
    if (breed === 'golden') {
      out.ellipse(4.5, 4.2, 0.7, 0.7, '#ffffff');
      out.line(4.5, 2.8, 4.5, 5.6, '#fff8c4', 0.45);
      out.line(3.1, 4.2, 5.9, 4.2, '#fff8c4', 0.45);
    }
    return out.c;
  }

  function chick(breed, frame) {
    const p = painter(12, 12);
    const b = frame ? 0.6 : 0;
    const body = breed === 'golden' ? '#ffd84a' : breed === 'rir' ? '#ffc970' : '#ffe87c';
    const hi = breed === 'golden' ? '#fff7b0' : '#fff7c4';
    const shade = breed === 'golden' ? '#e3a522' : '#e6b84c';

    p.line(4.5, 9.2, frame ? 4.0 : 4.5, 10.6, PAL.orange, 0.9);
    p.line(7.4, 9.2, frame ? 7.9 : 7.4, 10.6, PAL.orange, 0.9);
    const gr = p.gradR(5.0, 5.0 + b, 0.5, 6.0, 6.4 + b, 4.6, hi, body);
    p.ellipse(6.0, 6.4 + b, 4.2, 3.8, gr);
    p.ellipse(5.0, 6.8 + b, 1.5, 1.0, shade);
    // Cute head tuft
    p.ellipse(5.6, 2.5 + b, 0.8, 0.9, body);
    // Eye, blush, beak
    p.ellipse(7.9, 5.5 + b, 0.75, 0.9, PAL.eye);
    p.ellipse(8.1, 5.15 + b, 0.28, 0.3, '#ffffff');
    p.ellipse(7.2, 6.8 + b, 0.9, 0.5, 'rgba(255,140,175,0.65)');
    p.g.beginPath(); p.g.moveTo(9.4, 5.6 + b); p.g.lineTo(11.1, 6.2 + b); p.g.lineTo(9.4, 6.9 + b); p.g.closePath();
    p.g.fillStyle = PAL.beak; p.g.fill();

    p.outline(PAL.line, 0.5);
    const out = painter(12, 12);
    out.shadow(6.0, 10.8, 3.6, 1.1, 0.18);
    out.g.drawImage(p.c, 0, 0, 12, 12);
    return out.c;
  }

  // ---------- People (4x HD smooth cel-shaded chibi) ----------
  function person(kind, dir, frame) {
    const p = painter(18, 22);
    const skin = '#ffe2c9', skinShade = '#f2c1a0';
    const cfg = {
      f: { hair: '#8c5335', hairHi: '#b57652', top: '#fff8ec', pants: '#7eaef7', pantsD: '#5d8cd9', hat: '#f7cf6c', hatD: '#dfa944', band: '#ff8ab5' },
      m: { hair: '#6b4029', hairHi: '#926042', top: '#fff8ec', pants: '#82b872', pantsD: '#5f9450', hat: null, band: '#ffa24a' },
      pha: { hair: '#cbc6da', hairHi: '#ece8f5', top: '#c7a3ec', pants: '#a47fd4', pantsD: '#8662b5', hat: null, band: null },
    }[kind];
    const step = frame ? 0.9 : 0;

    // Feet / boots
    if (dir === 2) {
      p.ellipse(7.0 + step, 19.6, 2.0, 1.3, '#a86446');
      p.ellipse(11.0 - step, 19.6, 2.0, 1.3, '#8f5136');
    } else {
      p.ellipse(6.5, 19.6 - step * 0.7, 1.9, 1.3, '#a86446');
      p.ellipse(11.5, 19.6 - (0.9 - step) * 0.7, 1.9, 1.3, '#a86446');
    }

    // Body + outfit
    p.rrect(4.6, 13.0, 8.8, 6.2, 3.2, p.gradV(13, 19, cfg.pants, cfg.pantsD));
    p.rrect(4.8, 12.8, 8.4, 3.2, 2.0, cfg.top);
    if (kind !== 'pha') {
      // Overalls straps
      p.rrect(6.0, 13.2, 1.2, 3.6, 0.4, cfg.pants);
      p.rrect(10.8, 13.2, 1.2, 3.6, 0.4, cfg.pants);
      p.ellipse(6.6, 15.2, 0.35, 0.35, '#ffd84a');
      p.ellipse(11.4, 15.2, 0.35, 0.35, '#ffd84a');
    } else {
      // Grandma Pha collar
      p.ellipse(9.0, 13.8, 2.4, 1.1, '#fff6e6');
    }

    // Arms
    if (dir !== 2) {
      p.ellipse(4.1, 15.2 + (frame ? 0.4 : -0.2), 1.2, 1.8, cfg.top);
      p.ellipse(13.9, 15.2 + (frame ? -0.2 : 0.4), 1.2, 1.8, cfg.top);
    } else {
      p.ellipse(9.2 + (frame ? 0.7 : -0.7), 15.5, 1.4, 1.8, cfg.top);
    }

    // Head
    const headG = p.gradR(8.0, 6.2, 0.8, 9.0, 8.0, 6.2, '#fff0e0', skin);
    p.ellipse(9.0, 8.2, 6.1, 5.5, headG);

    if (dir === 1) {
      // Back of head hair
      p.ellipse(9.0, 7.6, 6.2, 5.5, cfg.hair);
      p.ellipse(7.8, 5.4, 3.2, 1.5, cfg.hairHi);
      if (kind === 'pha') p.ellipse(9.0, 2.2, 2.7, 2.0, cfg.hair);
    } else {
      // Hair cap + bangs
      p.ellipse(9.0, 4.8, 6.0, 3.1, cfg.hair);
      p.ellipse(7.8, 3.8, 2.8, 1.0, cfg.hairHi);
      if (kind === 'f') {
        p.rrect(2.6, 5.4, 2.2, 6.4, 1.0, cfg.hair);
        p.rrect(13.2, 5.4, 2.2, 6.4, 1.0, cfg.hair);
      }
      if (kind === 'pha') {
        p.ellipse(9.0, 2.0, 2.8, 1.9, cfg.hair);
        p.ellipse(8.4, 1.5, 1.2, 0.7, cfg.hairHi);
      }
      // Face
      if (dir === 0) {
        p.ellipse(6.5, 8.7, 0.85, 1.15, PAL.eye);
        p.ellipse(11.5, 8.7, 0.85, 1.15, PAL.eye);
        p.ellipse(6.75, 8.25, 0.3, 0.35, '#ffffff');
        p.ellipse(11.75, 8.25, 0.3, 0.35, '#ffffff');
        p.ellipse(4.9, 10.1, 1.15, 0.65, 'rgba(255,145,180,0.62)');
        p.ellipse(13.1, 10.1, 1.15, 0.65, 'rgba(255,145,180,0.62)');
        // Smile
        p.g.beginPath(); p.g.arc(9.0, 10.3, 1.0, 0.15 * Math.PI, 0.85 * Math.PI);
        p.g.strokeStyle = '#d95b70'; p.g.lineWidth = 0.65; p.g.stroke();
        if (kind === 'pha') {
          p.ellipse(6.5, 8.6, 1.5, 1.2, null, '#8f6f4f', 0.45);
          p.ellipse(11.5, 8.6, 1.5, 1.2, null, '#8f6f4f', 0.45);
          p.line(8.0, 8.6, 10.0, 8.6, '#8f6f4f', 0.45);
        }
      } else {
        p.ellipse(12.2, 8.7, 0.8, 1.1, PAL.eye);
        p.ellipse(12.45, 8.25, 0.28, 0.35, '#ffffff');
        p.ellipse(13.4, 10.1, 1.0, 0.6, 'rgba(255,145,180,0.62)');
      }
    }

    // Straw hat (female player)
    if (kind === 'f') {
      p.ellipse(9.0, 3.8, 8.0, 2.0, p.gradV(2, 6, cfg.hat, cfg.hatD));
      p.ellipse(9.0, 2.3, 4.4, 2.2, cfg.hat);
      p.rrect(4.8, 2.8, 8.4, 1.1, 0.5, cfg.band);
    }
    // Bandana scarf (male player)
    if (kind === 'm' && dir !== 1) {
      p.rrect(5.2, 12.6, 7.6, 1.7, 0.7, cfg.band);
    }

    p.outline(PAL.line, 0.55);
    const out = painter(18, 22);
    out.shadow(9.0, 20.6, 5.2, 1.5, 0.22);
    out.g.drawImage(p.c, 0, 0, 18, 22);
    return out.c;
  }

  // ---------- Tiles (4x HD = 64x64 painterly seamless tiles) ----------
  function tile(fn) { const p = painter(16, 16); fn(p); return p.c; }
  function grassBlade(p, x, y, col) {
    p.line(x, y, x - 0.8, y - 1.8, col, 0.55);
    p.line(x + 0.3, y, x + 0.9, y - 1.6, col, 0.55);
  }
  function tinyFlower(p, x, y, petalCol, centerCol) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      p.ellipse(x + Math.cos(a) * 1.0, y + Math.sin(a) * 1.0, 0.7, 0.7, petalCol);
    }
    p.ellipse(x, y, 0.6, 0.6, centerCol || PAL.yellow);
  }

  const TILES = {
    // Kirby Dream Land lush mint-emerald meadow (no repetitive V-stamps; world.js adds smooth sunlit waves & tufts)
    grass0: () => tile(p => {
      p.rect(0, 0, 16, 16, '#8ce696');
    }),
    grass1: () => tile(p => {
      p.rect(0, 0, 16, 16, '#8ce696');
      tinyFlower(p, 5.0, 6.0, '#ffffff', '#ffe67a');
      tinyFlower(p, 11.4, 11.0, '#ffb7d5', '#fff4a8');
    }),
    // Creamy golden pebble path (seamless base; world.js adds organic pebbles & edges)
    path: () => tile(p => {
      p.rect(0, 0, 16, 16, '#fae4b4');
      p.dots('#e8c68c', 5, 5, 0.55);
      p.dots('#fff6dd', 4, 19, 0.45);
    }),
    soil: () => tile(p => {
      p.rect(0, 0, 16, 16, '#d9ae7c');
      p.dots('#be8e5c', 10, 9, 0.6);
      p.dots('#efd0a2', 5, 21, 0.45);
    }),
    till: () => tile(p => {
      p.rect(0, 0, 16, 16, '#d4a672');
      p.rrect(1.2, 1.4, 13.6, 13.2, 3.4, p.gradV(1, 15, '#b68052', '#97653e'), '#7c5130', 0.45);
      for (const y of [4.8, 8.2, 11.6]) {
        p.line(3.2, y, 12.8, y, '#7c5130', 0.9);
        p.line(3.2, y - 0.65, 12.8, y - 0.65, '#cb9464', 0.45);
      }
    }),
    tillWet: () => tile(p => {
      p.rect(0, 0, 16, 16, '#c89866');
      p.rrect(1.2, 1.4, 13.6, 13.2, 3.4, p.gradV(1, 15, '#7e5436', '#5e3c24'), '#482d1a', 0.5);
      for (const y of [4.8, 8.2, 11.6]) {
        p.line(3.2, y, 12.8, y, '#4a2e1a', 0.95);
        p.line(3.4, y - 0.65, 12.2, y - 0.65, '#9b6e4f', 0.45);
      }
    }),
    water0: () => tile(p => {
      p.rect(0, 0, 16, 16, '#4be0eb');
      p.g.strokeStyle = 'rgba(232,255,255,0.72)'; p.g.lineWidth = 0.75;
      p.g.beginPath(); p.g.moveTo(2.2, 4.8); p.g.quadraticCurveTo(5.0, 3.4, 7.8, 4.8); p.g.stroke();
      p.g.beginPath(); p.g.moveTo(8.2, 11.5); p.g.quadraticCurveTo(11.0, 10.1, 13.8, 11.5); p.g.stroke();
    }),
    floorWood: () => tile(p => {
      p.rect(0, 0, 16, 16, p.gradV(0, 16, '#f2ca96', '#e4b77f'));
      p.line(0, 7.8, 16, 7.8, '#c2905a', 0.55);
      p.line(0, 15.6, 16, 15.6, '#c2905a', 0.55);
      p.line(5.2, 0, 5.2, 7.8, '#c2905a', 0.5);
      p.line(11.2, 7.8, 11.2, 15.6, '#c2905a', 0.5);
      p.line(1, 3.5, 4, 3.5, 'rgba(255,246,222,0.52)', 0.45);
      p.line(7, 11.5, 10, 11.5, 'rgba(255,246,222,0.52)', 0.45);
    }),
    floorStraw: () => tile(p => {
      p.rect(0, 0, 16, 16, '#f6e19d');
      for (let i = 0; i < 8; i++) {
        const x = (i * 5.3 + 1.5) % 14, y = (i * 3.7 + 2.0) % 14;
        p.line(x, y, x + 2.2, y + (i % 2 ? 0.8 : -0.7), '#d6b65a', 0.55);
        p.line(x + 0.3, y - 0.5, x + 2.0, y - 0.2, '#fff8d4', 0.4);
      }
    }),
    floorShop: () => tile(p => {
      p.rect(0, 0, 16, 16, '#faf0ff');
      p.rect(0, 0, 8, 8, '#efe0ff');
      p.rect(8, 8, 8, 8, '#efe0ff');
      p.line(0, 8, 16, 8, '#e1cdf9', 0.35);
      p.line(8, 0, 8, 16, '#e1cdf9', 0.35);
    }),
    wall: () => tile(p => {
      p.rect(0, 0, 16, 16, p.gradV(0, 16, '#fff2e4', '#f9e2cc'));
      p.rect(0, 0, 16, 2.2, '#e4ba97');
      p.rect(0, 12.2, 16, 3.8, '#eac6a6');
      p.line(0, 12.2, 16, 12.2, '#ca9d76', 0.6);
      p.line(8, 12.4, 8, 16, '#d6ad89', 0.45);
    }),
    void: () => tile(p => p.rect(0, 0, 16, 16, '#2b2140')),
    fence: () => tile(p => {
      p.shadow(8, 14.3, 7.2, 1.5, 0.20);
      p.rrect(0, 6.2, 16, 2.2, 0.7, '#f2ba7a', PAL.lineSoft, 0.45);
      p.rrect(0, 10.6, 16, 2.2, 0.7, '#e5a766', PAL.lineSoft, 0.45);
      p.rrect(1.4, 2.0, 3.6, 12.2, 1.6, p.gradV(2, 14, '#fff2dc', '#f0bf84'), PAL.line, 0.55);
      p.rrect(10.8, 2.0, 3.6, 12.2, 1.6, p.gradV(2, 14, '#fff2dc', '#f0bf84'), PAL.line, 0.55);
      p.ellipse(3.2, 3.4, 1.0, 0.7, 'rgba(255,255,255,0.65)');
      p.ellipse(12.6, 3.4, 1.0, 0.7, 'rgba(255,255,255,0.65)');
    }),
    // Soft warm pastel-sandstone flagstones (low-contrast mortar so painted characters pop cleanly!)
    stone: () => tile(p => {
      p.rect(0, 0, 16, 16, '#e2d6c0');
      const stones = [
        [0.8, 0.8, 6.8, 5.4, 2.0, '#f3ebdc'],
        [8.4, 0.9, 6.8, 4.6, 1.8, '#ede3d2'],
        [0.9, 7.0, 5.2, 8.1, 2.0, '#eae0cf'],
        [6.9, 6.4, 8.3, 4.4, 1.8, '#f1e6d5'],
        [6.8, 11.4, 8.4, 3.8, 1.6, '#f4ecde'],
      ];
      for (const [x, y, w, h, r, col] of stones) {
        p.rrect(x, y + 0.4, w, h, r, '#cfc0a8');
        p.rrect(x, y, w, h, r, col, '#d1c2ab', 0.26);
        p.rrect(x + 0.9, y + 0.5, w - 1.8, Math.max(1.0, h * 0.24), 0.8, 'rgba(255, 253, 246, 0.42)');
      }
    }),
    doorMat: () => tile(p => {
      p.rect(0, 0, 16, 16, '#e4b57c');
      p.rrect(2.0, 4.5, 12.0, 8.2, 3.5, '#ff9ec4', PAL.line, 0.55);
      p.rrect(3.4, 5.8, 9.2, 5.6, 2.4, '#ffc2dc');
    }),
  };

  // ---------- Procedural HD fallback for trees/buildings (AI ArtPack overrides these!) ----------
  function tree() {
    const p = painter(32, 34);
    p.shadow(16, 32, 10, 3, 0.22);
    p.rrect(12.5, 21, 7, 11, 2, p.gradV(21, 32, '#b67d50', '#8d5b36'), PAL.line, 0.6);
    p.ellipse(16, 14, 13, 11, p.gradR(12, 10, 2, 16, 14, 13, PAL.leafHi, PAL.leaf), PAL.line, 0.65);
    tinyFlower(p, 21, 10, '#ffb8d4', '#ffe066');
    tinyFlower(p, 10, 17, '#ffb8d4', '#ffe066');
    return p.c;
  }
  function bush() {
    const p = painter(16, 14);
    p.shadow(8, 12.8, 6.2, 1.6, 0.2);
    p.ellipse(8, 7.8, 6.6, 5.0, p.gradR(6, 5.5, 1, 8, 8, 6.5, PAL.leafHi, PAL.leaf), PAL.line, 0.6);
    tinyFlower(p, 6, 7, '#ffffff', '#ffd84a');
    return p.c;
  }
  function building(w, h, wallCol, roofCol) {
    const p = painter(w, h);
    const roofH = Math.floor(h * 0.48);
    p.rrect(3, roofH - 2, w - 6, h - roofH, 3, wallCol, PAL.line, 0.7);
    p.ellipse(w / 2, roofH - 2, w / 2 - 1.5, roofH - 3, roofCol, PAL.line, 0.7);
    return p.c;
  }

  // ---------- Objects (4x HD cel-shaded props) ----------
  function obj(name) {
    switch (name) {
      case 'bin': {
        const p = painter(16, 16);
        p.shadow(8, 14.8, 6.6, 1.6, 0.22);
        p.rrect(1.4, 5.0, 13.2, 9.6, 1.6, p.gradV(5, 15, '#e2a166', '#bf7c45'), PAL.line, 0.6);
        p.rrect(0.8, 2.8, 14.4, 3.0, 1.2, '#d48d52', PAL.line, 0.6);
        p.line(2.5, 8.6, 13.5, 8.6, '#9c6032', 0.5);
        p.line(2.5, 11.4, 13.5, 11.4, '#9c6032', 0.5);
        return p.c;
      }
      case 'bed': {
        const p = painter(16, 28);
        p.shadow(8, 26.8, 6.8, 1.6, 0.22);
        p.rrect(1.2, 1.2, 13.6, 25.2, 2.4, '#d99a62', PAL.line, 0.65);
        p.rrect(2.2, 2.6, 11.6, 22.6, 1.6, '#fff8f0');
        p.rrect(3.0, 3.6, 10.0, 5.2, 2.2, '#ffffff', '#dfd2cc', 0.5);
        p.rrect(2.0, 11.2, 12.0, 14.2, 1.8, p.gradV(11, 25, '#ffa6ca', '#ee7ea9'), '#c95c86', 0.55);
        p.rrect(2.0, 11.2, 12.0, 2.6, 1.0, '#ffd4e6');
        return p.c;
      }
      case 'trough': {
        const p = painter(16, 16);
        p.shadow(8, 13.8, 7.2, 1.5, 0.2);
        p.rrect(0.6, 5.2, 14.8, 8.0, 2.0, p.gradV(5, 13, '#d9a46c', '#b57e4a'), PAL.line, 0.6);
        p.rrect(1.8, 6.2, 12.4, 4.2, 1.2, '#7d5034');
        return p.c;
      }
      case 'troughFull': {
        const p = painter(16, 16);
        p.shadow(8, 13.8, 7.2, 1.5, 0.2);
        p.rrect(0.6, 5.2, 14.8, 8.0, 2.0, p.gradV(5, 13, '#d9a46c', '#b57e4a'), PAL.line, 0.6);
        p.rrect(1.8, 6.0, 12.4, 4.4, 1.4, p.gradV(6, 10, '#ffe67d', '#e8b63a'));
        p.dots('#c98f22', 8, 3, 0.45);
        return p.c;
      }
      case 'nest': {
        const p = painter(16, 16);
        p.shadow(8, 13.6, 6.8, 2.0, 0.2);
        p.ellipse(8, 10.4, 6.8, 4.4, p.gradV(6, 15, '#f0cc75', '#cfa346'), PAL.line, 0.6);
        p.ellipse(8, 9.6, 4.8, 2.5, '#b88832');
        p.line(3.0, 11.2, 5.5, 12.4, '#b88832', 0.45);
        p.line(10.5, 12.2, 13.0, 11.0, '#b88832', 0.45);
        return p.c;
      }
      case 'eggC': case 'eggB': case 'eggA': case 'eggS': case 'eggG': {
        const p = painter(8, 9);
        const col = {
          eggC: ['#ffffff', '#f5e8d3'], eggB: ['#fff2e0', '#ebc8a2'],
          eggA: ['#fff5fa', '#ffd4e6'], eggS: ['#fffde0', '#ffe885'], eggG: ['#fff7ad', '#f5b822'],
        }[name];
        p.ellipse(4.0, 4.8, 2.9, 3.6, p.gradR(3.0, 3.2, 0.4, 4.0, 4.8, 3.8, col[0], col[1]), PAL.line, 0.55);
        p.ellipse(3.0, 3.3, 0.7, 1.1, 'rgba(255,255,255,0.85)');
        return p.c;
      }
      case 'incubator': {
        const p = painter(16, 18);
        p.rrect(1.5, 3, 13, 14, 4, '#ffb3cf', PAL.line, 0.65);
        p.ellipse(8, 10, 4.2, 3.8, '#fff4b8', PAL.line, 0.5);
        p.ellipse(8, 10, 2.0, 2.5, '#fffaf0');
        return p.c;
      }
      case 'mill': {
        const p = painter(16, 20);
        p.rrect(2.2, 8, 11.6, 11, 2.5, '#bca7e6', PAL.line, 0.65);
        p.ellipse(8, 6.5, 5.5, 4.0, '#d8caf7', PAL.line, 0.6);
        return p.c;
      }
      case 'doorClosed': {
        const p = painter(16, 16);
        p.rrect(2.0, 1.2, 12.0, 14.4, 2.0, p.gradV(1, 15, '#c99364', '#a36f45'), PAL.line, 0.6);
        p.line(2.2, 7.6, 13.8, 7.6, '#7a4f2d', 0.7);
        p.ellipse(11.4, 9.8, 0.9, 0.9, '#ffd84a', '#9c6e18', 0.35);
        return p.c;
      }
      case 'doorOpen': {
        const p = painter(16, 16);
        p.rrect(2.0, 1.2, 12.0, 14.4, 2.0, '#9be38f', PAL.line, 0.6);
        p.rrect(2.0, 1.2, 3.2, 14.4, 1.0, '#b8835a', PAL.line, 0.55);
        return p.c;
      }
      case 'counter': {
        const p = painter(16, 16);
        p.shadow(8, 14.8, 7.5, 1.4, 0.18);
        p.rrect(0.4, 2.2, 15.2, 12.6, 1.2, p.gradV(2, 15, '#dfa066', '#bc7c46'), PAL.lineSoft, 0.55);
        p.rrect(0.4, 2.2, 15.2, 3.2, 1.0, '#f5c78e', PAL.lineSoft, 0.45);
        return p.c;
      }
      case 'shelf': {
        const p = painter(16, 16);
        p.rrect(1.0, 1.0, 14.0, 14.0, 1.6, '#d49d66', PAL.line, 0.6);
        p.rect(2.0, 4.8, 12.0, 1.2, '#9c683c');
        p.rect(2.0, 9.8, 12.0, 1.2, '#9c683c');
        p.ellipse(5.0, 7.5, 1.8, 1.9, '#ffd84a', PAL.lineSoft, 0.4);
        p.ellipse(10.5, 7.5, 1.8, 1.9, '#9be38f', PAL.lineSoft, 0.4);
        p.ellipse(6.5, 12.6, 1.8, 1.8, '#ff9ec4', PAL.lineSoft, 0.4);
        p.ellipse(11.0, 12.6, 1.6, 1.8, '#8ec5ff', PAL.lineSoft, 0.4);
        return p.c;
      }
      case 'dirt': {
        const p = painter(16, 12);
        // Dark contrasting shadow & messy mud/dropping puddle so it stands out unmistakably on warm tan wood planks
        p.ellipse(8.0, 7.6, 6.4, 3.6, 'rgba(62,40,22,0.52)');
        p.ellipse(7.8, 7.0, 5.2, 2.9, '#5e3d20', '#331e0e', 0.65);
        p.ellipse(5.8, 6.2, 2.1, 1.4, '#7a522c', '#3b2412', 0.5);
        p.ellipse(10.2, 6.8, 1.9, 1.3, '#6b4724', '#3b2412', 0.5);
        // Characteristic white-capped poultry dropping detail + messy straw wisps
        p.ellipse(8.2, 5.5, 1.4, 0.9, '#ece4d0', '#4a321a', 0.45);
        p.ellipse(6.0, 5.8, 0.7, 0.5, '#f2ead8');
        p.line(2.2, 8.6, 5.2, 7.4, '#c29b48', 0.85);
        p.line(10.8, 8.4, 14.0, 6.8, '#b3893b', 0.85);
        p.line(4.5, 9.6, 8.6, 9.0, '#c7a24f', 0.75);
        return p.c;
      }
      case 'heart': {
        const p = painter(9, 8);
        const g = p.g;
        g.beginPath();
        g.moveTo(4.5, 7.2);
        g.bezierCurveTo(0.8, 4.8, 0.6, 1.2, 2.8, 1.2);
        g.bezierCurveTo(3.9, 1.2, 4.5, 2.3, 4.5, 2.3);
        g.bezierCurveTo(4.5, 2.3, 5.1, 1.2, 6.2, 1.2);
        g.bezierCurveTo(8.4, 1.2, 8.2, 4.8, 4.5, 7.2);
        g.closePath();
        g.fillStyle = p.gradV(1, 7, '#ff738a', '#e83e5a'); g.fill();
        g.strokeStyle = PAL.line; g.lineWidth = 0.65; g.stroke();
        p.ellipse(2.7, 2.4, 0.65, 0.45, 'rgba(255,255,255,0.8)');
        return p.c;
      }
      case 'sick': {
        const p = painter(9, 9);
        p.ellipse(4.5, 4.5, 3.6, 3.6, p.gradV(1, 8, '#b5f0a8', '#78cc6b'), PAL.line, 0.6);
        p.ellipse(3.3, 3.6, 0.55, 0.65, PAL.eye);
        p.ellipse(5.7, 3.6, 0.55, 0.65, PAL.eye);
        p.g.beginPath(); p.g.arc(4.5, 6.5, 1.3, 1.15 * Math.PI, 1.85 * Math.PI);
        p.g.strokeStyle = PAL.eye; p.g.lineWidth = 0.6; p.g.stroke();
        return p.c;
      }
      case 'bubble': {
        const p = painter(9, 9);
        p.ellipse(4.5, 4.5, 3.8, 3.8, '#ffffff', PAL.line, 0.65);
        p.rrect(3.9, 1.9, 1.2, 3.2, 0.5, PAL.red);
        p.ellipse(4.5, 6.4, 0.7, 0.7, PAL.red);
        return p.c;
      }
      case 'rain': {
        const p = painter(1, 5);
        p.line(0.5, 0.3, 0.5, 4.7, 'rgba(205,235,255,0.85)', 0.75);
        return p.c;
      }
      case 'snow': {
        const p = painter(3, 3);
        p.ellipse(1.5, 1.5, 1.2, 1.2, 'rgba(255,255,255,0.92)');
        return p.c;
      }
      case 'sparkle': {
        const p = painter(5, 5);
        const g = p.g;
        g.beginPath();
        g.moveTo(2.5, 0.2); g.quadraticCurveTo(2.5, 2.5, 4.8, 2.5);
        g.quadraticCurveTo(2.5, 2.5, 2.5, 4.8); g.quadraticCurveTo(2.5, 2.5, 0.2, 2.5);
        g.quadraticCurveTo(2.5, 2.5, 2.5, 0.2); g.closePath();
        g.fillStyle = '#fff59d'; g.fill();
        return p.c;
      }
      case 'flowerPot': {
        const p = painter(16, 16);
        p.shadow(8, 14.8, 4.5, 1.2, 0.2);
        p.rrect(4.6, 9.6, 6.8, 5.2, 1.2, p.gradV(9, 15, '#e88b5f', '#c2653b'), PAL.line, 0.6);
        p.rrect(4.0, 9.0, 8.0, 1.8, 0.7, '#f09b70', PAL.line, 0.5);
        p.ellipse(8, 6.2, 4.0, 3.2, '#6cc66f', PAL.line, 0.55);
        tinyFlower(p, 6.2, 5.2, '#ff9ec4', '#ffd84a');
        tinyFlower(p, 10.0, 6.0, '#ffffff', '#ffd84a');
        return p.c;
      }
      case 'rug': {
        const p = painter(32, 16);
        p.ellipse(16, 8, 14.8, 6.8, '#cbb2f5', '#9d82cf', 0.6);
        p.ellipse(16, 8, 11.2, 4.8, '#e3d5ff');
        p.ellipse(16, 8, 7.0, 2.8, '#f5eeff');
        return p.c;
      }
      case 'table': {
        const p = painter(16, 16);
        p.shadow(8, 14.8, 5.8, 1.5, 0.22);
        p.rrect(6.8, 9.2, 2.4, 5.4, 0.8, '#bd8652', PAL.line, 0.55);
        p.ellipse(8, 7.0, 6.8, 4.6, p.gradV(2, 12, '#f2ca94', '#d9a468'), PAL.line, 0.65);
        p.ellipse(6.8, 5.6, 3.0, 1.5, 'rgba(255,255,255,0.35)');
        return p.c;
      }
      case 'sign': {
        const p = painter(16, 16);
        p.shadow(8, 15.0, 4.4, 1.2, 0.22);
        p.rrect(6.7, 8.4, 2.6, 6.6, 0.9, '#b57b4c', PAL.line, 0.55);
        p.rrect(1.2, 1.8, 13.6, 8.0, 2.0, p.gradV(2, 10, '#fff4dc', '#f0be82'), PAL.line, 0.6);
        p.rrect(2.4, 2.9, 11.2, 5.6, 1.2, '#fffaf0');
        p.line(3.8, 4.8, 12.2, 4.8, '#b57c4e', 0.7);
        p.line(3.8, 6.8, 10.4, 6.8, '#b57c4e', 0.6);
        tinyFlower(p, 13.0, 2.4, '#ff9ec4', '#ffe67a');
        return p.c;
      }
      case 'rock': {
        const p = painter(16, 14);
        p.shadow(8, 12.6, 6.6, 1.8, 0.22);
        p.ellipse(8.0, 8.3, 6.6, 4.7, p.gradR(5.8, 5.8, 1, 8, 8.2, 6.6, '#f4effc', '#bdb5d4'), PAL.line, 0.65);
        // Kirby emerald moss cap + tiny blossom
        p.ellipse(6.8, 5.2, 4.2, 1.8, '#7ae08c', '#4ea864', 0.4);
        p.ellipse(5.6, 4.7, 1.8, 0.7, '#c4ffba');
        tinyFlower(p, 10.6, 5.2, '#ffb7d5', '#ffe67a');
        return p.c;
      }
      case 'well': {
        const p = painter(16, 16);
        p.ellipse(8, 10, 6.8, 4.8, '#cfc9e0', PAL.line, 0.65);
        p.ellipse(8, 9.2, 4.5, 2.8, '#6aa9d8');
        return p.c;
      }
    }
    return null;
  }

  // ---------- Crops (4x HD) ----------
  function crop(type, stage) {
    const p = painter(16, 16);
    if (stage === 0) {
      if (type === 'morning_glory') {
        p.line(6.5, 13.5, 5.2, 9.2, '#4ea64e', 1.1);
        p.line(9.5, 13.5, 10.8, 9.5, '#4ea64e', 1.1);
        p.ellipse(5.0, 9.0, 1.8, 1.0, '#96e888', PAL.line, 0.42);
        p.ellipse(11.0, 9.3, 1.8, 1.0, '#96e888', PAL.line, 0.42);
      } else if (type === 'corn') {
        p.line(8.0, 14.0, 8.0, 7.6, '#58b352', 1.3);
        p.ellipse(6.0, 10.4, 2.2, 0.9, '#9be87c', PAL.line, 0.42);
        p.ellipse(10.0, 9.4, 2.2, 0.9, '#9be87c', PAL.line, 0.42);
      } else {
        p.line(8.0, 13.5, 8.0, 9.8, '#469c46', 1.3);
        p.ellipse(5.6, 10.0, 2.4, 1.6, '#76d46e', PAL.line, 0.45);
        p.ellipse(10.4, 10.0, 2.4, 1.6, '#76d46e', PAL.line, 0.45);
      }
    } else if (stage === 1) {
      if (type === 'morning_glory') {
        for (const [x, h] of [[4.8, 7.0], [8.0, 6.2], [11.2, 7.2]]) {
          p.line(x, 14.0, x, h, '#449e44', 1.2);
          p.ellipse(x, h, 1.9, 2.2, '#7ce076', PAL.line, 0.45);
        }
      } else if (type === 'corn') {
        p.line(8.0, 14.4, 8.0, 3.8, '#48a448', 1.5);
        p.ellipse(4.8, 10.2, 2.9, 1.2, '#6cc66f', PAL.line, 0.48);
        p.ellipse(11.2, 8.2, 2.9, 1.2, '#6cc66f', PAL.line, 0.48);
        p.ellipse(8.0, 3.8, 1.4, 1.6, '#ffe078', '#c49622', 0.35);
      } else {
        p.line(4.5, 11.5, 11.5, 10.5, '#469c46', 1.3);
        p.ellipse(5.2, 10.6, 3.2, 2.2, '#62c464', PAL.line, 0.5);
        p.ellipse(10.8, 9.8, 3.2, 2.2, '#62c464', PAL.line, 0.5);
        p.ellipse(8.2, 7.8, 2.4, 1.8, '#8be082', PAL.line, 0.48);
        tinyFlower(p, 8.2, 7.5, '#ffd84a', '#ff9e2c');
      }
    } else {
      if (type === 'morning_glory') {
        for (const x of [4.2, 8.0, 11.8]) {
          p.line(x, 14.0, x, 5.0, '#449944', 1.3);
          p.ellipse(x, 5.2, 2.4, 3.0, p.gradV(2, 8, '#a2eb94', '#5eb862'), PAL.line, 0.5);
        }
        tinyFlower(p, 8.0, 4.2, '#d8b8ff', '#fff29c');
      } else if (type === 'corn') {
        p.line(7.8, 14.5, 7.8, 2.0, '#489e48', 1.6);
        p.ellipse(4.4, 9.4, 3.0, 1.4, '#66bf69', PAL.line, 0.5);
        p.ellipse(11.6, 6.2, 3.0, 1.4, '#66bf69', PAL.line, 0.5);
        p.ellipse(10.2, 9.2, 2.2, 3.7, p.gradV(5, 13, '#ffe76b', '#f2b824'), PAL.line, 0.55);
        p.ellipse(10.2, 6.8, 1.6, 1.0, '#8de07e');
      } else if (type === 'pumpkin') {
        p.shadow(8, 14.2, 6.2, 1.5, 0.2);
        p.line(8.0, 6.0, 8.4, 2.8, '#4e9c46', 1.6);
        p.ellipse(10.8, 4.4, 2.4, 1.2, '#6cc66f', PAL.line, 0.45);
        p.ellipse(8.0, 10.2, 6.2, 4.5, p.gradR(6, 8, 1, 8, 10, 6.5, '#ffbe66', '#f28729'), PAL.line, 0.6);
        p.g.strokeStyle = '#c96818'; p.g.lineWidth = 0.55;
        p.g.beginPath(); p.g.ellipse(8.0, 10.2, 2.8, 4.2, 0, 0, Math.PI * 2); p.g.stroke();
      }
    }
    return p.c;
  }


  // ---------- Phase 2.5 Kirby AAA Glossy Painterly Thai Fruits & Vegetables (4x HD) ----------
  function produceSprite(kind) {
    const p = painter(16, 16);
    const g = p.g;
    p.shadow(8.0, 14.3, 5.2, 1.4, 0.22);
    if (kind === 'mango') {
      // Golden Nam Dok Mai mango with rosy blush & emerald leaf
      g.save();
      g.translate(8.2, 8.8); g.rotate(-0.28);
      const mg = g.createRadialGradient(-2.0, -2.2, 0.6, 0, 0, 6.2);
      mg.addColorStop(0, '#fff4a8'); mg.addColorStop(0.55, '#ffc93b'); mg.addColorStop(1, '#f08624');
      g.beginPath(); g.ellipse(0, 0, 4.4, 5.5, 0, 0, Math.PI * 2);
      g.fillStyle = mg; g.fill();
      g.fillStyle = 'rgba(255, 118, 138, 0.36)';
      g.beginPath(); g.ellipse(-1.4, -2.0, 2.2, 2.4, 0.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.72)';
      g.beginPath(); g.ellipse(-1.6, -2.5, 1.1, 2.0, -0.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#7d5364'; g.lineWidth = 0.48;
      g.beginPath(); g.ellipse(0, 0, 4.4, 5.5, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
      p.line(7.2, 3.8, 8.2, 2.0, '#7a4b2b', 1.0);
      p.ellipse(10.8, 3.4, 2.6, 1.2, p.gradV(2, 5, '#9df28e', '#4ab55c'), '#7d5364', 0.36);
    } else if (kind === 'mangosteen') {
      // Jewel-purple Queen of Fruits with emerald 4-petal calyx
      const bg = p.gradR(6.2, 6.8, 0.8, 8.0, 9.2, 5.8, '#a64ec7', '#4e1c68');
      p.ellipse(8.0, 9.4, 5.1, 4.8, bg, '#7d5364', 0.48);
      p.ellipse(6.0, 7.6, 1.6, 1.0, 'rgba(255, 224, 255, 0.68)');
      p.ellipse(5.5, 4.8, 2.2, 1.2, '#6cd96c', '#7d5364', 0.36);
      p.ellipse(10.5, 4.8, 2.2, 1.2, '#6cd96c', '#7d5364', 0.36);
      p.ellipse(8.0, 4.4, 2.0, 1.3, '#95f088', '#7d5364', 0.36);
      p.line(8.0, 4.0, 8.0, 2.0, '#5a3a28', 1.1);
    } else if (kind === 'durian') {
      // Spiky golden-jade Monthong Durian
      const dg = p.gradR(6.4, 7.2, 0.8, 8.0, 9.2, 6.2, '#d8f078', '#7fa83b');
      p.ellipse(8.0, 9.2, 5.0, 5.3, dg, '#7d5364', 0.48);
      // Cute rounded spikes
      const spks = [[4.2,6.2],[11.8,6.2],[3.4,9.2],[12.6,9.2],[4.6,12.2],[11.4,12.2],[8.0,5.2],[8.0,13.4]];
      for (const [sx, sy] of spks) p.ellipse(sx, sy, 1.2, 1.2, '#b9d956', '#7d5364', 0.36);
      p.ellipse(6.5, 7.6, 1.8, 2.2, 'rgba(255, 248, 178, 0.55)');
      p.rrect(7.2, 1.8, 1.6, 2.8, 0.6, '#8f5d38', PAL.line, 0.5);
    } else if (kind === 'strawberry') {
      // Plump Kirby ruby-pink highland strawberry
      const sg = p.gradR(6.2, 6.6, 0.8, 8.0, 9.4, 5.8, '#ff85a2', '#e02854');
      g.beginPath();
      g.moveTo(8.0, 14.2);
      g.bezierCurveTo(3.0, 12.2, 2.8, 5.8, 8.0, 5.2);
      g.bezierCurveTo(13.2, 5.8, 13.0, 12.2, 8.0, 14.2);
      g.closePath();
      g.fillStyle = sg; g.fill();
      g.strokeStyle = '#7d5364'; g.lineWidth = 0.48; g.stroke();
      p.ellipse(6.0, 7.6, 1.3, 1.8, 'rgba(255,255,255,0.58)');
      for (const [sx, sy] of [[6.2,9.8],[8.0,8.2],[9.8,9.8],[7.2,11.6],[9.0,11.6],[10.0,7.5]]) {
        p.ellipse(sx, sy, 0.45, 0.6, '#ffe67a');
      }
      // Leafy crown
      p.ellipse(5.8, 4.6, 2.2, 1.1, '#68d46e', '#7d5364', 0.36);
      p.ellipse(10.2, 4.6, 2.2, 1.1, '#68d46e', '#7d5364', 0.36);
      p.ellipse(8.0, 4.2, 1.8, 1.2, '#96f28c', '#7d5364', 0.36);
    } else if (kind === 'tomato') {
      // Glossy twin cherry tomatoes on a cute vine
      p.line(5.5, 5.2, 10.5, 4.6, '#4ca650', 1.1);
      p.line(8.0, 4.8, 8.0, 2.4, '#4ca650', 1.1);
      for (const [cx, cy, r] of [[5.6, 9.8, 3.8], [10.4, 9.0, 3.6]]) {
        p.ellipse(cx, cy, r, r * 0.92, p.gradR(cx - 1.2, cy - 1.4, 0.5, cx, cy, r + 0.5, '#ff8e7a', '#e8323c'), '#7d5364', 0.45);
        p.ellipse(cx - 1.2, cy - 1.3, 1.1, 0.7, 'rgba(255,255,255,0.72)');
        p.ellipse(cx, cy - r * 0.8, 1.6, 0.7, '#64cf68', PAL.line, 0.35);
      }
    } else if (kind === 'chili') {
      // Vibrant glossy pair of Thai Jinda red chilies
      for (const [ox, rot] of [[-1.6, -0.25], [2.2, 0.22]]) {
        g.save();
        g.translate(8.0 + ox, 9.2); g.rotate(rot);
        g.beginPath();
        g.moveTo(-1.2, -4.2);
        g.quadraticCurveTo(2.4, -2.5, 1.8, 3.2);
        g.quadraticCurveTo(0.8, 5.2, -0.6, 4.6);
        g.quadraticCurveTo(-2.2, 2.0, -1.8, -3.6);
        g.closePath();
        const cg = g.createLinearGradient(-2, -4, 2, 5);
        cg.addColorStop(0, '#ff6e6e'); cg.addColorStop(0.55, '#e82534'); cg.addColorStop(1, '#b51424');
        g.fillStyle = cg; g.fill();
        g.strokeStyle = '#7d5364'; g.lineWidth = 0.45; g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.62)';
        g.beginPath(); g.ellipse(-0.4, -1.4, 0.55, 1.8, 0.1, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#4ea84e'; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(-0.8, -4.2); g.quadraticCurveTo(-1.2, -6.2, 0.4, -6.4); g.stroke();
        g.restore();
      }
    }
    return p.c;
  }

  function all() {
    const out = {};
    for (const b of Object.keys(BREED_COL)) {
      for (const f of [0, 1]) {
        out[`hen_${b}_${f}`] = hen(b, f, false);
        out[`roo_${b}_${f}`] = hen(b, f, true);
        out[`chick_${b}_${f}`] = chick(b, f);
      }
    }
    for (const k of ['f', 'm', 'pha']) for (const d of [0, 1, 2]) for (const f of [0, 1, 2, 3]) out[`p_${k}_${d}_${f}`] = person(k, d, f % 2);
    for (const [k, fn] of Object.entries(TILES)) out['t_' + k] = fn();
    out.tree = tree(); out.bush = bush(); out.treeSakura = tree(); out.bushFlower = bush();
    for (const pr of ['mango', 'mangosteen', 'durian', 'strawberry', 'tomato', 'chili']) out['forage_' + pr] = produceSprite(pr);
    out.house = building(64, 56, '#fff3e3', '#8ec5ff');
    out.coop = building(80, 56, '#fff3e3', '#ff9a9a');
    out.shop = building(72, 56, '#fff3e3', '#c9a7f0');
    for (const n of ['bin', 'bed', 'trough', 'troughFull', 'nest', 'eggC', 'eggB', 'eggA', 'eggS', 'eggG', 'incubator', 'mill', 'doorClosed', 'doorOpen', 'counter', 'shelf', 'dirt', 'heart', 'sick', 'rain', 'snow', 'sparkle', 'flowerPot', 'rug', 'table', 'sign', 'rock', 'well']) out[n] = obj(n);
    for (const t of Object.keys(MPG.CROPS)) for (const st of [0, 1, 2]) out[`crop_${t}_${st}`] = crop(t, st);
    for (const [tk, tc] of Object.entries(makeTools())) out['tool_' + tk] = tc;
    return out;
  }

  // Decode embedded AI-illustrated WebP art pack into HTMLCanvasElements (zero CORS on file://)
  // Also derives animated squash/stretch waddle frames for chickens & rice spirits, breed variants, and spouse bed.
  function loadArtPack() {
    const pack = MPG.ArtPack;
    if (!pack || typeof Image === 'undefined') return Promise.resolve();
    const updatedKeys = (MPG.ArtPackKeys = new Set());
    const SHADOW_KEYS = new Set([
      'house', 'coop', 'shop', 'clinic', 'smithy', 'restaurant', 'tent', 'hut',
      'shrineSiamsi', 'shrinePhosop', 'granary', 'tree', 'treeDark', 'treeSakura', 'tree_mango', 'tree_durian', 'tree_mangosteen', 'tree_sapling', 'palm', 'bush', 'bushFlower',
      'well', 'bin', 'incubator', 'mill', 'chest', 'kitchen', 'bed', 'rock_gem',
      'crop_morning_glory_2', 'crop_corn_2', 'crop_pumpkin_2',
      'arena', 'roo_fighter', 'forage_hed_khon', 'forage_hed_fang', 'forage_hed_linzhi', 'forage_truffle', 'forage_bamboo', 'forage_honey'
    ]);

    function makeFrame(img, w, h, opts) {
      opts = opts || {};
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      if (opts.shadow) {
        g.fillStyle = `rgba(54, 30, 46, ${opts.shadowAlpha || 0.18})`;
        g.beginPath();
        g.ellipse(w * 0.5, h - Math.max(3, h * (opts.shadowY || 0.045)), w * (opts.shadowRx || 0.38), Math.max(3, h * (opts.shadowRy || 0.06)), 0, 0, Math.PI * 2);
        g.fill();
      }
      const sx = opts.sx || 1, sy = opts.sy || 1, dy = opts.dy || 0;
      const dw = w * sx, dh = h * sy;
      const dx = (w - dw) / 2, oy = (h - dh) + dy;
      g.drawImage(img, dx, oy, dw, dh);
      if (opts.tint) {
        g.save();
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = opts.tint;
        g.fillRect(0, 0, w, h);
        g.restore();
      }
      if (opts.sparkle) {
        g.save();
        const pts = [[w * 0.22, h * 0.24, 3.2], [w * 0.78, h * 0.2, 2.6], [w * 0.74, h * 0.52, 2.2]];
        for (const [px, py, r] of pts) {
          g.fillStyle = opts.sparkle;
          g.beginPath();
          g.moveTo(px, py - r); g.lineTo(px + r * 0.35, py - r * 0.35);
          g.lineTo(px + r, py); g.lineTo(px + r * 0.35, py + r * 0.35);
          g.lineTo(px, py + r); g.lineTo(px - r * 0.35, py + r * 0.35);
          g.lineTo(px - r, py); g.lineTo(px - r * 0.35, py - r * 0.35);
          g.closePath(); g.fill();
        }
        g.restore();
      }
      return c;
    }

    function put(k, c) {
      if (MPG.SpriteCanvases) MPG.SpriteCanvases[k] = c;
      updatedKeys.add(k);
    }

    const CHAR_META = {
      p_f:      { hair: '#7c4b2e', hairHi: '#b4784d', hairDk: '#4a2917', skin: '#ffe0c6', skinSh: '#f0b896', eye: '#59301e', shirt: '#fff9f0', outfit: '#5a87bc', outfitDk: '#3d6391', trim: '#f2c85b', boot: '#8f5634', style: 'mae_ploy', acc: '#efc778', acc2: '#f292aa' },
      p_m:      { hair: '#683c24', hairHi: '#9b603d', hairDk: '#3c1f10', skin: '#f9d4b4', skinSh: '#e5a97e', eye: '#4f2b19', shirt: '#f9f1de', outfit: '#619957', outfitDk: '#43733b', trim: '#ef8633', boot: '#844e2e', style: 'hero_m',   acc: '#ef8633', acc2: '#c95c16' },
      p_pha:    { hair: '#cbc6d4', hairHi: '#f0edf7', hairDk: '#8c8499', skin: '#fbd9c2', skinSh: '#e6b294', eye: '#4b3744', shirt: '#cfa4e3', outfit: '#8e6bb8', outfitDk: '#684890', trim: '#b487cf', boot: '#87573a', style: 'pha',      acc: '#e3def0', acc2: '#a676c4' },
      p_vet:    { hair: '#f09492', hairHi: '#ffc4c2', hairDk: '#c46063', skin: '#ffe2cc', skinSh: '#f0bca0', eye: '#5e3533', shirt: '#82cca9', outfit: '#ffffff', outfitDk: '#dce4ea', trim: '#82cca9', boot: '#8c5a3d', style: 'vet',      acc: '#8ae3bc', acc2: '#6b7b8f' },
      p_fisher: { hair: '#3b3238', hairHi: '#645760', hairDk: '#211b20', skin: '#eeb282', skinSh: '#cf8957', eye: '#2e221e', shirt: '#f8fbff', outfit: '#4d77b3', outfitDk: '#345587', trim: '#5f8ed1', boot: '#7d4c2f', style: 'fisher',   acc: '#47598f', acc2: '#f7f4ec' },
      p_smith:  { hair: '#5c3424', hairHi: '#8a523c', hairDk: '#341b11', skin: '#f3c5a2', skinSh: '#d89b72', eye: '#45281c', shirt: '#b59f96', outfit: '#7d5238', outfitDk: '#593722', trim: '#cf4840', boot: '#633c24', style: 'smith',    acc: '#cf4840', acc2: '#992b24' },
      p_cook:   { hair: '#e8803c', hairHi: '#ffba75', hairDk: '#b34f18', skin: '#ffe0c8', skinSh: '#eeb693', eye: '#5e331e', shirt: '#fff8ee', outfit: '#d18e66', outfitDk: '#a66844', trim: '#ffffff', boot: '#8b5435', style: 'cook',     acc: '#ffffff', acc2: '#e8803c' },
      p_teller: { hair: '#7c4a94', hairHi: '#b47ed0', hairDk: '#4a255e', skin: '#ffe0d0', skinSh: '#e9b7a2', eye: '#6e3799', shirt: '#996ac9', outfit: '#6f46a3', outfitDk: '#4d2b7a', trim: '#f8d46c', boot: '#664085', style: 'teller',   acc: '#c084e0', acc2: '#f8d46c' },
      p_phosop: { hair: '#5f3a25', hairHi: '#8f5d3e', hairDk: '#381e11', skin: '#f5c79e', skinSh: '#d99e70', eye: '#4a2b18', shirt: '#f2c752', outfit: '#6cb378', outfitDk: '#478753', trim: '#f5cb56', boot: '#9e6a3a', style: 'phosop',   acc: '#f5cb56', acc2: '#fff4b0' },
    };

    // Pure hand-crafted 4x HD Chibi Renderer (72x96): true anatomically consistent Front / Back / Side-Profile + 4 Walk Frames!
    function makeCharFrame(_img, _w, _h, key, dir, frame) {
      const m = CHAR_META[key] || CHAR_META.p_f;
      const w = 72, h = 96;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';

      const LINE = '#4a2c22';
      const step = frame === 1 ? -1 : frame === 3 ? 1 : 0; // -1=left step, 0=idle/pass, +1=right step
      const isPass = frame === 2;
      const bobY = step !== 0 ? -2.2 : isPass ? 0.9 : 0;
      const headBobY = step !== 0 ? -3.0 : isPass ? 1.2 : 0;
      const cx = 36;

      // Helper: draw rounded capsule limb
      function capsule(x, y, rw, rh, fill, stroke, rot, px, py) {
        g.save();
        g.translate(x, y);
        if (rot) g.rotate(rot);
        g.fillStyle = fill;
        g.strokeStyle = stroke || LINE;
        g.lineWidth = 2.0;
        g.beginPath();
        g.roundRect((px != null ? px : -rw * 0.5), (py != null ? py : 0), rw, rh, Math.min(rw, rh) * 0.48);
        g.fill();
        g.stroke();
        g.restore();
      }

      // Helper: draw chibi boot
      function drawBoot(bx, by, side, dark) {
        g.save();
        g.translate(bx, by);
        g.fillStyle = dark ? '#5c351e' : m.boot;
        g.strokeStyle = LINE;
        g.lineWidth = 2.0;
        g.beginPath();
        if (side) {
          // Side profile cute boot with rounded toe pointing RIGHT
          g.moveTo(-5, -2);
          g.lineTo(4, -2);
          g.lineTo(5, 4);
          g.quadraticCurveTo(9.5, 5, 9, 9.5);
          g.quadraticCurveTo(8, 12, 2, 12);
          g.lineTo(-4.5, 12);
          g.quadraticCurveTo(-6.5, 11.5, -6, 7);
          g.closePath();
        } else {
          g.roundRect(-5.2, -1, 10.4, 12.2, [3, 3, 5, 5]);
        }
        g.fill();
        g.stroke();
        // Cute boot cuff + tiny highlight
        g.fillStyle = '#f5e4cd';
        g.fillRect(side ? -4.5 : -4.2, -0.5, side ? 8.2 : 8.4, 2.6);
        g.fillStyle = 'rgba(255,255,255,0.28)';
        g.beginPath();
        g.ellipse(side ? 2.5 : -1.5, 6.2, 2.0, 1.2, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }

      // Back radiant halo for Mae Phosop (behind everything)
      if (m.style === 'phosop') {
        g.save();
        const hg = g.createRadialGradient(cx, 30 + headBobY, 6, cx, 30 + headBobY, 26);
        hg.addColorStop(0, 'rgba(255, 246, 170, 0.92)');
        hg.addColorStop(0.68, 'rgba(255, 224, 112, 0.55)');
        hg.addColorStop(1, 'rgba(255, 224, 112, 0)');
        g.fillStyle = hg;
        g.beginPath(); g.arc(cx, 30 + headBobY, 26, 0, Math.PI * 2); g.fill();
        g.restore();
      }

      // ==================== 1) LEGS & BOOTS ====================
      if (dir === 2) {
        // Side profile facing RIGHT: smooth pivoting legs from hip center (zero hip gap!)
        const hipY = 72 + bobY * 0.5;
        const backAng = step === -1 ? 0.34 : step === 1 ? -0.28 : 0.06;
        const frontAng = step === -1 ? -0.32 : step === 1 ? 0.30 : -0.05;
        // Back leg (slightly shaded)
        g.save();
        g.translate(cx - 1, hipY);
        g.rotate(backAng);
        capsule(0, 0, 8.2, 11, m.skinSh, LINE, 0);
        drawBoot(0, 8.5, true, true);
        g.restore();
        // Front leg
        g.save();
        g.translate(cx + 1, hipY);
        g.rotate(frontAng);
        capsule(0, 0, 8.6, 11, m.skin, LINE, 0);
        drawBoot(0, 8.5, true, false);
        g.restore();
      } else {
        // Front (0) & Back (1): alternating stepping legs
        const lLift = step === -1 ? -4.8 : step === 1 ? 0.8 : isPass ? 0.5 : 0;
        const rLift = step === 1 ? -4.8 : step === -1 ? 0.8 : isPass ? 0.5 : 0;
        // Left leg
        capsule(cx - 6.6, 71 + lLift, 8.4, 11, m.skin, LINE, 0);
        drawBoot(cx - 6.6, 80 + lLift, false, false);
        // Right leg
        capsule(cx + 6.6, 71 + rLift, 8.4, 11, m.skin, LINE, 0);
        drawBoot(cx + 6.6, 80 + rLift, false, false);
      }

      // ==================== 2) BACK ARM (Side view) & ARMS (Front/Back) ====================
      const torsoY = 51 + bobY;
      if (dir === 2) {
        // Back arm swinging behind torso
        const bArmAng = step === -1 ? -0.40 : step === 1 ? 0.38 : -0.08;
        g.save();
        g.translate(cx + 2, torsoY + 4);
        g.rotate(bArmAng);
        capsule(0, 0, 7.2, 14, m.skinSh, LINE, 0);
        g.restore();
      } else {
        // Front & Back symmetric arms swinging gently opposite the legs!
        const lAng = 0.24 + step * 0.28;
        const rAng = -0.24 + step * 0.28;
        // Left arm
        g.save();
        g.translate(cx - 12.5, torsoY + 3.5);
        g.rotate(lAng);
        capsule(0, 0, 7.6, 15, m.skin, LINE, 0);
        // Sleeve puff
        g.fillStyle = m.shirt; g.strokeStyle = LINE; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(0, 2.5, 4.6, 4.2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.restore();
        // Right arm
        g.save();
        g.translate(cx + 12.5, torsoY + 3.5);
        g.rotate(rAng);
        capsule(0, 0, 7.6, 15, m.skin, LINE, 0);
        g.fillStyle = m.shirt; g.strokeStyle = LINE; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(0, 2.5, 4.6, 4.2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.restore();
      }

      // ==================== 3) TORSO & OUTFIT ====================
      g.save();
      g.translate(cx, torsoY);
      const tw = dir === 2 ? 19 : 25;
      const th = 24;
      // Shirt base
      const sGrd = g.createLinearGradient(0, 0, 0, th);
      sGrd.addColorStop(0, m.shirt);
      sGrd.addColorStop(1, m.outfit);
      g.fillStyle = sGrd;
      g.strokeStyle = LINE;
      g.lineWidth = 2.1;
      g.beginPath();
      g.moveTo(-tw * 0.44, 1);
      g.lineTo(tw * 0.44, 1);
      g.quadraticCurveTo(tw * 0.56, th * 0.55, tw * 0.52, th);
      g.lineTo(-tw * 0.52, th);
      g.quadraticCurveTo(-tw * 0.56, th * 0.55, -tw * 0.44, 1);
      g.closePath();
      g.fill();
      g.stroke();

      // Lower outfit (overalls / skirt / shorts)
      const oGrd = g.createLinearGradient(0, 9, 0, th);
      oGrd.addColorStop(0, m.outfit);
      oGrd.addColorStop(1, m.outfitDk);
      g.fillStyle = oGrd;
      g.beginPath();
      g.roundRect(-tw * 0.50, 10, tw, th - 9.5, [2, 2, 5, 5]);
      g.fill();
      g.stroke();

      // Outfit details by direction!
      if (m.style === 'mae_ploy' || m.style === 'hero_m' || m.style === 'smith' || m.style === 'cook') {
        if (dir === 0) {
          // Front overall bib + straps + cute brass buttons
          g.fillStyle = m.outfit; g.strokeStyle = LINE; g.lineWidth = 1.6;
          g.beginPath(); g.roundRect(-tw * 0.30, 5, tw * 0.60, 11, 2); g.fill(); g.stroke();
          g.fillStyle = m.outfit;
          g.fillRect(-tw * 0.34, 1, 3.8, 7); g.strokeRect(-tw * 0.34, 1, 3.8, 7);
          g.fillRect(tw * 0.34 - 3.8, 1, 3.8, 7); g.strokeRect(tw * 0.34 - 3.8, 1, 3.8, 7);
          g.fillStyle = m.trim;
          g.beginPath(); g.arc(-tw * 0.24, 7.5, 1.7, 0, Math.PI * 2); g.arc(tw * 0.24, 7.5, 1.7, 0, Math.PI * 2); g.fill();
        } else if (dir === 1) {
          // Back crossed X-straps!
          g.strokeStyle = m.outfitDk; g.lineWidth = 3.8; g.lineCap = 'round';
          g.beginPath();
          g.moveTo(-tw * 0.32, 2); g.lineTo(tw * 0.26, 13);
          g.moveTo(tw * 0.32, 2); g.lineTo(-tw * 0.26, 13);
          g.stroke();
        } else {
          // Side overall strap
          g.fillStyle = m.outfit; g.strokeStyle = LINE; g.lineWidth = 1.4;
          g.fillRect(-2, 1, 4.5, 11); g.strokeRect(-2, 1, 4.5, 11);
        }
        if (m.style === 'hero_m') {
          // Orange neck bandana!
          g.fillStyle = m.acc; g.strokeStyle = LINE; g.lineWidth = 1.6;
          if (dir === 0) {
            g.beginPath(); g.moveTo(-9, 1); g.lineTo(9, 1); g.lineTo(0, 9.5); g.closePath(); g.fill(); g.stroke();
          } else if (dir === 1) {
            g.beginPath(); g.moveTo(0, 2); g.lineTo(-6, 10); g.lineTo(-1, 9); g.closePath(); g.fill(); g.stroke();
            g.beginPath(); g.moveTo(0, 2); g.lineTo(6, 10); g.lineTo(1, 9); g.closePath(); g.fill(); g.stroke();
            g.beginPath(); g.arc(0, 3, 2.8, 0, Math.PI * 2); g.fill(); g.stroke();
          } else {
            g.beginPath(); g.moveTo(-5, 1); g.lineTo(7, 2); g.lineTo(4, 8); g.lineTo(-7, 6); g.closePath(); g.fill(); g.stroke();
          }
        }
      } else if (m.style === 'vet') {
        // Crisp white lab coat + mint inner shirt + stethoscope
        g.fillStyle = '#ffffff'; g.strokeStyle = LINE; g.lineWidth = 1.8;
        g.beginPath(); g.roundRect(-tw * 0.50, 1, tw, th - 1, [3, 3, 4, 4]); g.fill(); g.stroke();
        if (dir === 0) {
          g.fillStyle = m.shirt;
          g.beginPath(); g.moveTo(-4, 1); g.lineTo(4, 1); g.lineTo(0, 13); g.closePath(); g.fill();
          // Stethoscope curve
          g.strokeStyle = m.acc2; g.lineWidth = 1.9;
          g.beginPath(); g.arc(0, 4, 5.5, 0.2, Math.PI - 0.2); g.stroke();
        } else if (dir === 1) {
          // Back coat belt tab
          g.fillStyle = '#e5edf2'; g.strokeStyle = LINE; g.lineWidth = 1.4;
          g.beginPath(); g.roundRect(-6, 13, 12, 3.2, 1.5); g.fill(); g.stroke();
        }
      } else if (m.style === 'fisher') {
        // Blue-white sailor stripes + white towel draped over shoulders!
        g.fillStyle = '#5386c7';
        g.fillRect(-tw * 0.46, 4, tw * 0.92, 2.6);
        g.fillRect(-tw * 0.48, 8.5, tw * 0.96, 2.6);
        g.fillStyle = m.acc2; g.strokeStyle = LINE; g.lineWidth = 1.5;
        if (dir === 1) {
          g.beginPath(); g.roundRect(-tw * 0.44, 0, tw * 0.88, 9, 3); g.fill(); g.stroke();
        } else {
          g.beginPath(); g.roundRect(-tw * 0.44, 0, 5.5, 11, 2); g.fill(); g.stroke();
          if (dir === 0) { g.beginPath(); g.roundRect(tw * 0.44 - 5.5, 0, 5.5, 11, 2); g.fill(); g.stroke(); }
        }
      } else if (m.style === 'pha') {
        // Lavender Thai blouse + purple plaid sash
        g.fillStyle = m.acc2; g.strokeStyle = LINE; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(-tw * 0.36, 1); g.lineTo(-tw * 0.08, 1); g.lineTo(tw * 0.36, 13); g.lineTo(tw * 0.08, 13); g.closePath(); g.fill(); g.stroke();
      } else if (m.style === 'teller') {
        // Starry amethyst cloak + gold trim
        g.fillStyle = m.acc; g.strokeStyle = LINE; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(-tw * 0.46, 1); g.lineTo(tw * 0.46, 1); g.lineTo(tw * 0.56, 16); g.lineTo(-tw * 0.56, 16); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = m.trim;
        g.beginPath(); g.arc(0, 7, 2.2, 0, Math.PI * 2); g.fill();
      } else if (m.style === 'phosop') {
        // Golden Thai sabai sash across chest/back
        g.fillStyle = m.trim; g.strokeStyle = LINE; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(-tw * 0.42, 1); g.lineTo(-tw * 0.05, 1); g.lineTo(tw * 0.42, 14); g.lineTo(tw * 0.08, 14); g.closePath(); g.fill(); g.stroke();
      }
      g.restore();

      // Front arm in Side Profile (drawn OVER torso so it swings cleanly in front!)
      if (dir === 2) {
        const fArmAng = step === -1 ? 0.42 : step === 1 ? -0.40 : 0.08;
        g.save();
        g.translate(cx - 1, torsoY + 4);
        g.rotate(fArmAng);
        capsule(0, 0, 7.6, 15, m.skin, LINE, 0);
        g.fillStyle = m.shirt; g.strokeStyle = LINE; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(0, 2.5, 4.6, 4.2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.restore();
      }

      // ==================== 4) HEAD, FACE, HAIR & ICONIC HEADGEAR ====================
      const hy = 33 + headBobY;
      const hx = dir === 2 ? cx + 1 : cx;

      // Back hair behind cheeks/shoulders for long-haired characters (fluffy sides, clean chin!)
      if (dir !== 1 && (m.style === 'mae_ploy' || m.style === 'vet' || m.style === 'teller' || m.style === 'phosop' || m.style === 'cook')) {
        g.fillStyle = m.hair; g.strokeStyle = LINE; g.lineWidth = 2.0;
        if (dir === 0) {
          g.beginPath();
          g.moveTo(hx - 19.5, hy - 2);
          g.quadraticCurveTo(hx - 22.5, hy + 11, hx - 16.5, hy + 16.5);
          g.quadraticCurveTo(hx - 11, hy + 15.5, hx - 10, hy + 10);
          g.lineTo(hx + 10, hy + 10);
          g.quadraticCurveTo(hx + 11, hy + 15.5, hx + 16.5, hy + 16.5);
          g.quadraticCurveTo(hx + 22.5, hy + 11, hx + 19.5, hy - 2);
          g.closePath();
          g.fill(); g.stroke();
        } else {
          g.beginPath();
          g.ellipse(hx - 8, hy + 3, 13.5, 14.5, 0, 0, Math.PI * 2);
          g.fill(); g.stroke();
        }
      }

      // Ears (Front & Back)
      if (dir !== 2) {
        g.fillStyle = m.skin; g.strokeStyle = LINE; g.lineWidth = 1.8;
        g.beginPath(); g.arc(hx - 17.5, hy + 3, 3.8, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.arc(hx + 17.5, hy + 3, 3.8, 0, Math.PI * 2); g.fill(); g.stroke();
      }

      // Head sphere (warm soft skin gradient)
      const headGrd = g.createRadialGradient(hx - 3, hy - 5, 3, hx, hy, 20);
      headGrd.addColorStop(0, '#fff2e4');
      headGrd.addColorStop(0.45, m.skin);
      headGrd.addColorStop(1, m.skinSh);
      g.fillStyle = headGrd;
      g.strokeStyle = LINE;
      g.lineWidth = 2.1;
      g.beginPath();
      if (dir === 2) {
        // True anime/chibi side profile head with tiny cute nose bump on right edge!
        g.moveTo(hx - 15.5, hy - 2);
        g.quadraticCurveTo(hx - 16, hy - 17, hx + 1, hy - 16.5);
        g.quadraticCurveTo(hx + 16, hy - 16, hx + 16.5, hy + 1);
        // Cute tiny nose bump
        g.quadraticCurveTo(hx + 19.2, hy + 4.2, hx + 16.2, hy + 6.5);
        g.quadraticCurveTo(hx + 15.5, hy + 15.5, hx + 1, hy + 16.2);
        g.quadraticCurveTo(hx - 15.5, hy + 15.5, hx - 15.5, hy - 2);
        g.closePath();
      } else {
        g.ellipse(hx, hy, 17.8, 16.2, 0, 0, Math.PI * 2);
      }
      g.fill();
      g.stroke();

      // ---- FACE EXPRESSION (Front d=0 & Side d=2 ONLY; Back d=1 has ZERO face!) ----
      function drawSparkleEye(ex, ey, rx, ry) {
        g.fillStyle = m.eye;
        g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2); g.fill();
        // Warm lower iris crescent
        g.fillStyle = 'rgba(255, 195, 130, 0.36)';
        g.beginPath(); g.ellipse(ex, ey + ry * 0.35, rx * 0.62, ry * 0.40, 0, 0, Math.PI * 2); g.fill();
        // Crisp white catchlights
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(ex - rx * 0.32, ey - ry * 0.34, rx * 0.42, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(ex + rx * 0.30, ey + ry * 0.28, rx * 0.22, 0, Math.PI * 2); g.fill();
      }

      if (dir === 0) {
        // Front rosy cheeks
        g.fillStyle = 'rgba(255, 128, 148, 0.40)';
        g.beginPath(); g.ellipse(hx - 10.5, hy + 7.2, 3.6, 2.1, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(hx + 10.5, hy + 7.2, 3.6, 2.1, 0, 0, Math.PI * 2); g.fill();
        if (m.style === 'pha') {
          // Warm smiling grandma eyes + round glasses!
          g.strokeStyle = LINE; g.lineWidth = 2.0; g.lineCap = 'round';
          g.beginPath(); g.arc(hx - 6.8, hy + 2.5, 3.4, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
          g.beginPath(); g.arc(hx + 6.8, hy + 2.5, 3.4, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
          g.strokeStyle = '#9c7b5c'; g.lineWidth = 1.4;
          g.beginPath(); g.arc(hx - 6.8, hy + 3.0, 5.2, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.arc(hx + 6.8, hy + 3.0, 5.2, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.moveTo(hx - 1.6, hy + 3.0); g.lineTo(hx + 1.6, hy + 3.0); g.stroke();
        } else {
          drawSparkleEye(hx - 7.0, hy + 2.5, 3.0, 3.7);
          drawSparkleEye(hx + 7.0, hy + 2.5, 3.0, 3.7);
        }
        // Cute smile
        g.strokeStyle = '#9e4d42'; g.lineWidth = 1.8; g.lineCap = 'round';
        g.beginPath(); g.arc(hx, hy + 8.0, 3.2, 0.2, Math.PI - 0.2); g.stroke();
      } else if (dir === 2) {
        // Side profile: ONE sparkling right-facing eye + rosy cheek + tiny smile!
        g.fillStyle = 'rgba(255, 128, 148, 0.42)';
        g.beginPath(); g.ellipse(hx + 7.5, hy + 7.5, 3.4, 2.0, 0, 0, Math.PI * 2); g.fill();
        if (m.style === 'pha') {
          g.strokeStyle = LINE; g.lineWidth = 2.0; g.lineCap = 'round';
          g.beginPath(); g.arc(hx + 9.2, hy + 2.5, 3.2, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
          g.strokeStyle = '#9c7b5c'; g.lineWidth = 1.4;
          g.beginPath(); g.arc(hx + 9.5, hy + 3.0, 4.8, 0, Math.PI * 2); g.stroke();
        } else {
          drawSparkleEye(hx + 9.2, hy + 2.5, 2.7, 3.6);
        }
        g.strokeStyle = '#9e4d42'; g.lineWidth = 1.7; g.lineCap = 'round';
        g.beginPath(); g.arc(hx + 11.5, hy + 9.2, 2.6, 0.25, Math.PI * 0.85); g.stroke();
      }

      // ==================== 5) LAYERED FLUFFY HAIR (Front / Back / Side) ====================
      const hairGrd = g.createLinearGradient(hx, hy - 18, hx, hy + 18);
      hairGrd.addColorStop(0, m.hairHi);
      hairGrd.addColorStop(0.45, m.hair);
      hairGrd.addColorStop(1, m.hairDk);
      g.fillStyle = hairGrd;
      g.strokeStyle = LINE;
      g.lineWidth = 2.0;

      if (dir === 1) {
        // TRUE BACK VIEW: Full lush back-of-hair dome completely covering head!
        g.beginPath();
        g.ellipse(hx, hy, 19.2, 17.8, 0, 0, Math.PI * 2);
        g.fill(); g.stroke();
        // Cute scalloped back hair-ends
        g.fillStyle = m.hair;
        for (let i = -2; i <= 2; i++) {
          g.beginPath(); g.arc(hx + i * 6.2, hy + 14.5 - Math.abs(i) * 1.4, 4.4, 0, Math.PI); g.fill();
        }
        // Glossy storybook hair halo shine
        g.strokeStyle = m.hairHi; g.lineWidth = 2.6; g.lineCap = 'round'; g.globalAlpha = 0.7;
        g.beginPath(); g.arc(hx, hy + 2, 12.5, Math.PI * 1.18, Math.PI * 1.82); g.stroke();
        g.globalAlpha = 1.0;
        if (m.style === 'phosop') {
          // Long flowing dark hair down Mae Phosop's back
          g.fillStyle = hairGrd; g.strokeStyle = LINE; g.lineWidth = 1.9;
          g.beginPath(); g.roundRect(hx - 13, hy + 8, 26, 20, [4, 4, 10, 10]); g.fill(); g.stroke();
        }
      } else if (dir === 2) {
        // TRUE SIDE PROFILE HAIR: Smooth organic back-of-head hair + curved side-bang framing forehead!
        g.beginPath();
        g.moveTo(hx + 15.5, hy - 5.5);
        g.quadraticCurveTo(hx + 12, hy - 18.5, hx - 2, hy - 17.5);
        g.quadraticCurveTo(hx - 18.5, hy - 16.5, hx - 18.5, hy + 1);
        g.quadraticCurveTo(hx - 18, hy + 15.5, hx - 5, hy + 16.5);
        g.quadraticCurveTo(hx + 2, hy + 15, hx + 2.5, hy + 6);
        g.quadraticCurveTo(hx + 2.5, hy - 3, hx + 8, hy - 4);
        g.quadraticCurveTo(hx + 12.5, hy - 4, hx + 15.5, hy - 5.5);
        g.closePath();
        g.fill(); g.stroke();
        // Cute ear peeking through side hair
        g.fillStyle = m.skin; g.strokeStyle = LINE; g.lineWidth = 1.6;
        g.beginPath(); g.arc(hx - 1.5, hy + 4.5, 3.2, 0, Math.PI * 2); g.fill(); g.stroke();
        // Side hair shine arc
        g.strokeStyle = m.hairHi; g.lineWidth = 2.2; g.lineCap = 'round'; g.globalAlpha = 0.65;
        g.beginPath(); g.arc(hx - 4, hy - 1, 10, Math.PI * 1.12, Math.PI * 1.58); g.stroke();
        g.globalAlpha = 1.0;
      } else {
        // FRONT VIEW BANGS + SIDE LOCKS
        g.beginPath();
        g.moveTo(hx - 18.5, hy + 2);
        g.quadraticCurveTo(hx - 19, hy - 18, hx, hy - 17.5);
        g.quadraticCurveTo(hx + 19, hy - 18, hx + 18.5, hy + 2);
        g.quadraticCurveTo(hx + 14.5, hy - 1, hx + 12.5, hy - 6);
        g.quadraticCurveTo(hx + 8, hy - 1, hx + 4.5, hy - 5.5);
        g.quadraticCurveTo(hx, hy - 0.5, hx - 4.5, hy - 5.5);
        g.quadraticCurveTo(hx - 8, hy - 1, hx - 12.5, hy - 6);
        g.quadraticCurveTo(hx - 14.5, hy - 1, hx - 18.5, hy + 2);
        g.closePath();
        g.fill(); g.stroke();
        // Glossy top hair shine
        g.strokeStyle = m.hairHi; g.lineWidth = 2.2; g.lineCap = 'round'; g.globalAlpha = 0.65;
        g.beginPath(); g.arc(hx, hy - 2, 11.5, Math.PI * 1.22, Math.PI * 1.78); g.stroke();
        g.globalAlpha = 1.0;
      }

      // ==================== 6) ICONIC CHARACTER HEADGEAR & ACCESSORIES ====================
      if (m.style === 'mae_ploy') {
        // Iconic Straw Hat + Pink Ribbon Bow (shifts naturally for Front / Back / Side!)
        const hGrd = g.createLinearGradient(hx, hy - 25, hx, hy - 6);
        hGrd.addColorStop(0, '#fae0a0'); hGrd.addColorStop(1, '#d4a353');
        g.fillStyle = hGrd; g.strokeStyle = LINE; g.lineWidth = 2.0;
        // Hat brim
        g.beginPath(); g.ellipse(dir === 2 ? hx + 1 : hx, hy - 11.5, dir === 2 ? 23 : 25.5, 7.5, dir === 2 ? 0.08 : 0, 0, Math.PI * 2); g.fill(); g.stroke();
        // Hat crown
        g.beginPath(); g.arc(hx, hy - 13, 14.5, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
        // Pink ribbon band
        g.fillStyle = m.acc2; g.strokeStyle = LINE; g.lineWidth = 1.6;
        g.beginPath(); g.roundRect(hx - 14.2, hy - 16.5, 28.4, 4.8, 2.2); g.fill(); g.stroke();
        // Cute pink bow: front-right on Front, centered on Back, back-left on Side!
        const bx = dir === 0 ? hx + 10 : dir === 1 ? hx : hx - 11;
        const by = hy - 14;
        g.beginPath(); g.ellipse(bx - 4.2, by, 4.4, 3.0, -0.25, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(bx + 4.2, by, 4.4, 3.0, 0.25, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.arc(bx, by, 2.4, 0, Math.PI * 2); g.fill(); g.stroke();
      } else if (m.style === 'pha') {
        // Cozy silver grandma bun! (Top-right on Front, centered on Back, back-left on Side!)
        const bx = dir === 0 ? hx + 11 : dir === 1 ? hx : hx - 14;
        const by = dir === 2 ? hy - 12 : hy - 15;
        g.fillStyle = m.acc; g.strokeStyle = LINE; g.lineWidth = 1.9;
        g.beginPath(); g.arc(bx, by, 8.2, 0, Math.PI * 2); g.fill(); g.stroke();
        g.strokeStyle = m.hairHi; g.lineWidth = 1.6;
        g.beginPath(); g.arc(bx, by, 4.4, 0.4, 3.8); g.stroke();
      } else if (m.style === 'vet') {
        // Cute pastel mint hairclip
        if (dir !== 1) {
          g.fillStyle = m.acc; g.strokeStyle = LINE; g.lineWidth = 1.4;
          const cxp = dir === 0 ? hx + 11 : hx + 3;
          g.beginPath(); g.roundRect(cxp, hy - 8, 6.5, 3.2, 1.5); g.fill(); g.stroke();
        }
      } else if (m.style === 'fisher') {
        // Blue Baseball Cap! (Visor forward-right on Side, cutout strap on Back!)
        const cGrd = g.createLinearGradient(hx, hy - 22, hx, hy - 6);
        cGrd.addColorStop(0, '#6a7db5'); cGrd.addColorStop(1, '#394878');
        g.fillStyle = cGrd; g.strokeStyle = LINE; g.lineWidth = 2.0;
        g.beginPath(); g.arc(hx, hy - 6, 17.5, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
        if (dir === 2) {
          // Visor pointing clearly RIGHT!
          g.fillStyle = '#394878';
          g.beginPath(); g.ellipse(hx + 15, hy - 6.5, 9.5, 3.6, 0.14, 0, Math.PI * 2); g.fill(); g.stroke();
        } else if (dir === 0) {
          g.fillStyle = '#394878';
          g.beginPath(); g.ellipse(hx, hy - 6.2, 18.5, 4.2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        } else {
          // Back cap strap cutout
          g.fillStyle = m.hair;
          g.beginPath(); g.arc(hx, hy - 6, 5.2, Math.PI, 0); g.fill();
          g.fillStyle = '#263052';
          g.fillRect(hx - 5.2, hy - 8.2, 10.4, 2.8);
        }
      } else if (m.style === 'smith') {
        // Bold Red Headband + fluttering knot tails on Back & back-left on Side!
        g.fillStyle = m.acc; g.strokeStyle = LINE; g.lineWidth = 1.7;
        g.beginPath(); g.roundRect(hx - 17.5, hy - 11.5, 35, 5.2, 2.4); g.fill(); g.stroke();
        if (dir === 1 || dir === 2) {
          const kx = dir === 1 ? hx : hx - 16;
          const ky = hy - 9;
          g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx - 7, ky + 10); g.lineTo(kx - 2, ky + 9); g.closePath(); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx + (dir === 1 ? 7 : -11), ky + 11); g.lineTo(kx + (dir === 1 ? 2 : -6), ky + 10); g.closePath(); g.fill(); g.stroke();
          g.beginPath(); g.arc(kx, ky, 3.0, 0, Math.PI * 2); g.fill(); g.stroke();
        }
      } else if (m.style === 'cook') {
        // Fluffy White Chef Toque + Twin Ginger Buns!
        g.fillStyle = m.hair; g.strokeStyle = LINE; g.lineWidth = 1.9;
        if (dir !== 2) {
          g.beginPath(); g.arc(hx - 18.5, hy - 3, 7.2, 0, Math.PI * 2); g.fill(); g.stroke();
          g.beginPath(); g.arc(hx + 18.5, hy - 3, 7.2, 0, Math.PI * 2); g.fill(); g.stroke();
        } else {
          g.beginPath(); g.arc(hx - 15.5, hy - 3, 7.2, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        g.fillStyle = '#ffffff'; g.strokeStyle = LINE; g.lineWidth = 1.9;
        g.beginPath(); g.arc(hx - 6, hy - 18.5, 6.2, 0, Math.PI * 2); g.arc(hx + 6, hy - 18.5, 6.2, 0, Math.PI * 2); g.arc(hx, hy - 20.5, 7.5, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.roundRect(hx - 11, hy - 16.5, 22, 6, 2); g.fill(); g.stroke();
      } else if (m.style === 'teller') {
        // Starry Lilac Fortune-Teller Veil draping gracefully!
        const vGrd = g.createLinearGradient(hx, hy - 20, hx, hy + 18);
        vGrd.addColorStop(0, '#dcaaf5'); vGrd.addColorStop(1, '#9358b8');
        g.fillStyle = vGrd; g.strokeStyle = LINE; g.lineWidth = 1.9;
        if (dir === 1) {
          g.beginPath();
          g.moveTo(hx - 20, hy + 17); g.quadraticCurveTo(hx - 21, hy - 20, hx, hy - 20);
          g.quadraticCurveTo(hx + 21, hy - 20, hx + 20, hy + 17); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = m.acc2;
          for (const [sx, sy, sr] of [[hx, hy - 5, 2.6], [hx - 8, hy + 4, 1.8], [hx + 9, hy + 3, 2.0], [hx, hy + 10, 1.8]]) {
            g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
          }
        } else if (dir === 2) {
          g.beginPath();
          g.moveTo(hx - 19, hy + 16); g.quadraticCurveTo(hx - 21, hy - 19, hx + 2, hy - 19);
          g.quadraticCurveTo(hx + 12, hy - 18, hx + 14, hy - 11);
          g.quadraticCurveTo(hx - 4, hy - 12, hx - 8, hy + 16); g.closePath(); g.fill(); g.stroke();
        } else {
          g.beginPath();
          g.moveTo(hx - 21, hy + 12); g.quadraticCurveTo(hx - 21, hy - 20, hx, hy - 20);
          g.quadraticCurveTo(hx + 21, hy - 20, hx + 21, hy + 12);
          g.lineTo(hx + 16, hy + 8); g.quadraticCurveTo(hx + 15, hy - 14, hx, hy - 14);
          g.quadraticCurveTo(hx - 15, hy - 14, hx - 16, hy + 8); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = m.acc2; g.beginPath(); g.arc(hx, hy - 16.5, 2.2, 0, Math.PI * 2); g.fill();
        }
      } else if (m.style === 'phosop') {
        // Ornate Golden Thai Chada Crown!
        const gGrd = g.createLinearGradient(hx, hy - 30, hx, hy - 10);
        gGrd.addColorStop(0, '#fff29c'); gGrd.addColorStop(1, '#d99e26');
        g.fillStyle = gGrd; g.strokeStyle = LINE; g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(hx, hy - 30);
        g.lineTo(hx + 5.5, hy - 18);
        g.lineTo(hx + 13, hy - 12);
        g.lineTo(hx - 13, hy - 12);
        g.lineTo(hx - 5.5, hy - 18);
        g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = '#fff9cc'; g.beginPath(); g.arc(hx, hy - 16, 2.0, 0, Math.PI * 2); g.fill();
      }

      return c;
    }

    const BREED_TINTS = {
      native: null,
      leghorn: 'rgba(255, 255, 255, 0.42)',
      rir: 'rgba(186, 62, 34, 0.28)',
      silkie: 'rgba(242, 232, 255, 0.42)',
      golden: 'rgba(255, 212, 48, 0.36)',
    };

    const entries = Object.entries(pack);
    return Promise.all(entries.map(([key, item]) => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const w = item.w, h = item.h;
        if (key.startsWith('hen_')) {
          put(key + '_0', makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.20, shadowRx: 0.32, shadowRy: 0.08 }));
          put(key + '_1', makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.16, shadowRx: 0.28, shadowRy: 0.07, sx: 1.04, sy: 0.95, dy: -2.2 }));
        } else if (key === 'roo_native') {
          for (const [b, tint] of Object.entries(BREED_TINTS)) {
            const sp = b === 'golden' ? 'rgba(255, 246, 150, 0.95)' : null;
            put(`roo_${b}_0`, makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.20, shadowRx: 0.34, shadowRy: 0.08, tint, sparkle: sp }));
            put(`roo_${b}_1`, makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.16, shadowRx: 0.30, shadowRy: 0.07, sx: 1.04, sy: 0.95, dy: -2.5, tint, sparkle: sp }));
          }
        } else if (key === 'chick_native') {
          for (const [b, tint] of Object.entries(BREED_TINTS)) {
            const sp = b === 'golden' ? 'rgba(255, 246, 150, 0.95)' : null;
            put(`chick_${b}_0`, makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.18, shadowRx: 0.32, shadowRy: 0.09, tint, sparkle: sp }));
            put(`chick_${b}_1`, makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.14, shadowRx: 0.28, shadowRy: 0.08, sx: 1.05, sy: 0.93, dy: -2.5, tint, sparkle: sp }));
          }
        } else if (key === 'sp_hom' || key === 'sp_niao' || key === 'sp_berry') {
          const scales = [0.88, 0.95, 1.02];
          for (let st = 0; st < 3; st++) {
            const sc = scales[st];
            const sp = st === 2 ? 'rgba(255, 232, 92, 0.95)' : st === 1 ? 'rgba(155, 240, 145, 0.85)' : null;
            put(`${key}_${st}_0`, makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.20, shadowRx: 0.30, shadowRy: 0.07, sx: sc, sy: sc, sparkle: sp }));
            put(`${key}_${st}_1`, makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.15, shadowRx: 0.25, shadowRy: 0.06, sx: sc * 1.05, sy: sc * 0.94, dy: -3.0, sparkle: sp }));
          }
        } else if (/^p_(f|m|pha|vet|fisher|smith|cook|teller|phosop)$/.test(key)) {
          // True 4-directional (Front / Back / Side-Profile) + 4-frame articulated walk poses!
          for (const d of [0, 1, 2]) {
            for (const f of [0, 1, 2, 3]) {
              put(`${key}_${d}_${f}`, makeCharFrame(img, w, h, key, d, f));
            }
          }
        } else if (key === 'bed') {
          put('bed', makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.16, shadowRx: 0.42, shadowRy: 0.05 }));
          put('bed2', makeFrame(img, w, h, { shadow: true, shadowAlpha: 0.16, shadowRx: 0.42, shadowRy: 0.05, tint: 'rgba(120, 190, 255, 0.26)' }));
        } else {
          put(key, makeFrame(img, w, h, { shadow: SHADOW_KEYS.has(key) }));
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = item.src;
    })));
  }

  // Crisp smooth icons for the DOM UI
  function iconDataURL(canvas, scale) {
    if (!canvas) return '';
    const target = Math.min(96, Math.max(44, Math.round(Math.max(canvas.width, canvas.height) * (canvas.width <= 24 ? (scale || 3) : 0.75))));
    const r = Math.min(target / canvas.width, target / canvas.height, 1.5);
    const w = Math.max(16, Math.round(canvas.width * r)), h = Math.max(16, Math.round(canvas.height * r));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, w, h);
    return c.toDataURL();
  }


  // AAA Hand-Crafted 64x64 Tool Graphics (used in hotbar AND animated in-hand during Actions!)
  // Phase 2.9 Rich 128x128 Painterly Storybook Tool Art (warm lighting, wood grain, metallic bevels, glossy highlights)
  function makeTools() {
    const out = {};
    const LINE = '#47281e';
    function mk(fn) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.lineJoin = 'round'; g.lineCap = 'round';
      // Soft storybook warm ambient shadow glow behind every tool
      const bg = g.createRadialGradient(64, 72, 10, 64, 72, 54);
      bg.addColorStop(0, 'rgba(255, 240, 210, 0.36)');
      bg.addColorStop(0.7, 'rgba(255, 224, 184, 0.12)');
      bg.addColorStop(1, 'rgba(255, 224, 184, 0)');
      g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
      g.save();
      g.shadowColor = 'rgba(71, 40, 30, 0.24)';
      g.shadowBlur = 7;
      g.shadowOffsetY = 4;
      fn(g);
      g.restore();
      return c;
    }
    function sparkle(g, x, y, r, col) {
      g.save(); g.shadowColor = 'transparent'; g.fillStyle = col || '#fff7cf';
      g.beginPath();
      g.moveTo(x, y - r); g.quadraticCurveTo(x + r * 0.2, y - r * 0.2, x + r, y);
      g.quadraticCurveTo(x + r * 0.2, y + r * 0.2, x, y + r);
      g.quadraticCurveTo(x - r * 0.2, y + r * 0.2, x - r, y);
      g.quadraticCurveTo(x - r * 0.2, y - r * 0.2, x, y - r);
      g.fill(); g.restore();
    }

    // 1. Hand (cozy rosy-cheeked petting hand with stitched cuff & glowing heart)
    out.hand = mk(g => {
      const gr = g.createRadialGradient(58, 56, 8, 64, 72, 48);
      gr.addColorStop(0, '#fff4ea'); gr.addColorStop(0.55, '#ffd4b8'); gr.addColorStop(1, '#e09d78');
      g.fillStyle = gr; g.strokeStyle = LINE; g.lineWidth = 4.6;
      for (const [x, y, rx, ry, rot] of [[38, 54, 9.5, 20, -0.34], [54, 36, 9.2, 22, -0.11], [72, 34, 9.2, 23, 0.06], [89, 44, 8.8, 20.5, 0.26], [32, 80, 13, 9.5, 0.48]]) {
        g.save(); g.translate(x, y); g.rotate(rot);
        g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.restore();
      }
      g.beginPath(); g.ellipse(64, 78, 30, 26, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Cozy pastel cuff at wrist
      g.fillStyle = '#ff98b6';
      g.beginPath(); g.roundRect(42, 98, 44, 16, 7); g.fill(); g.stroke();
      // Glowing pink heart in palm
      g.save(); g.shadowColor = 'transparent';
      const hg = g.createRadialGradient(60, 72, 2, 64, 78, 16);
      hg.addColorStop(0, '#ffb4cc'); hg.addColorStop(0.6, '#ff6896'); hg.addColorStop(1, '#d63e6c');
      g.fillStyle = hg;
      g.beginPath(); g.arc(58, 74, 7.2, 0, Math.PI * 2); g.arc(70, 74, 7.2, 0, Math.PI * 2);
      g.moveTo(51.4, 76.5); g.lineTo(64, 91); g.lineTo(76.6, 76.5); g.fill();
      g.restore();
      sparkle(g, 98, 24, 9, '#ffe878');
      sparkle(g, 26, 30, 6, '#ffb8d4');
    });

    // 2. Hoe (forged beveled steel head + rich grained oak handle + embossed brass collar)
    out.hoe = mk(g => {
      g.save(); g.translate(64, 64); g.rotate(-0.58);
      const wg = g.createLinearGradient(-8, -42, 10, 48);
      wg.addColorStop(0, '#f2c794'); wg.addColorStop(0.45, '#bf8044'); wg.addColorStop(1, '#7a481e');
      g.fillStyle = wg; g.strokeStyle = LINE; g.lineWidth = 4.6;
      g.beginPath(); g.roundRect(-8.5, -34, 17, 86, 8); g.fill(); g.stroke();
      // Wood grain detail
      g.save(); g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(92,48,18,0.38)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-3, -24); g.quadraticCurveTo(-5, 10, -2, 42); g.moveTo(3, -18); g.quadraticCurveTo(5, 15, 3, 44); g.stroke();
      g.restore();
      // Leather grip wrap at bottom
      g.fillStyle = '#8c4c34'; g.beginPath(); g.roundRect(-9.5, 28, 19, 18, 5); g.fill(); g.stroke();
      // Brass ferrule collar + rivet
      const br = g.createLinearGradient(-12, -38, 12, -26);
      br.addColorStop(0, '#fff2a6'); br.addColorStop(0.5, '#f2be42'); br.addColorStop(1, '#b57b18');
      g.fillStyle = br; g.beginPath(); g.roundRect(-11.5, -38, 23, 13, 4); g.fill(); g.stroke();
      // Forged steel blade with beveled edge
      const mg = g.createLinearGradient(-44, -52, 28, -12);
      mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.32, '#d4e4f7'); mg.addColorStop(0.68, '#8ba2bf'); mg.addColorStop(1, '#586c87');
      g.fillStyle = mg;
      g.beginPath();
      g.moveTo(-40, -45); g.lineTo(28, -45); g.lineTo(28, -26); g.lineTo(-18, -26);
      g.quadraticCurveTo(-30, -12, -41, -3); g.quadraticCurveTo(-48, -24, -40, -45);
      g.closePath(); g.fill(); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(255,255,255,0.88)'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(-34, -39); g.lineTo(22, -39); g.stroke();
      g.fillStyle = '#fff3b8'; g.beginPath(); g.arc(0, -32, 2.5, 0, Math.PI * 2); g.fill();
      g.restore();
      g.restore();
      sparkle(g, 34, 24, 7, '#ffffff');
    });

    // 3. Watering Can (ceramic sky-blue enamel + brass rose head + water droplets)
    out.can = mk(g => {
      // Rear curved handle
      g.strokeStyle = LINE; g.lineWidth = 14;
      g.beginPath(); g.arc(38, 68, 22, Math.PI * 0.55, Math.PI * 1.55); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      g.strokeStyle = '#73bcf7'; g.lineWidth = 6.5;
      g.beginPath(); g.arc(38, 68, 22, Math.PI * 0.55, Math.PI * 1.55); g.stroke();
      g.restore();
      // Spout
      const sp = g.createLinearGradient(74, 54, 108, 38);
      sp.addColorStop(0, '#5ea9ed'); sp.addColorStop(1, '#a9ddff');
      g.fillStyle = sp; g.strokeStyle = LINE; g.lineWidth = 4.6;
      g.beginPath(); g.moveTo(74, 76); g.lineTo(106, 44); g.lineTo(114, 52); g.lineTo(80, 90); g.closePath(); g.fill(); g.stroke();
      // Golden brass rose nozzle
      const br = g.createRadialGradient(108, 42, 2, 110, 46, 14);
      br.addColorStop(0, '#fff3ab'); br.addColorStop(0.55, '#f2bd3d'); br.addColorStop(1, '#b57618');
      g.fillStyle = br;
      g.save(); g.translate(109, 46); g.rotate(-0.72);
      g.beginPath(); g.ellipse(0, 0, 8.5, 13.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
      // Enamel body
      const bg = g.createLinearGradient(28, 40, 86, 108);
      bg.addColorStop(0, '#d2f0ff'); bg.addColorStop(0.45, '#6cb8f5'); bg.addColorStop(1, '#3372b8');
      g.fillStyle = bg;
      g.beginPath(); g.roundRect(30, 48, 56, 56, [12, 12, 18, 18]); g.fill(); g.stroke();
      // Top rim + glossy highlight + painted flower emblem
      g.fillStyle = '#c4ecff'; g.beginPath(); g.ellipse(58, 48, 28, 9.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(255,255,255,0.58)';
      g.beginPath(); g.roundRect(38, 58, 10, 34, 5); g.fill();
      // Tiny white daisy painted on the can
      g.fillStyle = '#ffffff';
      for (let a = 0; a < 5; a++) {
        const ang = a * Math.PI * 2 / 5;
        g.beginPath(); g.arc(64 + Math.cos(ang) * 6, 78 + Math.sin(ang) * 6, 3.6, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#ffd644'; g.beginPath(); g.arc(64, 78, 3.8, 0, Math.PI * 2); g.fill();
      // Sparkling droplets
      g.fillStyle = '#9ce4ff'; g.strokeStyle = '#3372b8'; g.lineWidth = 2;
      g.beginPath(); g.arc(116, 66, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(108, 76, 3.2, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
    });

    // 4. Seed Pouch (woven burlap sack tied with red ribbon + vibrant leafy sprout emblem)
    out.seed = mk(g => {
      const sg = g.createRadialGradient(54, 62, 10, 64, 78, 44);
      sg.addColorStop(0, '#fff2cf'); sg.addColorStop(0.55, '#e8be7d'); sg.addColorStop(1, '#b07b42');
      g.fillStyle = sg; g.strokeStyle = LINE; g.lineWidth = 4.6;
      // Top ruffled pouch opening
      g.beginPath(); g.moveTo(44, 34); g.quadraticCurveTo(64, 22, 84, 34); g.lineTo(76, 50); g.lineTo(52, 50); g.closePath(); g.fill(); g.stroke();
      // Plump rounded sack body
      g.beginPath(); g.ellipse(64, 82, 34, 31, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Woven burlap cross-stitch accents
      g.save(); g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(130, 82, 34, 0.25)'; g.lineWidth = 2;
      for (let x = 42; x <= 86; x += 11) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 104); g.stroke(); }
      g.restore();
      // Crimson ribbon tie
      g.fillStyle = '#e85b6a';
      g.beginPath(); g.roundRect(46, 44, 36, 11, 5); g.fill(); g.stroke();
      // Cream circular label + bright green sprout
      g.fillStyle = '#fffdf4';
      g.beginPath(); g.arc(64, 83, 19, 0, Math.PI * 2); g.fill(); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      g.fillStyle = '#48b85c'; g.strokeStyle = '#2b6e38'; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(57, 81, 8, 5, -0.55, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(71, 81, 8, 5, 0.55, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(64, 94); g.lineTo(64, 79); g.stroke();
      g.restore();
      sparkle(g, 92, 36, 7, '#ffe878');
    });

    // 5. Chicken Feed Scoop (wooden farmer's scoop overflowing with golden corn & rice grains)
    out.feed = mk(g => {
      // Wooden scoop bowl
      const wg = g.createLinearGradient(22, 58, 92, 108);
      wg.addColorStop(0, '#f0c48a'); wg.addColorStop(0.55, '#c48342'); wg.addColorStop(1, '#854e20');
      g.fillStyle = wg; g.strokeStyle = LINE; g.lineWidth = 4.6;
      g.beginPath(); g.roundRect(84, 76, 30, 14, 7); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(22, 68); g.quadraticCurveTo(22, 108, 60, 108); g.quadraticCurveTo(92, 108, 92, 68); g.closePath(); g.fill(); g.stroke();
      // Overflowing golden corn & paddy rice mound
      const gg = g.createRadialGradient(54, 52, 8, 58, 66, 36);
      gg.addColorStop(0, '#fff7b8'); gg.addColorStop(0.55, '#ffd04a'); gg.addColorStop(1, '#d98e1e');
      g.fillStyle = gg;
      g.beginPath(); g.ellipse(57, 65, 34, 21, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Individual painted golden kernels
      g.save(); g.shadowColor = 'transparent';
      for (const [x, y, col] of [[42,60,'#fff39c'],[54,54,'#ffe058'],[68,58,'#ffba30'],[50,68,'#ffca40'],[63,68,'#fff39c'],[76,65,'#e89b24'],[36,68,'#ffd048']]) {
        g.fillStyle = col; g.strokeStyle = '#995c12'; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(x, y, 5.2, 3.6, 0.3, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      g.restore();
      sparkle(g, 40, 36, 8, '#fff29c');
    });

    // 6. Medicine Potion (emerald glass bottle with cork stopper, glossy highlight & red-cross label)
    out.medicine = mk(g => {
      // Cork stopper
      g.fillStyle = '#cf9155'; g.strokeStyle = LINE; g.lineWidth = 4.4;
      g.beginPath(); g.roundRect(50, 16, 28, 17, 6); g.fill(); g.stroke();
      // Glass neck
      g.fillStyle = '#e4f8f0';
      g.beginPath(); g.roundRect(46, 31, 36, 16, 6); g.fill(); g.stroke();
      // Rounded glass flask body
      const fg = g.createRadialGradient(54, 68, 8, 64, 80, 38);
      fg.addColorStop(0, '#c2ffe0'); fg.addColorStop(0.5, '#58d69a'); fg.addColorStop(1, '#229665');
      g.fillStyle = fg;
      g.beginPath(); g.roundRect(30, 46, 68, 66, 26); g.fill(); g.stroke();
      // Glossy glass reflection
      g.save(); g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(255,255,255,0.62)';
      g.beginPath(); g.ellipse(44, 68, 6.5, 16, -0.18, 0, Math.PI * 2); g.fill();
      g.restore();
      // Cream badge + bright red cross
      g.fillStyle = '#fffef9';
      g.beginPath(); g.roundRect(46, 63, 36, 34, 9); g.fill(); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      g.fillStyle = '#ee4b5e';
      g.fillRect(60, 69, 8, 22); g.fillRect(53, 76, 22, 8);
      g.restore();
      sparkle(g, 92, 34, 8, '#a6ffd8');
    });

    // 7. Bamboo Fishing Rod (segmented golden bamboo pole + brass reel + taut line + glossy red-white bobber)
    out.rod = mk(g => {
      // Bamboo rod pole
      g.strokeStyle = LINE; g.lineWidth = 11.5;
      g.beginPath(); g.moveTo(22, 108); g.quadraticCurveTo(54, 58, 98, 20); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      const bg = g.createLinearGradient(22, 108, 98, 20);
      bg.addColorStop(0, '#b07032'); bg.addColorStop(0.5, '#e6b65e'); bg.addColorStop(1, '#f7da88');
      g.strokeStyle = bg; g.lineWidth = 6.2;
      g.beginPath(); g.moveTo(22, 108); g.quadraticCurveTo(54, 58, 98, 20); g.stroke();
      // Bamboo nodes
      g.strokeStyle = '#6b3e18'; g.lineWidth = 2.6;
      for (const [nx, ny] of [[42, 80], [64, 54], [82, 34]]) {
        g.beginPath(); g.moveTo(nx - 4, ny - 3); g.lineTo(nx + 4, ny + 3); g.stroke();
      }
      g.restore();
      // Brass fishing reel
      g.fillStyle = '#f2be42'; g.strokeStyle = LINE; g.lineWidth = 4;
      g.beginPath(); g.arc(44, 88, 10, 0, Math.PI * 2); g.fill(); g.stroke();
      // Fishing line down to floating bobber
      g.save(); g.shadowColor = 'transparent';
      g.strokeStyle = '#eef8ff'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(98, 20); g.quadraticCurveTo(106, 52, 92, 74); g.stroke();
      g.restore();
      // Glossy red-and-white bobber
      g.fillStyle = '#ffffff'; g.strokeStyle = LINE; g.lineWidth = 4.2;
      g.beginPath(); g.arc(92, 86, 14, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#ec485a';
      g.beginPath(); g.arc(92, 86, 14, Math.PI, Math.PI * 2); g.closePath(); g.fill(); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(255,255,255,0.72)';
      g.beginPath(); g.ellipse(86, 80, 4, 2.5, -0.5, 0, Math.PI * 2); g.fill();
      g.restore();
    });

    // 8. Pickaxe (forged beveled crescent steel head + grained hickory shaft + copper binding)
    out.pick = mk(g => {
      g.save(); g.translate(64, 64); g.rotate(0.56);
      const wg = g.createLinearGradient(-8, -36, 8, 52);
      wg.addColorStop(0, '#f0c48e'); wg.addColorStop(0.5, '#ba7c42'); wg.addColorStop(1, '#78461c');
      g.fillStyle = wg; g.strokeStyle = LINE; g.lineWidth = 4.6;
      g.beginPath(); g.roundRect(-8.5, -34, 17, 88, 8); g.fill(); g.stroke();
      // Steel crescent pick head
      const mg = g.createLinearGradient(-48, -42, 48, -14);
      mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.35, '#d2e2f7'); mg.addColorStop(0.7, '#899eb8'); mg.addColorStop(1, '#52647d');
      g.fillStyle = mg;
      g.beginPath();
      g.moveTo(-48, -16); g.quadraticCurveTo(0, -54, 48, -16);
      g.quadraticCurveTo(22, -26, 0, -24); g.quadraticCurveTo(-22, -26, -48, -16);
      g.closePath(); g.fill(); g.stroke();
      // Center copper collar
      g.fillStyle = '#e89046';
      g.beginPath(); g.roundRect(-12, -38, 24, 16, 4); g.fill(); g.stroke();
      g.save(); g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-34, -24); g.quadraticCurveTo(0, -44, 34, -24); g.stroke();
      g.restore();
      g.restore();
      sparkle(g, 92, 26, 7, '#ffffff');
    });

    // 9. Woven Leather Satchel Bag (backpack with stitched flap & golden buckle)
    out.bag = mk(g => {
      const bg = g.createLinearGradient(24, 34, 102, 112);
      bg.addColorStop(0, '#f5b87a'); bg.addColorStop(0.5, '#cc7b3d'); bg.addColorStop(1, '#8c4a1d');
      g.fillStyle = bg; g.strokeStyle = LINE; g.lineWidth = 4.6;
      // Top handle loop
      g.strokeStyle = LINE; g.lineWidth = 10;
      g.beginPath(); g.arc(64, 38, 16, Math.PI, Math.PI * 2); g.stroke();
      g.strokeStyle = '#d48546'; g.lineWidth = 4.5;
      g.beginPath(); g.arc(64, 38, 16, Math.PI, Math.PI * 2); g.stroke();
      // Main satchel body
      g.strokeStyle = LINE; g.lineWidth = 4.6;
      g.beginPath(); g.roundRect(24, 40, 80, 72, 20); g.fill(); g.stroke();
      // Front flap
      g.fillStyle = '#e69b5c';
      g.beginPath(); g.roundRect(24, 40, 80, 36, [20, 20, 14, 14]); g.fill(); g.stroke();
      // Golden clasp buckle
      const gl = g.createLinearGradient(54, 62, 74, 88);
      gl.addColorStop(0, '#fff5b0'); gl.addColorStop(0.5, '#f5c23e'); gl.addColorStop(1, '#b87c16');
      g.fillStyle = gl;
      g.beginPath(); g.roundRect(54, 64, 20, 22, 6); g.fill(); g.stroke();
    });

    // 10. Golden Spirit Whistle (gleaming brass whistle with musical note sparkles)
    out.whistle = mk(g => {
      const gl = g.createRadialGradient(54, 58, 8, 62, 68, 42);
      gl.addColorStop(0, '#fff9c4'); gl.addColorStop(0.5, '#f7c948'); gl.addColorStop(1, '#ba7e18');
      g.fillStyle = gl; g.strokeStyle = LINE; g.lineWidth = 4.6;
      g.beginPath(); g.arc(54, 72, 28, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.roundRect(68, 46, 40, 20, 8); g.fill(); g.stroke();
      g.fillStyle = '#47281e'; g.beginPath(); g.arc(54, 72, 9, 0, Math.PI * 2); g.fill();
      sparkle(g, 98, 28, 9, '#fff59c');
      sparkle(g, 32, 32, 7, '#a8e6ff');
    });

    // 11. Thai Straw Coop Broom (rich grained bamboo handle + woven red-cord binding + golden broom bristles)
    out.broom = mk(g => {
      g.save(); g.translate(64, 64); g.rotate(0.58);
      // Bamboo handle
      const hg = g.createLinearGradient(-6, -54, 6, 12);
      hg.addColorStop(0, '#f2c88e'); hg.addColorStop(0.5, '#c48440'); hg.addColorStop(1, '#875022');
      g.fillStyle = hg; g.strokeStyle = LINE; g.lineWidth = 4.6;
      g.beginPath(); g.roundRect(-6.5, -52, 13, 66, 6); g.fill(); g.stroke();
      // Golden fan of woven straw bristles
      const bg = g.createLinearGradient(-24, 10, 24, 54);
      bg.addColorStop(0, '#fff2ad'); bg.addColorStop(0.5, '#e8b648'); bg.addColorStop(1, '#b57b22');
      g.fillStyle = bg;
      g.beginPath();
      g.moveTo(-10, 10); g.lineTo(10, 10);
      g.quadraticCurveTo(26, 30, 30, 50);
      g.lineTo(-30, 50);
      g.quadraticCurveTo(-26, 30, -10, 10);
      g.closePath(); g.fill(); g.stroke();
      // Bristle texture strokes
      g.save(); g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(130, 78, 18, 0.45)'; g.lineWidth = 2.4;
      for (const bx of [-16, -8, 0, 8, 16]) {
        g.beginPath(); g.moveTo(bx * 0.45, 18); g.lineTo(bx * 1.15, 48); g.stroke();
      }
      g.restore();
      // Crimson woven cord tie
      g.fillStyle = '#e65564';
      g.beginPath(); g.roundRect(-13, 8, 26, 11, 5); g.fill(); g.stroke();
      g.restore();
      sparkle(g, 92, 26, 7, '#ffe878');
    });

    out.hammer = out.pick;
    return out;
  }

  MPG.Sprites = { all, PAL, iconDataURL, painter, loadArtPack, makeTools, SCALE: S };
})(root);
/* Phase 2 4x HD Storybook Sprites: tiles, NPCs, rice spirits, kitchen, mine rocks, fish, dishes, items. */
(function (root) {
  const MPG = (root.MPG = root.MPG || {});
  const SP = MPG.Sprites;
  const P = (w, h) => SP.painter(w, h);
  const LINE = '#5b3848', EYE = '#3a2230', BLUSH = 'rgba(255,145,180,0.65)';

  function tile(fn) { const p = P(16, 16); fn(p); return p.c; }
  function grassBlade(p, x, y, col) {
    p.line(x, y, x - 0.8, y - 1.8, col, 0.55);
    p.line(x + 0.3, y, x + 0.9, y - 1.6, col, 0.55);
  }

  const TILES = {
    // Kirby Dream Land Enchanted Emerald Forest Turf
    fgrass0: () => tile(p => {
      p.rect(0, 0, 16, 16, '#5ec488');
    }),
    fgrass1: () => tile(p => {
      p.rect(0, 0, 16, 16, '#5ec488');
      // Enchanted tiny forest toadstool & buttercup
      p.rrect(4.2, 9.6, 1.6, 2.2, 0.5, '#fff6e8');
      p.ellipse(5.0, 9.2, 2.2, 1.4, '#ffb7d5', LINE, 0.4);
      p.ellipse(4.5, 8.8, 0.5, 0.4, '#ffffff');
      p.ellipse(11.4, 5.4, 1.4, 1.4, '#ffe67a', '#d49d22', 0.35);
    }),
    // Warm creamy Kirby beach sand
    sand: () => tile(p => {
      p.rect(0, 0, 16, 16, '#ffe8b6');
      p.g.strokeStyle = 'rgba(230, 190, 126, 0.42)'; p.g.lineWidth = 0.6;
      p.g.beginPath(); p.g.moveTo(1.5, 5.5); p.g.quadraticCurveTo(5, 4.4, 8.5, 5.5); p.g.stroke();
      p.g.beginPath(); p.g.moveTo(7.5, 12.0); p.g.quadraticCurveTo(11, 10.8, 14.5, 12.0); p.g.stroke();
      p.dots('#eac682', 5, 3, 0.5);
      p.dots('#fffaf0', 5, 11, 0.48);
    }),
    // Crystal Aqua Jewel-Toned Kirby Water
    sea: () => tile(p => {
      p.rect(0, 0, 16, 16, '#26aedb');
      p.g.strokeStyle = 'rgba(232, 255, 255, 0.68)'; p.g.lineWidth = 0.72;
      p.g.beginPath(); p.g.moveTo(1.8, 4.6); p.g.quadraticCurveTo(4.6, 3.2, 7.6, 4.6); p.g.stroke();
      p.g.beginPath(); p.g.moveTo(8.2, 11.4); p.g.quadraticCurveTo(11.2, 10.0, 14.2, 11.4); p.g.stroke();
    }),
    river: () => tile(p => {
      p.rect(0, 0, 16, 16, '#38cfe6');
      p.g.strokeStyle = 'rgba(232, 255, 255, 0.72)'; p.g.lineWidth = 0.7;
      p.g.beginPath(); p.g.moveTo(4.4, 2.0); p.g.quadraticCurveTo(3.6, 4.5, 4.4, 7.0); p.g.stroke();
      p.g.beginPath(); p.g.moveTo(11.4, 8.5); p.g.quadraticCurveTo(10.6, 11.0, 11.4, 13.5); p.g.stroke();
    }),
    pond: () => tile(p => {
      p.rect(0, 0, 16, 16, '#4be0eb');
      p.g.strokeStyle = 'rgba(232, 255, 255, 0.75)'; p.g.lineWidth = 0.65;
      p.g.beginPath(); p.g.moveTo(2.8, 4.5); p.g.quadraticCurveTo(5.2, 3.4, 7.6, 4.5); p.g.stroke();
      p.g.beginPath(); p.g.moveTo(8.4, 11.4); p.g.quadraticCurveTo(10.8, 10.3, 13.2, 11.4); p.g.stroke();
    }),
    bridge: () => tile(p => {
      p.rect(0, 0, 16, 16, p.gradV(0, 16, '#e2b276', '#cc9658'));
      for (let x = 0; x < 16; x += 4) p.line(x + 0.2, 1.4, x + 0.2, 14.6, '#a87440', 0.65);
      p.rect(0, 0, 16, 1.8, '#a46f3c');
      p.rect(0, 14.2, 16, 1.8, '#a46f3c');
      p.line(0, 1.8, 16, 1.8, '#f5d29c', 0.45);
    }),
    cliff: () => tile(p => {
      p.rect(0, 0, 16, 16, p.gradV(0, 16, '#c4b399', '#a6947a'));
      p.ellipse(5.0, 5.2, 4.2, 2.8, '#d4c4ac', '#8f7d64', 0.45);
      p.ellipse(11.4, 10.8, 4.0, 2.8, '#b5a288', '#8f7d64', 0.45);
      p.rect(0, 14.4, 16, 1.6, '#85745d');
    }),
    mineDoor: () => tile(p => {
      p.rect(0, 0, 16, 16, p.gradV(0, 16, '#c4b399', '#a6947a'));
      p.ellipse(8.0, 10.5, 6.2, 7.6, '#2e2036');
      p.rrect(1.0, 1.8, 2.4, 14.2, 0.7, '#9a6540', LINE, 0.5);
      p.rrect(12.6, 1.8, 2.4, 14.2, 0.7, '#9a6540', LINE, 0.5);
      p.rrect(0.8, 1.0, 14.4, 2.6, 0.8, '#b0784e', LINE, 0.55);
      // Warm hanging mine lantern
      p.ellipse(8.0, 4.2, 1.5, 1.5, 'rgba(255,225,120,0.45)');
      p.ellipse(8.0, 4.2, 0.8, 0.9, '#ffe885', '#9c6822', 0.3);
    }),
    mineFloor: () => tile(p => {
      p.rect(0, 0, 16, 16, '#a698ae');
      p.dots('#8c7e96', 10, 7, 0.65);
      p.dots('#c4b8cc', 6, 13, 0.55);
    }),
    mineWall: () => tile(p => {
      p.rect(0, 0, 16, 16, p.gradV(0, 16, '#7a6a8a', '#5f506e'));
      p.ellipse(5.2, 6.0, 4.0, 2.8, '#8d7c9e', '#524460', 0.45);
      p.ellipse(11.8, 12.0, 3.4, 2.2, '#6b5c7a', '#493c56', 0.45);
    }),
    ladderUp: () => tile(p => {
      p.rect(0, 0, 16, 16, '#8b7c92');
      p.rrect(3.8, 0, 2.0, 16, 0.6, '#d49d64', LINE, 0.45);
      p.rrect(10.2, 0, 2.0, 16, 0.6, '#d49d64', LINE, 0.45);
      for (let y = 2.0; y < 16; y += 3.8) p.rrect(4.2, y, 7.6, 1.4, 0.5, '#e6b57c', LINE, 0.4);
    }),
  };

  // Procedural fallbacks (overridden by AI ArtPack!)
  function bldg(w, h, wall, roof) {
    const p = P(w, h);
    const roofH = Math.floor(h * 0.48);
    p.rrect(3, roofH - 2, w - 6, h - roofH, 3, wall, LINE, 0.7);
    p.ellipse(w / 2, roofH - 2, w / 2 - 1.5, roofH - 3, roof, LINE, 0.7);
    return p.c;
  }
  function treeDark() {
    const p = P(32, 34);
    p.shadow(16, 32, 10, 3, 0.22);
    p.rrect(12.5, 21, 7, 11, 2, '#9a6a44', LINE, 0.6);
    p.ellipse(16, 13, 13, 12, '#4fae5e', LINE, 0.65);
    return p.c;
  }
  function palm() {
    const p = P(32, 40);
    p.rrect(14, 14, 4, 24, 1.5, '#c99360', LINE, 0.55);
    p.ellipse(16, 12, 12, 5, '#6cc66f', LINE, 0.6);
    return p.c;
  }

  // ---------- Phase 2 Objects (4x HD) ----------
  function obj(name) {
    switch (name) {
      case 'anvil': {
        const p = P(16, 16);
        p.shadow(8, 14.8, 6.2, 1.5, 0.22);
        p.rrect(4.6, 10.6, 6.8, 4.2, 0.9, p.gradV(10.6, 14.8, '#b58055', '#875734'), LINE, 0.6);
        p.rrect(5.8, 8.6, 4.4, 2.8, 0.5, '#68627c', LINE, 0.55);
        p.rrect(2.2, 5.4, 11.4, 3.8, 1.2, p.gradV(5.4, 9.2, '#9fa2bd', '#666a82'), LINE, 0.65);
        p.line(3.6, 6.3, 12.2, 6.3, 'rgba(255,250,235,0.55)', 0.55);
        return p.c;
      }
      case 'shell': {
        const p = P(16, 16);
        p.ellipse(8.0, 10.2, 3.2, 2.5, p.gradV(7, 13, '#ffd8e8', '#ffa8cb'), LINE, 0.5);
        p.line(8.0, 8.0, 8.0, 12.4, '#e07ca4', 0.45);
        p.line(6.4, 8.4, 7.2, 12.2, '#e07ca4', 0.35);
        p.line(9.6, 8.4, 8.8, 12.2, '#e07ca4', 0.35);
        return p.c;
      }
      case 'bed2': {
        const b = P(16, 28);
        b.shadow(8, 26.8, 6.8, 1.6, 0.22);
        b.rrect(1.2, 1.2, 13.6, 25.2, 2.4, '#d99a62', LINE, 0.65);
        b.rrect(2.2, 2.6, 11.6, 22.6, 1.6, '#fff8f0');
        b.rrect(3.0, 3.6, 10.0, 5.2, 2.2, '#ffffff', '#dfd2cc', 0.5);
        b.rrect(2.0, 11.2, 12.0, 14.2, 1.8, b.gradV(11, 25, '#a8ccff', '#7ca8f0'), '#5d84c9', 0.55);
        b.rrect(2.0, 11.2, 12.0, 2.6, 1.0, '#d6e8ff');
        return b.c;
      }
      case 'kitchen': {
        const b = P(48, 20);
        b.shadow(24, 19.0, 23, 1.8, 0.2);
        b.rrect(0.8, 4.2, 46.4, 15.0, 2.0, b.gradV(4, 19, '#ecc08a', '#cfa06a'), LINE, 0.65);
        b.rrect(0.8, 4.2, 46.4, 3.6, 1.2, '#fff5e6', LINE, 0.55);
        // Stove burners + steaming copper pot
        b.ellipse(10.5, 6.2, 4.8, 1.8, '#544760');
        b.ellipse(10.5, 3.8, 4.2, 2.2, b.gradV(1, 6, '#e8a268', '#c4743e'), LINE, 0.55);
        b.ellipse(10.5, 2.6, 2.2, 0.8, '#ffe0b5');
        b.ellipse(24.5, 6.2, 4.4, 1.7, '#544760');
        // Sink basin + faucet
        b.rrect(34.5, 4.8, 10.0, 2.4, 0.8, '#9ec8ff', '#5d8ec9', 0.45);
        b.line(39.5, 4.8, 39.5, 1.8, '#b8c4d6', 1.2);
        b.line(39.5, 1.8, 37.8, 2.4, '#b8c4d6', 1.0);
        // Cabinet doors
        for (const x of [3.5, 18.5, 33.5]) {
          b.rrect(x, 10.2, 11.0, 7.2, 1.2, '#d8a66c', '#a87642', 0.55);
          b.ellipse(x + 9.0, 13.8, 0.65, 0.65, '#ffd84a');
        }
        return b.c;
      }
      case 'ladderDown': {
        const p = P(16, 16);
        p.ellipse(8.0, 9.2, 6.8, 5.6, '#281c30', '#5a4a68', 0.6);
        p.rrect(4.8, 4.2, 1.5, 9.6, 0.5, '#d49d64');
        p.rrect(9.7, 4.2, 1.5, 9.6, 0.5, '#d49d64');
        for (let y = 5.4; y < 13.5; y += 2.6) p.rrect(5.0, y, 6.0, 1.1, 0.4, '#e6b57c');
        return p.c;
      }
      case 'chest': {
        const p = P(16, 16);
        p.rrect(1.5, 5, 13, 10, 2, '#c98a4a', LINE, 0.65);
        p.rect(1.5, 8, 13, 2, '#ffd84a');
        return p.c;
      }
      case 'whistle': {
        const b = P(9, 9);
        b.ellipse(4.5, 4.5, 3.8, 3.8, '#ffffff', LINE, 0.6);
        b.rrect(2.2, 3.8, 4.6, 1.4, 0.6, '#ff8fb8');
        return b.c;
      }
      case 'splash': {
        const p = P(16, 16);
        p.ellipse(8.0, 11.4, 6.2, 2.2, 'rgba(205,242,255,0.85)');
        p.line(5.2, 10.0, 3.8, 5.4, '#d4f5ff', 1.1);
        p.line(8.0, 9.6, 8.0, 3.6, '#ffffff', 1.2);
        p.line(10.8, 10.0, 12.2, 5.0, '#d4f5ff', 1.1);
        return p.c;
      }
      case 'bobber': {
        const b = P(6, 8);
        b.ellipse(3.0, 4.4, 2.4, 2.8, '#ffffff', LINE, 0.55);
        b.g.save(); b.g.beginPath(); b.g.rect(0, 0, 6, 4.2); b.g.clip();
        b.ellipse(3.0, 4.4, 2.4, 2.8, '#ff5a6e');
        b.g.restore();
        b.ellipse(2.2, 3.0, 0.6, 0.5, 'rgba(255,255,255,0.7)');
        return b.c;
      }
      case 'bubbleBig': {
        const b = P(16, 16);
        b.ellipse(8.0, 7.2, 7.2, 6.0, '#ffffff', LINE, 0.65);
        b.g.beginPath(); b.g.moveTo(4.5, 11.8); b.g.lineTo(3.2, 15.0); b.g.lineTo(7.4, 12.6); b.g.closePath();
        b.g.fillStyle = '#ffffff'; b.g.fill();
        b.g.strokeStyle = LINE; b.g.lineWidth = 0.6; b.g.stroke();
        b.ellipse(8.0, 7.2, 6.6, 5.4, '#ffffff');
        return b.c;
      }
      case 'exclaim': {
        const b = P(7, 12);
        b.ellipse(3.5, 6.0, 3.0, 5.2, '#ffffff', LINE, 0.6);
        b.rrect(2.8, 2.0, 1.4, 5.2, 0.6, '#ff5a6e');
        b.ellipse(3.5, 9.2, 0.85, 0.85, '#ff5a6e');
        return b.c;
      }
    }
    return P(16, 16).c;
  }

  function rock(type) {
    const p = P(16, 16);
    p.shadow(8.0, 14.2, 6.5, 1.8, 0.25);
    const base = type === 'stone' ? ['#cfc8de', '#9e95b2'] : ['#b5acc4', '#817794'];
    p.ellipse(8.0, 9.0, 6.6, 5.4, p.gradR(6, 6.5, 1, 8, 9, 6.6, base[0], base[1]), LINE, 0.65);
    p.ellipse(5.8, 6.8, 2.6, 1.4, 'rgba(255,255,255,0.35)');
    const dot = { copper: ['#ffaa66', '#d46e2a'], silver: ['#ffffff', '#b8ccf0'], gold: ['#fff49c', '#e6a818'], gem: ['#ff9cc4', '#e03e7c'] }[type];
    if (dot) {
      p.ellipse(10.2, 10.0, 1.7, 1.5, p.gradR(9.8, 9.5, 0.2, 10.2, 10.0, 1.8, dot[0], dot[1]), LINE, 0.4);
      p.ellipse(5.2, 10.8, 1.4, 1.2, p.gradR(4.8, 10.4, 0.2, 5.2, 10.8, 1.5, dot[0], dot[1]), LINE, 0.4);
      p.ellipse(10.8, 6.4, 1.1, 1.0, dot[0], LINE, 0.35);
    }
    return p.c;
  }

  // ---------- Phase 2 NPCs (4x HD cel-shaded chibi matching portraits!) ----------
  const PEOPLE = {
    vet:    { skin: '#ffe2c9', hair: '#f08686', hairHi: '#ffb3b3', style: 'bob', top: '#ffffff', bottom: '#8adba6', hat: null, coat: true },
    fisher: { skin: '#e8b68c', hair: '#3b2b2b', hairHi: '#644d4d', style: 'short', top: '#98c4ff', bottom: '#6278ab', hat: 'cap', hatCol: '#455799' },
    smith:  { skin: '#ffd8b8', hair: '#4d322a', hairHi: '#785448', style: 'short', top: '#c9c4d6', bottom: '#8a5a3a', hat: 'band', hatCol: '#e5566a', apron: '#9e663c' },
    cook:   { skin: '#ffe2c9', hair: '#f79348', hairHi: '#ffbe7d', style: 'buns', top: '#fff6e6', bottom: '#ffa97d', hat: 'chef', hatCol: '#ffffff' },
    teller: { skin: '#ffe2c9', hair: '#6a3f8a', hairHi: '#9968bd', style: 'long', top: '#c7a3ec', bottom: '#a47fd4', hat: 'hood', hatCol: '#c7a3ec' },
    phosop: { skin: '#f5ca9c', hair: '#6b4029', hairHi: '#9c6848', style: 'long', top: '#b8e0a0', bottom: '#ffd84a', hat: 'crown', hatCol: '#ffd84a', glow: true },
  };

  function person(cfg, dir, frame) {
    const p = P(18, 24);
    const yo = 2.0, step = frame ? 0.9 : 0;

    // Feet
    if (dir === 2) {
      p.ellipse(7.0 + step, 21.6, 2.0, 1.3, '#a86446');
      p.ellipse(11.0 - step, 21.6, 2.0, 1.3, '#8f5136');
    } else {
      p.ellipse(6.5, 21.6 - step * 0.7, 1.9, 1.3, '#a86446');
      p.ellipse(11.5, 21.6 - (0.9 - step) * 0.7, 1.9, 1.3, '#a86446');
    }

    // Body
    p.rrect(4.6, 15.0, 8.8, 6.2, 3.2, cfg.bottom);
    p.rrect(4.8, 14.6, 8.4, 3.4, 2.0, cfg.top);
    if (cfg.coat) {
      p.rrect(4.2, 14.8, 2.4, 6.2, 1.0, '#ffffff');
      p.rrect(11.4, 14.8, 2.4, 6.2, 1.0, '#ffffff');
    }
    if (cfg.apron) p.rrect(6.0, 15.6, 6.0, 5.4, 1.0, cfg.apron);

    // Arms
    if (dir !== 2) {
      p.ellipse(4.1, 17.2 + (frame ? 0.4 : -0.2), 1.2, 1.8, cfg.coat ? '#ffffff' : cfg.top);
      p.ellipse(13.9, 17.2 + (frame ? -0.2 : 0.4), 1.2, 1.8, cfg.coat ? '#ffffff' : cfg.top);
    } else {
      p.ellipse(9.2 + (frame ? 0.7 : -0.7), 17.4, 1.4, 1.8, cfg.coat ? '#ffffff' : cfg.top);
    }

    // Long back hair
    if (cfg.style === 'long' || cfg.hat === 'hood') {
      p.rrect(2.4, 7.6 + yo, 3.0, 8.8, 1.4, cfg.hair);
      p.rrect(12.6, 7.6 + yo, 3.0, 8.8, 1.4, cfg.hair);
    }

    // Head
    const headG = p.gradR(8.0, 6.2 + yo, 0.8, 9.0, 8.2 + yo, 6.2, '#fff0e0', cfg.skin);
    p.ellipse(9.0, 8.2 + yo, 6.1, 5.5, headG);

    if (dir === 1) {
      p.ellipse(9.0, 7.6 + yo, 6.2, 5.5, cfg.hair);
      p.ellipse(7.8, 5.4 + yo, 3.0, 1.4, cfg.hairHi);
    } else {
      p.ellipse(9.0, 4.8 + yo, 6.0, 3.1, cfg.hair);
      p.ellipse(7.8, 3.8 + yo, 2.6, 1.0, cfg.hairHi);
      if (cfg.style === 'bob') {
        p.rrect(2.6, 5.8 + yo, 2.2, 5.4, 1.0, cfg.hair);
        p.rrect(13.2, 5.8 + yo, 2.2, 5.4, 1.0, cfg.hair);
      }
      if (cfg.style === 'buns') {
        p.ellipse(3.2, 3.4 + yo, 2.4, 2.4, cfg.hair);
        p.ellipse(14.8, 3.4 + yo, 2.4, 2.4, cfg.hair);
      }
      if (dir === 0) {
        p.ellipse(6.5, 8.7 + yo, 0.85, 1.15, EYE);
        p.ellipse(11.5, 8.7 + yo, 0.85, 1.15, EYE);
        p.ellipse(6.75, 8.25 + yo, 0.3, 0.35, '#ffffff');
        p.ellipse(11.75, 8.25 + yo, 0.3, 0.35, '#ffffff');
        p.ellipse(4.9, 10.1 + yo, 1.15, 0.65, BLUSH);
        p.ellipse(13.1, 10.1 + yo, 1.15, 0.65, BLUSH);
        p.g.beginPath(); p.g.arc(9.0, 10.3 + yo, 1.0, 0.15 * Math.PI, 0.85 * Math.PI);
        p.g.strokeStyle = '#d95b70'; p.g.lineWidth = 0.65; p.g.stroke();
      } else {
        p.ellipse(12.2, 8.7 + yo, 0.8, 1.1, EYE);
        p.ellipse(12.45, 8.25 + yo, 0.28, 0.35, '#ffffff');
        p.ellipse(13.4, 10.1 + yo, 1.0, 0.6, BLUSH);
      }
    }

    // Hats / accessories
    const hc = cfg.hatCol;
    if (cfg.hat === 'cap') {
      p.ellipse(9.0, 3.6 + yo, 6.2, 2.7, hc);
      if (dir !== 1) p.rrect(dir === 2 ? 10.5 : 3.8, 4.8 + yo, dir === 2 ? 6.2 : 10.4, 1.3, 0.6, hc);
    }
    if (cfg.hat === 'band') p.rrect(3.0, 4.0 + yo, 12.0, 2.0, 0.8, hc);
    if (cfg.hat === 'chef') {
      p.ellipse(9.0, 1.0 + yo, 5.2, 3.0, hc);
      p.rrect(5.0, 1.6 + yo, 8.0, 2.8, 0.8, hc);
    }
    if (cfg.hat === 'hood') {
      p.ellipse(9.0, 3.8 + yo, 7.2, 3.8, hc);
      p.ellipse(9.0, 2.4 + yo, 1.0, 1.0, '#ffd84a');
    }
    if (cfg.hat === 'crown') {
      p.rrect(5.0, 0.6 + yo, 8.0, 2.6, 0.8, hc);
      p.g.beginPath(); p.g.moveTo(7.4, 0.8 + yo); p.g.lineTo(9.0, -1.6 + yo); p.g.lineTo(10.6, 0.8 + yo); p.g.closePath();
      p.g.fillStyle = hc; p.g.fill();
      p.ellipse(9.0, 1.6 + yo, 0.8, 0.8, '#ff8ab5');
    }

    p.outline(LINE, 0.55);
    const out = P(18, 24);
    if (cfg.glow) out.ellipse(9.0, 13.0, 8.5, 9.5, out.gradR(9, 13, 1, 9, 13, 9.5, 'rgba(255,235,140,0.45)', 'rgba(255,235,140,0)'));
    out.shadow(9.0, 22.6, 5.2, 1.5, 0.22);
    out.g.drawImage(p.c, 0, 0, 18, 24);
    return out.c;
  }

  // ---------- Rice Spirits (4x HD glossy rice-grain sprites) ----------
  const SPCOL = {
    hom:   { body: '#fdfaf4', hi: '#ffffff', shade: '#e2d9cd' },
    niao:  { body: '#f7e5be', hi: '#fff6de', shade: '#deb97c' },
    berry: { body: '#8f52a1', hi: '#bf85d1', shade: '#5e2e6e' },
  };
  function spirit(type, stage, frame) {
    const p = P(12, 18);
    const c = SPCOL[type], b = frame ? 0.8 : 0;

    // Head foliage (sprout -> green rice ear -> golden rice ear)
    if (stage === 0) {
      p.line(6.0, 6.8 + b, 6.0, 3.2 + b, '#4fa64f', 1.1);
      p.ellipse(4.2, 3.2 + b, 1.9, 1.1, '#8ce078');
      p.ellipse(7.9, 2.8 + b, 1.9, 1.1, '#8ce078');
    } else if (stage === 1) {
      p.line(6.0, 6.8 + b, 6.0, 1.4 + b, '#4fa64f', 1.1);
      for (let i = 0; i < 3; i++) {
        p.ellipse(7.6, 1.8 + i * 1.5 + b, 1.2, 0.75, '#b6e878');
        p.ellipse(4.4, 2.4 + i * 1.5 + b, 1.2, 0.75, '#9cd962');
      }
    } else {
      p.line(6.0, 6.8 + b, 6.5, 1.8 + b, '#c99c38', 1.1);
      for (let i = 0; i < 4; i++) {
        p.ellipse(7.4 + i * 0.7, 1.6 + i * 1.3 + b, 1.2, 0.8, '#ffe052');
      }
    }

    // Little feet
    p.ellipse(frame ? 3.8 : 4.5, 16.0, 1.2, 1.1, c.shade);
    p.ellipse(frame ? 8.2 : 7.5, 16.0, 1.2, 1.1, c.shade);

    // Glossy rice-grain body
    const gr = p.gradR(4.6, 9.0 + b, 0.6, 6.0, 11.2 + b, 5.8, c.hi, c.body);
    p.ellipse(6.0, 11.2 + b, 4.4, 5.1, gr);
    p.ellipse(4.5, 9.2 + b, 1.1, 1.7, type === 'berry' ? 'rgba(235,195,250,0.55)' : 'rgba(255,255,255,0.85)');

    // Kawaii eyes & rosy cheeks
    const eyeCol = type === 'berry' ? '#fff6e6' : EYE;
    p.ellipse(4.5, 10.6 + b, 0.65, 0.85, eyeCol);
    p.ellipse(7.5, 10.6 + b, 0.65, 0.85, eyeCol);
    p.ellipse(3.3, 12.0 + b, 0.85, 0.5, BLUSH);
    p.ellipse(8.7, 12.0 + b, 0.85, 0.5, BLUSH);

    p.outline(LINE, 0.5);
    const out = P(12, 18);
    out.shadow(6.0, 16.8, 3.6, 1.1, 0.2);
    out.g.drawImage(p.c, 0, 0, 12, 18);
    return out.c;
  }

  // ---------- Items (4x HD) ----------
  const FISHCOL = { nil: '#96a8ba', taphian: '#d8e0ec', chon: '#687d58', duk: '#7d6956', salit: '#a6ba88', krai: '#c2cce0', buek: '#566a7d', thu: '#74a0cc', kaphong: '#b0bac9', insee: '#548ac0' };
  function fishIcon(col, big) {
    const p = P(16, 12);
    p.g.beginPath(); p.g.moveTo(11.5, 6.0); p.g.lineTo(15.2, 2.8); p.g.lineTo(14.5, 6.0); p.g.lineTo(15.2, 9.2); p.g.closePath();
    p.g.fillStyle = col; p.g.fill();
    p.ellipse(6.8, 6.0, big ? 6.0 : 5.2, big ? 3.8 : 3.2, col);
    p.ellipse(6.2, 7.4, 3.2, 1.2, 'rgba(255,255,255,0.45)');
    p.ellipse(3.4, 5.2, 0.75, 0.75, EYE);
    p.ellipse(3.2, 4.9, 0.25, 0.25, '#ffffff');
    p.outline(LINE, 0.5);
    return p.c;
  }
  function oreIcon(col) {
    const p = P(12, 12);
    p.ellipse(6.0, 6.5, 4.8, 4.3, p.gradR(4.5, 5, 0.5, 6, 6.5, 5, '#b8b0c8', '#7d748f'));
    p.ellipse(4.8, 5.8, 2.0, 1.6, col);
    p.ellipse(7.8, 8.0, 1.4, 1.1, col);
    p.outline(LINE, 0.5);
    return p.c;
  }
  function gemIcon(col) {
    const p = P(12, 12);
    const g = p.g;
    g.beginPath();
    g.moveTo(6.0, 1.2); g.lineTo(10.6, 5.2); g.lineTo(8.8, 10.6); g.lineTo(3.2, 10.6); g.lineTo(1.4, 5.2); g.closePath();
    g.fillStyle = col; g.fill();
    p.ellipse(4.8, 4.4, 1.5, 1.0, 'rgba(255,255,255,0.65)');
    p.outline(LINE, 0.5);
    return p.c;
  }
  const DISHCOL = {
    khai_tom: ['#fff6e6', '#ffd84a'], khai_dao: ['#ffffff', '#ffb02e'], khai_jiao: ['#ffcf4a', '#e8a830'], phat_pak: ['#6cc66f', '#3f8f4a'],
    khao_khai_jiao: ['#ffffff', '#ffcf4a'], khai_palo: ['#a0683e', '#7a4a28'], khao_phot: ['#ffe680', '#ffffff'], fak_khai: ['#ffa24a', '#ffd84a'],
    pla_phao: ['#c0a080', '#8a6040'], tom_yam: ['#ff7a4a', '#ffffff'], khao_tom_pla: ['#fff6e6', '#c0c8d8'], khao_pan: ['#ffffff', '#ffd84a'],
    tom_hed: ['#ff9c66', '#fff2d6'], phat_hed_truffle: ['#8a5838', '#ffd84a'], mango_sticky_rice: ['#fff8e6', '#ffc93b'], som_tam: ['#ff745c', '#74d678'],
    cha_yen: ['#d86c28', '#fff2dc'], khanom_khai: ['#e8a838', '#ffd870'], khai_cheese: ['#f0be40', '#ffe478'], khaopad_cheese: ['#e8b84a', '#fff0a0'],
  };
  function dishIcon(a, b) {
    const p = P(14, 12);
    p.ellipse(7.0, 8.2, 6.2, 3.2, '#ffffff');
    p.ellipse(7.0, 7.2, 4.6, 2.6, a);
    p.ellipse(7.8, 6.4, 2.0, 1.3, b);
    p.outline(LINE, 0.5);
    return p.c;
  }

  function all() {
    const out = {};
    for (const [k, fn] of Object.entries(TILES)) out['t_' + k] = fn();
    out.clinic = bldg(72, 56, '#ffffff', '#9be3b4');
    out.smithy = bldg(72, 56, '#e9e4f0', '#9a94b0');
    out.restaurant = bldg(72, 56, '#fff3e3', '#ffb38a');
    out.hut = bldg(56, 52, '#f1e0c0', '#8ec5ff');
    out.tent = bldg(64, 56, '#c7a3ec', '#a884d6');
    out.shrineSiamsi = bldg(48, 52, '#ff8f8f', '#ffcf4a');
    out.shrinePhosop = bldg(48, 52, '#fff3d6', '#9be38f');
    out.granary = bldg(24, 30, '#e9bd86', '#f5e3a1');
    out.treeDark = treeDark(); out.palm = palm();
    for (const n of ['anvil', 'shell', 'bed2', 'kitchen', 'ladderDown', 'chest', 'splash', 'bubbleBig']) out[n] = obj(n);
    // Procedural fallbacks so async ArtPack loading never leaves __MISSING textures (Fellow Engineer P0 #2)
    out.arena = bldg(72, 56, '#fff3e3', '#e86a6a');
    out.roo_fighter = P(24, 24).ellipse(12, 14, 7, 6, '#ffd84a', LINE, 0.6).c;
    for (const fg of ['hed_khon', 'hed_fang', 'hed_linzhi', 'truffle', 'bamboo', 'honey']) {
      out['forage_' + fg] = P(16, 16).ellipse(8, 10, 4.5, 4, '#f2c894', LINE, 0.5).c;
    }
    for (const ot of ['tree_mango', 'tree_durian', 'tree_mangosteen', 'tree_sapling']) out[ot] = treeDark();
    for (const r of ['stone', 'copper', 'silver', 'gold', 'gem']) out['rock_' + r] = rock(r);
    for (const [id, cfg] of Object.entries(PEOPLE)) for (const d of [0, 1, 2]) for (const f of [0, 1, 2, 3]) out[`p_${id}_${d}_${f}`] = person(cfg, d, f % 2);
    for (const t of Object.keys(SPCOL)) for (const st of [0, 1, 2]) for (const f of [0, 1]) out[`sp_${t}_${st}_${f}`] = spirit(t, st, f);
    for (const [k, col] of Object.entries(FISHCOL)) out['i_fish_' + k] = fishIcon(col, MPG.FISH[k].tier === 3);
    out.i_ore_copper = oreIcon('#e88e4a'); out.i_ore_silver = oreIcon('#eef3ff'); out.i_ore_gold = oreIcon('#ffd84a');
    out.i_stone = oreIcon('#c8c2d6'); out.i_gem_ruby = gemIcon('#ff5a7a'); out.i_gem_sapphire = gemIcon('#5a8aff'); out.i_gem_moon = gemIcon('#e8f0ff');
    for (const [k, [a, b]] of Object.entries(DISHCOL)) out['i_dish_' + k] = dishIcon(a, b);
    { const p = P(12, 12); p.ellipse(6, 7.2, 4.6, 4.2, '#fff6e6'); p.rrect(3.4, 2.0, 5.2, 2.8, 0.8, '#e9bd86'); p.dots('#ffffff', 5, 2, 0.5); p.outline(LINE, 0.5); out.i_rice = p.c; }
    { const p = P(12, 12); p.rrect(3.8, 4.2, 4.6, 6.8, 1.2, '#e85a6f'); p.rrect(4.8, 1.4, 2.6, 3.0, 0.6, '#ffffff'); p.outline(LINE, 0.5); out.i_seasoning = p.c; }
    { const p = P(12, 12); p.ellipse(6.0, 7.0, 3.8, 3.8, null, '#f5c230', 1.8); p.ellipse(6.0, 2.8, 2.0, 1.5, '#ffffff', '#8ab7ff', 0.4); p.outline(LINE, 0.45); out.i_ring = p.c; }
    { const p = P(16, 16); p.line(3.2, 13.5, 13.8, 2.4, '#bd8652', 1.6); p.line(13.8, 2.4, 13.8, 11.5, '#e8f0ff', 0.7); p.ellipse(13.8, 12.2, 1.6, 1.6, '#ff5a6e'); p.outline(LINE, 0.5); out.i_rod = p.c; }
    { const p = P(16, 16); p.rrect(6.8, 5.8, 2.4, 9.0, 0.8, '#c99360'); p.rrect(2.8, 2.0, 10.4, 4.2, 1.2, '#9d94ad'); p.rrect(2.8, 2.0, 10.4, 1.2, 0.6, '#d8d2e6'); p.outline(LINE, 0.5); out.i_hammer = p.c; }
    return out;
  }

  MPG.Sprites2 = { all, PEOPLE };
})(root);
  return {
    Sprites: _localMPG.Sprites,
    Sprites2: _localMPG.Sprites2,
  };
}
