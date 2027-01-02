/* Auto-extracted & consolidated English dictionary (Phase 5.0).
 * Strictly typed against TranslationDict from th.ts for compile-time key parity. */
import type { TranslationDict } from './th';

type Widen<T> = T extends string
  ? string
  : T extends readonly string[]
    ? readonly string[]
    : T extends object
      ? { [K in keyof T]: Widen<T[K]> }
      : T;

export type WidenedTranslationDict = Widen<TranslationDict>;

export const ANIMAL_NAMES_EN: readonly string[] = [
  "Honey",
  "Cotton",
  "Cocoa",
  "Cloud",
  "Patches",
  "Biscuit",
  "Vanilla",
  "Fluffy",
  "Bean",
  "Coco",
  "Corny",
  "Pumpkin"
];

export const EN: WidenedTranslationDict = {
  "title": "Mae Ploy's Chicken Farm",
  "subtitle": "แม่พลอยเลี้ยงไก่",
  "new_game": "New Game",
  "continue": "Continue",
  "import": "Import Save",
  "lang": "Language",
  "back": "Back",
  "start": "Start",
  "choose_char": "Choose your farmer",
  "female": "Female",
  "male": "Male",
  "your_name": "Your name",
  "default_name_f": "Ploy",
  "default_name_m": "Nice",
  "seasons": [
    "Spring",
    "Summer",
    "Fall",
    "Winter"
  ],
  "season_short": [
    "Spring",
    "Summer",
    "Fall",
    "Winter"
  ],
  "date_fmt": "{wd}, Y{year} {season} Day {date}",
  "weather": {
    "sunny": "Sunny",
    "rain": "Rain",
    "storm": "Storm",
    "snow": "Snow"
  },
  "tools": {
    "hand": "Hand",
    "hoe": "Hoe",
    "can": "Watering can",
    "seed": "Seeds",
    "feed": "Feed",
    "medicine": "Medicine",
    "broom": "Broom",
    "rod": "Fishing rod",
    "hammer": "Hammer",
    "pail": "Milk Pail",
    "shears": "Shears",
    "brush": "Brush",
    "axe": "Axe",
    "bell": "Bell",
    "hold": "Hold",
    "food_pet": "Pet Food"
  },
  "items": {
    "feed": "Chicken feed",
    "medicine": "Animal medicine",
    "seed_morning_glory": "Morning glory seeds",
    "seed_corn": "Corn seeds",
    "seed_pumpkin": "Pumpkin seeds",
    "seed_chili": "Thai chili seeds",
    "seed_holy_basil": "Holy basil seeds",
    "seed_tomato": "Tomato seeds",
    "seed_watermelon": "Watermelon seeds",
    "seed_jasmine_rice": "Jasmine rice seeds",
    "seed_lemongrass": "Lemongrass shoots",
    "seed_cabbage": "Winter cabbage seeds",
    "seed_strawberry": "Mountain strawberry runners",
    "seed_garlic": "Garlic cloves",
    "crop_morning_glory": "Morning glory",
    "crop_corn": "Corn",
    "crop_pumpkin": "Pumpkin",
    "crop_chili": "Thai chili",
    "crop_holy_basil": "Holy basil",
    "crop_tomato": "Tomato",
    "crop_watermelon": "Watermelon",
    "crop_jasmine_rice": "Jasmine rice",
    "crop_lemongrass": "Lemongrass",
    "crop_cabbage": "Winter cabbage",
    "crop_strawberry": "Mountain strawberry",
    "crop_garlic": "Garlic",
    "golden_egg": "Golden egg (hatchable)",
    "chicken_native": "Native hen",
    "chicken_leghorn": "Leghorn hen",
    "chicken_rir": "Rhode Island Red hen",
    "chicken_silkie": "Silkie hen",
    "rooster": "Native rooster",
    "up_incubator": "Incubator upgrade (3 slots)",
    "up_coop": "Coop expansion (16)",
    "rice": "Rice",
    "seasoning": "Seasoning",
    "ring": "Golden Rice Ring",
    "stone": "Stone",
    "ore_copper": "Copper ore",
    "ore_silver": "Silver ore",
    "ore_gold": "Gold ore",
    "gem_ruby": "Ruby",
    "gem_sapphire": "Sapphire",
    "gem_moon": "Moonstone",
    "fish_nil": "Tilapia",
    "fish_taphian": "Silver barb",
    "fish_chon": "Snakehead",
    "fish_duk": "Catfish",
    "fish_salit": "Snakeskin gourami",
    "fish_krai": "Clown featherback",
    "fish_buek": "Giant catfish",
    "fish_thu": "Mackerel",
    "fish_kaphong": "Sea bass",
    "fish_insee": "King mackerel",
    "fish_snapper_red": "Deep Red Snapper",
    "fish_squid_reef": "Reef Squid",
    "fish_barracuda": "Great Barracuda",
    "fish_grouper_giant": "Giant Grouper",
    "fish_mahi": "Mahi-Mahi",
    "fish_tuna_yellow": "Yellowfin Tuna",
    "fish_king_mackerel": "Deep King Mackerel",
    "fish_sailfish": "Indo Sailfish",
    "fish_bluefin": "Bluefin Tuna",
    "fish_giant_squid": "Giant Abyss Squid",
    "fish_oarfish": "Ribbon Oarfish",
    "fish_golden_marlin": "Golden Marlin",
    "boat_ticket": "Charter Boat Ticket",
    "dish_khai_tom": "Boiled egg",
    "dish_khai_dao": "Fried egg",
    "dish_khai_jiao": "Thai omelette",
    "dish_phat_pak": "Stir-fried morning glory",
    "dish_khao_khai_jiao": "Omelette rice",
    "dish_khai_palo": "Five-spice eggs",
    "dish_khao_phot": "Sweet corn",
    "dish_fak_khai": "Pumpkin & egg",
    "dish_pla_phao": "Grilled fish",
    "dish_tom_yam": "Tom yum fish",
    "dish_khao_tom_pla": "Fish rice soup",
    "dish_khao_pan": "Golden rice ball",
    "forage_hed_khon": "Termite Mushroom",
    "forage_hed_fang": "Straw Mushroom",
    "forage_hed_linzhi": "Crimson Reishi",
    "forage_truffle": "Golden Truffle",
    "forage_bamboo": "Wild Bamboo Shoot",
    "forage_honey": "Wild Honeycomb",
    "forage_mango": "Golden Mango",
    "forage_mangosteen": "Royal Mangosteen",
    "forage_durian": "Monthong Durian",
    "forage_strawberry": "Highland Strawberry",
    "forage_tomato": "Cherry Tomato",
    "forage_chili": "Thai Red Chili",
    "dish_mango_sticky_rice": "Mango Sticky Rice",
    "dish_som_tam": "Spicy Som Tam",
    "dish_kaphrao_khai_dao": "Holy Basil Stir-Fry & Fried Egg",
    "dish_tom_kha_gai": "Lemongrass Tom Kha Broth",
    "dish_watermelon_shake": "Chilled Watermelon Shake",
    "dish_cabbage_fish_sauce": "Wok Cabbage in Fish Sauce",
    "dish_strawberry_chili_salt": "Mountain Strawberries & Chili Salt",
    "dish_tom_hed": "Spicy Mushroom Soup",
    "dish_phat_hed_truffle": "Honey Truffle Stir-Fry",
    "eggC": "Grade C Egg",
    "eggB": "Grade B Egg",
    "eggA": "Grade A Egg",
    "eggS": "Grade S Egg",
    "eggG": "Golden Egg",
    "sapling_mango": "Golden Mango Sapling",
    "sapling_mangosteen": "Royal Mangosteen Sapling",
    "sapling_durian": "Monthong Durian Sapling",
    "deco_flower": "Flower bush",
    "deco_bush": "Bush",
    "deco_pot": "Flower pot",
    "deco_sign": "Wooden sign",
    "deco_well": "Well",
    "deco_sakura": "Sakura tree",
    "deco_palm": "Coconut palm",
    "bar_copper": "Copper Bar",
    "bar_silver": "Silver Bar",
    "bar_gold": "Gold Bar",
    "bait": "Bait",
    "bait_gold": "Golden Bait",
    "bomb": "Mine Bomb",
    "charm_kaechong": "Bad-Luck Breaker",
    "charm_neck": "Livestock Guard Necklace",
    "charm_lucky": "Lucky Pendant (Mine/Fish)",
    "charm_amulet": "Golden Sprite Amulet (permanent)",
    "ring_ruby": "Ruby Ring",
    "pendant_sapphire": "Sapphire Pendant",
    "crown_moon": "Moonpearl Crown",
    "bag_1": "Bag upgrade 24 slots",
    "bag_2": "Bag upgrade 36 slots",
    "milk_C": "Milk (C)",
    "milk_B": "Milk (B)",
    "milk_A": "Milk (A)",
    "milk_S": "Milk (S)",
    "wool_C": "Wool (C)",
    "wool_B": "Wool (B)",
    "wool_A": "Wool (A)",
    "wool_S": "Wool (S)",
    "cheese_C": "Cheese (C)",
    "cheese_B": "Cheese (B)",
    "cheese_A": "Cheese (A)",
    "cheese_S": "Cheese (S)",
    "yarn_C": "Yarn (C)",
    "yarn_B": "Yarn (B)",
    "yarn_A": "Yarn (A)",
    "yarn_S": "Yarn (S)",
    "cheese": "Cheese",
    "yarn": "Yarn",
    "hay": "Hay",
    "grass_seed": "Grass Seed",
    "breed_kit": "Breeding Kit",
    "animal_cow": "Dairy Cow",
    "animal_sheep": "Sheep",
    "tool_pail": "Milk Pail",
    "tool_shears": "Shears",
    "tool_brush": "Brush",
    "dish_cha_yen": "Thai Iced Tea",
    "dish_khanom_khai": "Milk Egg Cake",
    "dish_khai_cheese": "Cheese Omelette",
    "dish_khaopad_cheese": "Cheese Fried Rice",
    "shell_clam": "Clam",
    "shell_cockle": "Cockle",
    "shell_scallop": "Scallop",
    "shell_oyster": "Oyster",
    "shell_pearl_shell": "Pearl Shell",
    "junk_boot": "Old Boot",
    "junk_can": "Rusty Can",
    "junk_weed": "Wet Seaweed",
    "ladder": "Mine Ladder",
    "food_pet": "Pet Food",
    "food_cat": "Pet Food",
    "food_dog": "Pet Food",
    "log": "Log",
    "ribbon_gold": "Gold Ribbon",
    "ribbon_silver": "Silver Ribbon",
    "tv_rug": "Flower Rug",
    "tv_ball": "Pet Ball",
    "tv_lamp": "Floor Lamp",
    "tv_fan": "Standing Fan",
    "tv_radio": "Vintage Radio",
    "tv_rice_cooker": "Rice Cooker",
    "tv_cookware": "Copper Cookware",
    "tv_scarecrow": "Scarecrow",
    "tv_fridge": "Refrigerator",
    "tv_aquarium": "Aquarium",
    "tv_bicycle": "Bicycle",
    "tv_sprinkler": "Sprinkler",
    "carp_field2": "Field expansion (+32 tiles)",
    "carp_storage": "Bigger storage chest (+30)",
    "carp_workbench": "Workbench upgrade",
    "carp_bed": "New bed",
    "carp_coop2": "Coop expansion (24)",
    "carp_barn2": "Barn expansion (8)",
    "carp_house": "House extension",
    "carp_boat": "Build Private Boat",
    "axe": "Axe",
    "carp_coop1": "Coop for 16",
    "carp_barn": "Build the barn",
    "tool_bell": "Animal bell",
    "prestige_monument": "Restored Village Bridge & Paths",
    "prestige_festival": "Weekend Riverside Market",
    "prestige_garden": "Village Botanical Garden",
    "prestige_fountain": "Restored Mae Phosop Shrine",
    "prestige_estate": "Mae Ploy's Homestay"
  },
  "crops": {
    "morning_glory": "Morning glory",
    "corn": "Corn",
    "pumpkin": "Pumpkin",
    "chili": "Thai chili",
    "holy_basil": "Holy basil",
    "tomato": "Tomato",
    "watermelon": "Watermelon",
    "jasmine_rice": "Jasmine rice",
    "lemongrass": "Lemongrass",
    "cabbage": "Winter cabbage",
    "strawberry": "Mountain strawberry",
    "garlic": "Garlic"
  },
  "breeds": {
    "native": "Native",
    "leghorn": "Leghorn",
    "rir": "Rhode Island Red",
    "silkie": "Silkie",
    "golden": "Golden"
  },
  "sex": {
    "hen": "Hen",
    "rooster": "Rooster"
  },
  "stage": {
    "chick": "Chick",
    "adult": "Adult",
    "elder": "Elder"
  },
  "status": {
    "ok": "Healthy",
    "weak": "Weak",
    "sick": "Sick",
    "dead": "Passed away"
  },
  "egg_name": "{breed} egg ({grade})",
  "fertile": "fertile",
  "money": "{n} THB",
  "inventory": "Bag",
  "menu": "Menu",
  "settings": "Settings",
  "save": "Save",
  "saved": "Saved",
  "export": "Export Save",
  "close": "Close",
  "music": "Music",
  "sfx": "Sound effects",
  "on": "On",
  "off": "Off",
  "quit_title": "Back to title",
  "chickens": "My chickens",
  "goals": "Goals",
  "confirm_new": "Starting over overwrites your save. Continue?",
  "yes": "Yes",
  "no": "No",
  "sleep_q": "Sleep until morning?",
  "sleep": "Sleep",
  "cancel": "Cancel",
  "morning": "Morning report",
  "nothing_new": "Nothing special happened overnight",
  "shop": "Grandma Pha's Shop",
  "buy": "Buy",
  "closed_shop": "Grandma Pha's shop is open daily 08:00–18:00",
  "qty": "Qty",
  "ship_bin": "Shipping bin",
  "ship_hint": "Items are sold overnight",
  "ship_all_eggs": "Ship all eggs",
  "ship_one": "Ship 1",
  "in_bin": "In bin",
  "incubator": "Incubator",
  "incubator_hint": "Fertile eggs only, hatches in {d} days",
  "put": "Put in",
  "days_left": "{d} days left",
  "empty_slot": "Empty",
  "no_fertile": "No fertile eggs (needs a rooster in the coop)",
  "trough_filled": "Added feed to {n} spots",
  "trough_full": "Trough is already full",
  "no_feed": "Out of feed",
  "nest_collected": "Collected {n} eggs",
  "nest_empty": "No eggs yet",
  "coop_clean": "Coop cleanliness {n}%",
  "already_clean": "Coop is already clean",
  "door_open": "Coop door open: chickens go outside",
  "door_closed": "{building} is closed · {owner} opens {open}–{close}.",
  "pet_ok": "{name} is happy",
  "pet_already": "Already petted {name} today",
  "med_ok": "{name} is cured",
  "med_not_sick": "{name} is not sick",
  "no_medicine": "No medicine",
  "tired": "Too tired",
  "not_tilled": "Till the soil first",
  "occupied": "Something is planted here",
  "wrong_season": "Wrong season for this crop",
  "no_seed": "No seeds of this type",
  "harvested": "Harvested {crop}",
  "cant_here": "Can't use that here",
  "money_short": "Not enough money",
  "coop_full": "Coop is full",
  "bought": "Bought {item}",
  "new_chicken": "New chicken: {name}",
  "mill": "Feed mill",
  "mill_ok": "Milled {n} corn into {f} feed",
  "mill_none": "No corn to mill",
  "rename": "Rename",
  "hearts": "Affection",
  "health": "Health",
  "age": "Age {d} days",
  "breed": "Breed",
  "gift": "Give a gift",
  "talk": "Talk",
  "festival": "Egg Festival",
  "choose_egg": "Choose an egg",
  "no_eggs": "No eggs in your bag",
  "gift_ok": "Grandma Pha is delighted",
  "gift_already": "Already gave a gift today",
  "fest_win": "You won the Egg Festival! Prize: {money} THB and a Golden Egg",
  "fest_lose": "A grade {grade} egg didn't win. You need grade S",
  "fest_already": "You already entered this year",
  "rpt_income": "Sold goods for {money} THB",
  "rpt_outside_bad": "Chickens were left outside in bad weather",
  "rpt_sick": "{name} is sick and needs medicine",
  "rpt_grown": "{name} is fully grown",
  "rpt_elder": "{name} is getting old and lays less",
  "rpt_died_neglect": "{name} died from neglect",
  "rpt_died_age": "{name} passed away peacefully of old age",
  "rpt_hungry": "{name} went hungry",
  "rpt_weak": "{name} is in poor health",
  "rpt_eggs": "{n} new eggs in the nest",
  "rpt_dirty": "The coop is dirty; chickens may get sick",
  "rpt_feed_low": "Chicken feed is running low (need {need}/day)",
  "rpt_hatch": "Chick {name} has hatched",
  "rpt_hatch_golden": "Golden chick {name} has hatched!",
  "rpt_hatch_blocked": "Coop is full; egg cannot hatch yet",
  "rpt_wilted": "{n} crops wilted with the season change",
  "rpt_passout": "You passed out. Medical bill: {money} THB",
  "rpt_year_end": "Year {year} summary: farm score {score} ({rank})",
  "rpt_season": "{season} has arrived",
  "rpt_festival_today": "Egg Festival today at Grandma Pha's shop!",
  "rpt_festival_tomorrow": "Tomorrow: {name}! Don't forget to prepare!",
  "toast_festival_today": "Today is {name}! Head over to join!",
  "sign_village_fest_today": "Village Notice · Today is {name}! ({season} Day {date}) Head over and join!",
  "sign_village_fest_tomorrow": "Village Notice · Tomorrow is {name} ({season} Day {date}) — get ready!",
  "sign_village_fest_next": "Village Notice · Next festival: {name} · {season} Day {date} (in {days} days)",
  "story_done": "Chapter complete: {title}",
  "rank0": "Beginner Farm",
  "rank1": "Village Farm",
  "rank2": "Popular Farm",
  "rank3": "Best Farm in the Village",
  "score": "Farm score",
  "rank": "Rank",
  "ch": {
    "ending": ["Epilogue of Pride", "Your farm has become a legend of Sailom Village."],
    "first_egg": [
      "First Egg",
      "Collect 1 egg from the coop nest"
    ],
    "ship10": [
      "Open for Business",
      "Ship 10 eggs (shipping bin by the house)"
    ],
    "three": [
      "Chicken Family",
      "Own 3 chickens (buy at Uncle Sek's)"
    ],
    "hatch": [
      "New Life",
      "Hatch 1 chick (needs a rooster + incubator)"
    ],
    "gradeA": [
      "Quality Eggs",
      "Get a grade A egg (hen with 5+ hearts)"
    ],
    "gradeS": [
      "Perfect Eggs",
      "Get a grade S egg (8 hearts + good health)"
    ],
    "festival": [
      "Egg Festival",
      "Win the Egg Festival on Fall 20"
    ],
    "golden": [
      "Golden Chicken",
      "Hatch a golden chicken"
    ],
    "spirit": [
      "Tiny Friend",
      "Befriend a rice sprite in the east forest (give what it likes)"
    ],
    "fish": [
      "First Catch",
      "Catch 1 fish (tool 8)"
    ],
    "cook": [
      "Rookie Chef",
      "Cook a dish in your kitchen"
    ],
    "friend": [
      "Good Neighbor",
      "Reach 4 hearts with anyone"
    ],
    "mine5": [
      "Miner",
      "Reach mine floor 5 (north forest)"
    ],
    "upgrade": [
      "New Tools",
      "Upgrade a tool at Petch's smithy"
    ],
    "squad": [
      "Sprite Squad",
      "Have 3 sprites"
    ]
  },
  "all_done": "All chapters complete. Keep farming as you like",
  "ending": "Mae Ploy's Chicken Farm — your farm is now a village legend! Free play continues",
  "pha": {
    "intro": [
      "Welcome to the village, dear. I'm Grandma Pha.",
      "This farm has been empty for years. Here is a hen for you — her name is {hen}.",
      "Feed her and pet her every day, and she will lay eggs for you.",
      "Your goal: make this the best chicken farm in the village. I believe in you!"
    ],
    "hint": [
      "Fill the trough every day.",
      "Pet a chicken, then press A again to pick it up. Hugs every day build love.",
      "Cross the bridge to the east forest to meet rice sprites.",
      "Sprites eat rice from the granary every night.",
      "Dr. Prae can treat the whole coop at once.",
      "Chicken Contest: Summer 14. Egg Festival: Fall 20."
    ],
    "festival": "It's the Egg Festival! Show me your best egg.",
    "ending": "I'm so proud of you. This truly is the best farm in the village."
  },
  "help_title": "How to play",
  "help": "Move WASD/Arrows, Use/Talk Space/E, Tools 1–9, Call sprites F/Q, Throw T/R, Switch sprite type X, Bag I, Menu Esc",
  "help_touch": "Touch left side to move (RoV), Push to edge + tap Run, Tap right edge for Menu/Tools",
  "import_fail": "Import failed: invalid file",
  "import_ok": "Save imported",
  "seed_sel": "Selected seed: {seed} ({n})",
  "time_fmt": "{h}:{m}",
  "dead_list": "Departed chickens",
  "tool_lv": [
    "Basic",
    "Copper",
    "Silver",
    "Gold"
  ],
  "weekday": [
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun"
  ],
  "ing": {
    "egg": "Egg",
    "eggA": "Egg (A+)",
    "fish": "Fish",
    "rice": "Rice",
    "seasoning": "Seasoning",
    "crop_morning_glory": "Morning glory",
    "crop_corn": "Corn",
    "crop_pumpkin": "Pumpkin",
    "crop_chili": "Bird's-Eye Chili",
    "crop_holy_basil": "Holy Basil",
    "crop_tomato": "Farm Tomato",
    "crop_watermelon": "Watermelon",
    "crop_jasmine_rice": "Jasmine Rice",
    "crop_lemongrass": "Lemongrass",
    "crop_cabbage": "Cabbage",
    "crop_strawberry": "Doi Strawberry",
    "crop_garlic": "Thai Garlic",
    "forage_hed_khon": "Termite Mushroom",
    "forage_truffle": "Golden Truffle",
    "forage_honey": "Wild Honey",
    "forage_mango": "Golden Mango",
    "forage_tomato": "Cherry Tomato",
    "forage_chili": "Thai Red Chili",
    "milk": "Milk",
    "cheese": "Cheese"
  },
  "fav": {
    "egg": "Egg",
    "fish": "Fish",
    "dish": "Dish",
    "ore": "Ore",
    "crop_morning_glory": "Morning glory",
    "crop_corn": "Corn",
    "crop_pumpkin": "Pumpkin",
    "milk": "Milk",
    "wool": "Wool",
    "cheese": "Cheese",
    "yarn": "Yarn",
    "log": "Log"
  },
  "luck": [
    "Terrible luck",
    "Bad luck",
    "Average luck",
    "Good luck",
    "Great luck"
  ],
  "luck_hud": "Luck: {l}",
  "stam_n": "+{n} stamina",
  "sp_fortune_btn": "Ask for a fortune",
  "outside": "outside",
  "sp": {
    "hom": "Jasmine sprite",
    "niao": "Sticky sprite",
    "berry": "Riceberry sprite"
  },
  "sp_role": {
    "hom": "Waters, harvests, fills trough, collects eggs",
    "niao": "Strong: breaks rocks, carries ×2",
    "berry": "Swims, fast watering, catches fish"
  },
  "sp_stage": [
    "Sprout",
    "Green ear",
    "Golden ear"
  ],
  "squad": "Sprites",
  "whistle": "Call",
  "throw": "Throw",
  "no_followers": "No {type} following",
  "spirit_join": "{type} joined you!",
  "wild_want": "{type} wants \"{item}\"",
  "wild_give": "Give {item}",
  "wild_need": "You have nothing it likes",
  "spirit_full": "You already have 6 sprites",
  "granary": "Sprite granary",
  "granary_info": "Rice stored: {n} · Sprites: {m} (each eats 1/night)",
  "put_rice": "Add rice ×{n}",
  "no_rice": "No rice (buy at Grandma Pha's)",
  "spirit_wet": "{type} can't swim!",
  "spirit_grow": "{type} grew into a {stage}!",
  "happy": "Happiness",
  "xp": "Experience",
  "spirit_fortune": "The golden sprite whispers: \"{luck} today\"",
  "spirit_young": "Only golden-ear sprites can read fortunes",
  "spirit_swim_catch": "{type} caught a {fish}!",
  "spirits_home": "Sprites went home to the granary",
  "carry_hug": "Picked up {name} (+affection)",
  "carry_pick": "Picked up {name}",
  "carry_put": "Put down {name}",
  "cant_put": "Can't put it here",
  "carrying_hint": "Carrying: press A to put down",
  "sell_q": "Sell {name} to Grandma Pha for {money} THB?",
  "sold": "Sold {name} for {money} THB",
  "sell_chicken": "Sell carried chicken",
  "cfest": "Chicken Contest",
  "cfest_win": "{name} won the Chicken Contest! Prize {money} THB",
  "cfest_lose": "{name} has {h} hearts (needs 8 + health 80%)",
  "cfest_already": "Already entered this year",
  "npc": {
    "pha": "Grandma Pha",
    "vet": "Dr. Prae",
    "fisher": "Ton",
    "smith": "Petch",
    "cook": "Maprang",
    "teller": "Jan",
    "phosop": "Mae Phosop",
    "rancher": "Uncle Sek",
    "courier": "Courier",
    "carpenter": "Kaew"
  },
  "role": {
    "pha": "General store",
    "vet": "Veterinarian",
    "fisher": "Fisherman",
    "smith": "Blacksmith",
    "cook": "Cook",
    "teller": "Fortune teller",
    "phosop": "Rice goddess",
    "rancher": "Ranch shop",
    "carpenter": "Village carpenter",
    "courier": "Courier"
  },
  "svc_clinic_shop": "Pharmacy & Pet Food",
  "svc_vet": "Treat all animals ({price} THB)",
  "vet_ok": "Done! Cured {n}; all animals +20 health",
  "vet_healthy": "All your animals are healthy",
  "svc_fisher": "Sell fish (+10%)",
  "fish_sold": "Sold fish for {money} THB",
  "no_fish": "No fish",
  "svc_smith": "Upgrade tools",
  "svc_ring": "Forge Golden Rice Ring (gold ore {g} + {m} THB)",
  "ring_ok": "Got a Golden Rice Ring",
  "smith_busy": "Working on your {tool}; ready tomorrow",
  "smith_ok": "I'll have your {tool} ready tomorrow morning",
  "need_ore": "Not enough ore",
  "max_lv": "Max level",
  "upgrade_to": "→ {lv}: {ore} ×{n} + {money} THB",
  "tool_busy": "Your {tool} is at the smithy",
  "svc_cook": "Order food",
  "svc_teller": "Fortune ({price} THB)",
  "teller_res": "Today: {l1} · Tomorrow: {w}, {l2}",
  "already_today": "Already done today",
  "svc_phosop": "Pray for Blessing (1 free/day)",
  "bless_ok": "Mae Phosop blessed {n} sprites — fully happy",
  "bless_need": "Offer a crop or a dish",
  "siamsi": "Fortune-stick shrine",
  "siamsi_q": "Shake fortune sticks ({price} THB)",
  "siamsi_res": "Stick #{n}: {luck}",
  "siamsi_bump": "Merit made — luck improved!",
  "gift_r": {
    "loved": "I love it! Thank you!",
    "liked": "Thanks, I like this",
    "neutral": "Thank you",
    "disliked": "Um... not really my thing"
  },
  "propose": "Propose (Golden Rice Ring)",
  "propose_no_ring": "You need a Golden Rice Ring (Petch's smithy)",
  "propose_not_yet": "It's too soon... (needs 10 hearts)",
  "propose_ok": "Yes! Let's get married tomorrow",
  "married_already": "Already married",
  "not_working": "{name} isn't at work right now (day off: {wd})",
  "friends": "Friends",
  "spouse": "Spouse",
  "kitchen": "Kitchen",
  "cook_btn": "Cook",
  "cooked": "Cooked {dish}",
  "eat": "Eat",
  "ate": "Ate {dish} (+{n} stamina)",
  "recipe_locked": "Recipe not owned (buy it at Maprang's)",
  "learned": "New recipes: {list}",
  "fishing": "Fishing",
  "fish_wait": "Waiting for a bite...",
  "fish_bite": "Bite! Press now!",
  "fish_reel": "Press when the needle is in the green",
  "pull": "Reel!",
  "got_fish": "Caught a {fish}!",
  "fish_escaped": "It got away...",
  "fish_slow": "Too slow, it fled",
  "fish_early": "Too early, you scared it",
  "no_water": "Face the water first",
  "mine": "Mine",
  "floor": "Floor {n}",
  "mine_drop": "Got {item} ×{n}",
  "ladder_found": "Found the ladder down!",
  "chest_need": "Treasure chest: sprites must carry it (strength {w})",
  "chest_open": "Sprites brought the chest: {x}",
  "next_floor": "Down to floor {n}",
  "mine_bottom": "This is the bottom floor",
  "rock_hit": "{n} more hits",
  "hard_rock": "Too hard for this sprite",
  "rpt_tool_ready": "{tool} upgraded to {lv}",
  "rpt_spirit_hungry": "{type} went hungry (granary empty)",
  "rpt_spirit_grow": "{type} grew into a {stage}",
  "rpt_spirit_left": "{type} was sad and left...",
  "rpt_wedding": "Your wedding with {npc}! Congratulations",
  "rpt_spouse_feed": "{npc} refilled the animal feed troughs",
  "rpt_spouse_water": "{npc} watered {n} crops",
  "rpt_spouse_dish": "{npc} cooked {dish} for you",
  "rpt_chicken_fest_today": "Chicken Contest today! Carry a chicken to Grandma Pha",
  "wild_title": "Wild sprite",
  "sell_fish_all": "Sell all",
  "eat_q": "Eat",
  "dlg": {
    "vet": {
      "lines": [
        "Don't leave sick chickens untreated.",
        "A clean coop is the best medicine.",
        "Three chicks with tummy aches today!",
        "Great eggs come from happy hens."
      ],
      "ev": [
        [
          "Thanks for visiting so often.",
          "I'd love to grow this clinic someday."
        ],
        [
          "I was scared of chickens as a kid, believe it or not.",
          "Now I love them most."
        ],
        [
          "I feel at ease around you."
        ],
        [
          "It would be nice to raise chickens together someday..."
        ]
      ],
      "spouse": [
        "I checked the chickens — all healthy!",
        "Welcome back, tired?",
        "Our farm is the cutest."
      ]
    },
    "fisher": {
      "lines": [
        "Giant catfish only bite in winter. Be patient.",
        "Strike while the tide is high!",
        "The sea is lovely today.",
        "Riceberry sprites swim great — throw one in the water."
      ],
      "ev": [
        [
          "Hey, you can fish? Nice."
        ],
        [
          "My dad was a fisherman too.",
          "He taught me to wait... for fish and for people."
        ],
        [
          "Wanna watch the sunset at the beach?"
        ],
        [
          "You make me want to come home every day."
        ]
      ],
      "spouse": [
        "Caught a big one today!",
        "Let's fish together on my day off.",
        "Sea breeze and farm air go well together."
      ]
    },
    "smith": {
      "lines": [
        "A good hammer takes many strikes.",
        "Gold ore is deep. Go deeper.",
        "Take a break sometimes.",
        "Bring ore if you want better tools."
      ],
      "ev": [
        [
          "...Thanks."
        ],
        [
          "I'm bad with words, but my craft is good."
        ],
        [
          "The first ring I forge... I want to give someone special."
        ],
        [
          "For you... I'd forge for free."
        ]
      ],
      "spouse": [
        "I sharpened your hoe.",
        "Forged something beautiful today.",
        "...Glad we're together."
      ]
    },
    "cook": {
      "lines": [
        "Fresh eggs make everything tasty!",
        "Seasoning must be just right.",
        "Come eat at my place!",
        "Fall pumpkins are the sweetest."
      ],
      "ev": [
        [
          "Here, two recipes for you. Try them!"
        ],
        [
          "Sweet corn and pumpkin eggs — Grandma's secret! Give them a try!"
        ],
        [
          "Grilled fish and tom yum need fresh fish."
        ],
        [
          "The last one... golden rice balls, just for you."
        ]
      ],
      "spouse": [
        "Dinner's ready!",
        "I tried a new recipe today.",
        "Eat lots so you have energy."
      ]
    },
    "teller": {
      "lines": [
        "The stars are bright tonight.",
        "Fate can be changed by our own hands.",
        "The shrine's fortune sticks are accurate.",
        "Golden-ear sprites can read luck too."
      ],
      "ev": [
        [
          "The cards say you have a kind heart."
        ],
        [
          "Truth is, I can't read my own fortune."
        ],
        [
          "Our fortunes... match nicely."
        ],
        [
          "No need for cards. I already know the answer."
        ]
      ],
      "spouse": [
        "Our luck is good today.",
        "The stars are as pretty as our wedding night.",
        "I believe fate brought me to you."
      ]
    },
    "phosop": {
      "lines": [
        "Every grain of rice is alive. Care for the sprites, child.",
        "Happy sprites grow into golden ears.",
        "Pray here once a day for free (or use granary rice) and I will bless every sprite.",
        "Sticky sprites are strong, riceberry love water, jasmine are diligent."
      ],
      "ev": [
        [
          "I see your dedication."
        ],
        [
          "The sprites tell me you are kind."
        ],
        [
          "The village fields flourish because of you."
        ],
        [
          "You are the guardian of this village's rice."
        ]
      ],
      "spouse": []
    },
    "pha": {
      "lines": [],
      "ev": [],
      "spouse": []
    },
    "rancher": {
      "lines": [
        "Cows give good milk when the trough has hay every day.",
        "Sheep need three days before shearing.",
        "Pet your animals daily and they will love you."
      ],
      "ev": [
        [
          "Your farm is really taking shape.",
          "I could tell you cared deeply for animals from day one."
        ],
        [
          "Seeing you tend your herd every day makes me proud.",
          "Well-cared-for animals always return the kindness."
        ],
        [
          "When I was young I started with a single cow too.",
          "Since we are close friends now, take 10% off everything in my shop."
        ],
        [
          "If I ever retire, I hope your farm becomes the pride of this village.",
          "Thank you for always stopping by to chat with this old rancher."
        ]
      ],
      "spouse": []
    },
    "carpenter": {
      "lines": [
        "Buy logs from me, or chop trees in the forest with an axe.",
        "A bigger coop means more chickens.",
        "I take one job at a time."
      ],
      "ev": [
        [
          "This farm gets prettier every day.",
          "Seeing the barns and coops I built full of life makes my work worthwhile."
        ],
        [
          "I love the rooster calls here in the morning.",
          "Every time I expand your farm, it feels like we are building a dream together."
        ],
        [
          "My father gave me this hammer twenty years ago.",
          "For a close friend like you, all my jobs and logs are 10% off from now on."
        ],
        [
          "If you ever want to build a dream home for the two of us... just say the word.",
          "Even after a long day of hammering, seeing your smile melts the fatigue away."
        ]
      ],
      "spouse": [
        "I checked the roof and latches this morning—everything is solid.",
        "Welcome home! Are you tired? I poured you a cool drink.",
        "This home we built together is the warmest place in the village."
      ]
    },
    "courier": {
      "lines": [
        "TV orders arrive in the morning.",
        "The village gate is lovely in the morning.",
        "If nobody is home I leave parcels at the door."
      ],
      "ev": [
        [
          "Your farm is my favourite stop on the route."
        ],
        [
          "The treats you gave me last time were delicious—thank you!"
        ],
        [
          "I wish I had a bicycle like yours so I could deliver even faster."
        ],
        [
          "Thanks for always being so kind to me on my rounds."
        ]
      ],
      "spouse": []
    }
  },
  "compendium": "Album",
  "comp_title": "Mae Ploy's Collection Album",
  "comp_progress": "Collected {found}/{total} ({pct}%)",
  "comp_new": "New entry added to Album: {item}!",
  "comp_unknown": "??? (Undiscovered)",
  "comp_count": "Collected ×{n}",
  "comp_first": "First found Day {d}",
  "comp_claim": "Claim {n} THB",
  "comp_claimed": "Claimed ✓",
  "comp_reward_ok": "Album {pct}% milestone claimed! +{money} THB",
  "comp_tabs": {
    "eggs": "Eggs",
    "fish": "Fish",
    "crops": "Crops",
    "produce": "Fruits & Veg",
    "ores": "Ores & Gems",
    "forage": "Mushrooms",
    "ranch": "Cows & Sheep",
    "beach": "Beach"
  },
  "forage_pick": "Foraged {item}!",
  "forage_hint": "Fresh wild forest treasure (eat for stamina or ship)",
  "arena": "Race track",
  "arena_title": "Village Chicken Race",
  "arena_desc": "Enter your prized chicken in friendly sparring bouts for prizes & trophies! ({used}/{max} today)",
  "arena_pick_chicken": "Choose Your Fighter",
  "arena_pick_opp": "Choose Opponent",
  "arena_no_chicken": "No healthy adult chicken available.",
  "arena_fight": "Start Bout! ({fee} THB)",
  "arena_prize": "Prize {n} THB",
  "arena_limit": "Reached today’s {max}-bout limit. Let your chickens rest!",
  "arena_too_young": "Chicks are too young to spar.",
  "arena_sick": "Cure your chicken before entering the ring.",
  "arena_record": "Wins: {wins} · Streak: {streak}",
  "arena_turn": "Turn {n}",
  "arena_sp": "Spirit Gauge",
  "arena_moves": {
    "peck": "Quick Peck",
    "wing": "Wing Gale",
    "guard": "Guard Counter",
    "special": "Golden Spur"
  },
  "arena_move_hint": {
    "peck": "Accurate & high crit",
    "wing": "Heavy hit (tiny recoil)",
    "guard": "Block 60% & counter",
    "special": "2× Ultimate (100% SP)"
  },
  "arena_log_hit": "{who} used {move} for {dmg} dmg{crit}!",
  "arena_log_crit": " (CRIT!)",
  "arena_log_guard": "{who} took a defensive stance! (+Spirit)",
  "arena_log_counter": "{who} countered for {dmg} dmg!",
  "arena_win": "Victory! {name} defeated {opp} and won {prize} THB! (+25 affection)",
  "arena_lose": "Good bout! {name} gained experience to train harder.",
  "arena_opp": {
    "daeng": "Red Village Rooster",
    "khiao": "Emerald Spur",
    "pradu": "Black-Tail Pradu",
    "luang": "Luang Hang Khao (Champ)"
  },
  "arena_btn_close": "Back to Farm",
  "arena_btn_again": "Next Bout",
  "orchard_title": "Mae Ploy's Fruit Orchard",
  "orchard_desc": "Choose a fruit tree sapling from your bag to plant here (buy saplings at Grandma Pha's shop).",
  "orchard_plant_btn": "Plant (have {n})",
  "orchard_no_sapling": "No sapling (buy at Grandma Pha's)",
  "orchard_planted": "Planted {tree}! Ready to bear fruit in {days} days.",
  "orchard_harvest": "Harvested {n}× fresh {item} from the orchard!",
  "orchard_growing": "{tree} is growing (~{days} days until harvest).",
  "orchard_info": "Grows {grow}d · Bears every {fruit}d · {min}–{max} fruit ({price} THB/ea)",
  "comp_hints": {
    "eggs": "Collect from coop nests",
    "fish": "Fish in pond, river, or sea",
    "crops": "Grow in farm crop plots",
    "produce": "Grow in orchard or forage",
    "ores": "Mine rocks up north",
    "forage": "Forage in East Forest",
    "ranch": "Raise cows and sheep in the barn",
    "beach": "Comb the beach or fish in the sea"
  },
  "prompt": {
    "orchard_pick": "[Space] Harvest Fruit",
    "orchard_plant": "[Space] Plant Tree",
    "orchard_grow": "[Space] Check Tree",
    "arena": "[Space] Rooster Arena",
    "forage": "[Space] Forage",
    "bin": "[Space] Shipping Bin",
    "shrine": "[Space] Shrine"
  },
  "orchard_trees": {
    "mango": "Golden Mango Tree",
    "durian": "Monthong Durian Tree",
    "mangosteen": "Royal Mangosteen Tree"
  },
  "race": {
    "title": "Village Chicken Race",
    "desc": "Race your chicken! Cheer when the needle is in the green zone to boost speed ({used}/{max} today)",
    "pick": "Choose a chicken",
    "tier": "Choose a cup",
    "start": "Start race ({fee} THB)",
    "cheer": "Cheer!",
    "go": "Go!",
    "ready": "Ready...",
    "tiers": {
      "village": "Village Cup",
      "district": "District Cup",
      "royal": "Royal Cup"
    },
    "prize": "1st: {n} THB · 2nd: entry fee back",
    "you": "Your chicken",
    "rival": [
      "Red",
      "Spotty",
      "Snowy"
    ],
    "place": "Place {p}!",
    "win": "{name} won the cup! +{money} THB",
    "second": "{name} came 2nd. Entry fee back: {money} THB",
    "other": "{name} finished {p}. Keep training!",
    "limit": "Already raced {max} times today. Let your chickens rest",
    "young": "Must be an adult chicken",
    "sick": "Your chicken is sick. Cure it first",
    "none": "No chicken is ready to race",
    "boost": "Boost!",
    "stumble": "Stumble!",
    "record": "{wins} wins from {races} races",
    "speed": "Speed"
  },
  "deco": {
    "title": "Decorate farm",
    "owned": "Owned",
    "buy": "Buy",
    "place": "Place",
    "store": "Store mode",
    "hint": "Face a grass tile on the farm and press A to place · Esc to cancel",
    "store_hint": "Face a decoration and press A to store it · Esc to cancel",
    "placed": "Placed {item}",
    "stored": "Stored {item}",
    "cant": "Only on grass inside the farm",
    "cancel": "Exit decorate mode"
  },
  "quest": {
    "title": "Village requests",
    "give": "Deliver",
    "need": "{item} ×{qty}",
    "have": "Have {n}/{qty}",
    "reward": "Reward {money} THB + friendship",
    "done": "Delivered",
    "ok": "{npc} says thank you! +{money} THB",
    "missing": "Not enough yet ({n}/{qty})",
    "none": "No requests today",
    "cat": {
      "eggB": "Egg grade B or better",
      "fish": "Any fish",
      "dish": "Any dish",
      "milk": "Milk",
      "wool": "Wool",
      "cheese": "Cheese"
    }
  },
  "rpt_quests_new": "{n} new village requests (see the board button)",
  "pet_cat": "The orange tabby purrs softly",
  "pet_dog": "The Golden Retriever wags its tail happily",
  "hub": {
    "album": "Album",
    "quest": "Requests",
    "deco": "Decorate",
    "bag": "Bag",
    "guide": "Guide",
    "menu": "Settings",
    "craft": "Craft",
    "chest": "Chest",
    "export": "Export",
    "account": "Account",
    "ranch": "Ranch",
    "power": "Battery",
    "farm": "Status",
    "book": "Book"
  },
  "menu_btn": "Menu",
  "run_btn": "Run",
  "run_locked": "RUN!",
  "info_hide": "Hide",
  "info_show": "Money/Goal",
  "fortune": {
    "title": "Today's Fortune",
    "unknown": "You haven't checked today's fortune yet. Visit Jan's tent or the Siamsi shrine!",
    "levels": [
      "Terrible luck — Watch for sick chickens; mining and fishing odds are lower. Try shaking Siamsi!",
      "Bad luck — Slightly lower rare fish and ore drops today. A Siamsi charm might help.",
      "Average luck — Steady, balanced day for farming, planting, and egg care.",
      "Good luck! — Wider fishing bar + better ore drops and higher egg grade chance.",
      "Great luck! — Peak odds for rare fish, double ores, and top-grade eggs!"
    ],
    "eff_title": "Today's Gameplay Effects",
    "eff_egg": "Egg upgrade odds: {v}",
    "eff_fish": "Rare fish & reel zone: {v}",
    "eff_mine": "Bonus ore drops: {v}",
    "eff_sick": "Chicken sickness risk: {v}",
    "siamsi_note": "Siamsi Stick #{n}",
    "siamsi_bumped": "Merit blessed! Your luck improved by +1 level!",
    "siamsi_tips": [
      "Steady care brings great harvests ahead.",
      "A good day to tend crops and greet neighbors.",
      "Fortune awaits in the east forest and river.",
      "Diligence turns poor luck into good fortune."
    ],
    "forecast": "Tomorrow: {w} · {l}",
    "tap_hint": "Tap the luck badge in the top-right corner anytime today to review"
  },
  "crop_status": "{crop} · {age}/{days}d ({left}d left) · {water}",
  "crop_watered": "Watered",
  "crop_dry": "Needs water",
  "crop_ripe_hint": "{crop} is ripe and ready to harvest!",
  "prompt_crop_check": "[Space] Check crop",
  "prompt_crop_harvest": "[Space] Harvest",
  "guide": {
    "title": "Mae Ploy's Play Guide",
    "open_btn": "Encyclopedia Guide",
    "tabs": {
      "controls": "Controls",
      "chickens": "Chickens",
      "crops": "Crops/Fruit",
      "spirits": "Sprites",
      "village": "Village",
      "activities": "Fish/Mine"
    },
    "controls": [
      "• <b>Floating Move (Mobile)</b>: Touch anywhere on the left half of the screen for a RoV-style joystick.",
      "• <b>Sprint (Mobile)</b>: Push the stick to the edge, then tap the right-side \"Run\" button once to lock sprinting until release.",
      "• <b>Keyboard</b>: WASD/Arrows move · Shift run · Space/E use/talk · 1–9 tools (press 4 again = cycle seeds) · I bag · Esc menu.",
      "• <b>Top-Right HUD</b>: Clock on top, Menu button right below it, collapsible Money + Goal box underneath."
    ],
    "chickens": [
      "• <b>Feed & Clean</b>: Fill the coop trough and sweep with the broom (7). Open the coop door on sunny days for grazing.",
      "• <b>Laying Schedule</b>: Healthy fed hens rest for <b>1 day after laying</b> (never laying two consecutive days).",
      "• <b>Egg Grades & Hatching</b>: Pet + hug daily for hearts (8+ hearts + 80%+ health = S grade). A rooster yields fertile eggs (3 days in incubator).",
      "• <b>Dog & Cat</b>: Adoptable at Dr. Prae's Clinic starting Day 3 or with 2+ chickens."
    ],
    "crops_intro": "Planting: Till with Hoe (2) → Sow Seeds (4) → Water daily with Can (3) (auto-watered on rain/storm days). Press Hand (1) on growing crops to check days left.",
    "crops_head": [
      "Crop",
      "Seasons",
      "Grow Time",
      "Seed / Sell",
      "Notes"
    ],
    "crops_regrow": "Regrows every {d}d",
    "crops_once": "Single harvest",
    "orchard_sub": "Orchard (by pond): Plant mango, durian, and mangosteen trees for recurring fruit harvests.",
    "spirits": [
      "• <b>Recruit</b>: Cross the bridge to East Forest and give wild sprites their favorite item (max 6 sprites).",
      "• <b>Granary</b>: Keep rice in the granary by your house (each sprite eats 1 cup/night).",
      "• <b>Commands</b>: Throw (T or tap right half of screen) at crops/trough/rocks/water; press F to whistle them back.",
      "• <b>Roles</b>: Jasmine (crops/coop), Sticky (strong mining/carry ×2), Riceberry (swims/fast water/fishing)."
    ],
    "village": [
      "• <b>Enterable Homes</b>: Clinic (Prae), Smithy (Petch), Restaurant (Maprang), Tent (Jan), Hut (Ton), and Grandma Pha's Shop.",
      "• <b>Hours</b>: Grandma Pha 08:00–18:00, Sek & Kaew 08:00–17:00, other 5 shops 09:00–17:00 (1 shop closed per weekday; sleep at 21:00).",
      "• <b>Fortune & Siamsi</b>: Visit Jan or the Siamsi shrine to unlock the detailed Fortune Card.",
      "• <b>Marriage</b>: Reach 10 hearts and forge a Golden Rice Ring at Petch's Smithy (3 gold ore + 3,000 THB)."
    ],
    "activities": [
      "• <b>Fishing (8)</b>: Face pond, river, or sea; reel when ! appears and press inside the green zone (sell to Ton for +10%).",
      "• <b>Mining (9)</b>: North of East Forest; smash rocks for copper/silver/gold ore to upgrade tools.",
      "• <b>Chicken Race & Requests</b>: Race adult chickens south of the village and check daily requests in the Menu."
    ]
  },
  "pets": {
    "btn": "Adopt Dog / Cat",
    "title": "Dr. Prae's Pet Adoption",
    "locked": "Unlocks on Day 3 or when you have at least 2 chickens.",
    "buy": "Adopt",
    "owned": "Adopted ✓",
    "cat_name": "Orange Tabby Cat",
    "cat_desc": "Roams near your house, pettable & carriable, and brings forage or ore each morning.",
    "dog_name": "Golden Retriever",
    "dog_desc": "Roams the farm yard, pettable & carriable, guards the coop, and digs gifts each morning.",
    "bought": "Adopted {pet}! Say hello on the farm."
  },
  "rpt_pet_dog": "Your Golden Retriever watched the coop (+chicken affection & health)",
  "rpt_pet_cat_coin": "Your orange tabby brought you {money} THB!",
  "rpt_pet_cat_item": "Your orange tabby left a {item} by the house!",
  "set_toasts": "On-screen notifications",
  "set_toasts_sub": "Off keeps only important alerts · tap a notification to dismiss it",
  "tools_btn": "Tools",
  "npc_zone_svc": "Shop & Services",
  "npc_zone_talk": "Conversation",
  "npc_zone_gift": "Gifts & Requests",
  "npc_btn_talk": "Chat with {name}",
  "npc_btn_tip": "Ask trade tips",
  "npc_btn_personal": "Personal & Favorites",
  "npc_btn_gift": "Give Gift",
  "npc_closed_hint": "Shop closed · Open {open}–{close} ({hol})",
  "npc_festival_closed_hint": "Shop closed while everyone is at the Village Plaza festival.",
  "npc_shop_daily": "Open daily",
  "npc_holiday_fmt": "Closed {wd}",
  "door_holiday": "Today is {owner}'s weekly day off ({wd}) · {building} is closed.",
  "door_sleeping": "{owner} is fast asleep Zzz ({building} opens tomorrow at {open}).",
  "door_closing": "{building} has closed for the day ({open}–{close}). Time to step outside!",
  "sign_open": "Open",
  "sign_closed": "Closed",
  "sign_holiday": "Day Off",
  "sign_sleep": "Sleeping Zzz",
  "sign_daily": "Daily",
  "sign_hol_lbl": "Off {wd}",
  "signs": {
    "house": {
      "title": "Mae Ploy's House",
      "detail": "Enter · Sleep overnight / Kitchen cooking"
    },
    "coop": {
      "title": "Chicken Coop",
      "detail": "Enter · Trough / Nests / Incubator / Corn mill"
    },
    "shop": {
      "title": "Grandma Pha's Shop",
      "detail": "Seeds / Saplings / Medicine / Rice / Seasoning"
    },
    "clinic": {
      "title": "Dr. Prae's Clinic",
      "detail": "Treat whole coop / Adopt dog & cat"
    },
    "smithy": {
      "title": "Petch's Smithy",
      "detail": "Upgrade tools / Forge Golden Rice Ring"
    },
    "restaurant": {
      "title": "Maprang's Kitchen",
      "detail": "Order stamina dishes / Learn secret recipes"
    },
    "tent": {
      "title": "Jan's Fortune Tent",
      "detail": "Read today's luck & tomorrow's forecast"
    },
    "hut": {
      "title": "Ton's Fishing Hut",
      "detail": "Sells fresh fish for +10% bonus cash"
    },
    "mine": {
      "title": "Mine Entrance",
      "detail": "Enter · Mine copper, silver, gold & gems"
    },
    "arena": {
      "title": "Chicken Race Track",
      "detail": "Use out front to race adult hens (3/day max)"
    },
    "siamsi": {
      "title": "Siamsi Shrine",
      "detail": "Use once daily to draw luck stick (20 THB)"
    },
    "phosop": {
      "title": "Mae Phosop Shrine",
      "detail": "Pray once free/day (or use granary rice) to bless all sprites"
    },
    "granary": {
      "title": "Sprite Granary",
      "detail": "Store rice bags to feed sprites (1 cup/night)"
    },
    "barn": {
      "title": "Barn"
    },
    "rancher": {
      "title": "Uncle Sek's Ranch",
      "detail": "Buy chickens, cows, sheep, feed & contests"
    },
    "carpenter": {
      "title": "Kaew's Carpentry",
      "detail": "Farm upgrades, storage & axe"
    }
  },
  "enc": {
    "search_ph": "Search guide (e.g. Silkie, Catfish, Moonstone, Prae)...",
    "search_cnt": "Found {n} entries matching \"{q}\"",
    "search_none": "No entries matched \"{q}\". Try a shorter keyword like egg, fish, ore, or NPC name.",
    "tabs": {
      "controls": "Controls/UI",
      "map": "Village Map",
      "chickens": "Chickens",
      "crops": "Crops/Fruit",
      "village": "Villagers",
      "spirits": "Sprites",
      "fish": "Fishing",
      "mine": "Mining/Ore",
      "cooking": "Cooking",
      "activities": "Luck/Events"
    },
    "h": {
      "ctrl": "Controls & Complete HUD Guide",
      "map_farm": "Mae Ploy's Farm (West Side)",
      "map_village": "Village Square (Center)",
      "map_east_south": "South Beach, East Forest & Mine",
      "breeds": "All Chicken Breeds (Lay Rate / Egg Value / Health / Lifespan)",
      "chicken_rules": "Coop Care, Egg Grades, Incubation & Pets",
      "pets": "Adoptable Pets at Dr. Prae's Clinic (Unlocks Day 3 or 2+ Chickens)",
      "crops_tbl": "Seasonal Farm Crops & Profit",
      "orchard_tbl": "Backyard Fruit Orchard Trees",
      "forage_tbl": "Wild Forest Mushrooms, Berries & Produce",
      "npc_tbl": "All 10 Villagers: Hours, Holidays, Hangouts & Gift Preferences",
      "village_rules": "Friendship Hearts, Shop Hours, Events & Marriage",
      "spirit_tbl": "All 3 Rice Sprite Types (Max 6 Squad)",
      "spirit_rules": "Recruiting, Granary Rice, Throwing & Growth Stages",
      "fish_tbl": "All 22 Fish Species (Location / Season / Price)",
      "mine_tbl": "Ores & Gems Across All 20 Mine Floors",
      "upgrade_tbl": "Tool Upgrade Costs & Material Table (Petch's Smithy)",
      "cook_tbl": "All 20 Recipes (Ingredients / Unlock / Stamina / Sell)",
      "luck_tbl": "Luck Levels & Gameplay Modifiers",
      "events_tbl": "Festivals, Racing, Siamsi & Album Rewards"
    },
    "controls": [
      [
        "Floating Stick (Mobile)",
        "Touch and drag anywhere on the left half of the screen for a 360-degree RoV-style joystick."
      ],
      [
        "Sprint Lock (Mobile)",
        "Push the left stick to its outer edge until the bottom-right \"Run\" button glows, then tap \"Run\" once to lock sprinting until release or pull-back."
      ],
      [
        "Use Tool / Interact",
        "Tap the bottom-right \"Use\" button to till, water, sow, pet/carry hens, enter NPC services, or inspect crop growth days."
      ],
      [
        "Right-Edge Drawers (Auto-Hide)",
        "Two compact right-edge toggles: Menu (Album, Requests, Decorate, Bag, Guide, Settings) and 9-Tool Drawer. Picking a tool or walking auto-collapses the drawer."
      ],
      [
        "Top-Right HUD",
        "Time & Weather sit on top (Luck badge appears once checked); tap the Money + Goal card beneath to collapse or expand anytime."
      ],
      [
        "PC Keyboard",
        "WASD/Arrows move · Shift run · Space/E use/talk · 1–9 swap tools (4 again or C switches seeds) · F/Q whistles · T/R throws sprite · X cycles sprite · B bike · I bag · Esc settings."
      ]
    ],
    "map_farm": [
      [
        "Mae Ploy's House",
        "Sleep in bed to end the day + Kitchen stove on the left wall for cooking.",
        "Always open"
      ],
      [
        "Chicken Coop",
        "Feed trough, egg nests, 3-day incubator, corn-to-feed mill, and outdoor grazing door toggle.",
        "Always open"
      ],
      [
        "Shipping Bin",
        "Drop eggs, crops, fruit, fish, ores, forage, or dishes for full-price overnight payout.",
        "Always open"
      ],
      [
        "Sprite Granary",
        "Add rice bags from Grandma Pha; each recruited sprite eats 1 cup/night.",
        "Always open"
      ],
      [
        "Crop Plot & Orchard",
        "8×8 farm field plus 6 fruit tree plots next to the farm pond.",
        "Always open"
      ]
    ],
    "map_village": [
      [
        "Grandma Pha's Shop",
        "Sells seeds, fruit saplings, chicken medicine, rice, seasoning & animal bell (5+ hearts = 10% off · livestock & feed sold at Uncle Sek's Ranch Shop).",
        "Daily 08:00–18:00 (strolls plaza 18:00–21:00 · sleeps 21:00)"
      ],
      [
        "Dr. Prae's Clinic",
        "Pharmacy (medicine & pet food), heals all animals (200 THB) & Pet Adoption (Day 3 or 2+ chickens).",
        "09:00–17:00 (Closed Sunday)"
      ],
      [
        "Petch's Smithy",
        "Upgrades Hoe/Can/Rod/Hammer tiers 1–3 & forges the Golden Rice Ring.",
        "09:00–17:00 (Closed Thursday)"
      ],
      [
        "Maprang's Restaurant",
        "Sells stamina-restoring hot meals & teaches new recipes at 2/4/6/8 hearts.",
        "09:00–17:00 (Closed Monday)"
      ],
      [
        "Jan's Tent & Siamsi",
        "Daily Fortune Card + tomorrow forecast (100 THB) · Siamsi Shrine beside tent (20 THB/day).",
        "09:00–17:00 (Closed Saturday)"
      ]
    ],
    "map_east_south": [
      [
        "Ton's Fishing Hut",
        "Buys all caught fish immediately for +10% above shipping bin prices.",
        "09:00–17:00 (Closed Wednesday)"
      ],
      [
        "Chicken Race Track",
        "South village oval: race healthy adult chickens across 3 cups (up to 3 races/day).",
        "Always open"
      ],
      [
        "Mae Phosop Shrine",
        "South-east forest: pray once daily for free (extra blessings use granary rice) to restore all sprites to 100% energy & happiness.",
        "Always open"
      ],
      [
        "Mine Entrance",
        "North-east cliff: 20 floors of rocks, copper, silver, gold, gems, and sprite-carried chests.",
        "Always open"
      ],
      [
        "East Forest & South Beach",
        "Daily wild mushrooms/honey/fruit, 1–3 wild rice sprites daily, plus sea & river fishing.",
        "Always open"
      ]
    ],
    "chicken_rules": [
      [
        "Resting Lay Cycle",
        "Healthy, fed adult hens have a breed lay chance and rest for 1 full day (layCooldown) after laying—except Leghorns, which can lay every day."
      ],
      [
        "Feeding & Outdoor Grazing",
        "Fill the coop trough daily. On sunny non-winter days, open the coop door so hens graze grass free of trough cost. Keep hens inside during rain/storm/snow!"
      ],
      [
        "Egg Grades (C/B/A/S/Golden)",
        "Determined by affection hearts, health (80%+ required for S), and luck. Daily petting + picking up raises hearts fastest."
      ],
      [
        "Fertile Eggs & Hatching",
        "Keep an adult rooster in the coop for 60% fertile eggs. Hatch in the incubator for 3 days -> chick (7 days to adult). Grade S has 5% chance for Golden Egg."
      ],
      [
        "Cleanliness & Medicine",
        "Sweep regularly with the Broom. Dirty coops raise sickness risk; cure with medicine from Grandma Pha or visit Dr. Prae."
      ]
    ],
    "village_rules": [
      [
        "Locked Doors & Daily Life",
        "Grandma Pha opens daily 08:00–18:00; Carpenter Kaew and Uncle Sek open 08:00–17:00; the other 5 village shops open 09:00–17:00 (1 closed per day). Outside open hours, doors lock and villagers stroll outside until 21:00 sleep."
      ],
      [
        "Chatting & Heart Events",
        "Chat once/day for +10 affection. Special heart events trigger at 2, 4, 6, and 8 hearts (and Maprang unlocks recipes)."
      ],
      [
        "Gift Giving",
        "1 gift/day per villager: Loved +80 · Liked +40 · Neutral +15 · Disliked -30. Check each villager’s preferences in the table above."
      ],
      [
        "Marriage & Spouse Help",
        "Reach 10 hearts with any of the 6 marriageable villagers (Prae, Ton, Petch, Maprang, Jan, or Kaew), forge a Golden Rice Ring at Petch’s Smithy (3 gold ore + 3,000 THB), and propose. Your spouse helps every morning!"
      ],
      [
        "Daily Requests",
        "Villagers post new item requests each night. Deliver via talk/board for bonus cash and friendship."
      ]
    ],
    "spirit_rules": [
      [
        "Recruiting Wild Sprites",
        "1–3 wild sprites appear in East Forest each day. Bring them their favorite item type to recruit (cap 6)."
      ],
      [
        "Granary Upkeep",
        "Each sprite eats 1 cup of rice from the granary per night. Hungry sprites lose 25% happiness/night and leave at 0%."
      ],
      [
        "Throw & Whistle",
        "Throw (T or tap right half of screen) onto tilled/planted crops, trough, mine rocks/chests, or water. Press F to call everyone back."
      ],
      [
        "Growth & Golden Luck",
        "Work grants XP (30 XP -> Green Ear, 100 XP -> Golden Ear). Golden Ear sprites can whisper today’s fortune for free!"
      ]
    ],
    "luck_tbl": [
      [
        "-2 (Terrible)",
        "0% egg upgrade · −6% fishing zone · 15% ore bonus · sickness risk 40% higher"
      ],
      [
        "-1 (Bad)",
        "0% egg upgrade · −3% fishing zone · 20% ore bonus · sickness risk 20% higher"
      ],
      [
        "0 (Average)",
        "Baseline · 25% ore bonus · normal sickness risk"
      ],
      [
        "+1 (Good)",
        "+5% egg upgrade · +3% fishing zone · 30% ore bonus · sickness risk 20% lower"
      ],
      [
        "+2 (Great)",
        "+10% egg upgrade · +6% fishing zone · 35% ore bonus · sickness risk 40% lower"
      ]
    ],
    "events_tbl": [
      [
        "Siamsi Shrine (next to Tent)",
        "Shake once/day (20 THB) to reveal Fortune Card and gain a 30% chance to bump negative luck up +1 level."
      ],
      [
        "Chicken Contest (Summer 14)",
        "Carry a hen with 8+ hearts & 80%+ health to Grandma Pha’s shop to compete for 2,000 THB."
      ],
      [
        "Egg Festival (Fall 20)",
        "Enter a Grade S egg at Grandma Pha’s shop to win 3,000 THB + a Golden Egg!"
      ],
      [
        "Village Chicken Race",
        "Up to 3 races/day south of the village. Tap Cheer inside the green needle zone to surge ahead!"
      ],
      [
        "Collection Album",
        "Discover 25% / 50% / 75% / 100% of all entries to claim cash milestones up to 10,000 THB."
      ]
    ]
  },
  "chat": {
    "cook|vet": [
      [
        "vet",
        "Maprang, any tom yum today? I'm starving"
      ],
      [
        "cook",
        "Sure, Dr. Prae. A big bowl for you"
      ]
    ],
    "fisher|smith": [
      [
        "fisher",
        "Petch, can you sharpen my hooks?"
      ],
      [
        "smith",
        "...Sure. Come back tomorrow"
      ]
    ],
    "cook|fisher": [
      [
        "cook",
        "Ton, is the snakehead fresh today?"
      ],
      [
        "fisher",
        "Straight from the river!"
      ]
    ],
    "teller|vet": [
      [
        "teller",
        "Your luck is good today, Dr. Prae"
      ],
      [
        "vet",
        "Really? Then today's cases will go well"
      ]
    ],
    "smith|teller": [
      [
        "teller",
        "Petch, the cards say you'll meet someone special"
      ],
      [
        "smith",
        "...Don't tease me"
      ]
    ],
    "cook|teller": [
      [
        "cook",
        "Jan, guess what I cooked today"
      ],
      [
        "teller",
        "Omelette rice... the smell told me"
      ]
    ],
    "fisher|vet": [
      [
        "fisher",
        "Doc, a chicken by the pier looks sleepy"
      ],
      [
        "vet",
        "I'll go check on it"
      ]
    ],
    "cook|smith": [
      [
        "smith",
        "Yesterday's fried rice... good"
      ],
      [
        "cook",
        "Ha! That's the longest you've talked all year, Petch"
      ]
    ],
    "pha|vet": [
      [
        "pha",
        "Doctor, my hen is coughing"
      ],
      [
        "vet",
        "I'll come and look, Grandma"
      ]
    ],
    "fisher|teller": [
      [
        "teller",
        "Ton, it will rain tomorrow. Don't go to sea"
      ],
      [
        "fisher",
        "Okay, I always trust you, Jan"
      ]
    ],
    "generic": [
      [
        "a",
        "Lovely weather today"
      ],
      [
        "b",
        "Yes, perfect for a walk on the beach"
      ]
    ]
  },
  "p34": {
    "bag": "Bag {u}/{c} slots",
    "bag_full": "Bag full — moved {item} ×{n} to the storage chest at home",
    "bag_full_take": "Bag full ({c} slots). Make room first",
    "tools_free": "Tools, chicken feed and medicine do not use bag slots",
    "chest": "Storage Chest",
    "chest_where": "The storage chest is in your house",
    "chest_empty": "The chest is empty",
    "take": "Take",
    "put": "Store",
    "put_all": "Store all",
    "sort": "Sort",
    "quick_stack": "Quick stack",
    "quick_done": "Stored {n} stacks",
    "in_chest": "In chest",
    "in_bag": "In bag",
    "sell_all": "Sell all (except ★)",
    "sell_all_confirm": "Ship {n} items for {v} THB? Starred ★ items are kept",
    "sell_all_done": "Put {n} items in the bin ({v} THB)",
    "sell_none": "Nothing to sell (★ items are kept)",
    "star_hint": "Tap ★ to keep an item from Sell All and from category crafting ingredients",
    "craft": "Craft",
    "craft_where": "Craft at home or at the smithy",
    "craft_ok": "Crafted {item}",
    "craft_queued": "Crafting {item} — ready in {d} day(s) (delivered to the chest)",
    "craft_bag": "Bag expanded to {n} slots",
    "craft_need": "Needs",
    "craft_money": "Fee {n} THB",
    "craft_days": "Takes {d} day(s)",
    "craft_now": "Instant",
    "craft_btn": "Craft",
    "locked": "Locked",
    "done_once": "Done",
    "queue": "In progress",
    "queue_left": "{d} day(s) left",
    "cats": {
      "material": "Materials",
      "farm": "Farm & gear",
      "luck": "Charms",
      "jewel": "Jewelry"
    },
    "book": "Crafting Guide",
    "book_intro": "Core loop: mine / fish → ores and gems → smelt bars → craft charms, gear and jewelry (sells for about 2× its materials)",
    "book_unlock": "Unlock",
    "book_effect": "Effect",
    "tok": {
      "egg": "Egg (any grade)",
      "eggA": "Egg grade A+",
      "eggS": "Egg grade S",
      "fish": "Fish (any)",
      "fishRare": "Legendary fish",
      "crop": "Crop",
      "forage": "Forage"
    },
    "hint": {
      "u_always": "Available from the start",
      "u_floor5": "Reach mine floor 5",
      "u_floor8": "Reach mine floor 8",
      "u_floor10": "Reach mine floor 10",
      "u_floor12": "Reach mine floor 12",
      "u_fish3": "Catch 3 fish",
      "u_fish25": "Catch 25 fish",
      "u_bag1": "Buy the first bag upgrade",
      "u_amulet": "Mine floor 15 + 40 fish caught + 10 successful crafts"
    },
    "eff": {
      "bar_copper": "Crafting material",
      "bar_silver": "Crafting material",
      "bar_gold": "Crafting material",
      "bait": "Used automatically when fishing: wider green zone + treasure chance",
      "bait_gold": "Stronger bait",
      "bomb": "Use in the mine: breaks all rocks within 2 tiles, no stamina",
      "bag_1": "Bag 18 → 24 slots",
      "bag_2": "Bag 24 → 36 slots",
      "charm_kaechong": "Consumable: turns today’s bad luck (−1/−2) into neutral · once per day",
      "charm_neck": "Wear: −50% animal sickness · lasts 7 days then breaks",
      "charm_lucky": "Wear: wider fishing zone, +10% treasure, +20% ore · 7 days",
      "charm_amulet": "Permanent: −20% sickness and luck never below −1 · craft once",
      "ring_ruby": "Sells for 2,900 THB",
      "pendant_sapphire": "Sells for 2,300 THB",
      "crown_moon": "Sells for 5,200 THB",
      "ladder": "Use in the mine to go down 3 floors at once"
    },
    "use": "Use",
    "wear": "Wear",
    "wearing": "Wearing ({d} days left)",
    "wearing_perm": "Wearing (permanent)",
    "charm_ok_kaechong": "Bad luck cleared. Today is now neutral",
    "charm_cooldown": "The breaker works once per day",
    "charm_not_bad": "Your luck is not bad today",
    "charm_ok_wear": "Wearing {item} ({d} days)",
    "charm_ok_amulet": "Amulet on. Luck will never drop below −1",
    "charm_wearing": "Already wearing this",
    "bomb_ok": "Boom! Broke {n} rocks",
    "bomb_where": "Bombs only work in the mine",
    "bomb_none": "No rocks nearby",
    "equip": "Worn charms",
    "equip_none": "No charm worn",
    "pet": "Pet",
    "hold": "Pick up",
    "info": "Info",
    "petted": "Already petted today",
    "chick_cant_hold": "Chick is too small to hold",
    "whistle_none": "All sprites are already with you",
    "notif": "Notifications",
    "notif_empty": "No notifications yet",
    "notif_clear": "Clear",
    "fish_treasure": "Treasure!",
    "fish_treasure_got": "Treasure chest: {item}",
    "fish_treasure_money": "Treasure chest: {n} THB",
    "fish_pat": {
      "steady": "Steady pull",
      "dart": "Fast darts",
      "trick": "Sudden reversals"
    },
    "rich_vein": "Rich vein!",
    "rich_drop": "Rich vein: {item} ×{n}",
    "weak_hit": "Weak spot! Stronger hit, no stamina used",
    "sick_alert": "{name} is sick — give medicine or visit Dr. Prae",
    "luck_sick": "Chicken sickness risk: {v}",
    "luck_sick_normal": "normal",
    "luck_sick_less": "{n}% lower",
    "luck_sick_more": "{n}% higher",
    "export_hint": "Back up save to a file (Export)",
    "acct": "Player Account",
    "acct_login": "Log in",
    "acct_register": "Create account",
    "acct_logout": "Log out",
    "acct_title": "Cloud Account",
    "acct_new": "Create new account",
    "acct_hint_login": "No account yet? Tap the “Create account” tab above",
    "acct_hint_register": "Already have an account? Tap the “Log in” tab above",
    "upload_ask": "A save was found on this device. Upload it to the cloud to play on other devices? (your local save is not changed)",
    "upload_yes": "Upload now",
    "upload_no": "Not now",
    "acct_user": "Username (a-z, 0-9, _ 3–20 chars)",
    "acct_pass": "Password (8+ characters)",
    "acct_as": "Logged in as {u}",
    "acct_offline": "Accounts work only when the game is opened from the website (Cloudflare). Local saves still work.",
    "acct_note": "Optional — without an account the game saves on this device as before. With an account your save is backed up and can continue on other devices.",
    "acct_err": {
      "exists": "Username already taken",
      "bad_user": "Invalid username",
      "bad_pass": "Password must be 8–72 characters",
      "invalid": "Wrong username or password",
      "locked": "Too many attempts. Wait 15 minutes",
      "rate_limited": "Too many requests. Please wait a moment",
      "network": "Cannot reach the server",
      "server": "Server error. Try again later"
    },
    "sync_up": "Uploaded your local save to the cloud",
    "sync_ok": "Cloud save synced",
    "sync_fail": "Cloud sync failed (local save is safe)",
    "sync_pick": "Two saves found. Choose which one to continue",
    "sync_local": "This device",
    "sync_cloud": "Cloud",
    "sync_day": "Year {y} {season} day {d} ({m} THB)",
    "sync_backup": "The other save is kept as a backup on this device",
    "sync_conflict": "The cloud save was updated from another device",
    "cloud_on": "Cloud backup: on",
    "cloud_last": "Last sync {t}"
  },
  "rpt_charm_broke": "{item} wore out and broke",
  "rpt_craft_done": "{item} is ready in the storage chest at home",
  "rpt_bag_overflow": "Bag full: moved {n} stacks to the storage chest at home",
  "p4": {
    "site_title": "Barn Site",
    "site_lead": "Build a barn to raise dairy cows and sheep — extra income next to your chickens",
    "site_get": "You get",
    "site_cost": "{n} THB · ready tomorrow morning",
    "site_items": [
      "Barn for 4 animals (cows / sheep) with a hay trough and hay box",
      "Fenced pasture (45 tiles): plant grass or let wild grass grow",
      "Cheese press and spinning wheel (processed goods sell for 1.5x)",
      "4 new recipes: Thai Iced Tea, Milk Egg Cake, Cheese Omelette, Cheese Fried Rice",
      "10 starter hay · animals, tools and more hay at Uncle Sek’s Ranch Shop"
    ],
    "site_note": "Cow {cow} THB, milk daily · Sheep {sheep} THB, wool every 3 days · feed grass every day or they get hungry and sick",
    "site_buy": "Build barn {n} THB",
    "site_money": "Not enough money",
    "site_building": "Carpenters are building. Ready on day {d}",
    "site_done": "Barn ordered! Ready tomorrow morning",
    "barn_locked": "The barn is not finished",
    "barn_info": "Barn · animals {n}/{cap} · hay {hay}/{max} · trough {t}",
    "shop_section": "Cows & Sheep",
    "barn_full": "Barn is full ({cap})",
    "silo_full": "Hay box is full",
    "bought_animal": "New {kind} named {name} is in the barn",
    "bought_tool": "Got {item}",
    "hay_box": "Hay box {n}/{max}",
    "trough_filled": "Added {n} hay",
    "trough_full": "Trough is full",
    "no_hay": "No hay. Cut pasture grass or buy at Uncle Sek’s",
    "door_open": "Barn door open: animals graze in the pasture",
    "door_closed": "Barn door closed: animals stay inside",
    "grass_planted": "Grass planted",
    "grass_cut": "Cut 1 hay ({n})",
    "grass_young": "Grass is still short",
    "grass_need_seed": "Need grass seed (Uncle Sek)",
    "pet": "Pet",
    "brush": "Brush",
    "brushed": "Brushed today",
    "need_brush": "Need a brush (Uncle Sek)",
    "info": "Info",
    "medicine": "Medicine",
    "milk": "Milk",
    "shear": "Shear",
    "milked": "Got {item}",
    "sheared": "Got {item}",
    "not_ready": "{name} is not ready",
    "need_pail": "Need a milk pail",
    "need_shears": "Need shears",
    "breed": "Breed",
    "breed_ok": "{name} is pregnant. Birth in {d} days",
    "breed_err": {
      "young": "Must be an adult",
      "pregnant": "Already pregnant",
      "hearts": "Needs at least 4 hearts",
      "barnFull": "Barn is full, no room for a baby",
      "noKit": "Need a breeding kit (Uncle Sek)"
    },
    "card": "{kind} · {stage} · health {h}% {status}",
    "stage": {
      "baby": "Baby",
      "adult": "Adult"
    },
    "kind": {
      "cow": "Dairy cow",
      "sheep": "Sheep"
    },
    "st_sick": "· sick",
    "st_preg": "· pregnant ({d} days)",
    "st_ready": "· ready",
    "st_hungry": "· hungry",
    "wool_in": "Wool ready in {d} days",
    "press": "Cheese Press",
    "wheel": "Spinning Wheel",
    "machine_hint": "Put in 1 item, collect tomorrow (max {n})",
    "machine_put": "Put in",
    "machine_queue": "Working {n}/{max}",
    "machine_none": "No {item} in your bag",
    "machine_full": "Machine is full",
    "machine_ok": "Added {item}, ready tomorrow",
    "ranch_panel": "Cows & Sheep",
    "animals_none": "No animals yet. Buy them at Uncle Sek’s",
    "power": "Battery Saver",
    "power_auto": "Auto (recommended)",
    "power_off": "Off (smoothest, more battery)",
    "power_note": "Lowers frame rate only while idle or in menus. Same graphics and resolution; walking, fishing and races stay at 60 fps",
    "sign_barn": "Barn · tap for status"
  },
  "rpt_animal_sick": "{name} is sick. Give medicine",
  "rpt_animal_grown": "{name} is fully grown",
  "rpt_animal_died": "{name} died from neglect",
  "rpt_animal_hungry": "{name} is hungry (no grass)",
  "rpt_animal_born": "{name} gave birth to {baby}",
  "rpt_animal_ready": "{n} animals ready to milk/shear",
  "rpt_machine_done": "{item} is ready",
  "rpt_barn_built": "The barn is finished!",
  "p41": {
    "stam": "Energy",
    "sp_tired": "{type} sprite is exhausted and stopped working (still follows)",
    "sp_energy": "Energy {n}/100",
    "feed": "Feed",
    "feed_none": "No favourite item or cooked dish in your bag",
    "feed_full": "This sprite is not tired",
    "feed_ok": "{type} sprite +{g} energy ({n}/100)",
    "fav_hint": "Favourite item +{g} · cooked dish + its stamina · fully rested every new day",
    "bless_title": "Mae Phosop’s Blessing",
    "bless_free": "Free blessing today: every sprite fully rested and happy",
    "bless_rice": "Bless again for {n} rice cups from the granary ({m} sprites) · granary has {g}",
    "bless_btn": "Bless",
    "bless_ok": "Mae Phosop blessed {n} sprites",
    "bless_no_rice": "Not enough rice in the granary (need {n})",
    "bless_none": "No sprites yet",
    "farm_title": "Farm",
    "book_title": "Book",
    "chickens": "My chickens",
    "spirits": "Rice sprites",
    "ranch": "Cows & sheep",
    "quests": "Village requests",
    "arena": "Chicken race",
    "album": "Collection album",
    "guide": "How to play",
    "craftbook": "Crafting guide",
    "goals": "Goals",
    "friends": "Villagers",
    "calendar": "Festival calendar",
    "house_hint": "Storage chest, crafting table, decoration box, diary, calendar and TV are inside your house",
    "diary_title": "Diary",
    "diary_saved": "Game saved",
    "account": "Account",
    "power": "Battery saver",
    "version": "Version",
    "dev_on": "Developer mode on",
    "dev_btn": "Enter code (developer)",
    "dev_title": "Developer console",
    "dev_note": "For testing. A save that used codes is permanently tagged DEV",
    "dev_run": "Run",
    "dev_ph": "e.g. money 50000",
    "dev_tag": "DEV",
    "rotate": "Turn your phone sideways for the best experience",
    "rotate_ok": "Keep playing in portrait"
  },
  "p42": {
    "tv_title": "TV Shopping",
    "tv_note": "Order today, delivered tomorrow morning",
    "tv_owned": "Owned",
    "tv_ordered": "Ordered · tomorrow",
    "tv_buy": "Order",
    "tv_ok": "Ordered {item}, arriving tomorrow",
    "eff": {
      "rug": "House decoration",
      "ball": "Pet happiness drops half as fast, +5 daily",
      "lamp": "House decoration",
      "fan": "House decoration",
      "radio": "Sprites +5 happiness daily",
      "rice_cooker": "+2 granary rice daily",
      "cookware": "25% chance to cook 2 dishes",
      "scarecrow": "15% chance of +1 crop at harvest",
      "fridge": "Food, eggs, milk and cheese use no bag slots",
      "aquarium": "House decoration",
      "bicycle": "Ride 85% faster outdoors · hold Run or press B to mount/dismount",
      "sprinkler": "Waters 12 planted tiles every morning"
    },
    "rancher_title": "Uncle Sek’s Animal Shop",
    "rancher_closed": "Uncle Sek is open 08:00–17:00 (closed Friday)",
    "contest_btn": "Enter contest",
    "contest_title": "{kind} contest",
    "contest_pick": "Choose an animal",
    "contest_gold": "{name} won! {n} THB + gold ribbon, products permanently one grade higher",
    "contest_silver": "{name} came second: {n} THB + silver ribbon",
    "contest_lose": "{name} did not place (needs 7 hearts + 80% health)",
    "contest_err": {
      "notToday": "No contest today",
      "already": "Already entered this year",
      "young": "Must be an adult",
      "sick": "Animal is sick and must be healed first"
    },
    "recipes_title": "Maprang’s recipes",
    "recipe_buy": "Buy recipe",
    "recipe_ok": "Learned {item}. Cook it at the stove at home",
    "recipe_none": "You know every recipe",
    "menu_buy": "Order food",
    "cal_title": "Festival Calendar",
    "cal_today": "Today",
    "fest_cow": "Cow contest (Uncle Sek)",
    "fest_chicken": "Chicken contest (Grandma Pha)",
    "fest_sheep": "Sheep contest (Uncle Sek)",
    "fest_egg": "Egg festival (Grandma Pha)",
    "fest_today": "Festival today: {name}",
    "notif_tabs": {
      "all": "All",
      "quest": "Requests",
      "farm": "Farm",
      "other": "Other"
    },
    "pinned": "Not done",
    "autosave": "Auto-saved",
    "crash_title": "Display problem",
    "crash_msg": "Chrome took back the graphics memory. Your game was saved. Tap to reload (switches to the low-memory renderer)",
    "crash_btn": "Reload",
    "jobs_title": "Rice sprites",
    "job": {
      "none": "Follow",
      "water": "Water crops",
      "fish": "Fish at the pond"
    },
    "job_fish_only": "Only Riceberry sprites can fish",
    "pick_throw": "Choose who to throw",
    "selected": "Selected",
    "sp_fish_got": "Sprite caught {item}",
    "quarrel": "Two sprites are quarrelling! They stopped working. Give each a favourite item or dish",
    "quarrel_tag": "quarrel",
    "calm": "Calm (give)",
    "calm_ok": "They made up",
    "calm_half": "This one calmed down, the other is still upset",
    "calm_fail": "Needs a favourite item or a dish",
    "lift_title": "Mine Lift",
    "lift_floor": "Floor {f} · {n} THB",
    "lift_none": "No checkpoints yet (reach floor 5, 10, 15)",
    "lift_from1": "Start at floor 1 (free)",
    "checkpoint": "Checkpoint floor {f} unlocked! Take the lift here next time",
    "ladder_use": "Use ladder (down {n})",
    "ladder_ok": "Climbed down to floor {f}",
    "ladder_err": {
      "today": "One ladder per day",
      "none": "No ladder (craft: 10 logs + 1 silver bar)",
      "bottom": "Cannot go further"
    },
    "dig_ok": "Dug up {item}",
    "dig_treasure": "A treasure chest in the sand!",
    "dig_none": "Nothing here. Look for bubbles",
    "pet_title": "{name}",
    "pet_cat": "Cat",
    "pet_dog": "Dog",
    "pet_btn": "Pet",
    "feed_btn": "Feed",
    "pet_stats": "Happiness {h}%",
    "pet_err": {
      "already": "Already done today",
      "noFood": "No food (Uncle Sek sells it)",
      "none": "No pet yet",
      "starred": "Pet food is starred/locked (unstar in bag first)"
    },
    "pet_hint": "Pet or feed every day so happiness does not drop · closer friends bring more gifts",
    "fridge_title": "Refrigerator",
    "fridge_note": "Food, eggs, milk and cheese no longer use bag slots",
    "treasure_got": "Treasure! {item}",
    "treasure_tap": "A treasure is hooked too! Tap when the needle is in the gold zone",
    "treasure_miss": "The treasure slipped away",
    "fish_first": "Land the fish first",
    "cook_anim": "Cooking…",
    "incubator_busy": "Hatching {n}"
  },
  "rpt_delivered": "The courier delivered your {item}",
  "rpt_sprinkler": "The sprinkler watered {n} tiles",
  "rpt_dog_dig": "Your dog dug up {item}",
  "rpt_dog_treasure": "Your dog found a treasure chest!",
  "rpt_quarrel": "Two sprites started quarrelling this morning. Calm them with favourite items",
  "rpt_quarrel_over": "The quarrelling sprites made up on their own",
  "p43": {
    "title": "Kaew’s Carpentry",
    "hours": "Takes orders 08:00–17:00 · closed Tuesday · one job at a time",
    "eff": {
      "field2": "32 new field tiles below the old field",
      "storage": "Chest holds 30 more stacks (up to 3 times)",
      "workbench": "Multi-day crafts finish 1 day sooner",
      "bed": "Max energy +10",
      "coop2": "Coop 16 → 24 chickens",
      "barn2": "Barn 4 → 8 animals",
      "house": "Bigger house, max energy +20",
      "coop1": "Coop holds 8 → 16 chickens",
      "barn": "New barn for 4 cows/sheep (also teaches dairy recipes)"
    },
    "cost": "{n} THB + {l} logs",
    "days": "{d} working day(s)",
    "order": "Hire",
    "done": "Built",
    "done_n": "Done {n}/{m}",
    "err": {
      "busy": "Kaew is already on another job",
      "money": "Not enough money",
      "logs": "Not enough logs",
      "done": "Already built",
      "need": "Not available yet"
    },
    "need_coop16": "Expand the coop to 16 first (Kaew's carpentry)",
    "need_barn": "Build the barn first",
    "ordered": "Kaew is hired and works during her hours ({d} working day(s))",
    "working": "Building: {item} · {p}% · about {d} day(s) left",
    "idle": "Kaew is free",
    "at_work": "Kaew is working on site (farm)",
    "closed": "Kaew takes orders 08:00–17:00 (closed Tuesday)",
    "axe_buy": "Buy axe",
    "axe_info": "Chop trees in the east forest for {n} logs · stumps regrow in 5 days",
    "axe_owned": "You have an axe",
    "chop_ok": "Chopped {n} logs",
    "chop_stump": "Just a stump for now",
    "chop_noaxe": "You need an axe (carpentry)",
    "chop_where": "Only trees in the east forest can be chopped",
    "logs_have": "Logs: {n}",
    "chest_full": "The chest is full ({n} stacks). Kaew can enlarge it",
    "chest_cap": "Chest {u}/{c} stacks",
    "region": {
      "farm": "Farm",
      "town": "Village",
      "forest": "East forest",
      "beach": "Beach"
    }
  },
  "rpt_carp_done": "Kaew finished the {item}!",
  "p45": {
    "status_title": "Status",
    "tab_people": "People",
    "tab_animals": "Animals",
    "tab_spirits": "Spirits",
    "player_card": "Farmer",
    "luck_today": "Today's luck",
    "stamina_fmt": "Energy {cur}/{max}",
    "tools_head": "Tools",
    "axe_yes": "Axe owned",
    "axe_no": "No axe yet",
    "villagers_head": "Villagers",
    "spouse_tag": "Spouse",
    "chickens_head": "Chickens",
    "ranch_head": "Cows & Sheep",
    "no_barn": "No barn yet (hire Kaew at the carpentry to build one)",
    "pets_head": "Pets",
    "stage_elder": "Elder",
    "happy_fmt": "Happiness {n}%",
    "order_hint": "Throw line order (top = thrown first · tap ▲▼ to reorder)",
    "grow_hint": "To grow: work (thrown or auto-job) + happiness ≥ 50",
    "xp_fmt": "XP {x}/{n}",
    "xp_max": "Max stage",
    "fish_bonus": "Fish catch {p}%",
    "move_up": "Move up",
    "move_down": "Move down",
    "diary_summary": "Today's Farm Summary",
    "diary_stats": "Lifetime Stats",
    "diary_recent": "Recent Morning Log",
    "diary_none": "No recent events yet",
    "diary_cloud": "Cloud: signed in as {u}",
    "diary_local_only": "Cloud: offline (local browser save)",
    "diary_last_save": "Last saved: {t}",
    "diary_never_saved": "Not manually saved this session",
    "diary_import": "Import save",
    "stat_eggs": "Eggs",
    "stat_crops": "Crops",
    "stat_fish": "Fish",
    "stat_mine": "Deepest mine",
    "stat_album": "Album",
    "open_quests": "View all requests",
    "courier_here": "The courier delivered your TV parcel to the front door!",
    "village_deco_returned": "Village renovated: returned {n} decoration(s) to your bag",
    "recovery_title": "Account Recovery Code (save this!)",
    "recovery_warn": "Shown only once. Use this to reset your password if you forget it.",
    "recovery_copy": "Copy code",
    "recovery_copied": "Recovery code copied",
    "recovery_regen": "New recovery code",
    "forgot_btn": "Forgot password",
    "reset_title": "Reset Password",
    "reset_code": "Recovery code (XXXX-XXXX-XXXX)",
    "reset_new_pass": "New password (8+ chars)",
    "reset_ok": "Password reset! Save your new recovery code.",
    "err_rate_limited": "Too many attempts. Please wait and try again.",
    "err_bad_recovery": "Invalid username or recovery code",
    "err_turnstile": "Verification failed. Please try again.",
    "ranch_talk": {
      "pha": [
        "Cows and sheep love fresh pasture grass—let them out when the sun is shining!"
      ],
      "vet": [
        "Brushing your cows and sheep daily keeps them healthy and boosts product grades."
      ],
      "smith": [
        "Folks keep asking for pails and shears lately—your ranch must be thriving!"
      ],
      "cook": [
        "Fresh cheese from the barn makes every dish twice as delicious!"
      ],
      "teller": [
        "Check your luck before entering a seasonal cow or sheep contest!"
      ],
      "fisher": [
        "Heard your barn has a cheese press and spinning wheel now—quite the farm!"
      ]
    }
  },
  "rpt_animal_elder": "{name} has become an elder (living peacefully on the farm).",
  "weekday_short": [
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun"
  ],
  "p419": {
    "open_daily": "Open daily",
    "closed_on": "Closed {wd}",
    "hours": "{a}–{b}",
    "svc_rancher": "Ranch shop",
    "svc_carpenter": "Order work / buy logs",
    "courier_note": "Delivers TV orders in the morning (09:00–10:00) and visits the village gate on Wednesdays 08:00–17:00 (skips rainy days)",
    "closed_note": "Closed now · {h} · {d}",
    "talk": "Talk to {name}",
    "gift": "Give a gift",
    "logs_buy": "Buy logs",
    "logs_each": "1 log · {p} THB",
    "logs_ok": "Bought {n} logs",
    "barn_by_carp": "Kaew builds the barn (order at her workshop, 08:00–17:00, closed Tuesday)",
    "barn_building": "Kaew is building the barn · {p}% · {d} days left",
    "hol_title": "Weekly holidays",
    "hol_none": "No shop closed",
    "today": "Today",
    "act": {
      "use": "Use",
      "pet": "Pet",
      "hold": "Hold",
      "put": "Put",
      "info": "Info",
      "med": "Heal",
      "brush": "Brush",
      "milk": "Milk",
      "shear": "Shear",
      "talk": "Talk"
    },
    "lines": {
      "rancher": {
        "greet": [
          "Oh, you came! How are the animals today?",
          "Welcome, have a look at the hens, cows and sheep."
        ],
        "off": [
          "The herd is asleep, so I am out for a stroll."
        ],
        "chat": [
          "Cows give good milk when the trough has hay every day.",
          "Sheep need three days before shearing.",
          "Pet your animals daily and they will love you."
        ],
        "ev": [
          "Your farm is really taking shape.",
          "I see you caring for the animals every day. I am proud.",
          "When I was young I started with a single cow too.",
          "If I ever retire, this cow bell is yours."
        ]
      },
      "carpenter": {
        "greet": [
          "Hi! Tell me what you want built.",
          "Wood ready, saw ready. What shall we build?"
        ],
        "off": [
          "Resting my hammer today."
        ],
        "chat": [
          "Buy logs from me, or chop trees in the forest with an axe.",
          "A bigger coop means more chickens.",
          "I take one job at a time."
        ],
        "ev": [
          "This farm gets prettier every day.",
          "I love the rooster calls here in the morning.",
          "My father gave me this hammer twenty years ago.",
          "If you want something special, ask me first."
        ]
      },
      "courier": {
        "greet": [
          "Delivery is here!",
          "Morning! Any parcels today?"
        ],
        "off": [
          "No deliveries today, just a walk."
        ],
        "chat": [
          "TV orders arrive in the morning.",
          "The village gate is lovely in the morning.",
          "If nobody is home I leave parcels at the door."
        ],
        "ev": [
          "Your farm is my favourite stop.",
          "The eggs you gave me were delicious.",
          "I wish I had a bicycle like yours.",
          "Thanks for always being kind to me."
        ]
      }
    }
  },
  "p420": {
    "bell_info": "Ring it: nearby animals come to you and show a heart for 10 s (full heart = loved today)",
    "bell_ring": "Ding! {n} animals called · loved today {d}/{n}",
    "bell_none": "Ding! No animals nearby",
    "slot_title": "Quick button",
    "slot_note": "Long-press the quick button to change it any time · keyboard: C",
    "slot_pet": "Pet",
    "slot_hold": "Hold",
    "slot_put": "Put",
    "slot_set": "Quick button: {a}",
    "bike_on": "On the bicycle",
    "bike_off": "Bicycle parked here",
    "bike_btn": "Bike",
    "bike_in": "Bicycle parked at the door"
  },
  "p422": {
    "panel": "Tools",
    "for_act": "Use button",
    "for_slot": "Quick button",
    "tab_animal": "Animals",
    "tab_tool": "Tools",
    "tab_other": "Other",
    "note_act": "Tap to hold it (Use button) · tap seeds again to switch type",
    "note_slot": "Tap to set the quick button · long-press the quick button to open this · keyboard C",
    "bike": "Bicycle",
    "empty": "Empty",
    "inc_label": "{n}/{m} eggs · {d} days left",
    "inc_today": "{n}/{m} eggs · hatching tomorrow!",
    "hold_none": "Nothing to hold here",
    "pet_hug": "You hugged {name} ♥",
    "pet_hug2": "You hugged {name} (already hugged today)",
    "run_bike": "Bike",
    "bike_out_only": "Bicycle can only be ridden outdoors"
  },
  "coop_door_closed": "Coop door closed: chickens stay inside",
  "p423": {
    "full": "Stamina is full — no need to eat",
    "chest_full": "The chest is full",
    "bag_full": "Your bag is full",
    "stamina_gain": "+{n} stamina",
    "closed": "Closed",
    "med_max": "You can carry up to {n} medicine",
    "cook_cost": "ingredients worth {n} THB, more than the dish sells for",
    "recipes_locked": "{n} more recipes — buy them at Maprang's",
    "fridge_off": "The fridge is not set up yet — order it on the TV",
    "fridge_empty": "Nothing fresh in the fridge yet",
    "fridge_note": "{n} fresh item types (eggs, milk, cheese, dishes) are kept here and take no bag slots"
  },
  "rank4": "Provincial Star Farm",
  "rank5": "Master Farmer",
  "rank6": "Living Farm Legend",
  "rank7": "Monarch of Mae Ploy Farm",
  "starred_blocked": "This item is starred (★). Unstar it before using.",
  "bad_amount": "Invalid quantity",
  "trough_auto_filled": "Auto-filled 1 feed portion for your new chicken.",
  "trough_needs_refill": "Remember to add feed to the trough for your new chicken!",
  "pause_on_blur": "Pause clock when unfocused",
  "deep_sea": {
    "pier_title": "Village Deep-Sea Pier",
    "island_coral_bay": "Coral Bay",
    "island_deep_trench": "Deep Trench",
    "island_emerald_abyss": "Emerald Abyss",
    "locked": "Locked (complete previous island)",
    "progress": "Discovered {c}/{t}",
    "buy_ticket": "Buy Boat Ticket ({price} THB)",
    "ticket_owned": "Boat tickets: {n}",
    "sail_charter": "Charter Fisher's Boat ({cost})",
    "sail_private": "Sail Private Boat (Free · 24/7)",
    "fisher_closed_wed": "Fisher is off on Wednesdays (build a private boat to sail 24/7!)",
    "fisher_closed_hours": "Fisher sails between 09:00–17:00",
    "need_boat_tip": "Commission Carpenter Kaew to build a Private Boat (50,000 THB + 100 logs) to sail free anytime!",
    "island_unlocked": "New Island Unlocked: {name}!",
    "btn_cast": "Cast",
    "btn_reel": "Hold to Reel",
    "btn_skill": "Spirit Skill",
    "btn_switch_island": "Switch Island",
    "btn_back": "Sail Back",
    "hint_aim": "Release to cast",
    "hint_counter_l": "Swipe LEFT!",
    "hint_counter_r": "Swipe RIGHT!",
    "time_slow": "Clock 50% speed",
    "caught_title": "Caught!",
    "escaped_toast": "The fish got away...",
    "line_snap_toast": "Line snapped! Watch tension",
    "escape_miss_bite": "Missed the bite window!",
    "escape_far": "Fish swam too far away!",
    "perfect_cast": "PERFECT CAST! +Rare bite & +15% power",
    "great_cast": "GREAT CAST! Nice aim!",
    "radar_hint": "Release inside the GOLD zone for PERFECT CAST!",
    "tension_lbl": "Tension",
    "fish_hp_lbl": "Fish HP",
    "dist_lbl": "Dist",
    "rotate_hint": "Rotate to Landscape for full fishing view",
    "rotate_skip": "Keep Portrait",
    "unknown_fish": "???",
    "target_locked": "Locked: {name}",
    "sweet_spot": "SWEET!",
    "danger_spot": "SNAP RISK!",
    "slack_warn": "SLACK! REEL!",
    "jump_warn": "JUMP INCOMING!",
    "swipe_down": "SWIPE DOWN!",
    "stunned_free": "STUNNED! FREE REEL!",
    "jump_counter_ok": "JUMP COUNTER! -15% HP · Stunned 2s!",
    "jump_fail_toast": "Fish thrashed airborne! Tension spiked!",
    "jump_wrong_toast": "Wrong slash direction! Fish thrashed violently!",
    "line_guard_on": "GUARD ≤70%",
    "skill_1_name": "Power Strike",
    "skill_2_name": "Shock Interrupt",
    "skill_3_name": "Line Guard",
    "skill_1_toast": "Power Strike! -12% HP · Pulled 10m!",
    "skill_2_toast": "Shock Interrupt! Fish Stunned 3s!",
    "skill_3_toast": "Line Guard! Tension -45% · Cap ≤70% for 4s!",
    "hold_drag_hint": "Hold Reel to pull · Drag L/R/Down without lifting to Counter!",
    "counter_ok": "Great counter!",
    "tier_1": "★ Common",
    "tier_2": "★★ Rare",
    "tier_3": "★★★ Legendary",
    "new_badge": "NEW!",
    "sell_price": "+{price} THB",
    "owned_count": "Owned: {n}",
    "stored_lbl": "Stored in",
    "stored_bag": "Bag",
    "stored_chest": "Storage Chest",
    "stored_overflow": "Overflow",
    "island_lbl": "Island",
    "cast_perfect_badge": "PERFECT CAST",
    "cast_great_badge": "GREAT CAST",
    "btn_continue": "Cast Again",
    "catch_tap_hint": "Tap card or press Reel to cast again",
    "load_error": "Failed to load fishing scene, returned to the pier.",
    "bait_used": "Used {item} (+rare fish chance!)",
    "bait_bonus_coins": "Lucky bait! Found a coin pouch (+{price} THB)",
    "no_stamina": "Out of stamina! Eat or rest before sailing out.",
    "spirit_tired": "Berry spirit is too tired (needs {cost} energy)",
    "bring_berry_hint": "Bring Riceberry spirits along to cheer and cast fishing skills!"
  },
  "thb": "THB",
  "no_money": "Not enough money",
  "quality_label": "Graphics Quality (Thermal)",
  "quality_tier_now": "Active tier: Tier {tier}/3",
  "quality_auto": "Auto",
  "quality_high": "High",
  "quality_medium": "Med",
  "quality_low": "Low",
  "quality_saver": "Saver",
  "arrange_paused": "Clock paused while arranging furniture",
  "gourmet_tag": "★ Gourmet",
  "masterwork_tag": "★★ Masterwork",
  "egg_golden": "Golden Egg",
  "save_corrupt_backup": "Save file was corrupted. Backed up locally before resetting.",
  "bag_chest_moved": "Bag full — sent {item} to your Storage Chest.",
  "bag_and_chest_full": "Both Bag and Storage Chest are full! Clear some space first.",
  "bike_no_carry": "Put down the animal you're carrying before riding the bike.",
  "bomb_no_rocks": "No rocks in blast range (bomb not consumed).",
  "wilted_cleared": "Cleared wilted crop.",
  "mill_title": "Corn Feed Mill",
  "mill_empty": "No corn available to mill into chicken feed.",
  "mill_starred": "Corn is starred (★) — unstar it before milling.",
  "mill_silo_full": "Chicken feed silo is full (bag feed is star-locked).",
  "granary_take": "Withdraw",
  "restaurant_meals_title": "Hot Meals (Instant Stamina)",
  "restaurant_eat_ok": "Ate {item}! Stamina +{n}",
  "sprinkler_title": "Automatic Sprinkler",
  "sprinkler_moved": "Sprinkler relocated!",
  "lift_surface": "Floor 0 (Return to Surface)",
  "lift_here": "You are already on this floor.",
  "cook_cost_lbl": "Cost",
  "cook_sell_lbl": "Sell",
  "cook_profit_lbl": "Profit",
  "cook_loss_warn": "Selling price is below ingredient cost",
  "prestige_title": "Farm Prestige Projects",
  "prestige_owned": "Completed",
  "prestige_btn": "Fund Project",
  "prestige_done": "Built {name}! Farm score +{score}",
  "egg_label": "{breed} Egg (Grade {grade})",
  "story": {
    "ending": "Legend of Sailom Village"
  },
  "bld": {
    "house": "Your House",
    "coop": "Chicken Coop",
    "shop": "Grandma Pha's Shop",
    "clinic": "Dr. Prae's Clinic",
    "smithy": "Petch's Smithy",
    "restaurant": "Maprang's Restaurant",
    "tent": "Jan's Fortune Tent",
    "hut": "Ton's Fishing Hut",
    "barn": "Livestock Barn",
    "carpenter": "Kaew's Carpenter Shop",
    "rancher": "Uncle Sek's Ranch",
    "mine": "Village Mine"
  },
  "p50": {
    "dev_help": [
      "money <n>  Add THB",
      "item <key> [n]  Add item, e.g. item gem_ruby 5",
      "animal cow|sheep [n]  Add livestock",
      "chicken <breed> [n]  Add chicken",
      "spirit hom|niao|berry [n] / spirit tired|rest",
      "energy [n]  Set player stamina",
      "day +<n>  Advance days",
      "time <hh>  Set hour 6..25",
      "luck <-2..2>  Set daily luck",
      "barn  Build barn immediately",
      "pet  Unlock cat and dog",
      "floor <n>  Unlock mine checkpoint floor",
      "help  Show all commands"
    ]
  },
  "save_mgr": {
    "btn": "Manage Saves & Backups",
    "title": "Save Manager & Auto-Backups",
    "mode_label": "Active Save Slot",
    "mode_local": "Local (Device)",
    "mode_cloud": "Cloud",
    "continue_local": "Continue (Local)",
    "continue_cloud": "Continue (Cloud)",
    "empty": "No save yet",
    "loading": "Checking cloud...",
    "offline_cache": "Offline (using local cache)",
    "not_logged_in": "Not signed in to Cloud",
    "independent_note": "Local and Cloud saves are completely independent. Playing one side never auto-overwrites the other.",
    "section_compare": "Compare & Copy Saves",
    "copy_l2c": "Copy Local → Cloud",
    "copy_c2l": "Copy Cloud → Local",
    "confirm_title": "Confirm Save Replacement",
    "confirm_l2c": "Current Cloud save ({target}) will be replaced by Local save ({source}). An Auto-Backup will be saved first.",
    "confirm_c2l": "Current Local save ({target}) will be replaced by Cloud save ({source}). An Auto-Backup will be saved first.",
    "confirm_btn": "Replace Save",
    "copied_l2c": "Copied Local save to Cloud (previous save auto-backed up)",
    "copied_c2l": "Copied Cloud save to Local (previous save auto-backed up)",
    "section_backups": "Auto-Backups (Last 3)",
    "no_backups": "No auto-backups yet (created automatically before new game, copy, or import).",
    "restore_local": "Restore to Local",
    "restore_cloud": "Restore to Cloud",
    "confirm_restore": "Restore backup ({source}) into {target}? The existing save in that slot will be backed up first.",
    "restored_local": "Backup restored to Local save",
    "restored_cloud": "Backup restored to Cloud save",
    "section_file": "Save Files (.json)",
    "export_local": "Export Local (.json)",
    "export_cloud": "Export Cloud (.json)",
    "import_local": "Import to Local (.json)",
    "import_cloud": "Import to Cloud (.json)",
    "imported_local": "Imported save to Local (previous save auto-backed up)",
    "imported_cloud": "Imported save to Cloud (previous save auto-backed up)",
    "new_choose_title": "Choose Slot for New Game",
    "new_choose_note": "Choose which slot to start a new farm in. The other slot will remain untouched, and any existing save will be auto-backed up first.",
    "new_in_local": "New Game (Local)",
    "new_in_cloud": "New Game (Cloud)",
    "new_replace_warn": "Will replace: {summary} (auto-backed up first)",
    "target_badge": "Saving to: {mode}",
    "reason_new_game": "Before New Game",
    "reason_copy_to_cloud": "Before Copy to Cloud",
    "reason_copy_to_local": "Before Copy to Local",
    "reason_import": "Before File Import",
    "reason_cloud_sync": "Before Cloud Sync",
    "reason_restore": "Before Restore",
    "reason_pre_v3_migration": "Auto-Backup Before Save v3 Upgrade",
    "cloud_conflict_toast": "Cloud save was updated on another device. Open Save Manager to choose safely; your Local save is untouched.",
    "cloud_paused_fallback": "Cloud sync is paused. A backup was saved locally; check Save Manager.",
    "refresh_cloud": "Refresh Cloud"
  },
  "sys": {
    "storage_full_cloud": "Browser storage is full; cloud sync metadata may be incomplete.",
    "tab_conflict": "Save updated in another tab. Autosync is paused here; reload to stay in sync.",
    "session_expired": "Cloud session expired. Please sign in again.",
    "cloud_sync_fail": "Cloud sync could not connect right now, but your local save is safe.",
    "sent_to_chest": "Sent to chest",
    "no_local_save": "No local save found yet. Tap New Game to begin.",
    "no_cloud_save": "No cloud save found yet. Tap New Game and pick Cloud to begin.",
    "sign_in_cloud_first": "Please sign in to Cloud first.",
    "offline_cloud_cache": "Offline right now. Loaded your cached cloud save and will sync when back online.",
    "storage_full_save": "Storage full. Free some space before saving.",
    "import_cloud_paused": "Cloud import paused while another tab is active. Reload to sync first.",
    "corrupt_recovery_title": "Save Recovery",
    "corrupt_recovery_desc": "Your local save file could not be read. A backup copy was preserved. Choose how to recover below.",
    "corrupt_latest_backup": "Latest auto-backup found: {name} (Day {day})",
    "corrupt_restore_latest": "Restore Latest Backup",
    "mine_floor": "Floor {n}",
    "bomb_mine_only": "Bombs can only be used inside the mine.",
    "no_bombs": "No bombs left in your bag.",
    "out_of_stamina_sail": "Out of stamina. Eat or rest before sailing out.",
    "rod_upgrading": "Your fishing rod is being upgraded at the Smithy.",
    "arrange_house_only": "Furniture arranging is available inside your house.",
    "bag_overflow_chest": "Bag full. Moved {n} item(s) to your storage chest.",
    "sprinkler_blocked": "Cannot place it here; the tile is occupied.",
    "carpenter_onsite": "Carpenter Kaew is out building at your farm. You can visit her on-site!",
    "orchard_winter_dormant": "Orchard trees rest during Winter and will bear fruit again in Spring.",
    "pet_already_loved": "You already showered your pet with love today!"
  },
  "act": {
    "summon_animals": "Called {n}/{total} animals back.",
    "need_hoe": "Equip a hoe to dig here.",
    "hoe_upgrading": "Your hoe is being upgraded at the Smithy.",
    "hammer_upgrading": "Your hammer is being upgraded at the Smithy.",
    "tool_upgrading": "This tool is being upgraded at the Smithy.",
    "beach_treasure": "Found beach treasure! {loot}",
    "mine_bonus_lost": "{base} (bag and chest full, some bonus ore was lost)",
    "no_fish_now": "No fish biting at this hour.",
    "need_axe": "Equip an axe to chop wood.",
    "coop_cleaned": "Coop cleaned to {pct}%",
    "cant_medicate": "Cannot give medicine right now.",
    "hug_chicken": "Hugged {name}",
    "carry_chicken": "Carrying {name}",
    "chicken_happy": "{name} is happy today ({h}/10)",
    "animal_brushed": "Brushed {name} clean ({h}/10)",
    "animal_brushed_done": "{name} was already brushed today.",
    "animal_brushed_clean": "Brushed {name} sparkling clean!",
    "animal_not_ready": "{name} is not ready for harvest yet.",
    "animal_happy": "{name} is happy ({h}/10)",
    "animal_ready_milk": "{name} is happy ({h}/10), ready to milk!",
    "animal_ready_shear": "{name} is happy ({h}/10), ready to shear!",
    "already_carrying": "Already carrying another animal.",
    "pet_fed": "Fed {name}!",
    "pet_fed_already": "{name} already ate today.",
    "pet_no_food": "Out of pet food. Pick some up at Dr. Prae's Clinic.",
    "pet_status_fed": "{name} happiness {happy}%, fed today",
    "pet_status_hungry": "{name} happiness {happy}%, hungry",
    "crop_days_left": "{crop}, {days} day(s) left",
    "house_arranged": "House furniture is neatly arranged.",
    "hay_silo": "Hay silo: {n}",
    "no_pet_owned": "You have not adopted a pet yet.",
    "bowl_filled": "Filled the bowl for {names}!",
    "bowl_already_fed": "All pets are already fed today.",
    "sign_field": "Mae Ploy's backyard field. Till the soil, sow seeds, and water them every morning.",
    "sign_orchard": "Orchard at the back of the farm. Visit Grandma Pha's shop for mango and durian saplings.",
    "sign_village_title": "Village Notice",
    "trough_filled": "Added feed +{n}",
    "trough_full_or_empty": "Trough full or out of feed.",
    "eggs_collected": "Collected +{n} egg(s)",
    "hay_filled": "Added hay +{n}",
    "hay_full_or_empty": "Trough full or out of hay.",
    "coop_sign": "Coop: clean {clean}%, feed {feed}, trough {trough}",
    "machine_bag_full_some": "Bag full. Remaining items stay on the machine.",
    "machine_bag_full_none": "Bag full. Clear space before collecting.",
    "no_livestock_near": "No cows or sheep nearby.",
    "all_livestock_brushed": "All livestock are brushed clean today.",
    "livestock_need_brush": "{n}/{total} livestock still need brushing.",
    "no_animals_near": "No animals nearby.",
    "all_animals_loved": "All animals have been loved today.",
    "currency_unit": "THB",
    "wrong_season": "Wrong season for this seed!",
    "no_seed": "Out of seeds",
    "sign_field_title": "Mae Ploy's Field",
    "sign_orchard_title": "Farm Orchard",
    "coop_sign_title": "Coop Board",
    "egg_item": "Egg",
    "pet_hearts_toast": "Petted {name} ({h}/10 Hearts)",
    "bench_title": "Shaded Bamboo Bench",
    "bench_rest": "Rested in the breeze on the bamboo bench (+{n} stamina)",
    "bench_rested": "You already caught your breath here today. Time to head back to the farm!",
    "bench_fresh": "Refreshed",
    "pet_evening_gift": "{name} greeted you by the farm path with a {item}!",
    "homestay_morning_gift": "A neighbor visited Mae Ploy's Homestay and left {item} for you"
  },
  "breed_trait": {
    "native": "Trait: Hardy in light rain while outdoors, plus +15% chicken race speed",
    "leghorn": "Trait: Steady egg layer, and a clean coop (80%+) gives a chance to bump egg grade +1 tier",
    "rir": "Trait: Rich eggs elevate home cooking to Gourmet (:S) and boost dish stamina by +25%",
    "silkie": "Trait: Silky eggs grant 2x NPC gift affection and empower Phosop Shrine blessings",
    "golden": "Trait: Morning golden aura lifts coop-mates' happiness and health every sunrise"
  },
  "inspect": {
    "room": {
      "shop": "Teak shelves packed with local snacks and seed packets. Grandma Pha's old wall calendar is scribbled with regulars' orders.",
      "clinic": "An apothecary cabinet lined with herbal jars and poultry tonics. Faint scents of lemongrass and ginger drift across Dr. Prae's exam table.",
      "smithy": "A pile of glowing charcoal sits beside the quenching barrel. Petch keeps rows of freshly honed hammers ready around the warm forge.",
      "restaurant": "A cozy spice corner stocked with fish sauce, roasted chili, and pickled garlic. Maprang's simmering tom-yum broth fills the room with warmth.",
      "tent": "A brass incense brazier curls gentle smoke beneath indigo drapes. Candlelight flickers over Jan's bamboo fortune sticks and weathered almanacs.",
      "hut": "Woven casting nets and coiled hemp rope line the timber walls. A cool sea breeze and faint salt spray drift through Ton's coastal window.",
      "carpenter": "Seasoned teak beams and a worn sawhorse lean against the wall. Fresh wood shavings scent the workshop where Uncle Kaew crafts village homes.",
      "rancher": "Golden hay bales sit beside leather saddles and brass herd bells. The crisp scent of fresh straw welcomes every visitor to Uncle Sek's ranch.",
      "barn": "A tidy dairy and wool corner with oak cheese presses and spools of clean yarn, bathed in warm sunlight from the hayloft vents."
    }
  },
  "orchard_tag_empty": "Empty Orchard Plot (Interact)",
  "orchard_tag_ready": "Ready!",
  "orchard_tag_days": "{n}d left",
  "orchard_tag_winter": "Winter Dormant",
  "race_scene_title": "Village Chicken Race",
  "race_scene_hint": "Press Cheer or Space in the Golden Zone for a Turbo Dash!",
  "race_cup_village": "Village Cup",
  "race_cup_district": "District Cup",
  "race_cup_royal": "Royal Cup",
  "race_exit_btn": "Exit",
  "race_go_banner": "GO!",
  "race_gauge_label": "Golden-Zone Timing Cheer",
  "race_cheer_btn": "CHEER! [Space]",
  "race_turbo_dash": "TURBO DASH!",
  "race_cheer_go": "GO GO!",
  "race_forfeit_prompt": "Leave this race early? Your entry fee will not be refunded.",
  "race_keep_racing": "Keep Racing",
  "race_forfeit_confirm": "Forfeit",
  "race_forfeited_toast": "Race forfeited",
  "race_podium_win": "1st Place Champion!",
  "race_podium_place": "Finished #{n}",
  "race_podium_prize": "Prize +{money} {unit}",
  "race_podium_refund": "Fee Refunded +{money} {unit}",
  "race_podium_no_prize": "No prize this run. Try again next race!",
  "race_again_btn": "Race Again",
  "race_back_village": "Back to Village",
  "contest_plaza_tap": "Interact to Enter!",
  "contest_title_egg": "Annual Egg Contest",
  "contest_title_chicken": "Annual Chicken Contest",
  "contest_title_cow": "Annual Cow Contest",
  "contest_title_sheep": "Annual Sheep Contest",
  "contest_stage_sub": "Mae Ploy's Village Festival Plaza",
  "contest_your_entry": "Your Entry",
  "contest_crit_1": "Charm",
  "contest_crit_2": "Health",
  "contest_crit_3": "Bond",
  "contest_crit_egg_1": "Quality",
  "contest_crit_egg_2": "Gloss",
  "contest_crit_egg_3": "Flavor",
  "contest_showoff_btn": "SHOW OFF! [Space]",
  "contest_next_judge_btn": "NEXT SCORE [Space]",
  "contest_showoff_callout": "SO CHARMING!",
  "contest_result_gold": "Gold Medal Champion!",
  "contest_result_silver": "Silver Medal Runner-Up!",
  "contest_result_try_again": "Thanks for Participating!",
  "contest_bonus_golden_egg": "Golden Egg",
  "contest_bonus_ribbon_gold": "Gold Ribbon",
  "contest_bonus_ribbon_silver": "Silver Ribbon",
  "contest_reward_with_bonus": "Prize +{money} {unit} and {bonus}",
  "contest_reward_money": "Prize +{money} {unit}",
  "contest_retry_hint": "So close! Train up and try again next year.",
  "contest_back_plaza": "Back to Village Plaza",
  "buff": {
    "speed": "Speed Boost",
    "luck": "Lucky Boost"
  },
  "food_buff_replaced": "Replaced food buff {prev} with {next}."
};
