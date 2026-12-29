/* Phase 5.0 Encyclopedia & Compendium Detail Data (ported from Phase 4.36 panels.js / panels3.js / game5.js).
 * Preserves Bug #10 fix: reads NPCS[id].holiday & NPC_HOURS dynamically from src/core/data/npcs.ts. */
import {
  BREEDS,
  CRAFT,
  CRAFT_CATS,
  CROPS,
  FISH,
  FORAGE,
  MATERIALS,
  NPC_HOURS,
  NPC_IDS,
  NPCS,
  ORCHARD_TREES,
  PETS,
  PHA_PREF,
  RECIPES,
  ROCKS,
  SPIRITS,
  SPIRIT_TYPES,
  TOOL_UPGRADE,
  craftStatus,
  type AllNpcId,
  type GameState,
  type NpcId,
} from '../core';
import { itemIconSrc } from '../assets';
import { isThai, itemName, raw, t, tList, getLang } from '../i18n';
import { esc } from './dom';

export interface GuideKvSection {
  tab: string;
  heading: string;
  kind: 'kv';
  items: Array<[string, string]>;
}

export interface GuideTblSection {
  tab: string;
  heading: string;
  kind: 'tbl';
  cols: string[];
  rows: string[][];
}

export type GuideSection = GuideKvSection | GuideTblSection;

export const GUIDE_TABS: readonly string[] = [
  'controls',
  'map',
  'chickens',
  'crops',
  'village',
  'spirits',
  'fish',
  'mine',
  'cooking',
  'craftbook',
  'activities',
];

function pairList(key: string): Array<[string, string]> {
  const v = raw(key, getLang()) ?? raw(key, 'th');
  if (!Array.isArray(v)) return [];
  return v
    .filter((row): row is unknown[] => Array.isArray(row) && row.length >= 2)
    .map(row => [String(row[0] ?? ''), String(row[1] ?? '')]);
}

function rowList(key: string): string[][] {
  const v = raw(key, getLang()) ?? raw(key, 'th');
  if (!Array.isArray(v)) return [];
  return v
    .filter((row): row is unknown[] => Array.isArray(row))
    .map(row => row.map(c => String(c ?? '')));
}

function fmtSeasons(arr: readonly number[] | undefined): string {
  const th = isThai();
  const snList = tList('seasons');
  if (!arr || arr.length >= 4) return th ? 'ทุกฤดู' : 'All seasons';
  return arr.map(i => snList[i] ?? '').join(', ');
}

function fmtPref(k: string): string {
  const th = isThai();
  if (k === 'eggA') return t('ing.eggA');
  if (k === 'eggS') return th ? 'ไข่เกรด S' : 'Grade S egg';
  if (k === 'fishRare') return th ? 'ปลาหายาก' : 'Rare fish';
  if (k === 'gem') return th ? 'อัญมณีทุกชนิด' : 'Any gem';
  if (k === 'ore') return th ? 'แร่ทุกชนิด' : 'Any ore';
  if (k === 'crop') return th ? 'ผักทุกชนิด' : 'Any crop';
  const it = t(`items.${k}`);
  if (it !== `items.${k}`) return it;
  const fv = t(`fav.${k}`);
  if (fv !== `fav.${k}`) return fv;
  return k;
}

