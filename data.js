"use strict";
/* ================= Rules data ================= */
const T = 16, W = 45, H = 33, CW = 720, CH = 528, MAX_HEROES = 5;
const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const ABN = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const SEAT_COL = ['#ff8a3d', '#5ab8ff', '#6fcf7a', '#c78bff', '#f2c14e'];

// r = reach in squares (1 square = 5 ft), two = two-handed (no shield), spell = cantrip that scales at levels 5, 11 and 17
// rar = rarity for magic items: common, uncommon, rare, veryrare, legendary
// rng = ranged weapon (r = its range). Melee r = reach (2 = 10 ft). lt light, th thrown range, ver versatile die,
// hv heavy (small races attack with disadvantage), ld loading (one shot per action). All from SRD 5.1.
const WEAPONS = {
  fists: { name: 'Unarmed strike', dice: [1, 4], stat: 'fin', r: 1, dt: 'bludgeoning', unarmed: 1 },
  claws: { name: 'Beast claws', dice: [2, 6], stat: 'wis', r: 1, dt: 'slashing' },
  club: { name: 'Club', dice: [1, 4], stat: 'str', r: 1, lt: 1, dt: 'bludgeoning' },
  dagger: { name: 'Dagger', dice: [1, 4], stat: 'fin', r: 1, lt: 1, th: 4, dt: 'piercing' },
  greatclub: { name: 'Greatclub', dice: [1, 8], stat: 'str', r: 1, two: 1, dt: 'bludgeoning' },
  handaxe: { name: 'Handaxe', dice: [1, 6], stat: 'str', r: 1, lt: 1, th: 4, dt: 'slashing' },
  javelin: { name: 'Javelin', dice: [1, 6], stat: 'str', r: 1, th: 6, dt: 'piercing' },
  lighthammer: { name: 'Light hammer', dice: [1, 4], stat: 'str', r: 1, lt: 1, th: 4, dt: 'bludgeoning' },
  mace: { name: 'Mace', dice: [1, 6], stat: 'str', r: 1, dt: 'bludgeoning' },
  quarterstaff: { name: 'Quarterstaff', dice: [1, 6], stat: 'str', r: 1, ver: 8, dt: 'bludgeoning' },
  sickle: { name: 'Sickle', dice: [1, 4], stat: 'str', r: 1, lt: 1, dt: 'slashing' },
  spear: { name: 'Spear', dice: [1, 6], stat: 'str', r: 1, th: 4, ver: 8, dt: 'piercing' },
  battleaxe: { name: 'Battleaxe', dice: [1, 8], stat: 'str', r: 1, ver: 10, dt: 'slashing' },
  flail: { name: 'Flail', dice: [1, 8], stat: 'str', r: 1, dt: 'bludgeoning' },
  glaive: { name: 'Glaive', dice: [1, 10], stat: 'str', r: 2, two: 1, hv: 1, dt: 'slashing' },
  greataxe: { name: 'Greataxe', dice: [1, 12], stat: 'str', r: 1, two: 1, hv: 1, dt: 'slashing' },
  greatsword: { name: 'Greatsword', dice: [2, 6], stat: 'str', r: 1, two: 1, hv: 1, dt: 'slashing' },
  halberd: { name: 'Halberd', dice: [1, 10], stat: 'str', r: 2, two: 1, hv: 1, dt: 'slashing' },
  lance: { name: 'Lance', dice: [1, 12], stat: 'str', r: 2, two: 1, dt: 'piercing' },
  longsword: { name: 'Longsword', dice: [1, 8], stat: 'str', r: 1, ver: 10, dt: 'slashing' },
  maul: { name: 'Maul', dice: [2, 6], stat: 'str', r: 1, two: 1, hv: 1, dt: 'bludgeoning' },
  morningstar: { name: 'Morningstar', dice: [1, 8], stat: 'str', r: 1, dt: 'piercing' },
  pike: { name: 'Pike', dice: [1, 10], stat: 'str', r: 2, two: 1, hv: 1, dt: 'piercing' },
  rapier: { name: 'Rapier', dice: [1, 8], stat: 'fin', r: 1, dt: 'piercing' },
  scimitar: { name: 'Scimitar', dice: [1, 6], stat: 'fin', r: 1, lt: 1, dt: 'slashing' },
  shortsword: { name: 'Shortsword', dice: [1, 6], stat: 'fin', r: 1, lt: 1, dt: 'piercing' },
  trident: { name: 'Trident', dice: [1, 6], stat: 'str', r: 1, th: 4, ver: 8, dt: 'piercing' },
  warpick: { name: 'War pick', dice: [1, 8], stat: 'str', r: 1, dt: 'piercing' },
  warhammer: { name: 'Warhammer', dice: [1, 8], stat: 'str', r: 1, ver: 10, dt: 'bludgeoning' },
  whip: { name: 'Whip', dice: [1, 4], stat: 'fin', r: 2, dt: 'slashing' },
  dart: { name: 'Darts', dice: [1, 4], stat: 'fin', r: 4, rng: 1, dt: 'piercing' },
  sling: { name: 'Sling', dice: [1, 4], stat: 'dex', r: 6, rng: 1, dt: 'bludgeoning' },
  shortbow: { name: 'Shortbow', dice: [1, 6], stat: 'dex', r: 16, rng: 1, two: 1, dt: 'piercing' },
  crossbow: { name: 'Light crossbow', dice: [1, 8], stat: 'dex', r: 16, rng: 1, two: 1, ld: 1, dt: 'piercing' },
  handcrossbow: { name: 'Hand crossbow', dice: [1, 6], stat: 'dex', r: 6, rng: 1, lt: 1, ld: 1, dt: 'piercing' },
  heavycrossbow: { name: 'Heavy crossbow', dice: [1, 10], stat: 'dex', r: 20, rng: 1, two: 1, hv: 1, ld: 1, dt: 'piercing' },
  longbow: { name: 'Longbow', dice: [1, 8], stat: 'dex', r: 30, rng: 1, two: 1, hv: 1, dt: 'piercing' },
  firebolt: { name: 'Fire Bolt', dice: [1, 10], stat: 'int', r: 24, spell: 1, dt: 'fire' },
  rayfrost: { name: 'Ray of Frost', dice: [1, 8], stat: 'int', r: 12, spell: 1, dt: 'cold' },
  eldritch: { name: 'Eldritch Blast', dice: [1, 10], stat: 'cha', r: 24, spell: 1, dt: 'force' },
  sacredflame: { name: 'Sacred Flame', dice: [1, 8], stat: 'wis', r: 12, spell: 1, sv: 'dex', dt: 'radiant' },
  chilltouch: { name: 'Chill Touch', dice: [1, 8], stat: 'int', r: 24, spell: 1, dt: 'necrotic' },
  shockinggrasp: { name: 'Shocking Grasp', dice: [1, 8], stat: 'int', r: 1, spell: 1, dt: 'lightning', noreact: 1 },
  poisonspray: { name: 'Poison Spray', dice: [1, 12], stat: 'wis', r: 2, spell: 1, sv: 'con', dt: 'poison' },
  acidsplash: { name: 'Acid Splash', dice: [1, 6], stat: 'int', r: 12, spell: 1, sv: 'dex', dt: 'acid' },
  producefl: { name: 'Produce Flame', dice: [1, 8], stat: 'wis', r: 6, spell: 1, dt: 'fire' },
  mockery: { name: 'Vicious Mockery', dice: [1, 4], stat: 'cha', r: 12, spell: 1, sv: 'wis', mock: 1, dt: 'psychic' },
  // magic weapons (loot), all from SRD 5.1
  longsword1: { name: 'Longsword +1', dice: [1, 8], stat: 'str', r: 1, ver: 10, plus: 1, magic: 1, rar: 'uncommon', dt: 'slashing' },
  rapier1: { name: 'Rapier +1', dice: [1, 8], stat: 'fin', r: 1, plus: 1, magic: 1, rar: 'uncommon', dt: 'piercing' },
  greataxe1: { name: 'Greataxe +1', dice: [1, 12], stat: 'str', r: 1, two: 1, hv: 1, plus: 1, magic: 1, rar: 'uncommon', dt: 'slashing' },
  longbow1: { name: 'Longbow +1', dice: [1, 8], stat: 'dex', r: 30, rng: 1, two: 1, hv: 1, plus: 1, magic: 1, rar: 'uncommon', dt: 'piercing' },
  venom: { name: 'Dagger of Venom', dice: [1, 4], stat: 'fin', r: 1, lt: 1, th: 4, plus: 1, extra: [1, 6, 'poison'], magic: 1, rar: 'rare', dt: 'piercing' },
  flametongue: { name: 'Flame Tongue', dice: [1, 8], stat: 'str', r: 1, ver: 10, extra: [2, 6, 'fire'], magic: 1, rar: 'rare', dt: 'slashing' },
  frostbrand: { name: 'Frost Brand', dice: [2, 6], stat: 'str', r: 1, two: 1, hv: 1, extra: [1, 6, 'cold'], magic: 1, rar: 'veryrare', dt: 'slashing' },
  disruption: { name: 'Mace of Disruption', dice: [1, 6], stat: 'str', r: 1, extra: [2, 6, 'radiant', 1], magic: 1, rar: 'rare', dt: 'bludgeoning' },
  oathbow: { name: 'Oathbow', dice: [1, 8], stat: 'dex', r: 30, rng: 1, two: 1, hv: 1, magic: 1, rar: 'veryrare', dt: 'piercing' },
  staffpower: { name: 'Staff of Power', dice: [1, 6], stat: 'str', r: 1, ver: 8, plus: 2, magic: 1, rar: 'veryrare', dt: 'bludgeoning' },
  holyavenger: { name: 'Holy Avenger', dice: [1, 8], stat: 'str', r: 1, ver: 10, plus: 3, extra: [2, 10, 'radiant', 1], magic: 1, rar: 'legendary', dt: 'slashing' },
};
const MUNDANE_LOOT = ['club', 'dagger', 'greatclub', 'handaxe', 'javelin', 'lighthammer', 'mace', 'quarterstaff', 'sickle', 'spear', 'battleaxe', 'flail', 'glaive', 'greataxe', 'greatsword', 'halberd', 'lance', 'longsword', 'maul', 'morningstar', 'pike', 'rapier', 'scimitar', 'shortsword', 'trident', 'warpick', 'warhammer', 'whip', 'dart', 'sling', 'shortbow', 'crossbow', 'handcrossbow', 'heavycrossbow', 'longbow'];
const MAGIC_LOOT = ['longsword1', 'rapier1', 'greataxe1', 'longbow1', 'venom', 'flametongue', 'frostbrand', 'disruption', 'oathbow', 'staffpower', 'holyavenger'];
const isRanged = w => !!(w && (w.rng || w.spell));
const wProps = w => [w.lt && 'light', w.th && `thrown ${w.th * 5} ft`, w.ver && `versatile d${w.ver}`, w.hv && 'heavy', w.r === 2 && !w.rng && 'reach', w.ld && 'loading', w.two && 'two-handed'].filter(Boolean).join(', ');

const ARMOR = {
  none: { name: 'No armor', base: 10, dexMax: 99 },
  barb: { name: 'Unarmored defense (CON)', base: 10, dexMax: 99, plus: 'con', innate: 1 },
  monk: { name: 'Unarmored defense (WIS)', base: 10, dexMax: 99, plus: 'wis', innate: 1 },
  draconic: { name: 'Draconic resilience', base: 13, dexMax: 99, innate: 1 },
  leather: { name: 'Leather armor', base: 11, dexMax: 99 },
  studded: { name: 'Studded leather', base: 12, dexMax: 99 },
  hide: { name: 'Hide armor', base: 12, dexMax: 2 },
  chainshirt: { name: 'Chain shirt', base: 13, dexMax: 2 },
  scale: { name: 'Scale mail', base: 14, dexMax: 2 },
  halfplate: { name: 'Half plate', base: 15, dexMax: 2 },
  chainmail: { name: 'Chain mail', base: 16, dexMax: 0 },
  splint: { name: 'Splint armor', base: 17, dexMax: 0 },
  plate: { name: 'Plate armor', base: 18, dexMax: 0 },
  leather2: { name: 'Leather +2', base: 13, dexMax: 99, magic: 1, rar: 'rare' },
  elven: { name: 'Elven chain', base: 14, dexMax: 99, magic: 1, rar: 'rare' },
  plate1: { name: 'Plate +1', base: 19, dexMax: 0, magic: 1, rar: 'rare' },
};
const ARMOR_LOOT = ['leather', 'studded', 'hide', 'chainshirt', 'scale', 'halfplate', 'chainmail', 'splint', 'plate'];
const MAGIC_ARMOR = ['leather2', 'elven', 'plate1'];
// weights in lb (SRD 5.1)
const W_LB = { club: 2, dagger: 1, greatclub: 10, handaxe: 2, javelin: 2, lighthammer: 2, mace: 4, quarterstaff: 4, sickle: 2, spear: 3, battleaxe: 4, flail: 2, glaive: 6, greataxe: 7, greatsword: 6,
  halberd: 6, lance: 6, longsword: 3, maul: 10, morningstar: 4, pike: 18, rapier: 2, scimitar: 3, shortsword: 2, trident: 4, warpick: 2, warhammer: 2, whip: 3, dart: 1, sling: 0, shortbow: 2,
  crossbow: 5, handcrossbow: 3, heavycrossbow: 18, longbow: 2 };
