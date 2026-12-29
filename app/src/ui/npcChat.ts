/* Rich Contextual NPC Dialogue with Distinct Character Voices, Weekly Gatherings & Reactive Lines (v6.0.0).
 * Modes: 'greet' | 'talk' | 'tip' | 'personal'. Zero em-dashes, zero middots, natural TH/EN voice sheets. */
import {
  getVillageGathering,
  HEART_EVENTS,
  isChickenFestDay,
  isFestivalDay,
  weekdayOf,
  type AllNpcId,
  type GameState,
} from '../core';
import { isThai, raw } from '../i18n';

export type NpcChatMode = 'greet' | 'talk' | 'tip' | 'personal';

const TIPS: Record<AllNpcId, [string[], string[]]> = {
  pha: [
    ['เอ้า ฟังยายนะ ไข่เกรด S ขายได้แพงกว่า C ตั้งหลายเท่า ขยันลูบไก่ทุกเช้าเดี๋ยวก็รวยเอง', 'หน้าหนาวปีนี้มีกะหล่ำปลี สตรอว์เบอร์รีดอย กับกระเทียมให้ปลูกด้วยนะ แวะมาเอาเมล็ดที่ร้านยายได้'],
    ['Listen close: Grade S eggs sell for way more than Grade C. Pet your hens every morning!', 'Winter crops like cabbage, mountain strawberries, and garlic are in stock at my counter now.'],
  ],
  vet: [
    ['ไก่พื้นเมืองไทยทนฝนปรอยได้ดีมากค่ะ แต่ถ้าพายุเข้าหรือหิมะตก หมอแนะนำให้รีบต้อนเข้าเล้าทันทีนะคะ', 'ถ้าหมาหรือแมวสนิทกับเราเกิน 5 หัวใจ ตอนเย็นๆ น้องมักแอบคาบของเล็กๆ มาฝากหน้าบ้านด้วยนะคะ'],
    ['Thai native hens handle light rain well, though please bring everyone inside during storms or snow!', 'Once your dog or cat reaches 5 hearts, they often bring tiny evening gifts by the farm path.'],
  ],
  fisher: [
    ['ปลาน้ำลึกแถวเกาะไกลๆ ออกแรงสู้สนุกกว่าเดิมเยอะ ถ้ากินต้มข่าหรือต้มยำก่อนออกเรือ ดวงตกปลาจะดีขึ้นด้วยนะ', 'ได้ปลาตัวโตเมื่อไหร่แวะมาขายให้ลุง ลุงให้ราคาดีกว่าส่งลังตั้งสิบเปอร์เซ็นต์'],
    ['Eating hot tom kha or tom yum before sailing boosts your fishing luck out by the deep islands.', 'Bring your catches straight to my hut and I will pay ten percent above shipping rates.'],
  ],
  smith: [
    ['จอบกับบัวรดน้ำถ้าตีบวกแล้วจะทุ่นแรงไปได้เยอะเลย โดยเฉพาะแปลงผักใหญ่ๆ ช่วงหน้าฝน', 'ถ้าอยากขอแต่งงาน หาแร่ทองมาให้ข้าตีแหวนหมั้นให้ได้ทุกเมื่อนะ'],
    ['Upgraded hoes and watering cans save heaps of stamina across large seasonal fields.', 'Whenever you are ready to propose, bring gold ore and I will forge the ring.'],
  ],
  cook: [
    ['โอ๊ย ลองเอาไข่ไก่โรดไอส์แลนด์มาทำกับข้าวดูสิ ฟองใหญ่มาก ทำผัดกะเพราไข่ดาวแล้วฟื้นแรงเพิ่มตั้งยี่สิบห้าเปอร์เซ็นต์เลยนะ!', 'เมนูเผ็ดๆ อย่างผัดกะเพราหรือน้ำแตงโมปั่นกินแล้วเดินไวขึ้นทั้งวัน ลองทำติดกระเป๋าไว้สิ!'],
    ['Try cooking with Rhode Island Red eggs! Their rich yolks boost dish stamina by 25 percent!', 'Spicy basil stir-fry or chilled watermelon shake gives you a brisk walking speed boost all day!'],
  ],
  teller: [
    ['ไข่ไก่ซิลกี้มีรัศมีอ่อนโยนมาก หากนำไปมอบให้ชาวบ้านจะได้ใจเป็นสองเท่า หรือถวายศาลแม่โพสพก็ช่วยเสริมดวงวันนั้นได้ด้วย', 'หากอยากรู้ดวงและฟ้าฝนวันพรุ่งนี้ แวะเข้ามาเปิดไพ่กับจันทร์ได้เสมอนะ'],
    ['Silkie eggs carry gentle charm: gifting one doubles villager affection, and offering one to Mae Phosop lifts your luck.', 'Step beneath the indigo drapes whenever you wish to glimpse tomorrow’s weather and fortune.'],
  ],
  rancher: [
    ['ไก่เล็กฮอร์นชอบเล้าสะอาดๆ ถ้ากวาดเล้าเกินแปดสิบเปอร์เซ็นต์ เช้ามาไข่มีลุ้นขยับเกรดขึ้นเองเลยนะ', 'วันไหนแดดดี ลองสับคันโยกเปิดประตูโรงนาให้วัวแกะออกมากินหญ้าสดกลางลานดูสิ'],
    ['Leghorns love a spotless coop. Keep cleanliness above 80 percent for a bonus chance to upgrade egg grades!', 'Pull the barn lever on sunny mornings so the cows and sheep can graze fresh pasture.'],
  ],
  carpenter: [
    ['ไม้สักดีๆ ต้องใจเย็น ขยันตัดท่อนซุงเก็บไว้ก่อน จะต่อเติมเล้าหรือบูรณะสะพานหมู่บ้านจะได้ไม่ขาดมือ', 'สะพานกับทางเดินหมู่บ้านถ้าบูรณะเสร็จแล้ว เดินคล่องขาขึ้นเยอะเลย เชื่อลุงสิ'],
    ['Good teak takes patience. Stockpile logs early so coop expansions and village restorations go smoothly.', 'Once we restore the village bridge and walkways, getting around town feels noticeably faster.'],
  ],
  phosop: [
    ['ผืนดินที่ได้รับความเมตตาจะตอบแทนด้วยรวงทอง หากถวายไข่ซิลกี้หรือข้าวหอมมะลิ พลังแห่งภูติจะยิ่งเบ่งบาน', 'เมื่อใดที่ภูติข้าวล้าแรง จงนำมาพักพิงใต้ร่มเงาศาลแห่งนี้เถิด'],
    ['Kindness shown to the soil returns as golden grain. Offer Silkie eggs or fragrant dishes to brighten the spirits.', 'Whenever the rice spirits grow weary, bring them to rest beneath the shrine’s quiet eaves.'],
  ],
  courier: [
    ['ถ้ามีผัดกะเพราหรือน้ำแตงโมปั่นติดกระเป๋าไว้ กินก่อนวิ่งส่งของในหมู่บ้านนี่ไวเกือบเท่าจักรยานเลยครับ!', 'ทุกเย็นวันศุกร์กับวันอาทิตย์ ชาวบ้านชอบออกมานั่งคุยกันหน้าร้านมะปรางกับใต้ต้นก้ามปู ลองแวะมาร่วมวงนะครับ'],
    ['A plate of spicy basil stir-fry gives you a nice sprint boost around the village!', 'Folks gather outside Maprang’s kitchen on Friday evenings and under the Rain Tree on Sundays. Drop by!'],
  ],
};

