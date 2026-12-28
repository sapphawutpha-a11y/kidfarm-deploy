/* Rich Contextual NPC Dialogue (Phase 4.36 parity — TH/EN bilingual).
 * Modes: 'greet' | 'talk' | 'tip' | 'personal'. */
import { BALANCE, HEART_EVENTS, weekdayOf, type AllNpcId, type GameState } from '../core';
import { getLang, isThai, raw } from '../i18n';

export type NpcChatMode = 'greet' | 'talk' | 'tip' | 'personal';

const TIPS: Record<AllNpcId, [string[], string[]]> = {
  pha: [
    ['เคล็ดลับยาย: ไข่เกรด S ขายได้แพงกว่า C ตั้งหลายเท่า เลี้ยงไก่ให้อารมณ์ดีทุกวันนะจ๊ะ', 'อย่าลืมเติมอาหารในรางและกวาดเล้าให้สะอาด เช้ามาไข่จะออกมาสวย'],
    ['Grandma’s tip: Grade S eggs sell for way more than Grade C — keep hens happy every day!', 'Keep the trough filled and coop swept clean for top-grade eggs each morning.'],
  ],
  vet: [
    ['หากไก่หรือวัวดูซึมและมีไอคอนป่วย รีบใช้ยารักษาหรือแวะคลินิกได้เลยนะ', 'แมวกับสุนัขช่วยเพิ่มกำลังใจให้ฟาร์ม ลูบและให้อาหารทุกวันด้วยล่ะ'],
    ['If a chicken or cow looks sick, use medicine or visit the clinic right away.', 'Cats and dogs brighten the farm — pet and feed them daily!'],
  ],
  fisher: [
    ['ปลาระดับสูงมักกินเบ็ดแถวทะเลและแม่น้ำตอนฝนตกหรือช่วงเย็นนะ', 'ขายปลาให้ลุงได้ราคาดีกว่าร้านทั่วไป +10% เสมอ!'],
    ['Rare fish bite more often at the river or sea during rain and evenings.', 'Selling fish directly to me always pays +10% extra!'],
  ],
  smith: [
    ['อัปเกรดจอบและบัวรดน้ำจะช่วยรด/ขุดได้ทีละหลายช่อง ประหยัดแรงขึ้นเยอะ', 'ถ้าอยากขอแต่งงาน ต้องตีแหวนหมั้นที่นี่ด้วยแร่ทองและเงินนะ'],
    ['Upgrading your hoe and watering can lets you work multiple tiles at once.', 'Ready to propose? I can forge an engagement ring from gold ore and cash.'],
  ],
  cook: [
    ['อาหารที่ปรุงจากวัตถุดิบเกรดดีมีโอกาสได้ ★ กูร์เมต์ ขายแพงขึ้นและฟื้นแรงมากขึ้น', 'ลองซื้อสูตรอาหารใหม่ๆ ไปทำกินก่อนลงเหมืองจะคุ้มมาก'],
    ['Dishes made from quality ingredients can turn out ★ Gourmet with bonus value and stamina.', 'Try learning new recipes — meals are super handy before mining!'],
  ],
  teller: [
    ['ดวงดีทำให้เจอไข่ทอง หีบเหมือง และปลาหายากง่ายขึ้น แวะมาเช็คดวงตอนเช้าได้นะ', 'ถ้าอยากเสี่ยงโชคเล็กๆ แวะเซียมซีที่ศาลพระแม่โพสพก็สนุกดี'],
    ['Good fortune boosts rare fish, mine chests, and golden eggs — check your luck in the morning!', 'You can also shake bamboo fortune sticks at Mae Phosop’s shrine.'],
  ],
  rancher: [
    ['วัวกับแกะต้องใช้แปรงดูแลและให้อาหารทุกวันถึงจะให้นมและขนเกรดดี', 'วันไหนอากาศดี ลองสับคันโยกเปิดประตูโรงให้สัตว์ออกมากินหญ้าข้างนอกสิ'],
    ['Cows and sheep need daily feed and brushing for high-grade milk and wool.', 'On sunny days, pull the barn lever so they can graze outside!'],
  ],
  carpenter: [
    ['ตัดไม้สะสมท่อนซุงไว้เยอะๆ จะได้ไม่ต้องซื้อเพิ่มเวลาขยายเล้าไก่หรือโรงวัว', 'อัปเกรดบ้านแล้วจะได้พื้นที่จัดเฟอร์นิเจอร์กว้างขึ้นและเพิ่มแรงสูงสุดด้วย'],
    ['Keep stockpiling logs so coop and barn expansions stay affordable.', 'Upgrading your house gives more room for furniture and boosts max stamina!'],
  ],
  phosop: [
    ['หากภูติเหนื่อยล้าจากการทำงาน แวะมาขอพรที่ศาลเพื่อฟื้นพลังให้พร้อมทำงานวันถัดไป', 'ภูติช่วยรดน้ำ เก็บไข่ และเก็บผลผลิตได้ ลองจัดลำดับงานในหน้าสถานะดูสิ'],
    ['When spirits grow tired, pray at the shrine to restore their energy.', 'Sprites can water, gather eggs, and harvest — tweak their priority in Status!'],
  ],
  courier: [
    ['ของที่สั่งทางทีวีจะส่งถึงหน้าบ้านตอนเช้า และช่วงกลางวัน 08:00–17:00 น. แวะทักทายผมแถวทางเข้าหมู่บ้านได้เลยครับ', 'รีบสะสมเงินสั่งจักรยานมาขี่สิ จะปั่นไปไหนมาไหนไวกว่าเดินเยอะเลย!'],
    ['TV orders arrive at your door in the morning, and you can find me around the village gate 08:00–17:00!', 'Save up for the bicycle — it’s way faster outdoors than walking!'],
  ],
};