const A_LB = { leather: 10, studded: 13, hide: 12, chainshirt: 20, scale: 45, halfplate: 40, chainmail: 55, splint: 60, plate: 65, leather2: 10, elven: 20, plate1: 65, shield: 6 };
const SLOTS = [['head', 'Head'], ['cloak', 'Cloak'], ['neck', 'Neck'], ['ring1', 'Ring'], ['ring2', 'Ring'], ['gloves', 'Hands'], ['boots', 'Feet']];
// SRD 5.1 wondrous items. slot: where it is worn. att: needs attunement. fx: what it does while worn (and attuned).
const ITEMS = {
  ringprot: { nm: 'Ring of Protection', slot: 'ring', att: 1, rar: 'rare', lb: 0, fx: { ac: 1, save: 1 }, desc: '+1 to AC and saving throws.' },
  cloakprot: { nm: 'Cloak of Protection', slot: 'cloak', att: 1, rar: 'uncommon', lb: 1, fx: { ac: 1, save: 1 }, desc: '+1 to AC and saving throws.' },
  cloakelven: { nm: 'Cloak of Elvenkind', slot: 'cloak', att: 1, rar: 'uncommon', lb: 1, fx: { stealth: 1 }, desc: 'Advantage on Stealth checks to hide.' },
  amulethealth: { nm: 'Amulet of Health', slot: 'neck', att: 1, rar: 'rare', lb: 1, fx: { set: ['con', 19] }, desc: 'Your Constitution score is 19.' },
  periapt: { nm: 'Periapt of Wound Closure', slot: 'neck', att: 1, rar: 'uncommon', lb: 1, fx: { stable: 1, hitdie: 2 }, desc: 'You stabilize at once when dying, and hit dice heal double.' },
  gauntlets: { nm: 'Gauntlets of Ogre Power', slot: 'gloves', att: 1, rar: 'uncommon', lb: 2, fx: { set: ['str', 19] }, desc: 'Your Strength score is 19.' },
  bracers: { nm: 'Bracers of Defense', slot: 'gloves', att: 1, rar: 'rare', lb: 1, fx: { bracers: 2 }, desc: '+2 AC while you wear no armor and use no shield.' },
  headband: { nm: 'Headband of Intellect', slot: 'head', att: 1, rar: 'uncommon', lb: 1, fx: { set: ['int', 19] }, desc: 'Your Intelligence score is 19.' },
  bootsspeed: { nm: 'Boots of Speed', slot: 'boots', att: 1, rar: 'rare', lb: 1, fx: { speedx: 2 }, desc: 'Your walking speed is doubled.' },
  bootsstride: { nm: 'Boots of Striding and Springing', slot: 'boots', att: 1, rar: 'uncommon', lb: 1, fx: { minspeed: 6 }, desc: 'Your speed is at least 30 ft and armor doesn\'t slow you.' },
  ringfire: { nm: 'Ring of Resistance (fire)', slot: 'ring', att: 1, rar: 'rare', lb: 0, fx: { res: 'fire' }, desc: 'Resistance to fire damage.' },
  ringcold: { nm: 'Ring of Resistance (cold)', slot: 'ring', att: 1, rar: 'rare', lb: 0, fx: { res: 'cold' }, desc: 'Resistance to cold damage.' },
  ringpoison: { nm: 'Ring of Resistance (poison)', slot: 'ring', att: 1, rar: 'rare', lb: 0, fx: { res: 'poison' }, desc: 'Resistance to poison damage.' },
  ringfeather: { nm: 'Ring of Feather Falling', slot: 'ring', att: 1, rar: 'rare', lb: 0, fx: {}, desc: 'You fall gently (the DM rules on it).' },
  helmbrilliance: { nm: 'Helm of Comprehending Languages', slot: 'head', att: 0, rar: 'uncommon', lb: 3, fx: {}, desc: 'You understand any spoken language (the DM rules on it).' },
};
// consumables carried in stacks. heal = [dice, sides, bonus]
const CONS = {
  pot: { nm: 'Potion of Healing', rar: 'common', heal: [2, 4, 2], lb: 0.5 },
  pg: { nm: 'Potion of Greater Healing', rar: 'uncommon', heal: [4, 4, 4], lb: 0.5 },
  ps: { nm: 'Potion of Superior Healing', rar: 'rare', heal: [8, 4, 8], lb: 0.5 },
};
const COINS = [['pp', 10], ['gp', 1], ['ep', 0.5], ['sp', 0.1], ['cp', 0.01]];
const RARITY = { common: { nm: 'Common', col: '#e8e8e8' }, uncommon: { nm: 'Uncommon', col: '#6fcf7a' }, rare: { nm: 'Rare', col: '#5ab8ff' }, veryrare: { nm: 'Very rare', col: '#b57bff' }, legendary: { nm: 'Legendary', col: '#ff8a3d' } };

const SKILLS = {
  acrobatics: ['Acrobatics', 'dex'], animal: ['Animal Handling', 'wis'], arcana: ['Arcana', 'int'], athletics: ['Athletics', 'str'],
  deception: ['Deception', 'cha'], history: ['History', 'int'], insight: ['Insight', 'wis'], intimidation: ['Intimidation', 'cha'],
  investigation: ['Investigation', 'int'], medicine: ['Medicine', 'wis'], nature: ['Nature', 'int'], perception: ['Perception', 'wis'],
  performance: ['Performance', 'cha'], persuasion: ['Persuasion', 'cha'], religion: ['Religion', 'int'], sleight: ['Sleight of Hand', 'dex'],
  stealth: ['Stealth', 'dex'], survival: ['Survival', 'wis'],
};

// SRD 5.1 races. Speed in squares (6 = 30 ft).
const RACES = {
  human: { name: 'Human', bonus: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, speed: 6, trait: '+1 to every ability score.' },
  dwarf: { name: 'Hill dwarf', bonus: { con: 2, wis: 1 }, speed: 5, res: ['poison'], hpLvl: 1, trait: 'Darkvision. Resistance to poison. +1 HP per level (Dwarven Toughness).' },
  elf: { name: 'High elf', bonus: { dex: 2, int: 1 }, speed: 6, skills: ['perception'], noSleep: 1, trait: 'Darkvision, keen senses (Perception). Magic can\'t put you to sleep.' },
  halfling: { name: 'Lightfoot halfling', bonus: { dex: 2, cha: 1 }, speed: 5, lucky: 1, trait: 'Lucky: reroll a natural 1 on attacks, checks and saves.' },
  dragonborn: { name: 'Dragonborn (red)', bonus: { str: 2, cha: 1 }, speed: 6, res: ['fire'], trait: 'Red dragon ancestry: resistance to fire damage.' },
  gnome: { name: 'Rock gnome', bonus: { int: 2, con: 1 }, speed: 5, cunning: 1, trait: 'Gnome Cunning: advantage on INT, WIS and CHA saves against magic.' },
  halfelf: { name: 'Half-elf', bonus: { cha: 2 }, plus2: 1, speed: 6, skills: ['insight', 'persuasion'], noSleep: 1, trait: '+1 to two other abilities. Two extra skills. Magic can\'t put you to sleep.' },
  halforc: { name: 'Half-orc', bonus: { str: 2, con: 1 }, speed: 6, skills: ['intimidation'], relent: 1, trait: 'Relentless Endurance: once per long rest, drop to 1 HP instead of 0.' },
  tiefling: { name: 'Tiefling', bonus: { cha: 2, int: 1 }, speed: 6, res: ['fire'], trait: 'Darkvision. Resistance to fire damage.' },
};