const PERSONAL: Record<AllNpcId, [string, string]> = {
  pha: ['ยายแก่แล้วไม่ต้องการอะไรหรอก ขอแค่เห็นไก่ในฟาร์มแม่พลอยเดินกันเต็มลาน กับไข่พะโล้ร้อนๆ สักถ้วยก็ชื่นใจแล้ว', 'I do not ask for much these days, just healthy hens across the yard and a warm bowl of five-spice eggs.'],
  vet: ['เวลาว่างหมอชอบจดบันทึกอาการไก่กับผสมยาสมุนไพรค่ะ จริงๆ แอบกังวลแทนสัตว์ทุกตัวในหมู่บ้านเลย ถ้าได้ข้าวต้มปลาอุ่นๆ คงหายเหนื่อย', 'In my quiet hours I update herbal notes and worry over every animal in town. Warm fish congee always calms me.'],
  fisher: ['นั่งมองเรือประมงลอยลำตอนแดดร่มลมตกนี่แหละความสุขของลุง ยิ่งมีต้มยำร้อนๆ ซดคล่องคอยิ่งดีใหญ่', 'Watching the boats sway at dusk is all the peace I need, especially with a steaming bowl of tom yum.'],
  smith: ['เสียงค้อนตีเหล็กมันดังหน่อย แต่ใจข้านิ่งนะ เลิกงานแล้วชอบนั่งกินไข่พะโล้เงียบๆ ดูประกายแร่ทองในโรงตีเหล็ก', 'The hammer rings loud, yet my mind stays steady. After dusk I unwind with five-spice eggs and polished ore.'],
  cook: ['มะปรางกำลังลองปรับสูตรผัดกะเพราพริกสวนกับน้ำแตงโมปั่นอยู่ค่ะ เมื่อวานเกือบทำกระทะไหม้แน่ะ แต่รสชาติออกมาเด็ดสุดๆ เลย!', 'I have been testing garden chili basil stir-fry and watermelon shakes! Nearly scorched the wok yesterday, yet it tasted amazing!'],
  teller: ['กลิ่นกำยานกับแสงเทียนช่วยให้ใจสงบเสมอ หากนำมูนสโตนหรือข้าวปั้นรวงทองมาฝาก จันทร์จะดีใจมากเลยค่ะ', 'Incense smoke and soft candlelight quiet the mind. Moonstones and golden rice balls always brighten my tent.'],
  rancher: ['ได้ยินเสียงกระดิ่งวัวตอนเช้ามืดทีไร ลุงรู้สึกเหมือนหมู่บ้านนี้มีชีวิตชีวาขึ้นมาทันที นมสดกับไข่เจียวคือของโปรดลุงเลย', 'Hearing cowbells at dawn makes the whole valley feel alive. Fresh milk and a fluffy omelette are my favorites.'],
  carpenter: ['ปวดหลังนิดหน่อยเวลาแบกซุง แต่พอเห็นบ้านกับโรงนาที่สร้างเสร็จตั้งตระหง่านทีไร มันหายเหนื่อยเป็นปลิดทิ้งเลยนะ', 'Hauling teak beams makes my back grumble, yet seeing a finished barn standing proud cures every ache.'],
  phosop: ['สายน้ำคดเคี้ยวและทุ่งรวงทองคือลมหายใจของหมู่บ้านนี้ จงรักษาความอบอุ่นนี้ไว้ตราบนานเท่านาน', 'Winding waters and golden rice fields are the breath of this village. Guard this gentle warmth well.'],
  courier: ['ปั่นจักรยานข้ามสะพานไม้ทุกเช้าได้เห็นต้นคูนกับกอไผ่ริมน้ำแล้วสดชื่นมากครับ ผมชอบข้าวปั้นรวงทองกับนมสดที่สุดเลย', 'Cycling across the wooden bridge past golden shower blossoms makes every morning a joy. I love rice balls and milk!'],
};