export function buildEncyclopedia(): GuideSection[] {
  const th = isThai();
  const wdList = tList('weekday');
  const secs: GuideSection[] = [];
  const addKv = (tab: string, heading: string, items: Array<[string, string]>) =>
    secs.push({ tab, heading, kind: 'kv', items });
  const addTbl = (tab: string, heading: string, cols: string[], rows: string[][]) =>
    secs.push({ tab, heading, kind: 'tbl', cols, rows });

  addKv('controls', t('enc.h.ctrl'), pairList('enc.controls'));
  addTbl(
    'map',
    t('enc.h.map_farm'),
    th ? ['สถานที่', 'สิ่งที่ทำได้', 'เวลา'] : ['Place', 'Features', 'Hours'],
    rowList('enc.map_farm')
  );
  addTbl(
    'map',
    t('enc.h.map_village'),
    th ? ['สถานที่', 'สิ่งที่ทำได้', 'เวลา'] : ['Place', 'Features', 'Hours'],
    rowList('enc.map_village')
  );
  addTbl(
    'map',
    t('enc.h.map_east_south'),
    th ? ['สถานที่', 'สิ่งที่ทำได้', 'เวลา'] : ['Place', 'Features', 'Hours'],
    rowList('enc.map_east_south')
  );

  addTbl(
    'chickens',
    t('enc.h.breeds'),
    th
      ? ['พันธุ์', 'ซื้อ', 'ราคาไข่ฐาน', 'อัตราไข่', 'อายุ']
      : ['Breed', 'Buy', 'Base Egg', 'Lay Rate', 'Life'],
    Object.entries(BREEDS).map(([b, d]) => [
      t(`breeds.${b}`),
      d.shop ? `${d.price.toLocaleString()} ${th ? 'บาท' : 'THB'}` : b === 'golden' ? (th ? 'ฟักไข่ทองคำ' : 'Hatch Golden Egg') : '-',
      `${d.egg} ${th ? 'บาท' : 'THB'}`,
      `${Math.round(d.layRate * 100)}%`,
      th ? `${d.life} วัน` : `${d.life}d`,
    ])
  );
  addKv('chickens', t('enc.h.chicken_rules'), pairList('enc.chicken_rules'));
  addTbl(
    'chickens',
    t('enc.h.pets'),
    th ? ['สัตว์เลี้ยง', 'ราคา', 'ความสามารถ'] : ['Pet', 'Price', 'Effect'],
    Object.entries(PETS).map(([k, d]) => [
      t(`pets.${k}_name`),
      `${d.price.toLocaleString()} ${th ? 'บาท' : 'THB'}`,
      t(`pets.${k}_desc`),
    ])
  );

  addTbl(
    'crops',
    t('enc.h.crops_tbl'),
    th ? ['พืช', 'ฤดู', 'โต', 'เมล็ด/ขาย', 'หมายเหตุ'] : ['Crop', 'Seasons', 'Days', 'Seed/Sell', 'Notes'],
    Object.entries(CROPS).map(([id, d]) => [
      t(`crops.${id}`),
      fmtSeasons(d.seasons),
      `${d.days}d`,
      `${d.seed} / ${d.sell} ${th ? 'บาท' : 'THB'}`,
      d.regrow ? t('guide.crops_regrow', { d: d.regrow }) : t('guide.crops_once'),
    ])
  );
  addTbl(
    'crops',
    t('enc.h.orchard_tbl'),
    th ? ['ต้นผลไม้', 'ค่ากล้า', 'โต/ออกซ้ำ', 'ผลผลิต', 'ราคา/ลูก'] : ['Tree', 'Sapling', 'Grow/Regrow', 'Yield', 'Price'],
    Object.entries(ORCHARD_TREES).map(([id, d]) => [
      t(`orchard_trees.${id}`),
      `${d.cost} ${th ? 'บาท' : 'THB'}`,
      `${d.growDays}d / ${d.fruitDays}d`,
      `${d.qty[0]}–${d.qty[1]}`,
      `${(FORAGE as Record<string, { price?: number }>)[id]?.price ?? 0} ${th ? 'บาท' : 'THB'}`,
    ])
  );
  addTbl(
    'crops',
    t('enc.h.forage_tbl'),
    th ? ['ของป่า/ผลผลิต', 'ฤดู', 'ฟื้นแรง', 'ราคาขาย'] : ['Forage', 'Seasons', 'Stamina', 'Sell'],
    Object.entries(FORAGE).map(([id, d]) => [
      t(`items.forage_${id}`),
      fmtSeasons(d.seasons),
      `+${d.stamina}`,
      `${d.price} ${th ? 'บาท' : 'THB'}`,
    ])
  );

  const strollMap: Record<string, string> = {
    plaza: th ? 'ลานหมู่บ้าน' : 'Village plaza',
    plaza2: th ? 'ลานกลาง' : 'Town square',
    beach: th ? 'ชายหาดใต้' : 'South beach',
    pond: th ? 'บ่อน้ำฟาร์ม' : 'Farm pond',
    shrine: th ? 'ศาลเซียมซี' : 'Siamsi shrine',
    phosop_work: th ? 'ศาลป่า' : 'Forest shrine',
  };
  const allNpcIds: AllNpcId[] = ['pha', ...NPC_IDS];
  addTbl(
    'village',
    t('enc.h.npc_tbl'),
    th ? ['ชื่อ (ตำแหน่ง)', 'เวลาทำการ / วันหยุด', 'เดินเล่น', 'ชอบมาก / ไม่ชอบ'] : ['Name (Role)', 'Hours / Day Off', 'Stroll', 'Loves / Dislikes'],
    allNpcIds.map(id => {
      const npc = id === 'pha' ? null : NPCS[id as NpcId];
      const holiday = npc ? npc.holiday : -1;
      const hrsPair = NPC_HOURS[id];
      const hrs =
        id === 'pha'
          ? th ? '08:00–18:00 ทุกวัน' : '08:00–18:00 Daily'
          : id === 'phosop'
            ? th ? 'ตลอดวัน' : 'All day'
            : `${hrsPair[0]}–${hrsPair[1]} (${holiday >= 0 ? wdList[holiday] ?? '' : th ? 'ทุกวัน' : 'daily'})`;
      const loves = ((id === 'pha' ? PHA_PREF.loved : npc?.loved) ?? []).map(fmtPref).join(', ');
      const hates = ((id === 'pha' ? PHA_PREF.disliked : npc?.disliked) ?? []).map(fmtPref).join(', ');
      const stroll = id === 'pha' ? strollMap.plaza : strollMap[npc?.leisure ?? 'plaza'] ?? '-';
      return [`${t(`npc.${id}`)} (${t(`role.${id}`)})`, hrs, stroll, `${loves} | ${hates}`];
    })
  );
  addKv('village', t('enc.h.village_rules'), pairList('enc.village_rules'));

  addTbl(
    'spirits',
    t('enc.h.spirit_tbl'),
    th ? ['ชนิดภูติ', 'พละกำลัง', 'ของโปรด', 'งานที่ทำได้'] : ['Sprite', 'Power', 'Favorites', 'Jobs'],
    SPIRIT_TYPES.map(ty => [
      t(`sp.${ty}`),
      `×${SPIRITS[ty].strength}`,
      SPIRITS[ty].fav.map(fmtPref).join(', '),
      t(`sp_role.${ty}`),
    ])
  );
  addKv('spirits', t('enc.h.spirit_rules'), pairList('enc.spirit_rules'));

  const wMap: Record<string, string> = {
    pond: th ? 'บ่อน้ำฟาร์ม' : 'Farm Pond',
    river: th ? 'แม่น้ำ' : 'River',
    sea: th ? 'ทะเล' : 'Sea',
  };
  addTbl(
    'fish',
    t('enc.h.fish_tbl'),
    th ? ['ชื่อปลา', 'แหล่งตก', 'ฤดู', 'ระดับ', 'ราคา / ลุงต้น+10%'] : ['Fish', 'Where', 'Seasons', 'Tier', 'Sell / Ton+10%'],
    Object.entries(FISH).map(([id, d]) => [
      t(`items.fish_${id}`),
      d.where.map(w => wMap[w] ?? w).join('/'),
      fmtSeasons(d.seasons),
      `T${d.tier}`,
      `${d.price} / ${Math.round(d.price * 1.1)} ${th ? 'บาท' : 'THB'}`,
    ])
  );

  addTbl(
    'mine',
    t('enc.h.mine_tbl'),
    th ? ['แร่ / อัญมณี', 'ชั้นที่เริ่มพบ', 'ราคาขาย'] : ['Ore / Gem', 'Min Floor', 'Sell'],
    [
      ...Object.entries(ROCKS)
        .filter(([k]) => k !== 'gem')
        .map(([, d]) => [
          t(`items.${d.drop}`),
          th ? `ชั้น ${d.minFloor}+` : `F${d.minFloor}+`,
          `${MATERIALS[d.drop] ?? 0} ${th ? 'บาท' : 'THB'}`,
        ]),
      ...['gem_ruby', 'gem_sapphire', 'gem_moon'].map(g => [
        t(`items.${g}`),
        th ? 'ชั้น 8+' : 'F8+',
        `${MATERIALS[g] ?? 0} ${th ? 'บาท' : 'THB'}`,
      ]),
    ]
  );
  const lvNames = tList('tool_lv');
  addTbl(
    'mine',
    t('enc.h.upgrade_tbl'),
    th ? ['ขั้น', 'แร่ที่ใช้', 'ค่าตีเหล็ก', 'ผล'] : ['Tier', 'Ore Needed', 'Cost', 'Bonus'],
    TOOL_UPGRADE.slice(1)
      .filter((u): u is NonNullable<typeof u> => u !== null)
      .map((u, idx) => [
        lvNames[idx + 1] ?? `Lv${idx + 1}`,
        `${t(`items.${u.ore}`)} ×${u.n}`,
        `${u.money.toLocaleString()} ${th ? 'บาท' : 'THB'}`,
        th ? 'ขุด/รดกว้างขึ้น · ใช้แรงลดลง' : 'Wider range & lower stamina cost',
      ])
  );

  const fmtIng = (ing: Record<string, number>) =>
    Object.entries(ing)
      .map(([k, n]) => {
        const iv = t(`ing.${k}`);
        return `${iv !== `ing.${k}` ? iv : t(`items.${k}`)}×${n}`;
      })
      .join(' + ');
  addTbl(
    'cooking',
    t('enc.h.cook_tbl'),
    th ? ['เมนู', 'วัตถุดิบ', 'ปลดล็อก', 'ฟื้นแรง/ขาย'] : ['Dish', 'Ingredients', 'Unlock', 'Stamina/Sell'],
    Object.entries(RECIPES).map(([id, d]) => [
      t(`items.dish_${id}`),
      fmtIng(d.ing),
      d.learn === 0
        ? th ? 'เริ่มต้น' : 'Starter'
        : d.learn >= 99
          ? th ? 'สูตรพิเศษ/ป่า' : 'Special/Forest'
          : th ? `มะปราง ${d.learn}♥` : `Maprang ${d.learn}♥`,
      `+${d.stamina} / ${d.sell} ${th ? 'บาท' : 'THB'}`,
    ])
  );

  addTbl(
    'activities',
    t('enc.h.luck_tbl'),
    th ? ['ระดับดวง', 'ผลต่อการเล่น'] : ['Luck Level', 'Effects'],
    rowList('enc.luck_tbl')
  );
  addKv('activities', t('enc.h.events_tbl'), pairList('enc.events_tbl'));
  return secs;
}