// tgt: self | enemy | ally | tile. bonus: uses a bonus action. free: uses neither. rest: once per short or long rest instead of a cooldown.
const CLASSES = {
  barbarian: { name: 'Barbarian', hd: 12, prim: ['str', 'con', 'dex', 'wis', 'cha', 'int'], armor: 'barb', shield: 0, saves: ['str', 'con'], skills: ['athletics', 'perception'],
    kit: ['greataxe', 'maul', 'handaxe'], blurb: 'A storm of muscle and fury who shrugs off blows.',
    ab: { nm: 'Rage', tgt: 'self', cd: 5, bonus: 1, desc: 'For 3 rounds: +2 melee damage and half damage from bludgeoning, piercing and slashing.' },
    passive: 'Unarmored Defense: AC is 10 + DEX + CON. Fast Movement: +1 square of speed from level 5.' },
  bard: { name: 'Bard', hd: 8, prim: ['cha', 'dex', 'con', 'wis', 'int', 'str'], armor: 'leather', shield: 0, saves: ['dex', 'cha'], skills: ['performance', 'persuasion', 'deception'], cast: 'full', spell: 'cha',
    kit: ['rapier', 'mockery', 'shortbow'], blurb: 'A performer whose songs bend luck itself.',
    ab: { nm: 'Inspiration', tgt: 'ally', r: 12, cd: 2, bonus: 1, desc: 'Give an ally a d6 (d8 from level 5) to add to their next attack, check or save.' },
    passive: 'Spellcasting (CHA). Jack of All Trades: +1 on every check the DM asks for.' },
  cleric: { name: 'Cleric', hd: 8, prim: ['wis', 'con', 'str', 'cha', 'dex', 'int'], armor: 'scale', shield: 1, saves: ['wis', 'cha'], skills: ['insight', 'religion'], cast: 'full', spell: 'wis',
    kit: ['mace', 'sacredflame', 'warhammer'], blurb: 'A priest of a life god whose prayers knit wounds shut.',
    ab: { nm: 'Preserve Life', tgt: 'self', rest: 'short', desc: 'Channel Divinity: wounded allies within 6 squares share 5 × your level in healing. Once per short rest.' },
    passive: 'Spellcasting (WIS). Disciple of Life: healing spells restore 2 + spell level extra HP. Your weapons deal +1d6 radiant to undead (house rule).' },
  druid: { name: 'Druid', hd: 8, prim: ['wis', 'con', 'dex', 'int', 'cha', 'str'], armor: 'leather', shield: 1, saves: ['int', 'wis'], skills: ['nature', 'survival'], cast: 'full', spell: 'wis',
    kit: ['producefl', 'poisonspray', 'quarterstaff', 'scimitar'], blurb: 'A keeper of the old ways who speaks for root and beast.',
    ab: { nm: 'Wild Shape', tgt: 'self', rest: 'short', bonus: 1, desc: 'Take a beast form for 10 rounds: 3 × level temporary HP, speed 8 and claws (2d6 slashing, WIS). Once per short rest.' },
    passive: 'Spellcasting (WIS). Wears leather and wooden shields, never metal.' },
  fighter: { name: 'Fighter', hd: 10, prim: ['str', 'con', 'dex', 'wis', 'cha', 'int'], armor: 'chainmail', shield: 1, saves: ['str', 'con'], skills: ['athletics', 'intimidation'],
    kit: ['longsword', 'greatsword', 'crossbow'], blurb: 'A trained soldier who never runs out of fight.',
    ab: { nm: 'Action Surge', tgt: 'self', cd: 4, bonus: 1, desc: 'Get your action back this turn: attack twice.' },
    passive: 'Improved Critical (Champion): from level 3, you score a critical hit on a 19 or 20.' },
  monk: { name: 'Monk', hd: 8, prim: ['dex', 'wis', 'con', 'str', 'int', 'cha'], armor: 'monk', shield: 0, saves: ['str', 'dex'], skills: ['acrobatics', 'stealth'],
    kit: ['fists', 'quarterstaff', 'spear'], blurb: 'A martial artist whose fists hit like hammers.',
    ab: { nm: 'Flurry of Blows', tgt: 'enemy', r: 1, cd: 1, bonus: 1, desc: 'Strike twice with your fists as a bonus action.' },
    passive: 'Unarmored Defense: AC is 10 + DEX + WIS. Unarmored Movement: +2 squares of speed from level 2.' },
  paladin: { name: 'Paladin', hd: 10, prim: ['str', 'cha', 'con', 'wis', 'dex', 'int'], armor: 'chainmail', shield: 1, saves: ['wis', 'cha'], skills: ['athletics', 'persuasion'], cast: 'half', spell: 'cha',
    kit: ['longsword', 'warhammer', 'maul'], blurb: 'A holy knight sworn to the Oath of Devotion.',
    ab: { nm: 'Lay on Hands', tgt: 'ally', r: 1, pool: 1, desc: 'Touch an ally to heal them from a pool of 5 × level HP. The pool refills on a long rest.' },
    passive: 'Spellcasting (CHA) from level 2, including Divine Smite. Aura: allies next to you add your CHA to checks.' },
  ranger: { name: 'Ranger', hd: 10, prim: ['dex', 'wis', 'con', 'str', 'int', 'cha'], armor: 'studded', shield: 0, saves: ['str', 'dex'], skills: ['survival', 'perception', 'stealth'], cast: 'half', spell: 'wis',
    kit: ['longbow', 'shortsword', 'scimitar'], blurb: 'A hunter of the wild places and what lurks there.',
    ab: { nm: 'Volley', tgt: 'tile', r: 16, rad: 1, cd: 4, desc: 'Shoot every creature in a 3×3 area.' },
    passive: 'Spellcasting (WIS) from level 2. Archery fighting style: +2 to hit with ranged weapons.' },
  rogue: { name: 'Rogue', hd: 8, prim: ['dex', 'int', 'con', 'cha', 'wis', 'str'], armor: 'leather', shield: 0, saves: ['dex', 'int'], skills: ['stealth', 'sleight', 'acrobatics', 'perception'],
    kit: ['rapier', 'shortbow', 'dagger'], blurb: 'Quick, quiet and lethal from the shadows.',
    ab: { nm: 'Cunning Dash', tgt: 'self', cd: 2, bonus: 1, desc: 'Double your movement this turn without using your action.' },
    passive: 'Sneak Attack: once per turn, +1d6 per 2 levels with a finesse or ranged weapon when an ally is next to the target, you have advantage, or it is unaware.' },
  sorcerer: { name: 'Sorcerer', hd: 6, prim: ['cha', 'con', 'dex', 'wis', 'int', 'str'], armor: 'draconic', shield: 0, saves: ['con', 'cha'], skills: ['arcana', 'persuasion'], cast: 'full', spell: 'cha',
    kit: ['firebolt', 'rayfrost', 'chilltouch', 'dagger'], blurb: 'Dragon blood burns in their veins, and magic pours out.',
    ab: { nm: 'Quickened Spell', tgt: 'self', cd: 3, free: 1, desc: 'Metamagic: your next spell this turn takes a bonus action instead of an action.' },
    passive: 'Spellcasting (CHA). Draconic Resilience: AC 13 + DEX without armor and +1 HP per level.' },
  warlock: { name: 'Warlock', hd: 8, prim: ['cha', 'con', 'dex', 'wis', 'int', 'str'], armor: 'leather', shield: 0, saves: ['wis', 'cha'], skills: ['arcana', 'deception'], cast: 'pact', spell: 'cha',
    kit: ['eldritch', 'chilltouch', 'dagger', 'quarterstaff'], blurb: 'Bound by a pact to the Fiend.',
    ab: { nm: 'Hex', tgt: 'enemy', r: 18, cd: 3, bonus: 1, desc: 'Curse a creature: your hits on it deal +1d6 necrotic.' },
    passive: 'Pact Magic (CHA): few spell slots, always cast at your highest level, back after a short rest.' },
  wizard: { name: 'Wizard', hd: 6, prim: ['int', 'con', 'dex', 'wis', 'cha', 'str'], armor: 'none', shield: 0, saves: ['int', 'wis'], skills: ['arcana', 'investigation'], cast: 'full', spell: 'int',
    kit: ['firebolt', 'rayfrost', 'shockinggrasp', 'acidsplash', 'quarterstaff', 'dagger'], blurb: 'A scholar of the School of Evocation.',
    ab: { nm: 'Arcane Recovery', tgt: 'self', rest: 'long', explore: 1, desc: 'Out of combat, regain spent spell slots totaling up to half your level (rounded up). Once per long rest.' },
    passive: 'Spellcasting (INT) from a spellbook. Fire Bolt and Ray of Frost cantrips.' },
};