const GREET_AND_TALK: Record<AllNpcId, [string[], string[]]> = {
  pha: [
    ['เอ้า {name} ตื่นสายเหรอเรา แดดออกแล้วอย่าลืมใส่หมวกตอนลงแปลงผักนะ', 'มีไข่สดหรือผักสวนครัวมาขายก็วางบนเคาน์เตอร์ได้เลย เดี๋ยวยายคิดราคาให้อย่างงาม'],
    ['Well look who finally rolled out of bed, {name}! Put your hat on before heading to the fields.', 'Set your fresh eggs or veggies on the counter and Grandma will sort you out.'],
  ],
  vet: [
    ['สวัสดีค่ะ {name} วันนี้อาหารสัตว์กับยาพร้อมครบหรือยังคะ ถ้าไก่ตัวไหนหงอยรีบมาบอกหมอแพรนะ', 'หมอเพิ่งบดสมุนไพรไพลกับตะไคร้เสร็จใหม่ๆ แวะมาตรวจสุขภาพสัตว์เลี้ยงได้เสมอนะคะ'],
    ['Hello {name}! Did everyone eat well this morning? Please call me right away if any hen looks quiet.', 'I just finished grinding fresh herbal tonics. Bring your animals by anytime for a checkup.'],
  ],
  fisher: [
    ['ลมทะเลพัดมาถึงตลิ่งเลยวันนี้ {name} น้ำขึ้นกำลังดี น่าพายเรือออกไปตกปลาชะมัด', 'เห็นเกาะทรายกลางแม่น้ำไหม ต้นกล้วยตรงนั้นโตไวเชียว วันหลังแวะเอาปลามาขายลุงได้นะ'],
    ['Sea breeze reaches right up the riverbank today, {name}. Prime tide for casting a line.', 'See that banana tree on the river sandbar? Growing fast. Bring your catches by my hut anytime.'],
  ],
  smith: [
    ['อ้าว {name} จอบหรือค้อนเริ่มทื่อหรือยัง เอาแร่มาให้ข้าลับให้คมกริบได้นะ', 'เตาหลอมวันนี้ไฟแรงดีจริง ทำงานหนักก็อย่าลืมพักกินข้าวบ้างล่ะ'],
    ['Hey {name}. Hoe or hammer getting dull? Bring ore and I will forge a sharper edge.', 'The forge fire burns bright today. Remember to eat properly between mine runs.'],
  ],
  cook: [
    ['อุ๊ย {name} มาพอดีเลย! หม้อซุปต้มยำหน้าร้านกำลังเดือดหอมฉุย ลองชิมสูตรใหม่ของมะปรางไหมคะ', 'ช่วงนี้ได้พริกกับกะเพราสดจากแปลงผักมาเยอะเลย มะปรางตื่นเต้นอยากคิดเมนูเพิ่มทุกวันเลยค่ะ!'],
    ['Oh {name}, perfect timing! The tom-yum pot outside is simmering away. Ready to learn a fresh recipe?', 'With so many garden chilies and holy basil coming in, I keep inventing new dishes every morning!'],
  ],
  teller: [
    ['สายลมพัดพา {name} มาถึงหน้ากระโจมพอดี วันนี้อยากให้จันทร์ช่วยตรวจดวงชะตาไหมคะ', 'แสงเทียนวับแวมบอกว่าฟาร์มของ {name} กำลังจะมีเรื่องน่ายินดีเร็วๆ นี้นะ'],
    ['The breeze guided you right to my drapes, {name}. Care to read today’s omens?', 'The candlelight flickers gently. Something joyful is gathering around your farm, {name}.'],
  ],
  rancher: [
    ['โอ้โห {name} ขยันแต่เช้าเลยนะ วัวกับแกะในโรงนาส่งเสียงคึกคักกันใหญ่', 'อยากได้แม่พันธุ์ไก่หรือหญ้าแห้งเพิ่ม เดินเข้ามาคุยในร้านลุงเสกได้เลย'],
    ['Up bright and early, {name}! The cows and sheep are in high spirits today.', 'Step into my ranch shop anytime you need fresh hay or new breeds for your coop.'],
  ],
  carpenter: [
    ['ว่าไง {name} วันนี้มีงานต่อเติมหรืออยากให้ลุงช่วยซ่อมอะไรในหมู่บ้านไหม', 'ท่อนซุงดีๆ หายากขึ้นทุกวัน แต่ถ้าเป็นงานฟาร์มแม่พลอย ลุงจัดให้เต็มฝีมือเสมอ'],
    ['Hey {name}. Got any farm expansions or village woodwork on your mind today?', 'Good teak is never cheap, yet for Mae Ploy’s farm I always bring my best chisel.'],
  ],
  phosop: [
    ['ขอความร่มเย็นจงมีแด่เรือนและแปลงนาของเจ้า {name} จงดูแลเมล็ดพันธุ์ด้วยใจอันสงบเถิด', 'สายฝนและแสงตะวันล้วนหมุนเวียนเกื้อกูลกัน เฉกเช่นน้ำใจของชาวบ้านแห่งนี้'],
    ['May quiet abundance bless your fields and homestead, {name}. Tend each seed with a calm heart.', 'Sun and monsoon turn in gentle harmony, just like the kindness shared across this valley.'],
  ],
  courier: [
    ['สวัสดีครับ {name}! ถนนโค้งผ่านต้นก้ามปูร่มรื่นมาก ปั่นจักรยานผ่านทีไรหายร้อนเลยครับ', 'ถ้าสั่งของจากทีวีไว้ ผมจะรีบปั่นไปส่งถึงหน้าบ้านตั้งแต่เช้าตรู่เลยครับ!'],
    ['Hi {name}! The shade under the plaza Rain Tree makes my morning bike route feel so cool.', 'Whenever you order from TV Shopping, I will pedal it right to your porch at dawn!'],
  ],
};

