/**
 * Cohesive Thai Countryside Trees & Environmental Storytelling Props (Phase 5.6.0).
 *
 * Rendered at native 4x world pixel density (matching INV_S = 0.25 used by all
 * buildings, shrines, NPCs, and atlas trees) with soft warm-brown outlines
 * (#5c3d28) and layered THAI_COZY_PALETTE shading so every Thai tree and prop
 * blends seamlessly with the hand-crafted farm & village artwork (~420 KB VRAM,
 * zero external downloads, Node-safe imports).
 */
import type Phaser from 'phaser';
import { THAI_COZY_PALETTE } from '../../assets/palette';

const FILTER_NEAREST = 1 as Phaser.Textures.FilterMode; // Phaser.Textures.FilterMode.NEAREST

export const THAI_TREE_KEYS = [
  'thai_ratchaphruek',
  'thai_flamboyant',
  'thai_raintree',
  'thai_bamboo',
  'thai_banana',
] as const;

export const THAI_PROP_KEYS = [
  'thai_dragon_jar',
  'thai_coop_basket',
  'thai_bamboo_bench',
  'thai_clothesline',
  'thai_herb_pots',
  'thai_soup_pot',
  'thai_garland_stand',
] as const;

export type ThaiNatureKey = (typeof THAI_TREE_KEYS)[number] | (typeof THAI_PROP_KEYS)[number];

/** Unified 0.25x scale parity with INV_S atlas sprites (zero blocky 8-bit mismatch). */
export const THAI_NATURE_SCALE: Readonly<Record<ThaiNatureKey, number>> = {
  thai_ratchaphruek: 0.25,
  thai_flamboyant: 0.25,
  thai_raintree: 0.28,
  thai_bamboo: 0.25,
  thai_banana: 0.25,
  thai_dragon_jar: 0.25,
  thai_coop_basket: 0.25,
  thai_bamboo_bench: 0.25,
  thai_clothesline: 0.25,
  thai_herb_pots: 0.25,
  thai_soup_pot: 0.25,
  thai_garland_stand: 0.25,
};

export function isThaiNatureKey(key: string): key is ThaiNatureKey {
  return key in THAI_NATURE_SCALE;
}

const OUTLINE = '#5c3d28'; // Warm painterly wood-brown outline matching shrines & trees

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, P: typeof THAI_COZY_PALETTE) => void
): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, w, h);
  if (!ct) return;
  const ctx = ct.getContext();
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);
  draw(ctx, THAI_COZY_PALETTE);
  ct.refresh();
  ct.setFilter(FILTER_NEAREST);
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string, lw = 2.2): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function roundBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, lw = 2): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/** Paint soft painterly foliage clusters matching the existing world_props tree aesthetic. */
function paintLeafCluster(
  ctx: CanvasRenderingContext2D,
  blobs: ReadonlyArray<readonly [number, number, number, number]>,
  dark: string,
  mid: string,
  light: string,
  hi: string
): void {
  // Soft warm outline silhouette behind canopy
  for (const [x, y, rx, ry] of blobs) {
    disc(ctx, x, y, rx + 2.4, ry + 2.4, OUTLINE);
  }
  // Base shadow layer
  for (const [x, y, rx, ry] of blobs) {
    disc(ctx, x, y + 2, rx, ry, dark);
  }
  // Mid foliage puffs
  for (const [x, y, rx, ry] of blobs) {
    disc(ctx, x, y - 1, rx * 0.9, ry * 0.86, mid);
  }
  // Sunlit upper puffs
  for (const [x, y, rx, ry] of blobs) {
    disc(ctx, x - rx * 0.14, y - ry * 0.24, rx * 0.62, ry * 0.56, light);
  }
  // Dappled leaf dots
  ctx.fillStyle = hi;
  for (const [x, y, rx, ry] of blobs) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + x * 0.1;
      const lx = x - rx * 0.2 + Math.cos(a) * rx * 0.42;
      const ly = y - ry * 0.25 + Math.sin(a) * ry * 0.32;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 3.2, 2.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintTrunk(ctx: CanvasRenderingContext2D, cx: number, topY: number, botY: number, topW: number, botW: number): void {
  ctx.beginPath();
  ctx.moveTo(cx - topW / 2, topY);
  ctx.quadraticCurveTo(cx - topW * 0.42, (topY + botY) * 0.5, cx - botW / 2 - 4, botY);
  ctx.quadraticCurveTo(cx, botY + 5, cx + botW / 2 + 4, botY);
  ctx.quadraticCurveTo(cx + topW * 0.42, (topY + botY) * 0.5, cx + topW / 2, topY);
  ctx.closePath();
  ctx.fillStyle = '#8b5e3c';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Warm sunlit left bark highlight & shadowed right bark edge
  ctx.beginPath();
  ctx.moveTo(cx - topW * 0.25, topY + 4);
  ctx.quadraticCurveTo(cx - topW * 0.2, (topY + botY) * 0.5, cx - botW * 0.28, botY - 4);
  ctx.strokeStyle = '#b48254';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + topW * 0.22, topY + 6);
  ctx.quadraticCurveTo(cx + topW * 0.18, (topY + botY) * 0.5, cx + botW * 0.25, botY - 5);
  ctx.strokeStyle = '#684128';
  ctx.lineWidth = 2.6;
  ctx.stroke();
}