const PERSONAL: Record<AllNpcId, [string, string]> = {
  pha: ['ยายชอบไข่สดๆ เกรด S กับไข่พะโล้มากที่สุดเลยจ้ะ ขอบใจที่แวะมาคุยกับยายทุกวันนะ', 'I love fresh Grade S eggs and five-spice eggs most of all. Thanks for visiting every day!'],
  vet: ['เวลาว่างหมอชอบอ่านตำราสมุนไพรกับดูแลสัตว์ ของโปรดคือไข่เกรด A/S และข้าวต้มปลาร้อนๆ', 'In my free time I read herbals and care for animals. I love Grade A/S eggs and warm fish congee!'],
  fisher: ['นั่งมองคลื่นตอนเย็นๆ คือความสุขของลุงแล้ว ยิ่งได้ปลาหายากกับต้มยำร้อนๆ ยิ่งดี', 'Watching evening waves is my favorite pastime — especially with rare fish and hot tom yum!'],
  smith: ['เสียงค้อนกระทบเหล็กฟังดูหนักแน่นดี แต่จริงๆ ข้าชอบอัญมณี แร่ทอง และไข่พะโล้ร้อนๆ หลังเลิกงานนะ', 'I love the ring of hammer on anvil, plus gems, gold ore, and five-spice eggs after work!'],
  cook: ['ฝันอยากเปิดเทศกาลอาหารของหมู่บ้านสักครั้ง ของโปรดคือฟักทองสดและไข่เกรด S', 'I dream of hosting a village food festival. Fresh pumpkins and Grade S eggs always delight me!'],
  teller: ['สายลมฤดูใบไม้ผลิมักพัดข่าวดีมาเสมอ หากนำมูนสโตนหรือข้าวปั้นรวงทองมาฝากจะดีใจมากเลย', 'Spring breezes always bring good omens. Moonstones and golden rice balls delight me most!'],
  rancher: ['ลุงรักเสียงกระดิ่งวัวตอนเช้าที่สุด ถ้านม ขนแกะ ชีส หรือไข่เจียวมาฝากลุงก็ยินดีเสมอ', 'Morning cowbells are my favorite sound. Milk, wool, cheese, and omelettes are always welcome!'],
  carpenter: ['กลิ่นขี้เลื่อยไม้ใหม่ๆ มันทำให้มีไฟทำงานนะ ชอบท่อนซุง ข้าวปั้น และไข่เจียว ส่วนวันอังคารร้านหยุดออกเดินเล่นในหมู่บ้าน', 'Fresh cedar shavings keep me energized! I love logs, rice balls, and omelettes — Tuesdays are my day off.'],
  phosop: ['ขอให้ผืนดินอุดมสมบูรณ์และพืชผลงอกงาม ข้าชอบข้าวปั้นรวงทอง ข้าวต้มปลา และข้าวไข่เจียวที่ปรุงด้วยใจ', 'May your soil stay rich and your harvests bright. Rice dishes cooked with care please me most.'],
  courier: ['ปั่นจักรยานส่งของทุกวันทำให้ได้เห็นรอยยิ้มของทุกคน ของโปรดผมคือข้าวปั้นรวงทองกับนมสดครับ', 'Delivering parcels by bike lets me see everyone’s smiles — my favorites are golden rice balls and fresh milk!'],
};

