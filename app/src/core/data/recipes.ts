/* Unified cooking recipes (base + forage + ranch) — all 20 dishes in one place.
 * Phase 5.0: base prices ensure healthy positive margin on standard ingredients;
 * high-grade / S-grade ingredients automatically produce Gourmet dishes (dish_<rid>:S at 2.2x sell). */
import type { RecipeDef } from '../types/data';

export const RANCH_RECIPES: Record<string, RecipeDef> = {
  cha_yen:        { ing: { milk: 1, seasoning: 1 },        stamina: 30, sell: 480,  learn: 99 },
  khanom_khai:    { ing: { milk: 1, egg: 2 },              stamina: 40, sell: 680,  learn: 99 },
  khai_cheese:    { ing: { cheese: 1, egg: 1 },            stamina: 55, sell: 880,  learn: 99 },
  khaopad_cheese: { ing: { cheese: 1, rice: 1, egg: 1 },   stamina: 70, sell: 1020, learn: 99 },
};

export const RECIPES: Record<string, RecipeDef> = {
  khai_tom:          { ing: { egg: 1 },                                       stamina: 15, sell: 110, learn: 0 },
  khai_dao:          { ing: { egg: 1, seasoning: 1 },                         stamina: 20, sell: 145, learn: 0 },
  khai_jiao:         { ing: { egg: 2, seasoning: 1 },                         stamina: 30, sell: 240, learn: 0 },
  phat_pak:          { ing: { crop_morning_glory: 1, seasoning: 1 },          stamina: 25, sell: 135, learn: 0 },
  khao_khai_jiao:    { ing: { rice: 1, egg: 2, seasoning: 1 },                stamina: 45, sell: 290, learn: 2 },
  khai_palo:         { ing: { egg: 3, seasoning: 2 },                         stamina: 40, sell: 420, learn: 2 },
  khao_phot:         { ing: { crop_corn: 2 },                                 stamina: 25, sell: 300, learn: 4 },
  fak_khai:          { ing: { crop_pumpkin: 1, egg: 1, seasoning: 1 },        stamina: 45, sell: 720, learn: 4 },
  pla_phao:          { ing: { fish: 1 },                                      stamina: 35, sell: 180, learn: 6 },
  tom_yam:               { ing: { fish: 1, crop_morning_glory: 1, seasoning: 1 }, stamina: 55, sell: 320, learn: 6, buff: 'luck' },
  khao_tom_pla:          { ing: { rice: 1, fish: 1 },                             stamina: 50, sell: 240, learn: 8 },
  khao_pan:              { ing: { rice: 2, eggA: 1 },                             stamina: 60, sell: 400, learn: 8 },
  tom_hed:               { ing: { forage_hed_khon: 1, seasoning: 1 },             stamina: 42, sell: 240, learn: 99 },
  phat_hed_truffle:      { ing: { forage_truffle: 1, forage_honey: 1 },           stamina: 80, sell: 960, learn: 99, buff: 'luck' },
  mango_sticky_rice:     { ing: { forage_mango: 1, rice: 1 },                     stamina: 55, sell: 320, learn: 99, buff: 'luck' },
  som_tam:               { ing: { forage_tomato: 1, forage_chili: 1 },            stamina: 38, sell: 230, learn: 99, buff: 'speed' },
  kaphrao_khai_dao:      { ing: { crop_holy_basil: 1, crop_chili: 1, egg: 1 },    stamina: 50, sell: 360, learn: 0, buff: 'speed' },
  tom_kha_gai:           { ing: { crop_lemongrass: 1, crop_chili: 1, seasoning: 1 }, stamina: 52, sell: 380, learn: 2, buff: 'luck' },
  watermelon_shake:      { ing: { crop_watermelon: 1 },                           stamina: 60, sell: 490, learn: 4, buff: 'speed' },
  cabbage_fish_sauce:    { ing: { crop_cabbage: 1, crop_garlic: 1, seasoning: 1 }, stamina: 48, sell: 440, learn: 2, buff: 'speed' },
  strawberry_chili_salt: { ing: { crop_strawberry: 1, crop_chili: 1 },            stamina: 55, sell: 520, learn: 4, buff: 'luck' },
  ...RANCH_RECIPES,
};