// sv = saving throw modifiers. hum = humanoid (Hold Person). imm/res = damage immunities and resistances.
const MON = {
  rat: { name: 'Giant rat', hp: 7, ac: 12, atk: 4, dmg: [1, 4, 2], xp: 25, cr: '1/8', sp: 6, col: '#9a8f88', dt: 'piercing', sv: { str: -2, dex: 2, con: 0, int: -4, wis: 0, cha: -3 } },
  slime: { name: 'Green slime', hp: 18, ac: 8, atk: 3, dmg: [1, 6, 1], xp: 50, cr: '1/4', sp: 3, col: '#5fd36a', dt: 'acid', imm: ['acid', 'poison'], sv: { str: 1, dex: -2, con: 2, int: -5, wis: -2, cha: -4 } },
  goblin: { name: 'Goblin', hp: 7, ac: 15, atk: 4, dmg: [1, 6, 2], xp: 50, cr: '1/4', sp: 6, col: '#8ab544', dt: 'slashing', hum: 1, sv: { str: -1, dex: 2, con: 0, int: 0, wis: -1, cha: -1 } },
  wolf: { name: 'Wolf', hp: 11, ac: 13, atk: 4, dmg: [2, 4, 2], xp: 50, cr: '1/4', sp: 8, col: '#8d8d9a', dt: 'piercing', sv: { str: 1, dex: 2, con: 1, int: -4, wis: 1, cha: -2 } },
  bandit: { name: 'Bandit', hp: 11, ac: 12, atk: 3, dmg: [1, 8, 1], xp: 25, cr: '1/8', sp: 6, r: 16, col: '#b04848', dt: 'piercing', hum: 1, sv: { str: 0, dex: 1, con: 1, int: 0, wis: 0, cha: 0 } },
  zombie: { name: 'Zombie', hp: 22, ac: 8, atk: 3, dmg: [1, 6, 1], xp: 50, cr: '1/4', sp: 4, col: '#7fa06a', undead: 1, dt: 'bludgeoning', imm: ['poison'], sv: { str: 1, dex: -2, con: 3, int: -4, wis: 0, cha: -3 } },
  skeleton: { name: 'Skeleton', hp: 13, ac: 13, atk: 4, dmg: [1, 6, 2], xp: 50, cr: '1/4', sp: 6, r: 16, col: '#e8e4d8', undead: 1, dt: 'piercing', imm: ['poison'], sv: { str: 0, dex: 2, con: 2, int: -2, wis: -1, cha: -3 } },
  cultist: { name: 'Cultist', hp: 18, ac: 12, atk: 4, dmg: [2, 6, 0], xp: 50, cr: '1/4', sp: 6, r: 12, col: '#ff8a3d', dt: 'fire', spell: 1, hum: 1, sv: { str: 0, dex: 1, con: 0, int: 0, wis: 0, cha: 0 } },
  spider: { name: 'Giant spider', hp: 26, ac: 14, atk: 5, dmg: [1, 8, 3], xp: 200, cr: '1', sp: 6, col: '#8a6ab0', dt: 'poison', sv: { str: 2, dex: 3, con: 1, int: -4, wis: 0, cha: -3 } },
  orc: { name: 'Orc', hp: 15, ac: 13, atk: 5, dmg: [1, 12, 3], xp: 100, cr: '1/2', sp: 6, col: '#5e8c4a', dt: 'slashing', hum: 1, sv: { str: 3, dex: 1, con: 3, int: -2, wis: 0, cha: 0 } },
  wraith: { name: 'Wraith', hp: 40, ac: 13, atk: 6, dmg: [2, 8, 3], xp: 700, cr: '3', sp: 6, col: '#7fd7e8', undead: 1, dt: 'necrotic', imm: ['poison', 'necrotic'], sv: { str: -2, dex: 3, con: 3, int: 1, wis: 2, cha: 2 } },
  ogre: { name: 'Ogre', hp: 59, ac: 11, atk: 6, dmg: [2, 8, 4], xp: 450, cr: '2', sp: 8, col: '#c99a58', dt: 'bludgeoning', sv: { str: 4, dex: -1, con: 3, int: -3, wis: -2, cha: -2 } },
  troll: { name: 'Troll', hp: 84, ac: 15, atk: 7, dmg: [2, 6, 4], xp: 1800, cr: '5', sp: 6, col: '#6a8a6e', regen: 10, dt: 'slashing', sv: { str: 4, dex: 1, con: 5, int: -2, wis: -1, cha: -2 } },
  dragon: { name: 'Young red dragon', hp: 178, ac: 18, atk: 10, dmg: [2, 10, 6], xp: 5900, cr: '10', sp: 8, col: '#d2402f', boss: 1, breath: [16, 6], dt: 'piercing', imm: ['fire'], sv: { str: 6, dex: 4, con: 9, int: 1, wis: 4, cha: 8 } },
};
// more SRD 5.1 monsters. art = base sprite, swap = palette changes. onhit = rider on a hit.
const svOf = (str, dex, con, int, wis, cha) => ({ str, dex, con, int, wis, cha });
Object.assign(MON, {
  kobold: { name: 'Kobold', hp: 5, ac: 12, atk: 4, dmg: [1, 4, 2], xp: 25, cr: '1/8', sp: 6, col: '#c0603a', dt: 'piercing', hum: 1, sv: svOf(-2, 2, -1, -1, -2, -1), art: 'goblin', swap: { g: '#c0603a', G: '#7a3a20' } },
  stirge: { name: 'Stirge', hp: 2, ac: 14, atk: 5, dmg: [1, 4, 3], xp: 25, cr: '1/8', sp: 8, col: '#b04848', dt: 'piercing', sv: svOf(-3, 3, 0, -4, -1, -2), art: 'rat', swap: { g: '#b04848', G: '#6a2020', p: '#ffb0b0' } },
  giantbat: { name: 'Giant bat', hp: 22, ac: 13, atk: 4, dmg: [1, 6, 2], xp: 50, cr: '1/4', sp: 12, col: '#5a4a6a', dt: 'piercing', sv: svOf(2, 3, 0, -4, 1, -2), art: 'rat', swap: { g: '#5a4a6a', G: '#2e2440', p: '#c0a0c0' } },
  lizardfolk: { name: 'Lizardfolk', hp: 22, ac: 15, atk: 4, dmg: [1, 6, 2], xp: 100, cr: '1/2', sp: 6, col: '#4a8a7a', dt: 'piercing', hum: 1, sv: svOf(2, 0, 1, -2, 1, -2), art: 'goblin', swap: { g: '#4a8a7a', G: '#2a5a4a', e: '#f2c14e' } },
  hobgoblin: { name: 'Hobgoblin', hp: 11, ac: 18, atk: 3, dmg: [1, 8, 1], xp: 100, cr: '1/2', sp: 6, col: '#d0703a', dt: 'slashing', hum: 1, sv: svOf(1, 1, 1, 0, 0, -1), art: 'goblin', swap: { g: '#d0703a', G: '#8a4020', l: '#7a2a2a' } },
  gnoll: { name: 'Gnoll', hp: 22, ac: 15, atk: 4, dmg: [1, 8, 2], xp: 100, cr: '1/2', sp: 6, col: '#b89a5a', dt: 'piercing', hum: 1, sv: svOf(2, 1, 0, -2, 0, -2), art: 'orc', swap: { g: '#b89a5a', G: '#7a6230' } },
  shadow: { name: 'Shadow', hp: 16, ac: 12, atk: 4, dmg: [2, 6, 2], xp: 100, cr: '1/2', sp: 8, col: '#3a3550', dt: 'necrotic', undead: 1, imm: ['necrotic', 'poison'], sv: svOf(-2, 2, 1, -2, 0, -1), art: 'wraith', swap: { v: '#3a3550', V: '#1e1a30', w: '#9a8fb0', d: '#000000' } },
  bugbear: { name: 'Bugbear', hp: 27, ac: 16, atk: 4, dmg: [2, 8, 2], xp: 200, cr: '1', sp: 6, col: '#8a5a34', dt: 'piercing', hum: 1, sv: svOf(2, 2, 1, -1, 0, -1), art: 'goblin', swap: { g: '#8a5a34', G: '#5e3a20', l: '#3a2416' } },
  ghoul: { name: 'Ghoul', hp: 22, ac: 12, atk: 4, dmg: [2, 4, 2], xp: 200, cr: '1', sp: 6, col: '#8a8a7a', dt: 'slashing', undead: 1, imm: ['poison'], onhit: { sv: 'con', dc: 10, k: 'paralyzed', dur: 10, end: 'con', noElf: 1 }, sv: svOf(1, 2, 0, -2, 0, -2), art: 'zombie', swap: { z: '#8a8a7a', Z: '#5a5a4a', c: '#3a3a3a' } },
  specter: { name: 'Specter', hp: 22, ac: 12, atk: 4, dmg: [3, 6, 0], xp: 200, cr: '1', sp: 10, col: '#c8d8f0', dt: 'necrotic', undead: 1, imm: ['necrotic', 'poison'], sv: svOf(-5, 2, 0, 0, 0, 0), art: 'wraith', swap: { v: '#c8d8f0', V: '#7a8aa8' } },
  direwolf: { name: 'Dire wolf', hp: 37, ac: 14, atk: 5, dmg: [2, 6, 3], xp: 200, cr: '1', sp: 10, col: '#4a4a55', dt: 'piercing', onhit: { sv: 'str', dc: 13, k: 'prone', dur: 10 }, sv: svOf(3, 2, 2, -4, 1, -2), art: 'wolf', swap: { g: '#4a4a55', G: '#2a2a33' } },
  brownbear: { name: 'Brown bear', hp: 34, ac: 11, atk: 6, dmg: [2, 8, 4], xp: 200, cr: '1', sp: 8, col: '#7a5230', dt: 'slashing', sv: svOf(4, 0, 3, -4, 1, -2), art: 'ogre', swap: { o: '#7a5230', O: '#4a3018', l: '#5a3a20' } },
  animated: { name: 'Animated armor', hp: 33, ac: 18, atk: 4, dmg: [2, 6, 2], xp: 200, cr: '1', sp: 5, col: '#9aa4b4', dt: 'bludgeoning', imm: ['poison', 'psychic'], sv: svOf(2, 0, 1, -5, -4, -5), art: 'paladin', swap: { y: '#6c7689', b: '#6c7689', k: '#0b0810' } },
  imp: { name: 'Imp', hp: 10, ac: 13, atk: 5, dmg: [1, 4, 3], xp: 200, cr: '1', sp: 8, col: '#c0394b', dt: 'piercing', imm: ['fire', 'poison'], sv: svOf(-2, 3, 1, 0, 1, 2), art: 'cultist', swap: { r: '#c0394b', R: '#7a1e26', h: '#8a2333', H: '#5a1018' } },
  ankheg: { name: 'Ankheg', hp: 39, ac: 14, atk: 5, dmg: [2, 6, 3], xp: 450, cr: '2', sp: 6, col: '#a8742f', dt: 'acid', sv: svOf(3, 0, 1, -5, 1, -2), art: 'spider', swap: { s: '#a8742f', S: '#6a4a1a' } },
  gargoyle: { name: 'Gargoyle', hp: 52, ac: 15, atk: 4, dmg: [2, 6, 2], xp: 450, cr: '2', sp: 8, col: '#7a7a86', dt: 'slashing', imm: ['poison'], sv: svOf(2, 0, 3, -2, 0, -2), art: 'troll', swap: { t: '#7a7a86', T: '#4a4a56', h: '#33333d' } },
  gelcube: { name: 'Gelatinous cube', hp: 84, ac: 6, atk: 4, dmg: [3, 6, 0], xp: 450, cr: '2', sp: 3, col: '#7fd7e8', dt: 'acid', imm: ['acid'], sv: svOf(2, -4, 5, -5, -2, -5), art: 'slime', swap: { j: '#7fd7e8', J: '#3f8ea8', h: '#e0fbff' } },
  banditcap: { name: 'Bandit captain', hp: 65, ac: 15, atk: 5, dmg: [3, 6, 3], xp: 450, cr: '2', sp: 6, col: '#c9a227', dt: 'slashing', hum: 1, sv: svOf(4, 5, 2, 2, 2, 2), art: 'bandit', swap: { m: '#c9a227', r: '#3a2a6a' } },
  fanatic: { name: 'Cult fanatic', hp: 33, ac: 13, atk: 4, dmg: [2, 8, 2], xp: 450, cr: '2', sp: 6, r: 12, spell: 1, col: '#9a5acf', dt: 'necrotic', hum: 1, sv: svOf(0, 2, 1, 0, 1, 2), art: 'cultist', swap: { r: '#5a2a7a', R: '#3a1450', h: '#3a1450', g: '#9a5acf' } },
  priest: { name: 'Priest', hp: 27, ac: 13, atk: 5, dmg: [2, 8, 0], xp: 450, cr: '2', sp: 5, r: 12, spell: 1, col: '#e8d27a', dt: 'radiant', hum: 1, sv: svOf(0, 0, 1, 1, 3, 1), art: 'cleric', swap: { W: '#d8d0b0', G: '#e04a6a' } },
  owlbear: { name: 'Owlbear', hp: 59, ac: 13, atk: 7, dmg: [2, 8, 5], xp: 700, cr: '3', sp: 8, col: '#a8844a', dt: 'slashing', sv: svOf(5, 1, 3, -4, 1, -2), art: 'ogre', swap: { o: '#a8844a', O: '#6a5230', l: '#e8d27a', t: '#3a2416' } },
  minotaur: { name: 'Minotaur', hp: 76, ac: 14, atk: 6, dmg: [2, 12, 4], xp: 700, cr: '3', sp: 8, col: '#6b4a2b', dt: 'piercing', sv: svOf(4, 0, 3, -2, 3, -1), art: 'orc', swap: { g: '#6b4a2b', G: '#3a2416', t: '#efe6d0' } },
  hellhound: { name: 'Hell hound', hp: 45, ac: 15, atk: 5, dmg: [2, 8, 3], xp: 700, cr: '3', sp: 10, col: '#a8324f', dt: 'fire', imm: ['fire'], sv: svOf(3, 1, 2, -2, 1, -2), art: 'wolf', swap: { g: '#a8324f', G: '#5a1018', w: '#ffb347', r: '#ffd84a' } },
  mummy: { name: 'Mummy', hp: 58, ac: 11, atk: 5, dmg: [2, 6, 3], xp: 700, cr: '3', sp: 4, col: '#c8b88a', dt: 'necrotic', undead: 1, imm: ['necrotic', 'poison'], onhit: { sv: 'wis', dc: 11, k: 'frightened', dur: 2 }, sv: svOf(3, -1, 2, -2, 2, 1), art: 'zombie', swap: { z: '#c8b88a', Z: '#8a7a5a', c: '#e8dcc0', C: '#b8a888' } },
  wight: { name: 'Wight', hp: 45, ac: 14, atk: 4, dmg: [1, 8, 2], xp: 700, cr: '3', sp: 6, r: 16, col: '#aab4c4', dt: 'slashing', undead: 1, imm: ['poison'], sv: svOf(2, 1, 3, 0, 1, 2), art: 'skeleton', swap: { b: '#aab4c4', B: '#6c7689' } },
  veteran: { name: 'Veteran', hp: 58, ac: 17, atk: 5, dmg: [2, 8, 3], xp: 700, cr: '3', sp: 6, col: '#9aa4b4', dt: 'slashing', hum: 1, sv: svOf(3, 1, 2, 0, 0, 0), art: 'fighter', swap: {} },
  knight: { name: 'Knight', hp: 52, ac: 18, atk: 5, dmg: [2, 6, 3], xp: 700, cr: '3', sp: 6, col: '#d8dde6', dt: 'slashing', hum: 1, sv: svOf(3, 0, 4, 0, 2, 2), art: 'paladin', swap: {} },
  ettin: { name: 'Ettin', hp: 85, ac: 12, atk: 7, dmg: [2, 8, 5], xp: 1100, cr: '4', sp: 8, col: '#8a6a4a', dt: 'slashing', sv: svOf(5, -1, 3, -2, 0, -1), art: 'ogre', swap: { o: '#8a6a4a', O: '#5a3a20' } },
  hillgiant: { name: 'Hill giant', hp: 105, ac: 13, atk: 8, dmg: [3, 8, 5], xp: 1800, cr: '5', sp: 8, r: 12, col: '#a08060', dt: 'bludgeoning', sv: svOf(5, -1, 4, -3, -1, -2), art: 'troll', swap: { t: '#a08060', T: '#6a5030', h: '#3a2416', e: '#1a1420' } },
  vampspawn: { name: 'Vampire spawn', hp: 82, ac: 15, atk: 6, dmg: [2, 6, 3], xp: 1800, cr: '5', sp: 6, regen: 10, col: '#d8d0e0', dt: 'slashing', undead: 1, res: ['necrotic'], sv: svOf(3, 6, 3, 0, 3, 1), art: 'bandit', swap: { m: '#1a1420', r: '#8a1020', f: '#d8d0e0' } },
  mage: { name: 'Mage', hp: 40, ac: 12, atk: 6, dmg: [3, 10, 0], xp: 2300, cr: '6', sp: 6, r: 24, spell: 1, col: '#5440b0', dt: 'force', hum: 1, sv: svOf(-1, 2, 0, 6, 4, 0), art: 'wizard', swap: { r: '#7a2232', R: '#4a1420', h: '#7a2232', H: '#4a1420' } },
  greendragon: { name: 'Young green dragon', hp: 136, ac: 18, atk: 7, dmg: [2, 10, 4], xp: 3900, cr: '8', sp: 8, col: '#3f8a4a', boss: 1, breath: [12, 6, 'poison', 14, 'con'], dt: 'piercing', imm: ['poison'], sv: svOf(4, 4, 6, 3, 4, 5), art: 'dragon', swap: { r: '#3f8a4a', R: '#1f4a2a', W: '#2f6a3a', y: '#b8e06a' } },
});
MON.dragon.breath = [16, 6, 'fire', 17, 'dex'];
const SPAWN = [null,
  ['rat', 'kobold', 'goblin', 'goblin', 'slime', 'wolf', 'stirge', 'giantbat'],
  ['goblin', 'wolf', 'bandit', 'hobgoblin', 'zombie', 'skeleton', 'lizardfolk', 'gnoll', 'shadow'],
  ['skeleton', 'zombie', 'orc', 'bugbear', 'ghoul', 'spider', 'direwolf', 'specter', 'animated', 'imp'],
  ['orc', 'bugbear', 'ghoul', 'ankheg', 'gargoyle', 'fanatic', 'ogre', 'brownbear', 'gelcube', 'banditcap'],
  ['wraith', 'owlbear', 'minotaur', 'hellhound', 'mummy', 'wight', 'veteran', 'ogre', 'priest'],
  ['troll', 'ettin', 'hillgiant', 'vampspawn', 'mage', 'wraith', 'knight']];

// SRD 5.1 experience thresholds: XPT[n] is the total XP needed to reach level n + 1.
const XPT = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000, Infinity];
// spell slots by caster level for full casters (half casters use half their level, rounded up)
const FULL_SLOTS = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];