const FRIDAY_SUPPER_LINES: Partial<Record<AllNpcId, [string, string]>> = {
  cook: ['เย็นวันศุกร์ทีไร มะปรางต้มซุปหม้อใหญ่ไว้ต้อนรับทุกคนเลยค่ะ ยายผากับลุงแก้วชอบแวะมานั่งคุยกันตรงนี้ประจำ!', 'Every Friday evening I brew a giant tom-yum pot for the whole village! Grandma Pha and Uncle Kaew never miss it!'],
  pha: ['เฮ้อ มะปรางใส่พริกขี้หนูหนักมือไปหน่อยนะวันนี้ แต่ซดร้อนๆ กับชาวบ้านแบบนี้ก็อร่อยดีเหมือนกัน', 'Maprang went a bit heavy on the bird’s-eye chilies tonight, yet sharing a hot bowl with everyone hits the spot.'],
  vet: ['หมอแพรเตือนเพชรไปแล้วนะคะว่าอย่าถือถ้วยซุปร้อนๆ ด้วยมือเปล่าหลังเพิ่งจับค้อนเหล็กมา วันศุกร์แบบนี้ได้พักคุยกันค่อยคลายกังวลหน่อย', 'I just reminded Petch not to grab scalding bowls right after leaving the forge. Friday suppers help me unwind too.'],
  carpenter: ['นั่งพักหลังเลิกงานกับซุปอุ่นๆ ของมะปรางนี่แหละสุดยอด ยายผายังแอบบ่นลุงเรื่องปวดหลังอยู่เลย', 'Nothing beats Maprang’s warm broth after a long week of timber work. Even Grandma Pha is teasing me about my sore back.'],
  smith: ['หลังหน้าเตาหลอมทั้งสัปดาห์ ออกมารับลมเย็นหน้าร้านมะปรางพร้อมเพื่อนบ้านนี่สบายใจชะมัด {name} มานั่งด้วยกันสิ', 'After a week beside the glowing forge, catching the Friday breeze outside Maprang’s kitchen feels great. Pull up a seat, {name}!'],
};

