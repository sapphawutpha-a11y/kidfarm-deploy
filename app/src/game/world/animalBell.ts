/* Animal Bell Tool Visuals & Overhead Half/Full/Empty Heart Indicators (Phase 5.0).
 * Ports v4.36 game14.js:136-193 + game15.js:57-66 + game16.js:212-229. */
import type Phaser from 'phaser';
import { addImg, applyTex, hasFrame } from '../../assets';
import { aliveAnimals, BALANCE, loveLevel, type GameState, type PetKind } from '../../core';

export interface BellTarget {
  sp: Phaser.GameObjects.Image;
  kind: 'chicken' | 'animal' | PetKind;
  entityId: number | string;
  loved: boolean;
}

function drawHeartCanvas(scene: Phaser.Scene, key: string, mode: 'full' | 'half' | 'empty'): string {
  if (hasFrame(scene, key)) return key;
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 44;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return key;
  const path = () => {
    g.beginPath();
    g.moveTo(24, 40);
    g.bezierCurveTo(4, 26, 2, 12, 12, 6);
    g.bezierCurveTo(19, 2, 24, 8, 24, 12);
    g.bezierCurveTo(24, 8, 29, 2, 36, 6);
    g.bezierCurveTo(46, 12, 44, 26, 24, 40);
    g.closePath();
  };
  path();
  g.lineWidth = 6;
  g.strokeStyle = '#ffffff';
  g.stroke();
  path();
  g.fillStyle = mode === 'full' ? '#ff4f86' : 'rgba(255,255,255,0.55)';
  g.fill();
  if (mode === 'half') {
    g.save();
    path();
    g.clip();
    g.fillStyle = '#ff4f86';
    g.fillRect(0, 0, 24, 44);
    g.restore();
  }
  path();
  g.lineWidth = 3;
  g.strokeStyle = mode === 'empty' ? '#8a6a7a' : '#b8285a';
  g.setLineDash(mode === 'empty' ? [5, 3] : []);
  g.stroke();
  if (mode === 'full') {
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath();
    g.ellipse(15, 13, 4, 3, -0.6, 0, Math.PI * 2);
    g.fill();
  }
  scene.textures.addCanvas(key, c);
  return key;
}

function drawBrushBadgeCanvas(scene: Phaser.Scene, key: string, clean: boolean): string {
  if (hasFrame(scene, key)) return key;
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return key;
  // Circular badge matching heart badge readability
  g.beginPath();
  g.arc(24, 24, 19, 0, Math.PI * 2);
  g.lineWidth = 5;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = clean ? '#45c4b0' : 'rgba(255,248,236,0.92)';
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = clean ? '#1c7c6e' : '#b86828';
  g.setLineDash(clean ? [] : [5, 3]);
  g.stroke();
  g.setLineDash([]);
  if (clean) {
    // Crisp 4-point white/gold sparkle for brushed-clean animal
    g.fillStyle = '#fff9c4';
    g.beginPath();
    g.moveTo(24, 9);
    g.quadraticCurveTo(25, 22, 37, 24);
    g.quadraticCurveTo(25, 26, 24, 39);
    g.quadraticCurveTo(23, 26, 11, 24);
    g.quadraticCurveTo(23, 22, 24, 9);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(33, 15, 2.5, 0, Math.PI * 2);
    g.fill();
  } else {
    // Simple brush silhouette + amber alert dot for unbrushed animal
    g.fillStyle = '#8b572a';
    g.beginPath();
    g.roundRect(13, 14, 22, 10, 4);
    g.fill();
    g.fillStyle = '#d9a066';
    for (let x = 15; x <= 31; x += 4) {
      g.fillRect(x, 24, 2.6, 10);
    }
    g.fillStyle = '#e0533c';
    g.beginPath();
    g.arc(35, 13, 4.5, 0, Math.PI * 2);
    g.fill();
  }
  scene.textures.addCanvas(key, c);
  return key;
}