export function ensureThaiNatureTextures(scene: Phaser.Scene): void {
  // 1) Golden Shower Tree (ต้นคูน / ราชพฤกษ์ดอกเหลือง) — 128x160 @ 0.25x = 32x40 world px
  makeCanvas(scene, 'thai_ratchaphruek', 128, 160, (ctx, P) => {
    paintTrunk(ctx, 64, 88, 152, 18, 26);
    paintLeafCluster(
      ctx,
      [
        [40, 74, 24, 19], [88, 74, 24, 19],
        [34, 52, 24, 20], [94, 52, 24, 20],
        [64, 42, 32, 25], [52, 64, 25, 20], [76, 64, 25, 20],
      ],
      '#4f7d3a', '#6ea24a', '#95c460', '#b8de78'
    );
    // Cascading golden flower chandeliers (ช่อดอกคูนห้อยระย้า)
    const racemes: ReadonlyArray<readonly [number, number, number]> = [
      [30, 62, 22], [44, 54, 28], [58, 48, 32], [72, 50, 30], [86, 56, 26], [98, 64, 20],
      [38, 76, 20], [64, 72, 24], [84, 76, 18],
    ];
    for (const [rx, ry, len] of racemes) {
      for (let t = 0; t < len; t += 5) {
        const w = Math.max(2.2, 5.2 - (t / len) * 2.8);
        const sway = Math.sin(t * 0.25 + rx) * 1.5;
        disc(ctx, rx + sway, ry + t, w + 0.8, w + 0.8, '#b87a1c');
        disc(ctx, rx + sway, ry + t - 0.5, w, w * 0.9, t % 10 === 0 ? '#ffe574' : P.marigold);
      }
    }
  });

  // 2) Flame Tree (ต้นหางนกยูงดอกแดงส้ม) — 132x160 @ 0.25x = 33x40 world px
  makeCanvas(scene, 'thai_flamboyant', 132, 160, (ctx, P) => {
    paintTrunk(ctx, 66, 90, 152, 18, 28);
    // Spreading umbrella crown with feathery green base and crimson-orange blooms
    paintLeafCluster(
      ctx,
      [
        [36, 70, 26, 16], [96, 70, 26, 16],
        [66, 66, 36, 19],
      ],
      '#477338', '#639447', '#86b559', '#a6cf70'
    );
    paintLeafCluster(
      ctx,
      [
        [30, 56, 22, 14], [102, 56, 22, 14],
        [52, 46, 25, 16], [80, 46, 25, 16],
        [66, 38, 26, 16], [66, 56, 28, 15],
      ],
      '#b83a24', '#e05832', '#f58442', P.marigold
    );
  });

  // 3) Grand Village Plaza Rain Tree (ต้นก้ามปูทรงร่มใหญ่) — 192x164 @ 0.28x = ~54x46 world px
  makeCanvas(scene, 'thai_raintree', 192, 164, (ctx) => {
    // Buttressed wide rain-tree trunk with spreading limbs
    paintTrunk(ctx, 96, 84, 156, 30, 46);
    ctx.strokeStyle = '#7c5032';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(86, 92); ctx.quadraticCurveTo(64, 78, 46, 74);
    ctx.moveTo(106, 92); ctx.quadraticCurveTo(128, 78, 146, 74);
    ctx.stroke();

    // Sweeping wide umbrella canopy (3-tier lush Thai greenery)
    paintLeafCluster(
      ctx,
      [
        [36, 74, 28, 18], [156, 74, 28, 18],
        [66, 68, 34, 22], [126, 68, 34, 22],
        [96, 62, 42, 24],
        [50, 50, 30, 20], [142, 50, 30, 20],
        [82, 40, 34, 22], [110, 40, 34, 22],
        [96, 32, 34, 20],
      ],
      '#3c6b36', '#568c44', '#7ab056', '#a4d172'
    );
    // Delicate pink powderpuff rain-tree blossoms (ดอกก้ามปูสีชมพูอ่อน)
    const puffs: ReadonlyArray<readonly [number, number]> = [
      [44, 52], [68, 38], [94, 28], [118, 36], [144, 50], [78, 56], [116, 54], [58, 66], [134, 66],
    ];
    for (const [px, py] of puffs) {
      disc(ctx, px, py, 5, 3.8, '#f08aa8');
      disc(ctx, px - 1, py - 1, 2.8, 2.2, '#ffd6e4');
    }
  });

  // 4) Bamboo Clump (กอไผ่ริมน้ำและชายป่า) — 100x148 @ 0.25x = 25x37 world px
  makeCanvas(scene, 'thai_bamboo', 100, 148, (ctx) => {
    const stalks: ReadonlyArray<readonly [number, number, number, number]> = [
      [26, 142, 18, 30], [42, 144, 38, 18], [58, 144, 62, 14], [74, 142, 82, 28],
    ];
    for (const [bx, by, tx, ty] of stalks) {
      // Soft brown-green outline
      ctx.strokeStyle = '#3f5a2c';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo((bx + tx) * 0.5 + 3, (by + ty) * 0.5, tx, ty);
      ctx.stroke();

      // Main bamboo culm fill
      ctx.strokeStyle = '#7bb04e';
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Warm sunlit culm highlight
      ctx.strokeStyle = '#a8d46e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx - 1.5, by - 2);
      ctx.quadraticCurveTo((bx + tx) * 0.5 + 1.5, (by + ty) * 0.5, tx - 1.5, ty + 2);
      ctx.stroke();

      // Bamboo joint rings (ปล้องไผ่)
      for (let j = 1; j <= 4; j++) {
        const t = j / 5;
        const jx = bx + (tx - bx) * t + 1.5 * Math.sin(t * Math.PI);
        const jy = by + (ty - by) * t;
        ctx.strokeStyle = '#eef4c0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(jx - 3.5, jy);
        ctx.lineTo(jx + 3.5, jy);
        ctx.stroke();
      }
    }
    // Delicate swaying bamboo leaf sprays
    const sprays: ReadonlyArray<readonly [number, number, number]> = [
      [18, 36, -0.6], [34, 22, -0.25], [50, 28, 0.2], [64, 18, 0.3], [82, 34, 0.65],
      [28, 62, -0.5], [70, 58, 0.55], [48, 48, 0.05],
    ];
    for (const [lx, ly, ang] of sprays) {
      for (let i = -1; i <= 1; i++) {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang + i * 0.42);
        ctx.beginPath();
        ctx.ellipse(9, 0, 12, 3.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#97c95c' : '#5e913e';
        ctx.fill();
        ctx.strokeStyle = '#3f5a2c';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
    }
  });

  // 5) Tropical Banana Tree with golden fruit bunch (ต้นกล้วย) — 112x136 @ 0.25x = 28x34 world px
  makeCanvas(scene, 'thai_banana', 112, 136, (ctx, P) => {
    // Layered green-sheathed banana pseudostem
    ctx.beginPath();
    ctx.moveTo(50, 56); ctx.lineTo(44, 128); ctx.quadraticCurveTo(56, 133, 68, 128); ctx.lineTo(62, 56);
    ctx.closePath();
    ctx.fillStyle = '#739e46';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#99c462';
    ctx.fillRect(50, 62, 6, 62);

    // Broad arching banana fronds (ใบตองโค้ง)
    const fronds: ReadonlyArray<readonly [number, number, number, number]> = [
      [56, 56, -2.55, 42], [56, 54, -2.0, 44], [56, 50, -1.55, 36],
      [56, 54, -1.05, 44], [56, 56, -0.52, 42], [56, 62, -0.18, 34], [56, 62, -2.92, 34],
    ];
    for (const [ox, oy, ang, len] of fronds) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(len * 0.56, 0, len * 0.54, 10.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5d9640';
      ctx.fill();
      ctx.strokeStyle = '#3c5a2c';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Sunlit upper blade half + center rib
      ctx.beginPath();
      ctx.ellipse(len * 0.54, -2.5, len * 0.44, 4.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#8ec458';
      ctx.fill();
      ctx.strokeStyle = '#cde688';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(4, 0); ctx.lineTo(len * 0.92, 0);
      ctx.stroke();
      ctx.restore();
    }
    // Hanging golden banana bunch + maroon banana blossom (เครือกล้วยและหัวปลี)
    roundBox(ctx, 64, 68, 16, 18, 6, P.marigold, OUTLINE, 2);
    ctx.strokeStyle = '#c48620';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(68, 72); ctx.lineTo(68, 83);
    ctx.moveTo(73, 72); ctx.lineTo(73, 83);
    ctx.moveTo(77, 73); ctx.lineTo(77, 82);
    ctx.stroke();
    disc(ctx, 72, 92, 4.8, 7.2, '#9e324a', OUTLINE, 1.8);
  });

  // 6) Glazed Dragon Water Jar + Bamboo Ladle (โอ่งมังกรรองน้ำฝน) — 80x88 @ 0.25x = 20x22 world px
  makeCanvas(scene, 'thai_dragon_jar', 80, 88, (ctx, P) => {
    // Wooden stand base
    roundBox(ctx, 18, 74, 44, 9, 3, '#8a5b38', OUTLINE, 2);
    // Round terracotta-glazed jar belly
    disc(ctx, 40, 48, 27, 28, '#9e542e', OUTLINE, 2.4);
    disc(ctx, 35, 43, 18, 20, '#bd6a38');
    disc(ctx, 30, 36, 8, 10, '#db8c52');
    // Golden painted dragon scroll motif across the belly
    ctx.strokeStyle = P.marigold;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(20, 50);
    ctx.bezierCurveTo(28, 38, 38, 58, 46, 46);
    ctx.bezierCurveTo(52, 38, 56, 52, 61, 48);
    ctx.stroke();
    // Rim + cool rainwater inside
    disc(ctx, 40, 22, 18, 7.5, '#7c3f20', OUTLINE, 2.2);
    disc(ctx, 40, 22, 13.5, 4.8, '#6eb8d4');
    disc(ctx, 36, 21, 5.5, 1.8, '#bae8f8');
    // Coconut-shell water ladle resting on rim
    ctx.strokeStyle = '#d4a362';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(46, 22); ctx.lineTo(66, 8);
    ctx.stroke();
    disc(ctx, 45, 22, 5.5, 4, '#6e4226', OUTLINE, 1.6);
  });

  // 7) Woven Bamboo Chicken Coop Basket (สุ่มไก่สานไม้ไผ่) — 88x80 @ 0.25x = 22x20 world px
  makeCanvas(scene, 'thai_coop_basket', 88, 80, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(30, 14);
    ctx.lineTo(58, 14);
    ctx.quadraticCurveTo(76, 44, 78, 72);
    ctx.quadraticCurveTo(44, 78, 10, 72);
    ctx.quadraticCurveTo(12, 44, 30, 14);
    ctx.closePath();
    ctx.fillStyle = '#cfa060';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Warm sunlit left side + shaded right side
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#e5be7e';
    ctx.fillRect(10, 12, 28, 66);
    ctx.fillStyle = '#b07e42';
    ctx.fillRect(54, 12, 26, 66);
    // Fine woven bamboo cross-slats
    ctx.strokeStyle = '#7a522a';
    ctx.lineWidth = 2;
    for (let y = 22; y <= 68; y += 8) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.quadraticCurveTo(44, y + 4, 80, y);
      ctx.stroke();
    }
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(44 + i * 4.5, 14);
      ctx.lineTo(44 + i * 10.5, 74);
      ctx.stroke();
    }
    ctx.restore();
    // Woven top hoop rim
    disc(ctx, 44, 15, 14.5, 4.5, '#8a5b32', OUTLINE, 2);
    disc(ctx, 44, 15, 9.5, 2.5, '#4c3220');
  });

  // 8) Interactive Shaded Bamboo Resting Bench (แคร่ไม้ไผ่ปูเสื่อ) — 132x84 @ 0.25x = 33x21 world px
  makeCanvas(scene, 'thai_bamboo_bench', 132, 84, (ctx) => {
    // Four sturdy bamboo legs + lower crossbar
    for (const lx of [18, 106, 28, 96]) {
      roundBox(ctx, lx, 44, 9, 34, 3, '#8b5e36', OUTLINE, 2);
    }
    roundBox(ctx, 20, 62, 92, 7, 3, '#a47244', OUTLINE, 1.8);

    // Slatted bamboo bench deck
    roundBox(ctx, 10, 22, 112, 32, 6, '#cfa062', OUTLINE, 2.4);
    for (let y = 27; y <= 49; y += 6) {
      ctx.strokeStyle = '#996a38';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(13, y); ctx.lineTo(119, y);
      ctx.stroke();
    }
    // Hand-woven Thai reed mat (เสื่อกกสีแดงทอง) + triangular khit pillow (หมอนขิต)
    roundBox(ctx, 32, 25, 58, 26, 3, '#c84b44', '#7a2c28', 1.8);
    ctx.fillStyle = '#f2c85b';
    ctx.fillRect(36, 28, 50, 3);
    ctx.fillRect(36, 45, 50, 3);
    ctx.fillStyle = '#e8785a';
    ctx.fillRect(38, 34, 46, 8);
    // Khit triangle pillow on right end
    ctx.beginPath();
    ctx.moveTo(92, 46); ctx.lineTo(103, 24); ctx.lineTo(114, 46);
    ctx.closePath();
    ctx.fillStyle = '#3f6e78';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f2c85b';
    ctx.fillRect(98, 37, 10, 4);
  });

  // 9) Village Laundry Clothesline (ราวตากผ้าบ้านสวน) — 136x104 @ 0.25x = 34x26 world px
  makeCanvas(scene, 'thai_clothesline', 136, 104, (ctx) => {
    // Bamboo poles
    roundBox(ctx, 12, 16, 8, 82, 3, '#a67b48', OUTLINE, 2);
    roundBox(ctx, 116, 16, 8, 82, 3, '#a67b48', OUTLINE, 2);
    // Sagging hemp line
    ctx.strokeStyle = '#7a5c3c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(16, 26); ctx.quadraticCurveTo(68, 38, 120, 26);
    ctx.stroke();
    // Hanging Thai farmer shirt, patterned sarong (ผ้าขาวม้า), and towel
    roundBox(ctx, 26, 30, 24, 34, 4, '#79b0d8', OUTLINE, 2);
    ctx.fillStyle = '#a4d2f0';
    ctx.fillRect(29, 33, 9, 26);
    roundBox(ctx, 56, 33, 24, 40, 4, '#e07a68', OUTLINE, 2);
    ctx.fillStyle = '#f8e6c8';
    ctx.fillRect(58, 42, 20, 4);
    ctx.fillRect(58, 54, 20, 4);
    ctx.fillRect(66, 35, 4, 36);
    roundBox(ctx, 86, 30, 22, 30, 4, '#f2d98d', OUTLINE, 2);
  });

  // 10) Thai Kitchen Herb Pots (กระถางกะเพรา พริก ตะไคร้) — 96x76 @ 0.25x = 24x19 world px
  makeCanvas(scene, 'thai_herb_pots', 96, 76, (ctx) => {
    const pots: ReadonlyArray<readonly [number, number, 'basil' | 'chili' | 'lemongrass']> = [
      [22, 54, 'basil'], [50, 58, 'chili'], [76, 52, 'lemongrass'],
    ];
    for (const [px, py, kind] of pots) {
      // Terracotta clay pot
      ctx.beginPath();
      ctx.moveTo(px - 11, py - 4); ctx.lineTo(px + 11, py - 4);
      ctx.lineTo(px + 8, py + 15); ctx.lineTo(px - 8, py + 15);
      ctx.closePath();
      ctx.fillStyle = '#c46b3e';
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.stroke();
      roundBox(ctx, px - 13, py - 9, 26, 6, 2, '#d88250', OUTLINE, 1.8);

      if (kind === 'basil') {
        paintLeafCluster(ctx, [[px - 5, py - 18, 9, 8], [px + 5, py - 17, 9, 8], [px, py - 24, 10, 8]], '#467d38', '#68a64c', '#8dc966', '#b2e286');
      } else if (kind === 'chili') {
        paintLeafCluster(ctx, [[px - 4, py - 19, 9, 8], [px + 5, py - 18, 9, 8], [px, py - 25, 9, 8]], '#3e7334', '#5c9844', '#82bd5c', '#a8d87a');
        // Bright red bird's-eye chilies
        disc(ctx, px - 6, py - 17, 2.5, 4.5, '#e04238', OUTLINE, 1.2);
        disc(ctx, px + 5, py - 20, 2.5, 4.5, '#e04238', OUTLINE, 1.2);
        disc(ctx, px + 1, py - 14, 2.3, 4.2, '#f06238', OUTLINE, 1.2);
      } else {
        // Tall slender lemongrass blades
        for (let i = -2; i <= 2; i++) {
          ctx.strokeStyle = i % 2 === 0 ? '#8ac458' : '#58943c';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px + i * 2, py - 8);
          ctx.quadraticCurveTo(px + i * 5, py - 24, px + i * 8, py - 34 + Math.abs(i) * 3);
          ctx.stroke();
        }
      }
    }
  });

  // 11) Maprang's Charcoal Stove & Tom-Yum Broth Pot (เตาถ่านหม้อซุปต้มยำ) — 88x96 @ 0.25x = 22x24 world px
  makeCanvas(scene, 'thai_soup_pot', 88, 96, (ctx) => {
    // Traditional Thai terracotta charcoal stove (เตาอั้งโล่)
    roundBox(ctx, 20, 48, 48, 40, 8, '#b5633c', OUTLINE, 2.4);
    roundBox(ctx, 24, 52, 16, 32, 4, '#cc7c50');
    // Glowing ember vent at front
    roundBox(ctx, 32, 64, 24, 16, 5, '#4a2618', OUTLINE, 2);
    disc(ctx, 44, 73, 9, 5, '#f0682c');
    disc(ctx, 44, 73, 5, 3, '#ffd258');

    // Simmering brass/steel tom-yum broth pot on top
    roundBox(ctx, 18, 22, 52, 32, 8, '#c8beb2', OUTLINE, 2.4);
    roundBox(ctx, 22, 26, 16, 24, 4, '#e8e0d6');
    // Handles
    roundBox(ctx, 10, 30, 8, 8, 3, '#7a6e66', OUTLINE, 1.8);
    roundBox(ctx, 70, 30, 8, 8, 3, '#7a6e66', OUTLINE, 1.8);
    // Rich orange tom-yum soup surface with herbs
    disc(ctx, 44, 24, 23, 8, '#8a7e76', OUTLINE, 2);
    disc(ctx, 44, 24, 19, 5.5, '#e86f34');
    disc(ctx, 38, 23, 4, 2, '#6eb854');
    disc(ctx, 50, 25, 3.5, 2, '#f8d268');
    // Brass soup ladle sticking out
    ctx.strokeStyle = '#d8a648';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(52, 23); ctx.lineTo(66, 6);
    ctx.stroke();
  });

  // 12) Marigold Shrine Garland Stand (เสาพวงมาลัยดาวเรือง) — 84x112 @ 0.25x = 21x28 world px
  makeCanvas(scene, 'thai_garland_stand', 84, 112, (ctx, P) => {
    // Carved teak post + stepped base
    roundBox(ctx, 24, 96, 36, 10, 3, '#8c5a34', OUTLINE, 2.2);
    roundBox(ctx, 37, 20, 10, 78, 3, '#a46c3e', OUTLINE, 2.2);
    // Crossbar & Thai finial rooflet
    roundBox(ctx, 14, 26, 56, 8, 3, '#b87c48', OUTLINE, 2.2);
    ctx.beginPath();
    ctx.moveTo(42, 8); ctx.lineTo(54, 22); ctx.lineTo(30, 22);
    ctx.closePath();
    ctx.fillStyle = P.marigold;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Hanging marigold garlands (พวงมาลัยดาวเรืองสีทอง-ส้ม)
    for (const gx of [24, 42, 60]) {
      for (let i = 0; i < 6; i++) {
        const gy = 38 + i * 7.5;
        disc(ctx, gx, gy, 5.2, 4.4, i % 2 === 0 ? '#f59c24' : '#ffcf40', '#965418', 1.4);
      }
      // Jasmine white tassel tip
      disc(ctx, gx, 85, 3.5, 4.5, '#fff6e0', OUTLINE, 1.3);
    }
  });
}