const SUNDAY_PLAZA_LINES: Partial<Record<AllNpcId, [string, string]>> = {
  pha: ['เย็นวันอาทิตย์ใต้ต้นก้ามปูร่มเย็นจริงเชียว ยายเห็นลุงเสกกับมะปรางคุยกันเรื่องสูตรชีสใหม่ตั้งนานแล้ว', 'Sunday shade under the Rain Tree is unbeatable. Uncle Sek and Maprang have been debating new cheese recipes for an hour!'],
  cook: ['วันอาทิตย์แบบนี้คนออกมาเดินใต้ต้นก้ามปูเยอะจังค่ะ มะปรางกำลังขอซื้อนมสดจากลุงเสกมาทำขนมไข่รอบหน้าด้วย!', 'The Rain Tree plaza is so lively on Sundays! I am talking Uncle Sek into saving his freshest milk for my next batch of egg cakes!'],
  vet: ['อากาศเย็นวันอาทิตย์ดีมากเลยค่ะ เห็นชาวบ้านยิ้มแย้มกันใต้ร่มก้ามปูแล้วหมอแพรพลอยสบายใจไปด้วย', 'Such a lovely Sunday evening breeze. Seeing everyone smile beneath the Rain Tree puts my heart at ease.'],
  rancher: ['ลุงกำลังโม้ให้ยายผาฟังอยู่เลยว่าวัวที่โรงนาอารมณ์ดีขึ้นเยอะตั้งแต่หมู่บ้านร่มรื่นขึ้นแบบนี้ {name} มาคุยด้วยกันสิ', 'I was just telling Grandma Pha how happy the herd has been lately. Come join us under the Rain Tree, {name}!'],
  carpenter: ['ต้นก้ามปูกลางลานกับแคร่ไม้ไผ่ตรงนี้ดูลงตัวจริงๆ แฮะ เย็นวันอาทิตย์ได้มานั่งชมหมู่บ้านแบบนี้หายเหนื่อยเลย', 'That Rain Tree and bamboo bench really tie the village square together. Best place to rest on a Sunday evening.'],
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

  // Weekly Village Social Gathering cross-NPC chatter!
  const gathering = getVillageGathering(s);
  if (gathering === 'friday_supper' && FRIDAY_SUPPER_LINES[id]) {
    const line = th ? FRIDAY_SUPPER_LINES[id]![0] : FRIDAY_SUPPER_LINES[id]![1];
    return line.replace(/\{name\}/g, name);
  }
  if (gathering === 'sunday_plaza' && SUNDAY_PLAZA_LINES[id]) {
    const line = th ? SUNDAY_PLAZA_LINES[id]![0] : SUNDAY_PLAZA_LINES[id]![1];
    return line.replace(/\{name\}/g, name);
  }

  if (mode === 'greet') {
    if (isSpouse) {
      return th
        ? `กลับมาแล้วเหรอ ${name} วันนี้เหนื่อยไหม นั่งพักดื่มน้ำก่อนนะ`
        : `Welcome home, ${name}! Come sit down and catch your breath.`;
    }
    // Reactive Festival Day excitement
    if (isFestivalDay(s) || isChickenFestDay(s)) {
      if (id === 'pha') {
        return th
          ? `วันนี้วันงานเทศกาลแล้วนะ ${name} รีบคัดไก่กับไข่ตัวเก่งมาลงประกวดกับยายเร็ว!`
          : `Festival day is finally here, ${name}! Bring your finest hen or egg to enter!`;
      }
      if (id === 'cook') {
        return th
          ? `วันเทศกาลคึกคักสุดๆ เลยค่ะ ${name}! มะปรางเตรียมของอร่อยไว้เพียบเลย!`
          : `Festival day is so exciting, ${name}! I cooked heaps of treats for everyone!`;
      }
    }
    // Reactive Weather dialogue (rain / storm / snow)
    if (wx === 'rain' || wx === 'storm') {
      if (id === 'pha') {
        return th
          ? `ฝนเทลงมาแล้ว ${name} ไก่พื้นเมืองพอทนฝนปรอยได้ แต่ถ้าพายุแรงรีบต้อนเข้าเล้านะ`
          : `Rain is pouring, ${name}. Native hens shrug off drizzle, though bring everyone in if it storms!`;
      }
      if (id === 'vet') {
        return th
          ? `ฝนตกแบบนี้ระวังสัตว์เป็นหวัดนะคะ ${name} อย่าลืมเช็กสุขภาพในเล้ากับโรงนาด้วยนะ`
          : `Keep an eye out for chills in this rain, ${name}. Check your coop and barn animals today!`;
      }
      if (id === 'cook') {
        return th
          ? `ฝนตกพรำๆ แบบนี้ต้องซดต้มข่าหรือต้มยำร้อนๆ เลยค่ะ ${name} อุ่นท้องแน่นอน!`
          : `Rainy weather calls for steaming hot tom kha or tom yum, ${name}!`;
      }
    }
    if (wx === 'snow') {
      if (id === 'pha') {
        return th
          ? `ลมหนาวมาเยือนแล้ว ${name} อย่าลืมลองปลูกกะหล่ำปลีกับสตรอว์เบอร์รีดอยดูนะ กำลังงามเลย`
          : `Chilly winter breeze today, ${name}! Perfect time to plant winter cabbage and mountain strawberries.`;
      }
      if (id === 'carpenter') {
        return th
          ? `อากาศหนาวจับไม้ทีไรเย็นมือชะมัด ดูแลเตาผิงในบ้านให้อุ่นๆ ด้วยล่ะ ${name}`
          : `Timber feels icy in this cold, ${name}. Keep your homestead warm and cozy!`;
      }
    }
    // Reactive celebration for winning a festival / contest
    if (mode === 'greet' && (s.stats.festivalWins > 0 || s.stats.chickenFestWins > 0) && (s.time.day % 5 === 0)) {
      if (id === 'pha' || id === 'rancher') {
        return th
          ? `ชาวบ้านยังชมไม่ขาดปากเรื่องที่ฟาร์มของ ${name} ชนะประกวดอยู่เลย ยายภูมิใจแทนแม่พลอยจริงๆ`
          : `Everyone is still talking about your festival victory, ${name}! Mae Ploy would be so proud.`;
      }
    }
    // Reactive celebration for Village Restoration projects
    if (s.p50?.prestige?.prestige_festival && (wd === 5 || wd === 6) && (id === 'pha' || id === 'cook')) {
      return th
        ? `ตลาดนัดริมน้ำสุดสัปดาห์คึกคักมากเลย ${name} ขอบใจที่ช่วยฟื้นฟูหมู่บ้านของพวกเรานะ`
        : `The weekend riverside market is buzzing, ${name}! Thank you for bringing our village back to life.`;
    }
    if (id === 'carpenter' && wd === 1) {
      return th
        ? 'วันอังคารร้านหยุดนะ ออกมาเดินยืดเส้นยืดสายดูหมู่บ้านสักหน่อย'
        : 'Tuesday is my day off. Stretching my legs around the village.';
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
  return null;
}