export class AnimalBellSystem {
  private until = 0;
  private mode: 'love' | 'brush' = 'love';
  private list: BellTarget[] = [];
  private hearts: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene) {}

  private texFor(lv: 0 | 0.5 | 1): string {
    if (lv >= 1) return drawHeartCanvas(this.scene, 'heart420_full', 'full');
    if (lv > 0) return drawHeartCanvas(this.scene, 'heart422_half', 'half');
    return drawHeartCanvas(this.scene, 'heart420_empty', 'empty');
  }

  private levelOf(s: GameState, o: BellTarget): 0 | 0.5 | 1 {
    if (o.kind === 'chicken') return loveLevel.chicken(s.chickens.find(x => x.id === o.entityId));
    if (o.kind === 'animal') return loveLevel.animal(aliveAnimals(s).find(x => x.id === o.entityId));
    return loveLevel.pet(s, o.kind);
  }

  private brushTexFor(clean: boolean): string {
    return drawBrushBadgeCanvas(this.scene, clean ? 'brush506_clean' : 'brush506_dirty', clean);
  }

  private brushedOf(s: GameState, o: BellTarget): boolean {
    if (o.kind !== 'animal') return true;
    return !!aliveAnimals(s).find(x => x.id === o.entityId)?.brushedToday;
  }

  showBrushStatus(s: GameState, targets: BellTarget[], nowMs: number): { n: number; clean: number } {
    const sec = BALANCE.P420.BELL_SECONDS;
    this.clear();
    this.mode = 'brush';
    this.until = nowMs + sec * 1000;
    this.list = targets;
    let cleanCount = 0;
    for (const o of targets) {
      const clean = this.brushedOf(s, o);
      o.loved = clean;
      if (clean) cleanCount++;
      const key = this.brushTexFor(clean);
      const h = addImg(this.scene, o.sp.x, o.sp.y - 34, key).setScale(0.24).setDepth(150000);
      this.hearts.push(h);
    }
    return { n: targets.length, clean: cleanCount };
  }

  ring(
    s: GameState,
    px: number,
    py: number,
    targets: BellTarget[],
    nowMs: number,
    onSummon: (t: BellTarget, tx: number, ty: number, sec: number) => void
  ): { n: number; loved: number } {
    const sec = BALANCE.P420.BELL_SECONDS;
    this.clear();
    this.mode = 'love';
    this.until = nowMs + sec * 1000;
    this.list = targets;
    let idx = 0;
    for (const o of targets) {
      const lv = this.levelOf(s, o);
      o.loved = lv >= 1;
      // v4.36 game15.js: ONLY un-loved animals walk to the player; loved ones keep their spot & still show full heart!
      if (!o.loved) {
        const ang = (idx / Math.max(1, targets.length)) * Math.PI * 2;
        const r = 18 + (idx % 3) * 9;
        onSummon(o, px + Math.cos(ang) * r, py + Math.sin(ang) * r * 0.7, sec);
        idx++;
      }
      const key = this.texFor(lv);
      const h = addImg(this.scene, o.sp.x, o.sp.y - 24, key).setScale(0.2).setDepth(150000);
      this.hearts.push(h);
    }
    const loved = targets.filter(t => t.loved).length;
    return { n: targets.length, loved };
  }

  update(s: GameState, nowMs: number): void {
    if (!this.hearts.length) return;
    if (nowMs > this.until) {
      this.clear();
      return;
    }
    this.list.forEach((o, i) => {
      const h = this.hearts[i];
      if (!h) return;
      const key = this.mode === 'brush'
        ? this.brushTexFor(this.brushedOf(s, o))
        : this.texFor(this.levelOf(s, o));
      applyTex(this.scene, h, key);
      const tall = o.kind === 'animal' ? 34 : o.kind === 'chicken' ? 20 : 22;
      h.setPosition(o.sp.x, o.sp.y - tall - Math.sin(nowMs / 260 + i) * 1.2).setVisible(o.sp.visible);
    });
  }

  clear(): void {
    for (const h of this.hearts) h.destroy();
    this.hearts = [];
    this.list = [];
    this.until = 0;
  }
}