// Conditions. bad = harmful (Lesser Restoration and rests clear them).
const COND = {
  blessed: { nm: 'Blessed', col: '#f2c14e', desc: '+1d4 to attack rolls and saving throws.' },
  shielded: { nm: 'Shield of Faith', col: '#5ab8ff', desc: '+2 AC.' },
  marked: { nm: 'Marked', col: '#e0445a', desc: 'The marking caster deals +1d6 on weapon hits.' },
  outlined: { nm: 'Outlined', col: '#ff7ad9', bad: 1, desc: 'Faerie fire: attacks against it have advantage.' },
  guided: { nm: 'Guided', col: '#fff1b0', bad: 1, desc: 'The next attack against it has advantage.' },
  restrained: { nm: 'Restrained', col: '#6fcf7a', bad: 1, desc: 'Speed 0. Its attacks have disadvantage, attacks against it have advantage, disadvantage on DEX saves.' },
  paralyzed: { nm: 'Paralyzed', col: '#b57bff', bad: 1, desc: 'Can\'t move or act. Fails STR and DEX saves. Attacks have advantage, and hits from 5 ft are critical.' },
  asleep: { nm: 'Asleep', col: '#9a8fb0', bad: 1, desc: 'Unconscious until it takes damage. Attacks have advantage, hits from 5 ft are critical.' },
  stunned: { nm: 'Stunned', col: '#f2c14e', bad: 1, desc: 'Can\'t move or act. Fails STR and DEX saves. Attacks against it have advantage.' },
  poisoned: { nm: 'Poisoned', col: '#8ab544', bad: 1, desc: 'Disadvantage on attack rolls and ability checks.' },
  frightened: { nm: 'Frightened', col: '#c78bff', bad: 1, desc: 'Disadvantage on attack rolls and ability checks.' },
  prone: { nm: 'Prone', col: '#c99a58', bad: 1, desc: 'Melee attacks against it have advantage, ranged ones disadvantage. Its attacks have disadvantage. Standing up costs half its speed.' },
  blinded: { nm: 'Blinded', col: '#3a2d55', bad: 1, desc: 'Its attacks have disadvantage, attacks against it have advantage.' },
  invisible: { nm: 'Invisible', col: '#dfe6ee', desc: 'Its attacks have advantage, attacks against it have disadvantage.' },
  charmed: { nm: 'Charmed', col: '#ff7ad9', bad: 1, desc: 'Can\'t attack the charmer (the DM rules on it).' },
};
COND.dodging = { nm: 'Dodging', col: '#5ab8ff', desc: 'Attacks against it have disadvantage and it has advantage on DEX saves until its next turn.' };
COND.helped = { nm: 'Helped', col: '#6fcf7a', desc: 'Advantage on its next attack roll.' };
COND.hidden = { nm: 'Hidden', col: '#9a8fb0', desc: 'Its next attack has advantage. Attacks against it have disadvantage.' };
COND.reckless = { nm: 'Reckless', col: '#e0445a', desc: 'Its melee attacks have advantage, and so do attacks against it, until its next turn.' };
COND.entranced = { nm: 'Entranced', col: '#ff7ad9', bad: 1, desc: 'Charmed and incapacitated: can\'t act until it takes damage.' };
COND.favored = { nm: 'Divine Favor', col: '#fff1b0', desc: 'Weapon hits deal +1d4 radiant.' };
COND.magearmor = { nm: 'Mage Armor', col: '#5ab8ff', desc: 'AC 13 + DEX when not wearing armor.' };
COND.magicw = { nm: 'Magic Weapon', col: '#b57bff', desc: '+1 to weapon attack and damage rolls.' };
COND.agathys = { nm: 'Armor of Agathys', col: '#9fe8ff', desc: 'Melee attackers who hit take cold damage while the temporary HP lasts.' };
COND.guardians = { nm: 'Spirit Guardians', col: '#fff1b0', desc: 'Foes starting their turn within 15 ft take radiant damage.' };
COND.mocked = { nm: 'Mocked', col: '#ff7ad9', bad: 1, desc: 'Disadvantage on its next attack roll.' };
const NO_ACT = ['paralyzed', 'asleep', 'stunned', 'entranced'];
// extra class features with their own buttons (lvl = level needed)
CLASSES.fighter.feats = [{ k: 'secondwind', nm: 'Second Wind', lvl: 1, bonus: 1, rest: 'short', tgt: 'self', desc: 'Bonus action: regain 1d10 + your fighter level HP. Once per short rest.' }];
CLASSES.barbarian.feats = [
  { k: 'reckless', nm: 'Reckless Attack', lvl: 2, free: 1, tgt: 'self', desc: 'Before your first attack this turn: your melee attacks have advantage, but attacks against you do too until your next turn.' },
  { k: 'frenzy', nm: 'Frenzied Strike', lvl: 3, bonus: 1, tgt: 'enemy', r: 1, desc: 'Berserker: while raging, make one melee weapon attack as a bonus action.' }];
CLASSES.cleric.feats = [{ k: 'turnundead', nm: 'Turn Undead', lvl: 2, rest: 'short', tgt: 'self', desc: 'Channel Divinity: undead within 30 ft make a WIS save or flee (frightened). From level 5, weak undead are destroyed outright.' }];
CLASSES.rogue.passive += ' Cunning Action (level 2): Dash, Disengage or Hide as a bonus action. Uncanny Dodge (5): halve an attack\'s damage. Evasion (7).';
CLASSES.fighter.passive += ' Extra Attack at 5, three attacks at 11, four at 20. Indomitable (9): reroll a failed save once per long rest.';
CLASSES.barbarian.passive += ' Danger Sense (2): advantage on DEX saves. Extra Attack (5). Feral Instinct (7). Brutal Critical (9).';
CLASSES.paladin.passive += ' Extra Attack (5). Aura of Protection (6): you and allies within 10 ft add your CHA to saves. Improved Divine Smite (11).';
CLASSES.ranger.passive += ' Colossus Slayer (Hunter, 3): +1d8 once per turn against a wounded foe. Extra Attack (5).';
CLASSES.monk.passive += ' Martial Arts die grows with level. Open Hand (3): Flurry hits can knock foes prone. Extra Attack (5). Evasion (7).';
CLASSES.cleric.passive += ' Divine Strike (8): +1d8 radiant once per turn on a weapon hit.';
CLASSES.wizard.passive += ' Sculpt Spells (2): allies always save and take no damage from your evocation spells. Empowered Evocation (10).';
CLASSES.sorcerer.passive += ' Elemental Affinity (6): add CHA to fire spell damage.';
CLASSES.warlock.passive += ' Dark One\'s Blessing: temporary HP when you drop a foe. Agonizing Blast (2): add CHA to Eldritch Blast damage.';
CLASSES.bard.passive += ' Expertise (3): double proficiency in Performance and Persuasion.';


/* SRD 5.1 spells. r = range in squares. tgt: enemy | ally | party | tile | aura | line | self.
   res: atk (spell attack) | save | auto | heal | buff | tele | cure | revive | smite | sleep | mark.
   cast: a = action, b = bonus action. */