export function craftBookHTML(s: GameState): string {
  const th = isThai();
  const tokLabel = (tok: string): string => {
    const k = t(`p34.tok.${tok}`);
    return k !== `p34.tok.${tok}` ? k : itemName(tok);
  };
  return (
    `<p class="note">${esc(t('p34.book_intro'))}</p>` +
    CRAFT_CATS.map(cat => {
      const catLabel = t(`p34.cats.${cat}`);
      const rows = Object.entries(CRAFT)
        .filter(([, r]) => r.cat === cat)
        .map(([id, r]) => {
          const st = craftStatus(s, id);
          const ing =
            Object.entries(r.ing)
              .map(([tok, n]) => `${esc(tokLabel(tok))} ×${n}`)
              .join(' + ') + (r.money ? ` + ${r.money.toLocaleString()} ${th ? 'บาท' : 'THB'}` : '');
          const ic = itemIconSrc(id);
          const eff = t(`p34.eff.${id}`);
          const hint = t(`p34.hint.${r.hint}`);
          return `<div class="book-row ${st.unlocked ? '' : 'locked'}">
            ${ic ? `<img class="ic" src="${ic}" alt="">` : ''}
            <div class="grow">
              <b>${esc(itemName(id))}</b> ${st.unlocked ? '' : `<span class="tag lock">${th ? 'ล็อก' : 'Locked'}</span>`}
              <div class="sub">${ing} · ${esc(r.days ? t('p34.craft_days', { d: r.days }) : t('p34.craft_now'))}</div>
              ${eff !== `p34.eff.${id}` ? `<div class="sub"><b>${esc(t('p34.book_effect'))}:</b> ${esc(eff)}</div>` : ''}
              ${hint !== `p34.hint.${r.hint}` ? `<div class="sub"><b>${esc(t('p34.book_unlock'))}:</b> ${esc(hint)}</div>` : ''}
            </div>
          </div>`;
        })
        .join('');
      return `<h3 class="book-h">${esc(catLabel !== `p34.cats.${cat}` ? catLabel : cat)}</h3>${rows}`;
    }).join('')
  );
}