const GREET_AND_TALK: Record<AllNpcId, [string[], string[]]> = {
  pha: [
    ['สวัสดีจ้ะ {name} วันนี้อากาศน่านั่งดูไก่เดินเล่นหน้าเล้าเชียว', 'มีของสดมาขายหรืออยากได้เมล็ดพันธุ์ บอกยายได้เลยนะจ๊ะ'],
    ['Hello {name}! Such lovely weather for watching the hens roam outside.', 'Bring fresh produce or grab seeds anytime, dear!'],
  ],
  vet: [
    ['สวัสดี {name} วันนี้สัตว์ในฟาร์มสบายดีกันไหม', 'ถ้ามีตัวไหนซึมหรือไม่สบาย แวะพาหมอช่วยดูได้ตลอดนะ'],
    ['Hi {name}! Are all your farm animals feeling lively today?', 'Stop by anytime if any animal looks under the weather.'],
  ],
  fisher: [
    ['วันนี้น้ำใสลมดี น่าตกปลาชะมัดเลย {name}', 'ได้ปลาตัวใหญ่ๆ มาฝากขายให้ลุงได้ราคาดีเสมอนะ!'],
    ['Clear water and a fine breeze today, {name} — great fishing weather!', 'Sell your big catches to me for an extra +10% bonus!'],
  ],
  smith: [
    ['เครื่องมือยังคมดีอยู่ไหม {name} มีแร่เมื่อไหร่แวะมาตีบวกได้', 'งานเหล็กต้องใช้ทั้งแรงและความใจเย็น ถึงจะออกมาดีที่สุด'],
    ['How are your tools holding up, {name}? Bring ore anytime for upgrades!', 'Good metalwork takes both patience and a steady hammer.'],
  ],
  cook: [
    ['กลิ่นกับข้าวหอมไหม {name} วันนี้ลองทำเมนูใหม่ๆ ดูสิ', 'ใช้วัตถุดิบเกรดดี อาหารจะอร่อยขึ้นและขายได้ราคาดีมากเลยนะ'],
    ['Smells delicious in here, doesn’t it, {name}? Try cooking a new dish!', 'Better ingredients make ★ Gourmet dishes worth way more.'],
  ],
  teller: [
    ['วันนี้ดวงดาวเปล่งประกายสวยจังนะ {name} อยากเปิดดูชะตาไหม', 'สายลมมักกระซิบข่าวดีให้คนที่ดูแลฟาร์มด้วยใจเสมอ'],
    ['The stars shimmer brightly today, {name}. Care to glimpse your fortune?', 'Gentle breezes bring good omens to caring farmers.'],
  ],
  rancher: [
    ['โอ้โห วันนี้ {name} ขยันแต่เช้าเลยนะ วัวแกะเป็นยังไงบ้าง', 'อยากขยายฝูงหรือซื้อหญ้าแห้งเพิ่ม แวะเข้ามาคุยในร้านลุงได้นะ'],
    ['Early riser today, {name}! How are the cows and sheep doing?', 'Come inside the shop anytime for livestock or hay!'],
  ],
  carpenter: [
    ['สวัสดี {name} วันนี้มีงานไม้หรืออยากต่อเติมฟาร์มไหม', 'ถ้ามีท่อนซุงพอแล้วบอกได้เลย จะได้รีบลงมือสร้างให้!'],
    ['Hey {name}! Planning any farm expansions or upgrades today?', 'Bring enough logs and I’ll get right to work!'],
  ],
  phosop: [
    ['ขอให้พืชผลงอกงามและหมู่บ้านร่มเย็นเป็นสุขนะ {name}', 'เหล่าภูติยินดีช่วยเหลือผู้ที่หมั่นดูแลผืนดินด้วยความรัก'],
    ['May your crops thrive and your farm stay peaceful, {name}.', 'The sprites gladly aid those who tend the land with care.'],
  ],
  courier: [
    ['พัสดุสั่งจากทีวีพร้อมส่งเสมอครับ {name}!', 'ขี่จักรยานส่งของตอนเช้าสดชื่นสุดๆ ไปเลยครับ'],
    ['TV orders are always ready for morning delivery, {name}!', 'Cycling around delivering parcels makes every morning bright!'],
  ],
};