const SPELLS = {
  magicmissile: { nm: 'Magic Missile', lv: 1, sch: 'Evocation', cls: ['sorcerer', 'wizard'], cast: 'a', r: 24, tgt: 'enemy', res: 'auto', n: 3, dmg: [1, 4, 'force', 1],
    desc: 'Three glowing darts (one more per slot level above 1st) each hit automatically for 1d4 + 1 force.' },
  burninghands: { nm: 'Burning Hands', lv: 1, sch: 'Evocation', cls: ['sorcerer', 'wizard', 'warlock'], cast: 'a', r: 2, tgt: 'tile', rad: 1, res: 'save', sv: 'dex', half: 1, dmg: [3, 6, 'fire'], up: [1, 6],
    desc: 'A sheet of flame: 3d6 fire to every creature in a 3×3 area next to you, DEX save for half.' },
  thunderwave: { nm: 'Thunderwave', lv: 1, sch: 'Evocation', cls: ['bard', 'druid', 'sorcerer', 'wizard'], cast: 'a', r: 0, tgt: 'aura', rad: 1, res: 'save', sv: 'con', half: 1, dmg: [2, 8, 'thunder'], up: [1, 8], push: 2,
    desc: 'Every creature next to you takes 2d8 thunder and is pushed 2 squares, CON save for half and no push.' },
  curewounds: { nm: 'Cure Wounds', lv: 1, sch: 'Evocation', cls: ['bard', 'cleric', 'druid', 'paladin', 'ranger'], cast: 'a', r: 1, tgt: 'ally', res: 'heal', heal: [1, 8], up: [1, 8],
    desc: 'Touch a creature to heal 1d8 + your casting modifier.' },
  healingword: { nm: 'Healing Word', lv: 1, sch: 'Evocation', cls: ['bard', 'cleric', 'druid'], cast: 'b', r: 12, tgt: 'ally', res: 'heal', heal: [1, 4], up: [1, 4],
    desc: 'Bonus action: a creature you can see heals 1d4 + your casting modifier.' },
  bless: { nm: 'Bless', lv: 1, sch: 'Enchantment', cls: ['cleric', 'paladin'], cast: 'a', r: 6, tgt: 'party', n: 3, res: 'buff', cond: { k: 'blessed', dur: 10 }, conc: 1,
    desc: 'Up to three allies (one more per slot level above 1st) add 1d4 to attacks and saves. Concentration, 1 minute.' },
  shieldoffaith: { nm: 'Shield of Faith', lv: 1, sch: 'Abjuration', cls: ['cleric', 'paladin'], cast: 'b', r: 12, tgt: 'ally', res: 'buff', cond: { k: 'shielded', dur: 100 }, conc: 1,
    desc: 'Bonus action: a creature gets +2 AC. Concentration, 10 minutes.' },
  sleep: { nm: 'Sleep', lv: 1, sch: 'Enchantment', cls: ['bard', 'sorcerer', 'wizard'], cast: 'a', r: 18, tgt: 'tile', rad: 4, res: 'sleep', dice: [5, 8], up: [2, 8],
    desc: 'Roll 5d8 (+2d8 per slot level above 1st). Creatures in a 20 ft radius fall asleep, lowest HP first, until that many HP are used. Undead and elves are not affected.' },
  faeriefire: { nm: 'Faerie Fire', lv: 1, sch: 'Evocation', cls: ['bard', 'druid'], cast: 'a', r: 12, tgt: 'tile', rad: 2, res: 'save', sv: 'dex', cond: { k: 'outlined', dur: 10 }, conc: 1,
    desc: 'Creatures in a 5×5 area fail a DEX save and glow: attacks against them have advantage. Concentration, 1 minute.' },
  entangle: { nm: 'Entangle', lv: 1, sch: 'Conjuration', cls: ['druid'], cast: 'a', r: 18, tgt: 'tile', rad: 2, res: 'save', sv: 'str', cond: { k: 'restrained', dur: 10, end: 'str' }, conc: 1,
    desc: 'Grasping weeds: creatures in a 5×5 area make a STR save or are restrained (STR save at the end of each turn). Concentration, 1 minute.' },
  huntersmark: { nm: 'Hunter\'s Mark', lv: 1, sch: 'Divination', cls: ['ranger'], cast: 'b', r: 18, tgt: 'enemy', res: 'mark', cond: { k: 'marked', dur: 600 }, conc: 1,
    desc: 'Bonus action: mark a creature. Your weapon hits on it deal +1d6. Concentration, 1 hour.' },
  guidingbolt: { nm: 'Guiding Bolt', lv: 1, sch: 'Evocation', cls: ['cleric'], cast: 'a', r: 24, tgt: 'enemy', res: 'atk', dmg: [4, 6, 'radiant'], up: [1, 6], cond: { k: 'guided', dur: 1 },
    desc: 'Spell attack: 4d6 radiant, and the next attack against the target has advantage.' },
  smite: { nm: 'Divine Smite', lv: 1, sch: 'Paladin feature', cls: ['paladin'], cast: 'a', r: 1, tgt: 'enemy', res: 'smite', dmg: [2, 8, 'radiant'], up: [1, 8],
    desc: 'Melee weapon attack. On a hit, spend the slot for +2d8 radiant (+1d8 per slot level above 1st, +1d8 against undead). A miss spends nothing.' },
  scorchingray: { nm: 'Scorching Ray', lv: 2, sch: 'Evocation', cls: ['sorcerer', 'wizard', 'warlock'], cast: 'a', r: 24, tgt: 'enemy', res: 'atk', n: 3, dmg: [2, 6, 'fire'],
    desc: 'Three rays (one more per slot level above 2nd), each a spell attack for 2d6 fire.' },
  holdperson: { nm: 'Hold Person', lv: 2, sch: 'Enchantment', cls: ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 12, tgt: 'enemy', res: 'save', sv: 'wis', hum: 1, cond: { k: 'paralyzed', dur: 10, end: 'wis' }, conc: 1,
    desc: 'A humanoid makes a WIS save or is paralyzed (WIS save at the end of each of its turns). Concentration, 1 minute.' },
  mistystep: { nm: 'Misty Step', lv: 2, sch: 'Conjuration', cls: ['sorcerer', 'warlock', 'wizard'], cast: 'b', r: 6, tgt: 'tile', res: 'tele',
    desc: 'Bonus action: teleport to a square you can see within 30 ft.' },
  shatter: { nm: 'Shatter', lv: 2, sch: 'Evocation', cls: ['bard', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 12, tgt: 'tile', rad: 2, res: 'save', sv: 'con', half: 1, dmg: [3, 8, 'thunder'], up: [1, 8],
    desc: 'A painful ringing: 3d8 thunder to creatures in a 10 ft radius, CON save for half.' },
  lesserresto: { nm: 'Lesser Restoration', lv: 2, sch: 'Abjuration', cls: ['bard', 'cleric', 'druid', 'paladin', 'ranger'], cast: 'a', r: 1, tgt: 'ally', res: 'cure',
    desc: 'Touch a creature to end one disease or condition: blinded, paralyzed or poisoned (and the other bad conditions in this game).' },
  fireball: { nm: 'Fireball', lv: 3, sch: 'Evocation', cls: ['sorcerer', 'wizard', 'warlock'], cast: 'a', r: 30, tgt: 'tile', rad: 4, res: 'save', sv: 'dex', half: 1, dmg: [8, 6, 'fire'], up: [1, 6],
    desc: 'A bead of flame blossoms: 8d6 fire to everything in a 20 ft radius, allies too. DEX save for half.' },
  lightningbolt: { nm: 'Lightning Bolt', lv: 3, sch: 'Evocation', cls: ['sorcerer', 'wizard'], cast: 'a', r: 20, tgt: 'line', res: 'save', sv: 'dex', half: 1, dmg: [8, 6, 'lightning'], up: [1, 6],
    desc: 'A 100 ft line of lightning: 8d6 lightning to every creature in it, DEX save for half.' },
  masshealing: { nm: 'Mass Healing Word', lv: 3, sch: 'Evocation', cls: ['cleric'], cast: 'b', r: 12, tgt: 'party', n: 6, res: 'heal', heal: [1, 4], up: [1, 4],
    desc: 'Bonus action: up to six allies you can see heal 1d4 + your casting modifier.' },
  revivify: { nm: 'Revivify', lv: 3, sch: 'Necromancy', cls: ['cleric', 'paladin'], cast: 'a', r: 1, tgt: 'ally', res: 'revive', cost: 300,
    desc: 'Touch a hero who has died: they return with 1 HP. Uses 300 gp of diamonds.' },
  // ---- more SRD 5.1 spells ----
  command: { nm: 'Command', lv: 1, sch: 'Enchantment', cls: ['cleric', 'paladin'], cast: 'a', r: 12, tgt: 'enemy', res: 'save', sv: 'wis', cond: { k: 'prone', dur: 1 },
    desc: '"Grovel!" A creature makes a WIS save or falls prone.' },
  charmperson: { nm: 'Charm Person', lv: 1, sch: 'Enchantment', cls: ['bard', 'druid', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 6, tgt: 'enemy', res: 'save', sv: 'wis', hum: 1, cond: { k: 'charmed', dur: 600 },
    desc: 'A humanoid makes a WIS save or is charmed by you: it won\'t attack you for an hour.' },
  inflictwounds: { nm: 'Inflict Wounds', lv: 1, sch: 'Necromancy', cls: ['cleric'], cast: 'a', r: 1, tgt: 'enemy', res: 'atk', dmg: [3, 10, 'necrotic'], up: [1, 10],
    desc: 'Melee spell attack: 3d10 necrotic.' },
  agathys: { nm: 'Armor of Agathys', lv: 1, sch: 'Abjuration', cls: ['warlock'], cast: 'a', r: 0, tgt: 'self', res: 'tmp', tmp: 5, tmpUp: 5, cond: { k: 'agathys', dur: 600 },
    desc: '5 temporary HP (5 more per slot level). While they last, melee attackers who hit you take that much cold damage.' },
  divinefavor: { nm: 'Divine Favor', lv: 1, sch: 'Evocation', cls: ['paladin'], cast: 'b', r: 0, tgt: 'self', res: 'buff', cond: { k: 'favored', dur: 10 }, conc: 1,
    desc: 'Bonus action: your weapon hits deal +1d4 radiant. Concentration, 1 minute.' },
  falselife: { nm: 'False Life', lv: 1, sch: 'Necromancy', cls: ['sorcerer', 'wizard'], cast: 'a', r: 0, tgt: 'self', res: 'tmp', dice: [1, 4], tmp: 4, tmpUp: 5,
    desc: 'Gain 1d4 + 4 temporary HP (5 more per slot level above 1st).' },
  magearmor: { nm: 'Mage Armor', lv: 1, sch: 'Abjuration', cls: ['sorcerer', 'wizard'], cast: 'a', r: 1, tgt: 'ally', res: 'buff', cond: { k: 'magearmor', dur: 4800 },
    desc: 'A creature without armor has AC 13 + DEX for 8 hours.' },
  aid: { nm: 'Aid', lv: 2, sch: 'Abjuration', cls: ['cleric', 'paladin'], cast: 'a', r: 6, tgt: 'party', n: 3, res: 'aid',
    desc: 'Up to three allies get +5 max HP and current HP (+5 more per slot level above 2nd) until a long rest.' },
  blindness: { nm: 'Blindness/Deafness', lv: 2, sch: 'Necromancy', cls: ['bard', 'cleric', 'sorcerer', 'wizard'], cast: 'a', r: 6, tgt: 'enemy', res: 'save', sv: 'con', cond: { k: 'blinded', dur: 10, end: 'con' },
    desc: 'A creature makes a CON save or is blinded (CON save at the end of each turn).' },
  invisibility: { nm: 'Invisibility', lv: 2, sch: 'Illusion', cls: ['bard', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 1, tgt: 'ally', res: 'buff', cond: { k: 'invisible', dur: 600 }, conc: 1,
    desc: 'A creature turns invisible until it attacks or casts a spell. Concentration, 1 hour.' },
  prayerheal: { nm: 'Prayer of Healing', lv: 2, sch: 'Evocation', cls: ['cleric'], cast: 'a', r: 6, tgt: 'party', n: 6, res: 'heal', heal: [2, 8], up: [1, 8], explore: 1,
    desc: 'Out of combat (10 minutes): up to six allies heal 2d8 + your casting modifier.' },
  web: { nm: 'Web', lv: 2, sch: 'Conjuration', cls: ['sorcerer', 'wizard'], cast: 'a', r: 12, tgt: 'tile', rad: 2, res: 'save', sv: 'dex', cond: { k: 'restrained', dur: 600, end: 'str' }, conc: 1,
    desc: 'Sticky webs fill a 5×5 area: DEX save or restrained (STR save at the end of each turn). Concentration, 1 hour.' },
  acidarrow: { nm: 'Acid Arrow', lv: 2, sch: 'Evocation', cls: ['wizard'], cast: 'a', r: 18, tgt: 'enemy', res: 'atk', dmg: [6, 4, 'acid'], up: [2, 4],
    desc: 'Spell attack: a hissing green arrow for 4d4 acid now and 2d4 more as it burns (6d4 in all).' },
  magicweapon: { nm: 'Magic Weapon', lv: 2, sch: 'Transmutation', cls: ['paladin', 'wizard'], cast: 'b', r: 1, tgt: 'ally', res: 'buff', cond: { k: 'magicw', dur: 600 }, conc: 1,
    desc: 'Bonus action: a creature\'s weapon becomes +1 to hit and damage. Concentration, 1 hour.' },
  spiritguardians: { nm: 'Spirit Guardians', lv: 3, sch: 'Conjuration', cls: ['cleric'], cast: 'a', r: 0, tgt: 'self', res: 'guardians', dmg: [3, 8, 'radiant'], up: [1, 8], cond: { k: 'guardians', dur: 100 }, conc: 1,
    desc: 'Spirits circle you: each foe that starts its turn within 15 ft makes a WIS save, taking 3d8 radiant or half. Concentration, 10 minutes.' },
  hypnotic: { nm: 'Hypnotic Pattern', lv: 3, sch: 'Illusion', cls: ['bard', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 24, tgt: 'tile', rad: 3, res: 'save', sv: 'wis', cond: { k: 'entranced', dur: 10 }, conc: 1,
    desc: 'Shifting colors fill a 7×7 area: WIS save or entranced (can\'t act) until it takes damage. Concentration, 1 minute.' },
  fear: { nm: 'Fear', lv: 3, sch: 'Illusion', cls: ['bard', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 6, tgt: 'tile', rad: 2, res: 'save', sv: 'wis', cond: { k: 'frightened', dur: 10, end: 'wis' }, conc: 1,
    desc: 'A wave of dread: creatures in a 5×5 area make a WIS save or are frightened. Concentration, 1 minute.' },
  vampirictouch: { nm: 'Vampiric Touch', lv: 3, sch: 'Necromancy', cls: ['warlock', 'wizard'], cast: 'a', r: 1, tgt: 'enemy', res: 'atk', dmg: [3, 6, 'necrotic'], up: [1, 6], drain: 1,
    desc: 'Melee spell attack: 3d6 necrotic, and you heal half the damage dealt.' },
  icestorm: { nm: 'Ice Storm', lv: 4, sch: 'Evocation', cls: ['druid', 'sorcerer', 'wizard'], cast: 'a', r: 30, tgt: 'tile', rad: 4, res: 'save', sv: 'dex', half: 1, dmg: [4, 6, 'cold'], dmg2: [2, 8, 'bludgeoning'], up: [1, 8],
    desc: 'Hail pounds a 20 ft radius: 2d8 bludgeoning + 4d6 cold, DEX save for half.' },
  blight: { nm: 'Blight', lv: 4, sch: 'Necromancy', cls: ['druid', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 6, tgt: 'enemy', res: 'save', sv: 'con', half: 1, dmg: [8, 8, 'necrotic'], up: [1, 8],
    desc: 'Necromantic energy drains a creature: 8d8 necrotic, CON save for half.' },
  greaterinvis: { nm: 'Greater Invisibility', lv: 4, sch: 'Illusion', cls: ['bard', 'sorcerer', 'wizard'], cast: 'a', r: 1, tgt: 'ally', res: 'buff', cond: { k: 'invisible', dur: 10, keep: 1 }, conc: 1,
    desc: 'A creature is invisible for 1 minute, even while it attacks and casts. Concentration.' },
  dimensiondoor: { nm: 'Dimension Door', lv: 4, sch: 'Conjuration', cls: ['bard', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 100, tgt: 'tile', res: 'tele', nolos: 1,
    desc: 'Teleport to any open square within 500 ft, seen or not.' },
  tentacles: { nm: 'Black Tentacles', lv: 4, sch: 'Conjuration', cls: ['wizard'], cast: 'a', r: 18, tgt: 'tile', rad: 2, res: 'save', sv: 'dex', dmg: [3, 6, 'bludgeoning'], cond: { k: 'restrained', dur: 10, end: 'str' }, conc: 1,
    desc: 'Writhing tentacles fill a 5×5 area: DEX save or take 3d6 bludgeoning and be restrained. Concentration, 1 minute.' },
  coneofcold: { nm: 'Cone of Cold', lv: 5, sch: 'Evocation', cls: ['sorcerer', 'wizard'], cast: 'a', r: 6, tgt: 'tile', rad: 2, res: 'save', sv: 'con', half: 1, dmg: [8, 8, 'cold'], up: [1, 8],
    desc: 'A blast of cold air: 8d8 cold in a 5×5 area in front of you, CON save for half.' },
  flamestrike: { nm: 'Flame Strike', lv: 5, sch: 'Evocation', cls: ['cleric'], cast: 'a', r: 12, tgt: 'tile', rad: 2, res: 'save', sv: 'dex', half: 1, dmg: [4, 6, 'fire'], dmg2: [4, 6, 'radiant'], up: [1, 6],
    desc: 'A column of divine fire: 4d6 fire + 4d6 radiant in a 10 ft radius, DEX save for half.' },
  masscure: { nm: 'Mass Cure Wounds', lv: 5, sch: 'Evocation', cls: ['bard', 'cleric', 'druid'], cast: 'a', r: 12, tgt: 'party', n: 6, res: 'heal', heal: [3, 8], up: [1, 8],
    desc: 'Up to six allies heal 3d8 + your casting modifier.' },
  holdmonster: { nm: 'Hold Monster', lv: 5, sch: 'Enchantment', cls: ['bard', 'sorcerer', 'warlock', 'wizard'], cast: 'a', r: 18, tgt: 'enemy', res: 'save', sv: 'wis', cond: { k: 'paralyzed', dur: 10, end: 'wis' }, conc: 1,
    desc: 'Any creature makes a WIS save or is paralyzed (WIS save at the end of each of its turns). Concentration, 1 minute.' },
  raisedead: { nm: 'Raise Dead', lv: 5, sch: 'Necromancy', cls: ['bard', 'cleric', 'paladin'], cast: 'a', r: 1, tgt: 'ally', res: 'revive', cost: 500, explore: 1,
    desc: 'Out of combat (1 hour): a dead hero returns with 1 HP. Uses a 500 gp diamond.' },
  greaterresto: { nm: 'Greater Restoration', lv: 5, sch: 'Abjuration', cls: ['bard', 'cleric', 'druid'], cast: 'a', r: 1, tgt: 'ally', res: 'cure', all: 1,
    desc: 'Touch a creature to end every harmful condition on it.' },
  cloudkill: { nm: 'Cloudkill', lv: 5, sch: 'Conjuration', cls: ['sorcerer', 'wizard'], cast: 'a', r: 24, tgt: 'tile', rad: 4, res: 'save', sv: 'con', half: 1, dmg: [5, 8, 'poison'], up: [1, 8],
    desc: 'A poison fog in a 20 ft radius: 5d8 poison, CON save for half.' },
};
const SPELL_ORDER = Object.keys(SPELLS).sort((a, b) => SPELLS[a].lv - SPELLS[b].lv || SPELLS[a].nm.localeCompare(SPELLS[b].nm));
const CANTRIPS = Object.keys(WEAPONS).filter(k => WEAPONS[k].spell);

// map props. block: can't walk through. tall: also blocks sight. diff: difficult terrain. light: radius in squares.
const PROPS = {
  barrel: { nm: 'Barrel', block: 1 }, crate: { nm: 'Crate', block: 1 }, table: { nm: 'Table', block: 1 }, bed: { nm: 'Bed', block: 1 },
  altar: { nm: 'Altar', block: 1 }, statue: { nm: 'Statue', block: 1, tall: 1 }, pillar: { nm: 'Pillar', block: 1, tall: 1 },
  bookshelf: { nm: 'Bookshelf', block: 1, tall: 1 }, tree: { nm: 'Tree', block: 1, tall: 1 }, bush: { nm: 'Bush', diff: 1 },
  rubble: { nm: 'Rubble', diff: 1 }, bones: { nm: 'Bones' }, rug: { nm: 'Rug' },
  brazier: { nm: 'Brazier', block: 1, light: 3.5 }, campfire: { nm: 'Campfire', block: 1, light: 4.5 }, torchpost: { nm: 'Standing torch', block: 1, light: 3 },
};
// traps. dc = DC to spot, to save against and to disarm
const TRAPS = {
  pit: { nm: 'Spiked pit', dc: 13, sv: 'dex', dmg: [2, 10, 'piercing'], cond: 'prone', col: '#a8742f' },
  glyph: { nm: 'Fire glyph', dc: 14, sv: 'dex', dmg: [4, 6, 'fire'], half: 1, col: '#ff8a3d' },
  needle: { nm: 'Poison needle', dc: 12, sv: 'con', dmg: [1, 10, 'poison'], cond: 'poisoned', col: '#8ab544' },
  net: { nm: 'Falling net', dc: 12, sv: 'dex', cond: 'restrained', end: 'str', col: '#c8c8d0' },
  alarm: { nm: 'Alarm wire', dc: 11, alarm: 1, col: '#f2c14e' },
};
const TILE_NAMES = { '#': 'Wall', '.': 'Floor', '+': 'Door', '~': 'Water', '^': 'Lava', '>': 'Stairs' };

/* ================= Pixel art ================= */
const SKIN = '#e8b88a', INK = '#1a1420';
const ART = {
  fighter: { pal: { s: '#aab4c4', S: '#6c7689', f: SKIN, k: INK, a: '#b33a3a', w: '#e6edf5', g: '#d9a441', b: '#8a5c34', d: '#3b2a22' }, rows: [
    "....SssS....", "...SssssS...", "...sffffs...", "...fkffkf...", "....ffff....", ".w.SaaaaS.b.",
    ".w.saaaasbbb", ".w.saaaasbbb", ".g.SaaaaS.b.", "...SS..SS...", "...ss..ss...", "..ddd..ddd.."] },
  barbarian: { pal: { h: '#c45a2a', f: SKIN, k: INK, F: '#7a5230', a: '#d9d9d9', b: '#6b4a2b', p: '#5a3a1c', d: '#3b2a22' }, rows: [
    "..hhhhhh....", ".hhhhhhhh...", ".hhffffhh.aa", "..fkffkf.aaa", "...ffff...ba", ".FFffffFF.b.",
    "FffffffffFb.", "f.ffffff.fb.", "f.pppppp..b.", "..pp..pp....", "..ff..ff....", ".ddd..ddd..."] },
  paladin: { pal: { s: '#d8dde6', S: '#8d96a8', k: INK, y: '#f2c14e', b: '#3a6fd0', w: '#e6edf5', d: '#3b2a22' }, rows: [
    "....SssS....", "...SssssS...", "...SkkkkS...", "...SssssS...", "....SyyS....", ".w.ssbbss.SS",
    ".w.sbybbsSyS", ".w.sbyybs.SS", ".y.ssbbss...", "...SS..SS...", "...ss..ss...", "..SSS..SSS.."] },
  ranger: { pal: { c: '#4f7a3a', C: '#2f4d22', f: SKIN, k: INK, l: '#8a6a44', L: '#5a4430', b: '#a87b4a', s: '#e9e4d4', d: '#2a1f1a' }, rows: [
    "....cccc..b.", "...cccccc.bs", "..Ccffffc.bs", "..Ccfkfkc.bs", "...cffffc.bs", "..CllllllCbs",
    "..lllllllfbs", "..llLLll..bs", "...llllll.b.", "...ll..ll...", "...LL..LL...", "..ddd..ddd.."] },
  rogue: { pal: { c: '#3d6650', C: '#25402f', f: SKIN, k: INK, l: '#6e5540', L: '#46362a', w: '#dfe6ee', d: '#2a1f1a' }, rows: [
    "....cccc....", "...cccccc...", "..CcffffcC..", "..Ccfkfkc...", "...cffffc...", "..CllllllC..",
    ".wClllllLC..", ".w.llLLll.w.", "...llllll.w.", "...ll..ll...", "...LL..LL...", "..ddd..ddd.."] },
  monk: { pal: { f: SKIN, k: INK, o: '#e07b28', O: '#a8521a', y: '#f2c14e', d: '#3b2a22' }, rows: [
    "....ffff....", "...ffffff...", "...fkffkf...", "...ffffff...", "....ffff....", "..oooooooo..",
    ".fooooyooof.", ".f.ooyooo.f.", "...ooyoooo..", "...oo..oo...", "...OO..OO...", "..fff..fff.."] },
  wizard: { pal: { h: '#6a4cc0', H: '#3d2a78', f: SKIN, k: INK, b: '#d8d8e8', r: '#5440b0', R: '#2f2266', t: '#8a5a2b', o: '#ffb347' }, rows: [
    ".....hh.....", "....hhhh..o.", "...hhhhhh.t.", "..HHHHHHHHt.", "...fkffkf.t.", "...fbbbbf.t.",
    "..rrbbbbrrt.", "..rrrbbrrft.", "..rrrrrrr.t.", "..rRrrrRr.t.", "..rRrrrRr...", "..RRRRRRR..."] },
  warlock: { pal: { h: '#2b1d3d', H: '#170f24', e: '#b56cff', g: '#7dff9a', r: '#3a2756', R: '#241838', y: '#c9a227' }, rows: [
    "....hhhh....", "...hhhhhh...", "..hhHHHHhh..", "..hHeHHeHh..", "..hhHHHHhh..", "..rrryyrrr..",
    "g.rrrrrrrr..", "ggrrrRRrrr..", "g.rrrRRrrr..", "..rrRRRRrr..", "..rrRRRRrr..", "..RRR..RRR.."] },
  cleric: { pal: { y: '#e8d27a', f: SKIN, k: INK, W: '#e9e4d4', G: '#c9a227', m: '#a0a0b0', M: '#6c6c7c', S: '#8fa3c0', d: '#3b2a22' }, rows: [
    "....yyyy....", "...yyyyyy...", "...yffffy...", "...fkffkf...", ".m..ffff....", "mmm.WGGW.SS.",
    ".m.WWGGWWSGS", ".M.WWGGWW.SS", ".M.WWGGWW...", "...WWGGWW...", "...WW..WW...", "..ddd..ddd.."] },
  bard: { pal: { h: '#a0522d', p: '#e04a6a', f: SKIN, k: INK, c: '#3aa0a0', C: '#246868', l: '#c9a227', L: '#7a5230', d: '#3b2a22' }, rows: [
    "........p...", "..hhhhhhp...", ".hhhhhhhh...", "...fkffkf...", "...ffffff...", "..ccffffcc..",
    ".cccccccLl..", ".c.ccccLlll.", "...cccc.lll.", "...cc..cc...", "...CC..CC...", "..ddd..ddd.."] },
  druid: { pal: { h: '#3f6e3a', H: '#27472a', f: '#e8b88a', k: '#1a1420', l: '#8a6a44', L: '#5a4430', s: '#7a5230', g: '#7dd36a', d: '#2a1f1a' }, rows: [
    "....hhhh..g.", "...hhhhhhggg", "..Hhffffh.s.", "..Hfkffkf.s.", "...ffffff.s.", "..hhllllhhs.",
    ".fhhllllhhs.", "..hhLLLLhhs.", "..hhhhhhhh..", "...hh..hh...", "...LL..LL...", "..ddd..ddd.."] },
  sorcerer: { pal: { r: '#b8323a', R: '#7a1e26', y: '#f2c14e', f: '#e8b88a', k: '#1a1420', h: '#2a1a1a', o: '#ffb347', d: '#3b2a22' }, rows: [
    "...hhhhh....", "..hhhhhhh...", "..hffffhh...", "..fkffkf....", "...ffff.....", ".oRryyrrRo..",
    "oo.rryyrr.oo", ".o.rrrrrr.o.", "...rrrrrr...", "...rRrrRr...", "...RR..RR...", "..ddd..ddd.."] },
  p_barrel: { pal: { b: '#8a5a34', B: '#5e3a20', i: '#6c7689' }, rows: ["....bbbb....", "...bBbbBb...", "...iiiiii...", "...bBbbBb...", "...bBbbBb...", "...iiiiii...", "...bBbbBb...", "....bbbb...."] },
  p_crate: { pal: { b: '#a8742f', B: '#6a4a1a' }, rows: ["..BBBBBBBB..", "..BbbbbbbB..", "..BbBbbBbB..", "..BbbBBbbB..", "..BbbBBbbB..", "..BbBbbBbB..", "..BbbbbbbB..", "..BBBBBBBB.."] },
  p_table: { pal: { b: '#8a5a34', B: '#5e3a20' }, rows: [".bbbbbbbbbb.", "bBBBBBBBBBBb", ".B........B.", ".B........B.", ".B........B."] },
  p_bed: { pal: { b: '#7a5230', w: '#e8e4d8', r: '#b8323a' }, rows: ["bbbbbbbbbbbb", "bwwrrrrrrrrb", "bwwrrrrrrrrb", "bwwrrrrrrrrb", "bbbbbbbbbbbb", "b..........b"] },
  p_altar: { pal: { s: '#9aa4b4', S: '#6c7689', g: '#f2c14e', r: '#b8323a' }, rows: ["....g..g....", "..rrrrrrrr..", ".ssssssssss.", "..SSSSSSSS..", "..SssSSssS..", "..SssSSssS..", ".ssssssssss."] },
  p_statue: { pal: { s: '#aab4c4', S: '#6c7689' }, rows: ["....ssss....", "....sSSs....", ".....ss.....", "...ssssss...", "..s.ssss.s..", "....ssss....", "....s..s....", "....s..s....", "..SSSSSSSS..", "..SSSSSSSS.."] },
  p_pillar: { pal: { s: '#7a7592', S: '#4a4560', w: '#a8a2c0' }, rows: ["..SSSSSSSS..", "...wssssS...", "...wssssS...", "...wssssS...", "...wssssS...", "...wssssS...", "...wssssS...", "...wssssS...", "..SSSSSSSS.."] },
  p_bookshelf: { pal: { b: '#5e3a20', r: '#b8323a', g: '#3f6e3a', u: '#3a5a9a', y: '#c9a227' }, rows: ["bbbbbbbbbbbb", "brrguuyrguyb", "bbbbbbbbbbbb", "byurrgguyrrb", "bbbbbbbbbbbb", "bguyyrrguurb", "bbbbbbbbbbbb"] },
  p_tree: { pal: { g: '#3f6e3a', G: '#27472a', l: '#6fcf7a', b: '#5e3a20' }, rows: ["....gggg....", "..gglggggg..", ".gglgggGggg.", ".ggggGgggGg.", "..gGgggGgg..", "...ggGggg...", ".....bb.....", ".....bb.....", "....bbbb...."] },
  p_bush: { pal: { g: '#3f6e3a', G: '#27472a', l: '#6fcf7a' }, rows: ["...gglgg....", "..ggggGgg...", ".gGglggggg..", ".ggggGggGg..", "..gGgggGg..."] },
  p_rubble: { pal: { s: '#6c6c7c', S: '#4a4a56', w: '#9a9aa8' }, rows: ["...........", "..ws...sw..", ".sSs.wsSs..", "..s..sS.ws.", ".wsS..sSSs."] },
  p_bones: { pal: { b: '#e8e4d8', B: '#a8a494' }, rows: ["..........", "..b....b..", "...bBBb...", "..b.bb.b..", "....bb....", "..bBb..b.."] },
  p_rug: { pal: { r: '#8a2333', y: '#c9a227' }, rows: ["yyyyyyyyyyyy", "yrrrrrrrrrry", "yryyrrrryyry", "yrrrryyrrrry", "yryyrrrryyry", "yrrrrrrrrrry", "yyyyyyyyyyyy"] },
  p_brazier: { pal: { s: '#4a4560', o: '#ff8a3d', y: '#f2c14e', r: '#e0445a' }, rows: ["....y..y....", "...yoyoyo...", "...oorroo...", "..ssssssss..", "...ssssss...", "....s..s....", "...ss..ss..."] },
  p_campfire: { pal: { o: '#ff8a3d', y: '#f2c14e', b: '#5e3a20', s: '#6c6c7c' }, rows: [".....y......", "....yoy.....", "...yoooy....", "..s.bbbb.s..", ".s.bb..bb.s."] },
  p_torchpost: { pal: { o: '#ff8a3d', y: '#f2c14e', b: '#5e3a20' }, rows: [".....y......", "....yoy.....", ".....o......", ".....b......", ".....b......", ".....b......", ".....b......", "....bbb....."] },
  rat: { pal: { g: '#9a8f88', G: '#5e5550', p: '#e49aa0', k: INK }, rows: [
    ".GG.........", "GggG.gggg...", "gkgggggggg..", "pgggggggggp.", ".gggggggg.pp", "..G..G.G...p"] },
  slime: { pal: { j: '#5fd36a', J: '#2f9e4a', h: '#c8f7c5', k: INK }, rows: [
    "....jjjj....", "..jjhhjjjj..", ".jjhjjjjjjj.", ".jjkjjjjkjj.", "jjjkjjjjkjjj", "jjjjjjjjjjjj", "JjjjjJJjjjjJ", ".JJJJJJJJJJ."] },
  goblin: { pal: { g: '#8ab544', G: '#4e7326', k: INK, e: '#ffd84a', l: '#7a5230', w: '#c9cfd6' }, rows: [
    "g..gggg..g..", "gggggggggg..", ".gegggegg...", "..gggggg..w.", "...gkkg...w.", "..llllll..w.",
    ".gllllllggw.", "..llllll..l.", "..GG..GG....", "..GG..GG...."] },
  wolf: { pal: { g: '#8d8d9a', G: '#5a5a68', w: '#d8d8e0', k: INK, r: '#ff5a5a' }, rows: [
    "..........G.", ".........Ggg", "G.......gggr", "Gggggggggggw", ".gggggggggg.", ".gGggggggGw.", ".g.g...g.g..", ".G.G...G.G.."] },
  bandit: { pal: { m: '#2a2a33', f: SKIN, k: INK, r: '#8a2f2f', l: '#6e5540', L: '#46362a', b: '#a87b4a', w: '#dfe6ee', d: '#2a1f1a' }, rows: [
    "....mmmm....", "...mmmmmm...", "...mffffm...", "...fkffkf...", "...rrrrrr...", "..llrrrrll..",
    ".bllllllll..", "bbbllLLll...", ".b.llllll...", "...ll..ll...", "...LL..LL...", "..ddd..ddd.."] },
  zombie: { pal: { z: '#7fa06a', Z: '#4f6a40', k: INK, c: '#5a4a6a', C: '#3a2f48', r: '#8a2f2f' }, rows: [
    "....zzzz....", "...zzzzzz...", "...zkzzkz...", "...zzzzzz...", "....zrrz....", "zzzcccccc...",
    "...ccccccczz", "...cCcccc...", "...ccCccc...", "...cc..cc...", "...zz..zz...", "..ZZZ..ZZZ.."] },
  skeleton: { pal: { b: '#e8e4d8', B: '#a8a494', k: INK, w: '#8a5a2b' }, rows: [
    "....bbbb..w.", "...bbbbbb.w.", "...bkbbkb..w", "...bbbbbb..w", "....bkkb...w", ".....bb....w",
    "..bbbbbbbbbw", "..b.bBBb..w.", "..b.bbbb..w.", "....b..b....", "....b..b....", "...bb..bb..."] },
  cultist: { pal: { h: '#5a1f2a', H: '#3a1018', e: '#ffcf4d', r: '#7a2232', R: '#4a1420', g: '#ff8a3d', s: '#e9e4d4' }, rows: [
    ".....hh.....", "....hhhh....", "...hhHHhh...", "...hHeeHh..g", "...hHHHHh.gg", "..rrrrrrrrs.",
    ".rrrrsrrrrs.", ".s.rrsrrr...", "...rrsrrr...", "..rrRrrRrr..", "..rRRrrRRr..", "..RRRRRRRR.."] },
  spider: { pal: { s: '#5a4870', S: '#33284a', r: '#ff4d4d' }, rows: [
    "S..S....S..S", ".S..S..S..S.", "..SssssssS..", ".SssssssssS.", "S.srssrsss.S", "..ssssssss..", ".S.SssssS.S.", "S..S....S..S"] },
  orc: { pal: { g: '#5e8c4a', G: '#3a5c2c', k: INK, t: '#efe6d0', a: '#7a7a86', A: '#4a4a56', b: '#6b4a2b', w: '#c9cfd6' }, rows: [
    "...gggggg...", "..gggggggg..", "..gkggggkg..", "..gggggggg..", "..gtggggtg..", ".aaaggggaaaw",
    "gaaAaaaaAaaw", "g.aaaaaaaa.b", "..aaaaaaaa.b", "..GG....GG..", "..GG....GG..", ".AAA....AAA."] },
  wraith: { pal: { v: '#7fd7e8', V: '#3f8ea8', w: '#ffffff', d: '#1d4a5c' }, rows: [
    "....VVVV....", "...VvvvvV...", "..VvvvvvvV..", "..VvwvvwvV..", "..VvvvvvvV..", ".VvvvddvvvV.",
    ".VvvvvvvvvV.", "..VvvvvvvV..", "..VvvvvvvV..", "...Vv.vvV...", "...V..vV....", "......V....."] },
  ogre: { pal: { o: '#c99a58', O: '#7d5a2e', k: INK, t: '#efe6d0', l: '#5b3d24', c: '#7a5230' }, rows: [
    "....oooooo....", "...oooooooo...", "...okoooko..cc", "...oooooooo.cc", "...otooooto.cc", ".OoooooooooOc.",
    "OoooooooooooO.", "oo.oooooooo.oo", "oo.oooooooo.c.", "...llllllll...", "...llllllll...", "...oo....oo...",
    "...oo....oo...", "..OOO....OOO.."] },
  troll: { pal: { t: '#6a8a6e', T: '#3f5a44', e: '#ffe14d', w: '#efe6d0', h: '#2f3f2f' }, rows: [
    "....hhhhhh....", "...tttttttt...", "...tettttet...", "...tttttttt...", "...twttttwt...", ".TttttttttttT.",
    "TttttttttttttT", "tt.tttttttt.tt", "tt.tttttttt.tt", "...TTTTTTTT...", "...tt....tt...", "...tt....tt...",
    "..TTT....TTT..", "..TTT....TTT.."] },
  dragon: { pal: { r: '#d2402f', R: '#7e1f1c', y: '#f2c14e', k: INK, w: '#ffffff', h: '#e9dcc0', W: '#a8324f' }, rows: [
    "..h..h..........", "..rrrr......WW..", ".rrwkrr....WWWW.", "rrrrrrr...WWWWWW", "rrRRrrr..WWRWWRW", ".rr.rrrr.WRWWRWW",
    "....rrrrrrrrW.W.", "...rryyrrrrrr...", "..rryyyyrrrrrr..", "..rryyyyrrrrrrr.", "..rryyyyrrrrrrrr", "..rrryyrrrrr..rr",
    "..rr.rr.rrr...rr", "..rr.rr.rrr..rr.", ".hrr.hrrhrr.rr.."] },
  potion: { pal: { c: '#a57a4a', g: '#d7e3ea', r: '#e0445a', h: '#ffc2cc' }, rows: [
    "...cc...", "...gg...", "..grrg..", ".grrrrg.", ".grhrrg.", ".grrrrg.", "..gggg.."] },
  gold: { pal: { y: '#f2c14e', Y: '#fff1b0' }, rows: ["..yyy...", ".yYyyy..", ".yyyyyy.", "yyYyyYyy"] },
  chest: { pal: { b: '#5a3a1c', B: '#a8742f', g: '#f2c14e' }, rows: [
    ".bbbbbbbb.", "bBBBBBBBBb", "bBBBggBBBb", "bbbbggbbbb", "bBBBBBBBBb", "bBBBBBBBBb", "bbbbbbbbbb"] },
  weapon: { pal: { w: '#dfe6ee', W: '#9aa4b4', g: '#c9a227', b: '#6b4a2b' }, rows: [
    ".......w", "......wW", ".....wW.", "....wW..", "g..wW...", ".gwW....", "..bg....", ".b..g..."] },
  armor: { pal: { s: '#9aa4b4', S: '#6c7689', y: '#f2c14e' }, rows: [
    "S.SSSS.S", "SssssssS", ".ssyyss.", ".ssyyss.", ".ssssss.", ".SssssS.", "..SSSS.."] },
  treasure: { pal: { c: '#5ad7ff', C: '#2a8ab0', w: '#ffffff' }, rows: ["..cc..", ".cwcc.", "cccccc", ".CccC.", "..CC.."] },
};
const ITEM_SPRITES = ['potion', 'gold', 'chest', 'weapon', 'armor', 'treasure'];

for (const k in MON) if (MON[k].art && ART[MON[k].art]) ART[k] = { pal: Object.assign({}, ART[MON[k].art].pal, MON[k].swap || {}), rows: ART[MON[k].art].rows };
const SPR = {};
function buildSprite(a, bobbing) {
  const h = a.rows.length, w = Math.max(...a.rows.map(r => r.length));
  const paint = rows => {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d');
    const ox = (16 - w) >> 1, oy = Math.max(0, 15 - h);
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const col = a.pal[r[x]]; if (col) { g.fillStyle = col; g.fillRect(ox + x, oy + y, 1, 1); } } });
    const src = g.getImageData(0, 0, 16, 16), out = g.getImageData(0, 0, 16, 16);
    const solid = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && src.data[(y * 16 + x) * 4 + 3] > 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (!solid(x, y) && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) {
        const i = (y * 16 + x) * 4; out.data[i] = 18; out.data[i + 1] = 12; out.data[i + 2] = 24; out.data[i + 3] = 255;
      }
    }
    g.putImageData(out, 0, 0);
    return c;
  };
  const white = c => { const dd = document.createElement('canvas'); dd.width = dd.height = 16; const g = dd.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16); return dd; };
  const A = paint(a.rows);
  const B = bobbing && h > 3 ? paint([''.padEnd(w, '.'), ...a.rows.slice(0, h - 2), a.rows[h - 1]]) : A;
  return { f: [A, B], w: [white(A), white(B)] };
}
for (const k in ART) SPR[k] = buildSprite(ART[k], !ITEM_SPRITES.includes(k) && !k.startsWith('p_'));