export function describeCompItem(key: string, tabId: string): { where: string; season: string; tip: string } {
  const th = isThai();
  if (key.startsWith('fish_')) {
    const fd = FISH[key.slice(5) as keyof typeof FISH];
    if (fd) {
      const wMap: Record<string, string> = {
        pond: th ? 'บ่อน้ำฟาร์ม' : 'Farm pond',
        river: th ? 'แม่น้ำหมู่บ้าน' : 'Village river',
        sea: th ? 'ทะเลชายหาด' : 'Beach sea',
        deep_sea: th ? 'ทะเลน้ำลึก' : 'Deep sea',
      };
      const where = fd.where.map(w => wMap[w] ?? w).join(' / ');
      const tier = fd.tier >= 3 ? (th ? 'ปลาตำนาน' : 'Legendary') : fd.tier === 2 ? (th ? 'ปลาหายาก' : 'Rare') : th ? 'ปลาทั่วไป' : 'Common';
      return {
        where,
        season: fmtSeasons(fd.seasons),
        tip: `${tier} (${th ? `ใช้เบ็ดตกปลาที่ ${where}` : `Fish at ${where}`})`,
      };
    }
  }
  if (key.startsWith('crop_')) {
    const cd = CROPS[key.slice(5) as keyof typeof CROPS];
    if (cd) {
      return {
        where: th ? 'แปลงผักหน้าฟาร์ม' : 'Farm crop plots',
        season: fmtSeasons(cd.seasons),
        tip: th
          ? `ซื้อเมล็ดที่ร้านยายผา · โตเต็มที่ใน ${cd.days} วัน`
          : `Buy seeds at Grandma Pha's · ready in ${cd.days} days`,
      };
    }
  }
  if (key.startsWith('egg')) {
    const tips: Record<string, string> = {
      eggC: th ? 'เก็บจากแม่ไก่ทั่วไปในเล้าไก่' : 'Collect from any hen in the coop',
      eggB: th ? 'เลี้ยงไก่ความสนิท 3+ หัวใจและให้อาหารทุกวัน' : 'Hens with 3+ hearts, fed daily',
      eggA: th ? 'เลี้ยงไก่ความสนิท 6+ หัวใจ ในเล้าสะอาด' : 'Hens with 6+ hearts in a clean coop',
      eggS: th ? 'แม่ไก่ความสนิท 8+ หัวใจ หรือพันธุ์ดีเยี่ยม' : 'Hens with 8+ hearts or top breeds',
      eggG: th ? 'ไข่ทองคำหายากจากแม่ไก่พันธุ์ทองคำ' : 'Rare: golden hens',
    };
    return {
      where: th ? 'รังไข่ในเล้าไก่' : 'Coop nests',
      season: th ? 'ทุกฤดู' : 'All seasons',
      tip: tips[key] ?? t('comp_hints.eggs'),
    };
  }
  if (key.startsWith('forage_')) {
    const fid = key.slice(7);
    if (['mango', 'durian', 'mangosteen'].includes(fid)) {
      return {
        where: th ? 'สวนผลไม้ในฟาร์ม & ป่าตะวันออก' : 'Farm orchard & East Forest',
        season: th ? 'ทุกฤดู' : 'All seasons',
        tip: th ? 'ปลูกต้นไม้ในแปลงสวนผลไม้เพื่อเก็บผลสดซ้ำได้' : 'Plant trees in orchard for repeat harvests',
      };
    }
    return {
      where: th ? 'ป่าตะวันออก & ริมหมู่บ้าน' : 'East Forest & village edge',
      season: th ? 'เปลี่ยนตามฤดูกาล' : 'Changes by season',
      tip: th ? 'เก็บของป่าตามฤดูกาล กินเพิ่มพลังหรือขายได้' : 'Forage seasonal goods; eat or sell',
    };
  }
  if (key === 'stone' || key.startsWith('ore_') || key.startsWith('gem_')) {
    const depth =
      key === 'stone' || key === 'ore_copper'
        ? th ? 'ชั้น 1–5' : 'floors 1–5'
        : key === 'ore_silver' || key === 'gem_ruby'
          ? th ? 'ชั้น 4–8' : 'floors 4–8'
          : th ? 'ชั้นลึก 7–10' : 'deep floors 7–10';
    return {
      where: th ? `เหมืองแร่ด้านเหนือ (${depth})` : `North mine (${depth})`,
      season: th ? 'ทุกฤดู' : 'All seasons',
      tip: th ? 'ใช้ค้อนทุบหินในเหมือง นำแร่อัปเกรดเครื่องมือได้' : 'Break mine rocks to upgrade tools',
    };
  }
  const h = t(`comp_hints.${tabId}`);
  return {
    where: h !== `comp_hints.${tabId}` ? h : '',
    season: th ? 'ทุกฤดู' : 'All seasons',
    tip: h !== `comp_hints.${tabId}` ? h : '',
  };
}