export function npcRichChat(id: AllNpcId, mode: NpcChatMode, s: GameState, heartsNow: number): string {
  const th = isThai();
  const min = ((s.time.min % 1440) + 1440) % 1440;
  const h = min / 60;
  const wd = weekdayOf(s.time.day);
  const name = s.player.name || (th ? 'พลอย' : 'Ploy');
  const wx = s.weather.today;
  const isSpouse = s.spouse === id;

  if (mode === 'tip') {
    const pair = TIPS[id] ?? TIPS.pha;
    const arr = th ? pair[0] : pair[1];
    return arr[s.time.day % arr.length];
  }

  if (mode === 'personal') {
    const pair = PERSONAL[id] ?? PERSONAL.pha;
    return th ? pair[0] : pair[1];
  }

  if (mode === 'greet') {
    if (isSpouse) {
      return th
        ? `กลับมาแล้วเหรอ ${name} วันนี้เหนื่อยไหม ดูแลตัวเองด้วยนะ`
        : `Welcome back, ${name}! Don’t push yourself too hard today.`;
    }
    if (id === 'pha') {
      if (wx === 'rain' || wx === 'storm') {
        return th
          ? `ฝนตกนะจ๊ะ ${name} รีบพาไก่เข้าเล้าอย่าให้เปียกฝนล่ะ`
          : `It’s raining, ${name} — bring the hens inside so they stay dry!`;
      }
      if (h < 11) {
        return th
          ? `อรุณสวัสดิ์จ้ะ ${name} วันนี้แดดดีน่านำไก่เดินเล่นหน้าเล้าเชียว`
          : `Good morning, ${name}! Lovely sunshine for letting the hens out today.`;
      }
      if (h >= 17) {
        return th
          ? `เย็นแล้วนะจ๊ะ ${name} อย่าลืมปิดประตูเล้าและพักผ่อนเร็วๆ ล่ะ`
          : `Evening already, ${name}. Remember to close the coop door and get some rest!`;
      }
      return th
        ? `สวัสดีจ้ะ ${name} ฟาร์มเป็นยังไงบ้าง มีอะไรให้ยายช่วยบอกได้เลยนะ`
        : `Hello, ${name}! How’s the farm going? Let Grandma know if you need anything.`;
    }
    if (id === 'carpenter' && wd === 1) {
      return th
        ? 'วันนี้วันอังคารเป็นวันหยุดร้านนะ ออกมาเดินสูดอากาศในหมู่บ้านสักหน่อย'
        : 'It’s Tuesday — my shop’s day off! Enjoying a quiet walk around the village.';
    }
    const pair = GREET_AND_TALK[id] ?? GREET_AND_TALK.pha;
    const lines = th ? pair[0] : pair[1];
    return lines[(s.time.day + heartsNow) % lines.length].replace(/\{name\}/g, name);
  }

  // mode === 'talk'
  const pair = GREET_AND_TALK[id] ?? GREET_AND_TALK.pha;
  const talkPool = th ? pair[0] : pair[1];
  return talkPool[(s.time.day + Math.floor(h)) % talkPool.length].replace(/\{name\}/g, name);
}

export function checkHeartEventLine(id: AllNpcId, s: GameState, eventLevel: number): string[] | null {
  if (id === 'pha' || !eventLevel) return null;
  const idx = HEART_EVENTS.indexOf(eventLevel);
  if (idx >= 0) {
    const evArr = raw(`dlg.${id}.ev`);
    if (Array.isArray(evArr)) {
      const entry = evArr[idx];
      if (Array.isArray(entry) && entry.length) return entry.map(String);
      if (typeof entry === 'string' && entry.trim()) return [entry];
    }
  }
  void s;
  void getLang;
  void BALANCE;
  return null;
}
