export const CLASSIC_UNITS = [
  'spearman', 'knight', 'archer',
  'samurai', 'viking', 'legionary',
  'spartan', 'berserker', 'musketeer',
  'jaguar', 'arbalist', 'halberdier',
  'axeman', 'swordsman', 'chieftain',
] as const;

export const UNIT_TYPES = [
  ...CLASSIC_UNITS,
  // More History & Royalty
  'mongol', 'king', 'farmer', 'pirate', 'pharaoh', 'ninja', 'gladiator',
  'janissary', 'immortal', 'zulu', 'templar', 'rajput', 'cossack', 'maori',
  'shaolin', 'landsknecht', 'terracotta', 'napoleonic', 'grenadier',
  'phalanx', 'dacian', 'varangian', 'iberian', 'kushite', 'kalari',
  'scythian', 'assyrian', 'celtic', 'gurkha', 'carthaginian',
  // Prehistoric Early Man, Agile Tribes & Unique Icons
  'caveman', 'neanderthal', 'boneArcher', 'slinger',
  'jungleHunter', 'masai', 'apache', 'amazon',
  'assassin', 'ronin', 'plagueDoctor', 'pict',
  'boomerang', 'thief', 'flamethrower', 'medic',
  // Mythology Titans, Golems & Gods (Global Mythologies!)
  'golem', 'titan', 'anubis', 'wukong', 'thor', 'garuda', 'medusa', 'oni',
  // Fantasy Heroes
  'valkyrie', 'paladin', 'wizard', 'witch', 'elf', 'dwarf',
  // Dragons, Demons, Undead, Wild Beasts, Monsters & Aliens
  'dragon', 'bear', 'lion', 'sabertooth', 'direWolf',
  'demon', 'zombie', 'reaper', 'giant', 'minotaur', 'werewolf', 'vampire', 'troll', 'skeleton', 'alien',
  // Modern, Cowboys, Generals & Sci-Fi
  'general', 'cowboy', 'ww2British', 'ww2German', 'usMarine', 'cyborg',
  // Mounted Units (Horses & Elephants)
  'cavalry', 'hussar', 'cataphract', 'horseArcher', 'elephant',
  // Ancient Siege Weapons (12 Historically Accurate Engines!)
  'catapult', 'ballista', 'cannon', 'trebuchet', 'hwacha', 'organGun', 'bombard', 'batteringRam', 'greekFire',
  'siegeTower', 'nestOfBees', 'mortar',
] as const;

export type UnitType = typeof UNIT_TYPES[number];
export type UnitCategory = 'all' | 'history' | 'fantasy' | 'monsters' | 'modern' | 'mounts' | 'siege';
export const UNIT_CATEGORIES: { id: UnitCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'history', label: 'History' },
  { id: 'fantasy', label: 'Fantasy' },
  { id: 'monsters', label: 'Beasts' },
  { id: 'modern', label: 'Guns' },
  { id: 'mounts', label: 'Mounts' },
  { id: 'siege', label: 'Siege' },
];

export type ArenaId = 'meadow' | 'fortress' | 'desert' | 'snow' | 'volcano' | 'trench';
export const ARENAS: { id: ArenaId; name: string; subtitle: string }[] = [
  { id: 'meadow', name: 'Castle Meadow', subtitle: 'Sunlit valley & hilltop keep' },
  { id: 'fortress', name: 'Stone Fortress', subtitle: 'Walled citadel courtyard & towers' },
  { id: 'desert', name: 'Desert Citadel', subtitle: 'Sandstone fort & scorching dunes' },
  { id: 'snow', name: 'Frozen Keep', subtitle: 'Glacial fortress & northern tundra' },
  { id: 'volcano', name: 'Obsidian Fort', subtitle: 'Lava rivers & dark basalt ramparts' },
  { id: 'trench', name: 'Warfront Bunker', subtitle: 'Concrete pillboxes & mud trenches' },
];

export type Team = 'blue' | 'red';
export type Composition = Record<UnitType, number>;
export type Projectile =
  | 'arrow' | 'bolt' | 'ball' | 'pilum'
  | 'fireball' | 'hex' | 'bullet' | 'plasma' | 'shuriken'
  | 'boulder' | 'harpoon' | 'cannonball' | 'dragonFlame' | 'grenade' | 'stone'
  | 'boomerang' | 'flame';
export type Swing = 'thrust' | 'cut' | 'overhead' | 'bash' | 'punch';
export type SoundKind =
  | 'swing' | 'swordSlash' | 'heavySlash' | 'stab' | 'clubSwing' | 'bladeDraw'
  | 'flesh' | 'bloodSlash' | 'bloodSquirt' | 'sever' | 'axeChop' | 'bluntCrush' | 'boneCrack'
  | 'clang' | 'helmetDing' | 'shield' | 'shieldMetal' | 'woodBreak'
  | 'bow' | 'bowDraw' | 'crossbow' | 'crossbowReload' | 'arrowWhiz' | 'arrowFlesh' | 'arrowArmor' | 'arrowWood'
  | 'throwBlade' | 'grenadeThrow' | 'ballista' | 'ballistaReload' | 'catapult'
  | 'bulletFlesh' | 'bulletRicochet'
  | 'rifleReload' | 'garandPing' | 'smgReload' | 'revolverReload' | 'musketReload' | 'cannonReload' | 'plasmaReload'
  | 'thud' | 'bodyFall' | 'smash'
  | 'shot' | 'pistolShot' | 'rifleShot' | 'smgShot' | 'musketShot' | 'fireRoar'
  | 'spring' | 'horn' | 'step' | 'magic' | 'plasma' | 'cannon'
  | 'explosion' | 'roar' | 'hoof' | 'dash' | 'perfectDodge' | 'ult' | 'headshot';
export type DamageType = 'pierce' | 'edge' | 'blunt';
export const ZONES = ['head', 'torso', 'waist', 'armR', 'armL', 'foreR', 'foreL', 'legR', 'legL', 'shinR', 'shinL'] as const;
export type Zone = typeof ZONES[number];
export type LimbId = Exclude<Zone, 'torso'>;
export const ZONE_NAMES: Record<Zone, string> = {
  head: 'Head', torso: 'Chest', waist: 'Waist', armR: 'Right arm', armL: 'Left arm',
  foreR: 'R. forearm', foreL: 'L. forearm', legR: 'Right leg', legL: 'Left leg', shinR: 'Right shin', shinL: 'Left shin',
};
export const MOUNT_ZONES = [
  'mountHead', 'mountBody', 'mountTrunk', 'mountTail', 'mountWingL', 'mountWingR',
  'mountLegFL', 'mountLegFR', 'mountLegBL', 'mountLegBR',
] as const;
export type MountZone = typeof MOUNT_ZONES[number];
export const MOUNT_ZONE_NAMES: Record<MountZone, string> = {
  mountHead: 'Beast head', mountBody: 'Beast body', mountTrunk: 'Trunk', mountTail: 'Tail',
  mountWingL: 'Left wing', mountWingR: 'Right wing',
  mountLegFL: 'Front-left leg', mountLegFR: 'Front-right leg', mountLegBL: 'Back-left leg', mountLegBR: 'Back-right leg',
};
export const isMountZone = (z: string): z is MountZone => (MOUNT_ZONES as readonly string[]).includes(z);
export const isBeastMount = (m?: UnitSpec['mount']): m is 'dragon' | 'bear' | 'lion' | 'sabertooth' | 'wolf' =>
  m === 'dragon' || m === 'bear' || m === 'lion' || m === 'sabertooth' || m === 'wolf';

export interface Weapon {
  name: string;
  kind: DamageType;
  start: number;
  tip: number;
  damage: number;
  penetration: number;
  duration: number;
  cost: number;
  swings: Swing[];
  twoHands?: boolean;
  projectile?: Projectile;
  splash?: number;
}

export const WEAPONS = {
  spear: { name: 'War spear', kind: 'pierce', start: 1.14, tip: 1.434, damage: 37, penetration: .48, duration: .95, cost: 19, swings: ['thrust'], twoHands: true },
  sword: { name: 'Longsword', kind: 'edge', start: .28, tip: 1.09, damage: 41, penetration: .33, duration: 1, cost: 23, swings: ['overhead', 'cut', 'thrust'] },
  bow: { name: 'Longbow', kind: 'pierce', start: 0, tip: 0, damage: 34, penetration: .28, duration: 1.72, cost: 15, swings: [], twoHands: true, projectile: 'arrow' },
  katana: { name: 'Katana', kind: 'edge', start: .26, tip: 1.14, damage: 40, penetration: .29, duration: .77, cost: 18, swings: ['cut', 'overhead', 'thrust', 'cut'], twoHands: true },
  viking: { name: 'Bearded axe', kind: 'edge', start: .49, tip: .83, damage: 43, penetration: .43, duration: 1.02, cost: 24, swings: ['cut', 'overhead'] },
  gladius: { name: 'Gladius', kind: 'edge', start: .22, tip: .78, damage: 34, penetration: .4, duration: .81, cost: 17, swings: ['thrust', 'cut', 'thrust'] },
  dory: { name: 'Dory spear', kind: 'pierce', start: 1.13, tip: 1.41, damage: 34, penetration: .44, duration: 1.1, cost: 22, swings: ['thrust'] },
  twin: { name: 'Twin axes', kind: 'edge', start: .35, tip: .67, damage: 30, penetration: .33, duration: .63, cost: 15, swings: ['cut', 'overhead'] },
  musket: { name: 'Matchlock musket', kind: 'pierce', start: 0, tip: 0, damage: 80, penetration: .88, duration: 3.75, cost: 23, swings: [], twoHands: true, projectile: 'ball' },
  obsidian: { name: 'Macuahuitl', kind: 'edge', start: .34, tip: 1.02, damage: 43, penetration: .18, duration: .88, cost: 21, swings: ['cut', 'overhead'] },
  crossbow: { name: 'Steel crossbow', kind: 'pierce', start: 0, tip: 0, damage: 56, penetration: .69, duration: 2.72, cost: 22, swings: [], twoHands: true, projectile: 'bolt' },
  halberd: { name: 'Halberd', kind: 'edge', start: .86, tip: 1.46, damage: 51, penetration: .6, duration: 1.32, cost: 31, swings: ['thrust', 'overhead', 'cut'], twoHands: true },
  dane: { name: 'Dane axe', kind: 'edge', start: .87, tip: 1.24, damage: 57, penetration: .62, duration: 1.25, cost: 31, swings: ['overhead', 'cut'], twoHands: true },
  arming: { name: 'Arming sword', kind: 'edge', start: .25, tip: .95, damage: 33, penetration: .29, duration: .84, cost: 17, swings: ['cut', 'thrust', 'overhead'] },
  maul: { name: 'War hammer', kind: 'blunt', start: .92, tip: 1.27, damage: 63, penetration: .71, duration: 1.43, cost: 38, swings: ['overhead', 'cut'], twoHands: true },
  knife: { name: 'Dagger', kind: 'edge', start: .11, tip: .51, damage: 23, penetration: .28, duration: .69, cost: 13, swings: ['thrust', 'cut'] },
  rapier: { name: 'Rapier', kind: 'pierce', start: .45, tip: 1.11, damage: 31, penetration: .39, duration: .8, cost: 16, swings: ['thrust'] },
  fists: { name: 'Unarmed', kind: 'blunt', start: 0, tip: .1, damage: 11, penetration: .05, duration: .6, cost: 10, swings: ['punch'] },
  // Expanded weapons
  ninjato: { name: 'Shinobi blade', kind: 'edge', start: .2, tip: .92, damage: 36, penetration: .36, duration: .62, cost: 14, swings: ['cut', 'thrust', 'overhead'], twoHands: false },
  trident: { name: 'Gladiator trident', kind: 'pierce', start: 1.05, tip: 1.48, damage: 42, penetration: .52, duration: .94, cost: 20, swings: ['thrust', 'cut'], twoHands: true },
  staff: { name: 'Fire staff', kind: 'blunt', start: 0, tip: 0, damage: 64, penetration: .75, duration: 1.95, cost: 20, swings: [], twoHands: true, projectile: 'fireball', splash: 2.3 },
  hexStaff: { name: 'Cursed staff', kind: 'pierce', start: 0, tip: 0, damage: 46, penetration: .68, duration: 1.38, cost: 16, swings: [], twoHands: true, projectile: 'hex', splash: 1.5 },
  elvenBow: { name: 'Elven recurve', kind: 'pierce', start: 0, tip: 0, damage: 38, penetration: .42, duration: 1.12, cost: 13, swings: [], twoHands: true, projectile: 'arrow' },
  dwarfAxe: { name: 'Runic battleaxe', kind: 'edge', start: .52, tip: .96, damage: 52, penetration: .58, duration: .98, cost: 22, swings: ['cut', 'overhead'] },
  labrys: { name: 'Minotaur labrys', kind: 'edge', start: .88, tip: 1.36, damage: 76, penetration: .66, duration: 1.24, cost: 30, swings: ['cut', 'overhead'], twoHands: true },
  claws: { name: 'Razor claws', kind: 'edge', start: .15, tip: .68, damage: 36, penetration: .38, duration: .54, cost: 12, swings: ['cut', 'overhead'] },
  bloodBlade: { name: 'Crimson sabre', kind: 'edge', start: .24, tip: 1.08, damage: 46, penetration: .42, duration: .72, cost: 15, swings: ['cut', 'thrust', 'overhead'] },
  club: { name: 'Spiked tree club', kind: 'blunt', start: .78, tip: 1.34, damage: 82, penetration: .72, duration: 1.46, cost: 34, swings: ['overhead', 'cut'], twoHands: true },
  scimitar: { name: 'Bone scimitar', kind: 'edge', start: .22, tip: .92, damage: 31, penetration: .27, duration: .76, cost: 13, swings: ['cut', 'overhead'] },
  plasmaRifle: { name: 'Plasma blaster', kind: 'pierce', start: 0, tip: 0, damage: 58, penetration: .84, duration: 1.18, cost: 16, swings: [], twoHands: true, projectile: 'plasma', splash: 1.1 },
  revolver: { name: 'Six-shooter', kind: 'pierce', start: 0, tip: 0, damage: 48, penetration: .76, duration: .88, cost: 13, swings: [], projectile: 'bullet' },
  enfield: { name: 'Lee-Enfield rifle', kind: 'pierce', start: 0, tip: 0, damage: 68, penetration: .86, duration: 1.45, cost: 16, swings: [], twoHands: true, projectile: 'bullet' },
  mp40: { name: 'MP40 SMG', kind: 'pierce', start: 0, tip: 0, damage: 36, penetration: .72, duration: .56, cost: 10, swings: [], twoHands: true, projectile: 'bullet' },
  lance: { name: 'Jousting lance', kind: 'pierce', start: 1.35, tip: 1.98, damage: 64, penetration: .65, duration: 1.05, cost: 22, swings: ['thrust'] },
  tusk: { name: 'Ivory tusks', kind: 'blunt', start: .95, tip: 1.75, damage: 95, penetration: .75, duration: 1.35, cost: 26, swings: ['overhead', 'cut'] },
  catapultArm: { name: 'Siege catapult', kind: 'blunt', start: 0, tip: 0, damage: 135, penetration: .92, duration: 3.8, cost: 20, swings: [], twoHands: true, projectile: 'boulder', splash: 3.6 },
  ballistaBow: { name: 'Heavy ballista', kind: 'pierce', start: 0, tip: 0, damage: 120, penetration: .95, duration: 2.9, cost: 18, swings: [], twoHands: true, projectile: 'harpoon' },
  cannonBarrel: { name: 'Siege cannon', kind: 'blunt', start: 0, tip: 0, damage: 155, penetration: .96, duration: 3.5, cost: 22, swings: [], twoHands: true, projectile: 'cannonball', splash: 3.1 },
  // Wave 2: Dragon, Demons, Zombies, Farmer, King, General, Valkyrie & Fan Favorites
  dragonBreath: { name: 'Dragonfire breath', kind: 'blunt', start: 0, tip: 0, damage: 125, penetration: .9, duration: 2.1, cost: 22, swings: [], projectile: 'dragonFlame', splash: 3.5 },
  hellBlade: { name: 'Hellfire greatsword', kind: 'edge', start: .32, tip: 1.42, damage: 78, penetration: .68, duration: 1.02, cost: 24, swings: ['cut', 'overhead', 'thrust'], twoHands: true },
  zombieClaws: { name: 'Rotting claws', kind: 'edge', start: .12, tip: .64, damage: 24, penetration: .22, duration: .72, cost: 10, swings: ['cut', 'overhead'] },
  pitchfork: { name: 'Iron pitchfork', kind: 'pierce', start: .95, tip: 1.42, damage: 26, penetration: .36, duration: .88, cost: 15, swings: ['thrust', 'overhead'], twoHands: true },
  royalSword: { name: 'Royal greatsword', kind: 'edge', start: .3, tip: 1.28, damage: 66, penetration: .56, duration: .94, cost: 22, swings: ['overhead', 'cut', 'thrust'], twoHands: true },
  officerPistol: { name: 'Officer pistol', kind: 'pierce', start: 0, tip: 0, damage: 54, penetration: .8, duration: .92, cost: 13, swings: [], projectile: 'bullet' },
  valkyrieSpear: { name: 'Valkyrie spear', kind: 'pierce', start: 1.08, tip: 1.54, damage: 56, penetration: .62, duration: .84, cost: 18, swings: ['thrust', 'cut'] },
  mongolSabre: { name: 'Khan sabre', kind: 'edge', start: .24, tip: 1.04, damage: 46, penetration: .44, duration: .76, cost: 17, swings: ['cut', 'overhead', 'thrust'] },
  cutlass: { name: 'Pirate cutlass', kind: 'edge', start: .22, tip: .92, damage: 39, penetration: .35, duration: .74, cost: 15, swings: ['cut', 'thrust'] },
  holyHammer: { name: 'Radiant warhammer', kind: 'blunt', start: .74, tip: 1.18, damage: 64, penetration: .68, duration: 1.08, cost: 24, swings: ['overhead', 'cut'] },
  khopesh: { name: 'Golden khopesh', kind: 'edge', start: .24, tip: .96, damage: 44, penetration: .42, duration: .78, cost: 16, swings: ['cut', 'overhead'] },
  laserCannon: { name: 'Cyber pulse rifle', kind: 'pierce', start: 0, tip: 0, damage: 48, penetration: .88, duration: .72, cost: 12, swings: [], twoHands: true, projectile: 'plasma', splash: .9 },
  scythe: { name: 'Soul scythe', kind: 'edge', start: .92, tip: 1.58, damage: 74, penetration: .72, duration: 1.04, cost: 22, swings: ['cut', 'overhead'], twoHands: true },
  stoneClub: { name: 'Colossal boulder club', kind: 'blunt', start: .88, tip: 1.48, damage: 112, penetration: .82, duration: 1.56, cost: 34, swings: ['overhead', 'cut'], twoHands: true },
  // Wave 3: Missing Legendary Historical Warriors
  jezail: { name: 'Ottoman jezail', kind: 'pierce', start: 0, tip: 0, damage: 86, penetration: .9, duration: 3.1, cost: 20, swings: [], twoHands: true, projectile: 'ball' },
  immortalSpear: { name: 'Pomegranate spear', kind: 'pierce', start: 1.08, tip: 1.48, damage: 42, penetration: .5, duration: .9, cost: 18, swings: ['thrust', 'cut'] },
  iklwa: { name: 'Iklwa stabbing spear', kind: 'pierce', start: .58, tip: 1.04, damage: 44, penetration: .48, duration: .72, cost: 15, swings: ['thrust', 'cut'] },
  templarSword: { name: 'Crusader broadsword', kind: 'edge', start: .26, tip: 1.12, damage: 48, penetration: .44, duration: .88, cost: 19, swings: ['overhead', 'cut', 'thrust'] },
  talwar: { name: 'Rajput talwar', kind: 'edge', start: .24, tip: 1.06, damage: 46, penetration: .45, duration: .76, cost: 16, swings: ['cut', 'overhead', 'thrust'] },
  shashka: { name: 'Cossack shashka', kind: 'edge', start: .22, tip: 1.04, damage: 47, penetration: .42, duration: .7, cost: 15, swings: ['cut', 'thrust', 'overhead'] },
  taiaha: { name: 'Carved taiaha', kind: 'blunt', start: .78, tip: 1.38, damage: 48, penetration: .48, duration: .86, cost: 18, swings: ['cut', 'thrust', 'overhead'], twoHands: true },
  boStaff: { name: 'Iron-tipped bo staff', kind: 'blunt', start: .82, tip: 1.44, damage: 40, penetration: .44, duration: .66, cost: 14, swings: ['cut', 'thrust', 'overhead'], twoHands: true },
  zweihander: { name: 'Zweihänder', kind: 'edge', start: .45, tip: 1.56, damage: 72, penetration: .64, duration: 1.14, cost: 28, swings: ['cut', 'overhead', 'thrust'], twoHands: true },
  jiHalberd: { name: 'Qin ji halberd', kind: 'pierce', start: .92, tip: 1.52, damage: 50, penetration: .58, duration: 1.08, cost: 22, swings: ['thrust', 'cut', 'overhead'], twoHands: true },
  charleville: { name: 'Charleville musket', kind: 'pierce', start: 0, tip: 0, damage: 88, penetration: .9, duration: 2.85, cost: 20, swings: [], twoHands: true, projectile: 'ball' },
  handGrenade: { name: 'Black-powder grenade', kind: 'blunt', start: 0, tip: 0, damage: 96, penetration: .82, duration: 2.25, cost: 18, swings: [], projectile: 'grenade', splash: 3.1 },
  m1Garand: { name: 'M1 Garand rifle', kind: 'pierce', start: 0, tip: 0, damage: 70, penetration: .88, duration: 1.12, cost: 14, swings: [], twoHands: true, projectile: 'bullet' },
  // Wave 4: Ancient World Legends & Iconic Weapons
  sarissa: { name: 'Macedonian sarissa', kind: 'pierce', start: 1.48, tip: 2.15, damage: 46, penetration: .56, duration: 1.06, cost: 20, swings: ['thrust'], twoHands: true },
  falx: { name: 'Dacian falx', kind: 'edge', start: .68, tip: 1.56, damage: 74, penetration: .72, duration: 1.12, cost: 26, swings: ['overhead', 'cut'], twoHands: true },
  varangianAxe: { name: 'Varangian Dane axe', kind: 'edge', start: .88, tip: 1.32, damage: 64, penetration: .66, duration: 1.16, cost: 28, swings: ['overhead', 'cut'], twoHands: true },
  falcata: { name: 'Iberian falcata', kind: 'edge', start: .22, tip: .98, damage: 47, penetration: .48, duration: .78, cost: 17, swings: ['cut', 'overhead', 'thrust'] },
  palmBow: { name: 'Nubian palm longbow', kind: 'pierce', start: 0, tip: 0, damage: 44, penetration: .46, duration: 1.42, cost: 15, swings: [], twoHands: true, projectile: 'arrow' },
  urumi: { name: 'Wootz steel urumi', kind: 'edge', start: .45, tip: 1.62, damage: 48, penetration: .44, duration: .72, cost: 16, swings: ['cut', 'overhead'] },
  sagaris: { name: 'Scythian sagaris', kind: 'edge', start: .48, tip: .96, damage: 49, penetration: .58, duration: .86, cost: 19, swings: ['cut', 'overhead'] },
  assyrianMace: { name: 'Bronze siege mace', kind: 'blunt', start: .56, tip: 1.08, damage: 58, penetration: .66, duration: 1.04, cost: 24, swings: ['overhead', 'cut'] },
  contus: { name: 'Parthian contus', kind: 'pierce', start: 1.42, tip: 2.08, damage: 72, penetration: .72, duration: 1.1, cost: 24, swings: ['thrust'] },
  celticSword: { name: 'Celtic longsword', kind: 'edge', start: .28, tip: 1.18, damage: 52, penetration: .46, duration: .88, cost: 20, swings: ['cut', 'overhead', 'thrust'] },
  kukri: { name: 'Gurkha kukri', kind: 'edge', start: .18, tip: .82, damage: 45, penetration: .48, duration: .64, cost: 14, swings: ['cut', 'overhead'] },
  kopis: { name: 'Carthaginian kopis', kind: 'edge', start: .24, tip: 1.02, damage: 49, penetration: .5, duration: .82, cost: 18, swings: ['cut', 'overhead'] },
  // Wave 5: Early Man, High-Agility Tribes, Wild Quadruped Beasts & Unique Icons
  woodenClub: { name: 'Gnarled oak club', kind: 'blunt', start: .45, tip: 1.06, damage: 46, penetration: .56, duration: .84, cost: 18, swings: ['overhead', 'cut'] },
  flintSpear: { name: 'Flint mammoth spear', kind: 'pierce', start: .92, tip: 1.48, damage: 48, penetration: .54, duration: .86, cost: 18, swings: ['thrust', 'cut'], twoHands: true },
  boneBow: { name: 'Bone sinew bow', kind: 'pierce', start: 0, tip: 0, damage: 36, penetration: .36, duration: 1.18, cost: 12, swings: [], twoHands: true, projectile: 'arrow' },
  slingStone: { name: 'Leather sling', kind: 'blunt', start: 0, tip: 0, damage: 38, penetration: .62, duration: .96, cost: 10, swings: [], projectile: 'stone' },
  boneSpear: { name: 'Barbed bone spear', kind: 'pierce', start: .78, tip: 1.32, damage: 42, penetration: .48, duration: .68, cost: 13, swings: ['thrust', 'cut'] },
  masaiSpear: { name: 'Maasai lion spear', kind: 'pierce', start: 1.02, tip: 1.66, damage: 50, penetration: .58, duration: .74, cost: 15, swings: ['thrust', 'cut'] },
  tomahawk: { name: 'War tomahawk', kind: 'edge', start: .32, tip: .76, damage: 42, penetration: .46, duration: .6, cost: 12, swings: ['cut', 'overhead'] },
  curvedDagger: { name: 'Twin curved daggers', kind: 'edge', start: .14, tip: .64, damage: 38, penetration: .48, duration: .48, cost: 10, swings: ['cut', 'thrust', 'overhead'] },
  bearClaw: { name: 'Grizzly claws', kind: 'edge', start: .5, tip: 1.32, damage: 74, penetration: .64, duration: .92, cost: 20, swings: ['cut', 'overhead'] },
  lionBite: { name: 'Lion fangs & claws', kind: 'edge', start: .45, tip: 1.24, damage: 64, penetration: .6, duration: .7, cost: 16, swings: ['cut', 'overhead'] },
  saberBite: { name: 'Saber fangs', kind: 'pierce', start: .45, tip: 1.26, damage: 70, penetration: .72, duration: .66, cost: 15, swings: ['thrust', 'cut'] },
  wolfBite: { name: 'Dire wolf jaws', kind: 'edge', start: .38, tip: 1.08, damage: 48, penetration: .52, duration: .58, cost: 13, swings: ['cut', 'thrust'] },
  // Wave 6: Early Man Upgrades, Specialists (Boomerang / Flamethrower / Medic / Thief) & Global Mythology!
  stoneAxe: { name: 'Lashed flint hand-axe', kind: 'edge', start: .36, tip: .92, damage: 52, penetration: .58, duration: .78, cost: 16, swings: ['overhead', 'cut'] },
  boomerangBlade: { name: 'Curved boomerang', kind: 'blunt', start: 0, tip: 0, damage: 44, penetration: .48, duration: .94, cost: 12, swings: [], projectile: 'boomerang' },
  flamethrowerGun: { name: 'Heavy flamethrower', kind: 'blunt', start: 0, tip: 0, damage: 46, penetration: .88, duration: .46, cost: 12, swings: [], twoHands: true, projectile: 'flame', splash: 1.9 },
  medKit: { name: 'Field medkit & wand', kind: 'blunt', start: .28, tip: .76, damage: 22, penetration: .3, duration: .72, cost: 10, swings: ['cut', 'thrust'] },
  stiletto: { name: 'Quick thief knife', kind: 'pierce', start: .12, tip: .54, damage: 34, penetration: .52, duration: .4, cost: 8, swings: ['thrust', 'cut'] },
  golemFist: { name: 'Granite boulder fists', kind: 'blunt', start: .35, tip: 1.48, damage: 118, penetration: .86, duration: 1.38, cost: 28, swings: ['overhead', 'punch', 'cut'], splash: 2.2 },
  titanBlade: { name: 'Molten titan greatsword', kind: 'edge', start: .45, tip: 1.98, damage: 132, penetration: .88, duration: 1.32, cost: 30, swings: ['overhead', 'cut', 'thrust'], twoHands: true, splash: 2.4 },
  anubisCrook: { name: 'Jackal scepter', kind: 'blunt', start: .62, tip: 1.32, damage: 66, penetration: .68, duration: .88, cost: 18, swings: ['cut', 'overhead', 'thrust'] },
  ruyiStaff: { name: 'Ruyi golden staff', kind: 'blunt', start: .78, tip: 1.56, damage: 58, penetration: .62, duration: .62, cost: 15, swings: ['cut', 'thrust', 'overhead'], twoHands: true },
  mjolnir: { name: 'Thunder hammer', kind: 'blunt', start: .42, tip: 1.12, damage: 88, penetration: .84, duration: .84, cost: 22, swings: ['overhead', 'cut'], splash: 1.8 },
  vajra: { name: 'Golden vajra trident', kind: 'pierce', start: .62, tip: 1.38, damage: 72, penetration: .76, duration: .72, cost: 18, swings: ['thrust', 'cut', 'overhead'] },
  gorgonBow: { name: 'Serpent venom bow', kind: 'pierce', start: 0, tip: 0, damage: 52, penetration: .64, duration: 1.05, cost: 14, swings: [], twoHands: true, projectile: 'hex' },
  kanabo: { name: 'Iron-studded kanabo', kind: 'blunt', start: .62, tip: 1.48, damage: 96, penetration: .78, duration: 1.18, cost: 26, swings: ['overhead', 'cut'], twoHands: true },
  // Wave 7: Historically Researched Siege Engines!
  trebuchetArm: { name: 'Counterweight trebuchet', kind: 'blunt', start: 0, tip: 0, damage: 185, penetration: .96, duration: 4.4, cost: 24, swings: [], twoHands: true, projectile: 'boulder', splash: 4.6 },
  hwachaRack: { name: 'Singijeon rocket salvo', kind: 'blunt', start: 0, tip: 0, damage: 56, penetration: .78, duration: 2.8, cost: 18, swings: [], twoHands: true, projectile: 'fireball', splash: 1.9 },
  organVolley: { name: 'Ribauldequin volley', kind: 'pierce', start: 0, tip: 0, damage: 64, penetration: .88, duration: 2.35, cost: 18, swings: [], twoHands: true, projectile: 'ball' },
  bombardBarrel: { name: 'Great bombard shell', kind: 'blunt', start: 0, tip: 0, damage: 210, penetration: .98, duration: 4.1, cost: 26, swings: [], twoHands: true, projectile: 'cannonball', splash: 4.2 },
  ramBeam: { name: 'Iron-shod battering ram', kind: 'blunt', start: .6, tip: 2.15, damage: 155, penetration: .9, duration: 1.55, cost: 22, swings: ['bash', 'thrust'], splash: 2.1 },
  siphonNozzle: { name: 'Greek fire siphon', kind: 'blunt', start: 0, tip: 0, damage: 52, penetration: .9, duration: .38, cost: 14, swings: [], twoHands: true, projectile: 'flame', splash: 2.1 },
  // Wave 8: Siege Tower, Nest of Bees & High-Arc Siege Mortar!
  towerBow: { name: 'Tower battlement arrows', kind: 'pierce', start: 0, tip: 0, damage: 46, penetration: .46, duration: .85, cost: 14, swings: [], twoHands: true, projectile: 'arrow' },
  beeRockets: { name: 'Nest of Bees salvo', kind: 'blunt', start: 0, tip: 0, damage: 44, penetration: .72, duration: 2.45, cost: 16, swings: [], twoHands: true, projectile: 'fireball', splash: 1.6 },
  mortarShell: { name: 'High-arc mortar bomb', kind: 'blunt', start: 0, tip: 0, damage: 175, penetration: .94, duration: 3.4, cost: 22, swings: [], twoHands: true, projectile: 'grenade', splash: 3.8 },
} satisfies Record<string, Weapon>;
export type Gear = keyof typeof WEAPONS;

export const SHOTS: Record<Projectile, { name: string; speed: number; spread: number; release: number; gravity?: number }> = {
  arrow: { name: 'Arrow', speed: 22, spread: .028, release: .67 },
  bolt: { name: 'Bolt', speed: 34, spread: .019, release: .35 },
  ball: { name: 'Musket ball', speed: 78, spread: .026, release: .24 },
  pilum: { name: 'Pilum', speed: 15, spread: .036, release: .5 },
  fireball: { name: 'Fireball', speed: 24, spread: .018, release: .48, gravity: 2.2 },
  dragonFlame: { name: 'Dragonfire', speed: 29, spread: .022, release: .42, gravity: 1.4 },
  hex: { name: 'Hex orb', speed: 28, spread: .016, release: .44, gravity: .8 },
  bullet: { name: 'Rifle round', speed: 92, spread: .018, release: .22, gravity: 1.5 },
  plasma: { name: 'Plasma bolt', speed: 54, spread: .014, release: .26, gravity: .2 },
  shuriken: { name: 'Shuriken', speed: 27, spread: .024, release: .42, gravity: 3.2 },
  boulder: { name: 'Flaming boulder', speed: 17, spread: .035, release: .55, gravity: 9.81 },
  harpoon: { name: 'Ballista spear', speed: 46, spread: .012, release: .32, gravity: 4.5 },
  cannonball: { name: 'Cannonball', speed: 56, spread: .02, release: .25, gravity: 5.8 },
  grenade: { name: 'Grenade', speed: 18, spread: .042, release: .46, gravity: 9.81 },
  stone: { name: 'Sling stone', speed: 36, spread: .034, release: .48, gravity: 9.81 },
  boomerang: { name: 'Boomerang', speed: 29, spread: .022, release: .44, gravity: .6 },
  flame: { name: 'Napalm jet', speed: 21, spread: .065, release: .18, gravity: .4 },
};

export interface UnitSpec {
  name: string;
  category: Exclude<UnitCategory, 'all'>;
  role: string;
  era: string;
  description: string;
  gear: Gear;
  sidearm?: Gear;
  shield?: string;
  strength?: number;
  hp: number;
  mountHp?: number;
  scale: number;
  speed: number;
  mass: number;
  armor: { torso: number; head: number; limb: number };
  mount?: 'horse' | 'elephant' | 'dragon' | 'bear' | 'lion' | 'sabertooth' | 'wolf';
  siege?: 'catapult' | 'ballista' | 'cannon' | 'trebuchet' | 'hwacha' | 'organGun' | 'bombard' | 'batteringRam' | 'greekFire' | 'siegeTower' | 'nestOfBees' | 'mortar';
  blood?: 'red' | 'green' | 'zombie' | 'demon' | 'none';
}

export const UNIT_SPECS: Record<UnitType, UnitSpec> = {
  spearman: {
    name: 'Spearman', category: 'history', role: 'Line infantry', era: 'Medieval Europe', gear: 'spear',
    description: 'Braces a long spear with both hands. Steps back between thrusts to keep faster opponents at the point.',
    hp: 110, scale: 1, speed: 3.5, mass: 78, armor: { torso: .38, head: .46, limb: .15 },
  },
  knight: {
    name: 'Knight', category: 'history', role: 'Heavy infantry', era: 'High Middle Ages', gear: 'sword', shield: 'Heater shield', strength: 130,
    description: 'Plate armor softens glancing hits. A raised shield covers the chest but leaves the legs exposed.',
    hp: 185, scale: 1.07, speed: 2.68, mass: 110, armor: { torso: .7, head: .73, limb: .54 },
  },
  archer: {
    name: 'Archer', category: 'history', role: 'Skirmisher', era: 'Medieval England', gear: 'bow', sidearm: 'knife',
    description: 'Leads moving targets and sends arrows in an arc over the front rank. Switches to a dagger at close range.',
    hp: 82, scale: .97, speed: 3.96, mass: 63, armor: { torso: .16, head: .1, limb: .07 },
  },
  samurai: {
    name: 'Samurai', category: 'history', role: 'Duelist', era: 'Sengoku Japan', gear: 'katana',
    description: 'Follows a sweeping cut with a quick overhead strike. A two-handed guard can turn an incoming blade aside.',
    hp: 126, scale: 1, speed: 3.78, mass: 82, armor: { torso: .5, head: .52, limb: .27 },
  },
  viking: {
    name: 'Viking', category: 'history', role: 'Raider', era: 'Viking Age Scandinavia', gear: 'viking', shield: 'Wooden round shield', strength: 84,
    description: 'Charges behind a painted round shield. The hooked axe is particularly effective at breaking a guard.',
    hp: 125, scale: 1.04, speed: 3.55, mass: 89, armor: { torso: .29, head: .4, limb: .13 },
  },
  legionary: {
    name: 'Legionary', category: 'history', role: 'Heavy infantry', era: 'Imperial Rome', gear: 'gladius', shield: 'Scutum', strength: 116,
    description: 'Opens with a single thrown pilum, then fights up close with a short sword and a tall shield. The pilum strains enemy shields.',
    hp: 136, scale: 1, speed: 3.07, mass: 93, armor: { torso: .58, head: .52, limb: .21 },
  },
  spartan: {
    name: 'Spartan', category: 'history', role: 'Hoplite', era: 'Classical Greece', gear: 'dory', shield: 'Aspis', strength: 100,
    description: 'Thrusts a dory past the rim of a broad bronze shield. The reach advantage disappears if an enemy gets inside the point.',
    hp: 131, scale: 1.02, speed: 3.22, mass: 97, armor: { torso: .45, head: .59, limb: .17 },
  },
  berserker: {
    name: 'Berserker', category: 'history', role: 'Shock infantry', era: 'Norse sagas', gear: 'twin',
    description: 'Rushes forward with alternating axes. Can keep swinging with either hand, but has little protection against arrows.',
    hp: 112, scale: 1.05, speed: 4.4, mass: 85, armor: { torso: .13, head: .14, limb: .04 },
  },
  musketeer: {
    name: 'Musketeer', category: 'history', role: 'Marksman', era: '17th-century Europe', gear: 'musket', sidearm: 'rapier',
    description: 'Fires a powerful shot through plate. The long reload gives enemies time to close in, forcing a switch to the rapier.',
    hp: 90, scale: 1, speed: 3.25, mass: 70, armor: { torso: .17, head: .06, limb: .06 },
  },
  jaguar: {
    name: 'Jaguar', category: 'history', role: 'Elite infantry', era: 'Mexica Empire', gear: 'obsidian', shield: 'Chimalli', strength: 61,
    description: 'Carries a feathered shield and a macuahuitl lined with obsidian blades. Fast and deadly against lightly armored units.',
    hp: 107, scale: .99, speed: 4.15, mass: 72, armor: { torso: .24, head: .21, limb: .1 },
  },
  arbalist: {
    name: 'Arbalist', category: 'history', role: 'Crossbowman', era: 'Late medieval Italy', gear: 'crossbow', sidearm: 'arming',
    description: 'Accurate steel crossbow bolts can pierce armor. Stops to span the bow between shots and draws a sword if cornered.',
    hp: 98, scale: .99, speed: 3.13, mass: 77, armor: { torso: .35, head: .43, limb: .13 },
  },
  halberdier: {
    name: 'Halberdier', category: 'history', role: 'Polearm infantry', era: 'Swiss Confederacy', gear: 'halberd',
    description: 'Uses the steel spike for thrusts and the axe head for wide cuts. Needs open space to finish a full swing.',
    hp: 122, scale: 1.04, speed: 3.1, mass: 90, armor: { torso: .53, head: .52, limb: .24 },
  },
  axeman: {
    name: 'Axeman', category: 'history', role: 'Guard breaker', era: 'Anglo-Saxon England', gear: 'dane',
    description: 'Commits both hands to long, heavy blows. A clean hit with the axe head deals more damage than the wooden haft.',
    hp: 135, scale: 1.06, speed: 3.32, mass: 91, armor: { torso: .29, head: .39, limb: .12 },
  },
  swordsman: {
    name: 'Swordsman', category: 'history', role: 'Shield infantry', era: 'Medieval Europe', gear: 'arming', shield: 'Round shield', strength: 78,
    description: 'Mixes quick slashes and thrusts. Protects the sword arm with a round shield between attacks.',
    hp: 120, scale: 1, speed: 3.68, mass: 81, armor: { torso: .4, head: .38, limb: .22 },
  },
  chieftain: {
    name: 'Chieftain', category: 'history', role: 'Heavy crusher', era: 'Northern folklore', gear: 'maul',
    description: 'Swings a massive hammer. The blunt head dents armor and can knock a lighter fighter off their feet. Slow to recover.',
    hp: 218, scale: 1.16, speed: 2.49, mass: 127, armor: { torso: .45, head: .44, limb: .25 },
  },

  // --- MORE HISTORICAL WARRIORS & ROYALTY ---
  mongol: {
    name: 'Mongol Khan', category: 'history', role: 'Steppe warlord', era: 'Mongol Empire', gear: 'mongolSabre', shield: 'Steppe shield', strength: 98,
    description: 'Fierce Mongol commander clad in gilded lamellar armor, carving through infantry with a curved Khan sabre.',
    hp: 162, scale: 1.04, speed: 3.85, mass: 94, armor: { torso: .54, head: .56, limb: .32 },
  },
  king: {
    name: 'King', category: 'history', role: 'Royal champion', era: 'Medieval Kingdom', gear: 'royalSword',
    description: 'Crowned sovereign in gilded royal plate and ermine cloak, cleaving ranks with a towering royal greatsword.',
    hp: 275, scale: 1.12, speed: 3.2, mass: 126, armor: { torso: .76, head: .65, limb: .62 },
  },
  farmer: {
    name: 'Farmer', category: 'history', role: 'Peasant militia', era: 'Countryside', gear: 'pitchfork',
    description: 'Humble village farmer wearing a straw sun hat and denim overalls, bravely defending the land with a pitchfork.',
    hp: 76, scale: .98, speed: 3.7, mass: 68, armor: { torso: .08, head: .05, limb: .04 },
  },
  pirate: {
    name: 'Pirate', category: 'history', role: 'Buccaneer', era: 'Golden Age of Piracy', gear: 'cutlass',
    description: 'Swashbuckling corsair in a tricorn hat and eyepatch slashing furiously with a curved boarding cutlass.',
    hp: 118, scale: 1, speed: 4.1, mass: 78, armor: { torso: .22, head: .15, limb: .1 },
  },
  pharaoh: {
    name: 'Pharaoh', category: 'history', role: 'Sun ruler', era: 'Ancient Egypt', gear: 'khopesh',
    description: 'Royal Egyptian war-pharaoh wearing a golden cobra Nemes headdress and wielding a razor-sharp khopesh.',
    hp: 168, scale: 1.04, speed: 3.6, mass: 88, armor: { torso: .46, head: .52, limb: .24 },
  },
  ninja: {
    name: 'Ninja', category: 'history', role: 'Shadow assassin', era: 'Feudal Japan', gear: 'ninjato',
    description: 'Opens with a razor-sharp throwing shuriken, then closes in at blinding speed with a rapid Shinobi blade.',
    hp: 102, scale: .96, speed: 4.85, mass: 64, armor: { torso: .18, head: .16, limb: .1 },
  },
  gladiator: {
    name: 'Gladiator', category: 'history', role: 'Arena champion', era: 'Roman Colosseum', gear: 'trident',
    description: 'Wields a gleaming bronze arena trident with wide lunging thrusts and armored shoulder guard.',
    hp: 148, scale: 1.05, speed: 3.65, mass: 92, armor: { torso: .34, head: .64, limb: .32 },
  },
  janissary: {
    name: 'Janissary', category: 'history', role: 'Elite musketeer', era: 'Ottoman Empire', gear: 'jezail', sidearm: 'scimitar',
    description: 'Imperial Ottoman guard wearing the tall white Börk hat, firing devastating long-barreled jezail muskets and drawing a curved sabre up close.',
    hp: 132, scale: 1.02, speed: 3.55, mass: 82, armor: { torso: .36, head: .28, limb: .18 },
  },
  immortal: {
    name: 'Immortal', category: 'history', role: 'Royal guard', era: 'Achaemenid Persia', gear: 'immortalSpear', shield: 'Sparabara shield', strength: 96,
    description: 'Elite Persian Ten Thousand guard in pleated royal robes and bronze scales, thrusting a gold-pomegranate spear past a wicker shield.',
    hp: 146, scale: 1.02, speed: 3.62, mass: 88, armor: { torso: .48, head: .34, limb: .24 },
  },
  zulu: {
    name: 'Zulu Impi', category: 'history', role: 'Shock warrior', era: 'Zulu Kingdom', gear: 'iklwa', shield: 'Isihlangu shield', strength: 88,
    description: 'Swift Southern African warrior rushing into close quarters behind a tall cowhide shield with a lethal stabbing iklwa spear.',
    hp: 128, scale: 1.02, speed: 4.55, mass: 80, armor: { torso: .22, head: .18, limb: .12 },
  },
  templar: {
    name: 'Templar', category: 'history', role: 'Crusader knight', era: 'Crusades', gear: 'templarSword', shield: 'Templar shield', strength: 138,
    description: 'Sworn warrior monk in white surcoat and crimson cross, protected by a flat-top greathelm and heavy chainmail.',
    hp: 205, scale: 1.07, speed: 2.95, mass: 112, armor: { torso: .72, head: .76, limb: .56 },
  },
  rajput: {
    name: 'Rajput', category: 'history', role: 'Warrior noble', era: 'Medieval India', gear: 'talwar', shield: 'Dhal shield', strength: 108,
    description: 'Fearless Indian champion wearing a jeweled pagri turban and armored cuirass, slashing with a razor-curved talwar sabre.',
    hp: 158, scale: 1.03, speed: 3.92, mass: 90, armor: { torso: .52, head: .42, limb: .32 },
  },
  cossack: {
    name: 'Cossack', category: 'history', role: 'Steppe sabreur', era: 'Eastern Europe', gear: 'shashka',
    description: 'Bold frontier swordsman wearing a tall fur papakha cap, darting across the line with lightning-fast curved shashka cuts.',
    hp: 136, scale: 1.03, speed: 4.35, mass: 84, armor: { torso: .34, head: .28, limb: .18 },
  },
  maori: {
    name: 'Maori Toa', category: 'history', role: 'Tribal champion', era: 'Polynesia & NZ', gear: 'taiaha',
    description: 'Fierce tattooed Pacific warrior wielding a carved hardwood taiaha staff with sweeping strikes and devastating lunges.',
    hp: 148, scale: 1.06, speed: 4.28, mass: 96, armor: { torso: .26, head: .22, limb: .14 },
  },
  shaolin: {
    name: 'Shaolin Monk', category: 'history', role: 'Martial master', era: 'Imperial China', gear: 'boStaff',
    description: 'Disciplined temple master whirling an iron-tipped bo staff with blistering speed and uncanny balance.',
    hp: 142, scale: 1, speed: 4.75, mass: 74, armor: { torso: .28, head: .2, limb: .18 },
  },
  landsknecht: {
    name: 'Landsknecht', category: 'history', role: 'Pike breaker', era: 'Renaissance Germany', gear: 'zweihander',
    description: 'Flamboyant mercenary in a wide plumed beret swinging a colossal wavy zweihänder greatsword to shatter formations.',
    hp: 162, scale: 1.06, speed: 3.45, mass: 98, armor: { torso: .46, head: .28, limb: .24 },
  },
  terracotta: {
    name: 'Terracotta', category: 'history', role: 'Imperial guard', era: 'Qin Dynasty China', gear: 'jiHalberd',
    description: 'Unbreakable clay-armored warrior of the First Emperor marching in stone plates with a long bronze ji halberd.',
    hp: 185, scale: 1.05, speed: 2.85, mass: 118, armor: { torso: .64, head: .52, limb: .48 }, blood: 'none',
  },
  napoleonic: {
    name: 'Old Guard', category: 'history', role: 'Imperial grenadier', era: 'Napoleonic Wars', gear: 'charleville', sidearm: 'templarSword',
    description: 'Veteran French grenadier beneath a towering bearskin cap, firing thunderous black-powder musket volleys.',
    hp: 126, scale: 1.03, speed: 3.4, mass: 82, armor: { torso: .24, head: .22, limb: .12 },
  },
  grenadier: {
    name: 'Grenadier', category: 'history', role: 'Blast specialist', era: '17th–18th Century', gear: 'handGrenade', sidearm: 'cutlass',
    description: 'Daring sapper hurling lit cast-iron black-powder grenades that erupt in roaring fire, shockwaves, and shrapnel.',
    hp: 112, scale: 1.01, speed: 3.68, mass: 78, armor: { torso: .24, head: .28, limb: .12 },
  },
  phalanx: {
    name: 'Macedonian', category: 'history', role: 'Pike phalanx', era: 'Ancient Macedon', gear: 'sarissa', shield: 'Pelte shield', strength: 98,
    description: 'Alexander the Great’s foot companion leveling an 18-foot double-pointed sarissa pike from behind bronze armor and a Phrygian helm.',
    hp: 152, scale: 1.02, speed: 3.35, mass: 92, armor: { torso: .54, head: .56, limb: .32 },
  },
  dacian: {
    name: 'Dacian', category: 'history', role: 'Armor splitter', era: 'Ancient Dacia', gear: 'falx',
    description: 'Fierce warrior wielding the inward-curved two-handed falx war-scythe built to hook shields and split Roman helmets.',
    hp: 144, scale: 1.04, speed: 3.9, mass: 88, armor: { torso: .28, head: .24, limb: .14 },
  },
  varangian: {
    name: 'Varangian', category: 'history', role: 'Imperial guard', era: 'Byzantine Empire', gear: 'varangianAxe',
    description: 'Elite Norse bodyguard of Constantinople in gilded lamellar scale and purple cloak, cleaving armor with a two-handed Dane axe.',
    hp: 196, scale: 1.08, speed: 3.55, mass: 108, armor: { torso: .66, head: .64, limb: .48 },
  },
  iberian: {
    name: 'Iberian', category: 'history', role: 'Shock infantry', era: 'Ancient Celtiberia', gear: 'falcata', shield: 'Caetra shield', strength: 94,
    description: 'Hannibal’s feared Spanish infantry chopping skulls with the forward-curved falcata and nimble round caetra shield.',
    hp: 138, scale: 1.01, speed: 3.95, mass: 84, armor: { torso: .34, head: .44, limb: .22 },
  },
  kushite: {
    name: 'Kushite', category: 'history', role: 'Master archer', era: 'Ancient Nubia', gear: 'palmBow', sidearm: 'knife',
    description: 'Legendary Nubian "Pupil-Smiter" drawing a towering 6-foot palm wood bow with deadly cane arrows and golden brow circlet.',
    hp: 112, scale: 1.02, speed: 4.0, mass: 74, armor: { torso: .18, head: .22, limb: .12 },
  },
  kalari: {
    name: 'Kalaripayattu', category: 'history', role: 'Whip-blade master', era: 'Ancient India', gear: 'urumi', shield: 'Brass buckler', strength: 88,
    description: 'Sangam-era martial artist from Kerala spinning the deadly coiled Wootz steel urumi whip-sword in sweeping arcs.',
    hp: 128, scale: 1.0, speed: 4.55, mass: 74, armor: { torso: .14, head: .12, limb: .1 },
  },
  scythian: {
    name: 'Scythian', category: 'history', role: 'Steppe axe-fighter', era: 'Ancient Scythia', gear: 'sagaris', shield: 'Pelta shield', strength: 92,
    description: 'Fierce Black Sea steppe warrior wearing a pointed bashlyk cap and swinging the armor-piercing sagaris war-axe.',
    hp: 134, scale: 1.01, speed: 4.18, mass: 80, armor: { torso: .38, head: .26, limb: .2 },
  },
  assyrian: {
    name: 'Assyrian', category: 'history', role: 'Siege infantry', era: 'Neo-Assyrian Empire', gear: 'assyrianMace', shield: 'Wicker pavise', strength: 118,
    description: 'Iron-clad Mesopotamian soldier beneath a pointed bronze helm, crushing defenses with a heavy bronze-spiked siege mace.',
    hp: 164, scale: 1.04, speed: 3.38, mass: 96, armor: { torso: .58, head: .6, limb: .38 },
  },
  celtic: {
    name: 'Celtic', category: 'history', role: 'Tribal chieftain', era: 'Ancient Gaul', gear: 'celticSword', shield: 'Celtic oval shield', strength: 108,
    description: 'Woad-painted chieftain wearing a horned bronze helm and gold torc, charging into battle with a long iron sword.',
    hp: 158, scale: 1.05, speed: 4.02, mass: 94, armor: { torso: .32, head: .52, limb: .18 },
  },
  gurkha: {
    name: 'Gurkha', category: 'history', role: 'Blade specialist', era: 'Himalayas / Nepal', gear: 'kukri', sidearm: 'knife',
    description: 'Fearless Nepalese warrior in tilted slouch hat unleashing lightning-fast chopping arcs with the iconic curved kukri.',
    hp: 146, scale: 1.0, speed: 4.35, mass: 80, armor: { torso: .26, head: .22, limb: .16 },
  },
  carthaginian: {
    name: 'Sacred Band', category: 'history', role: 'Elite hoplite', era: 'Ancient Carthage', gear: 'kopis', shield: 'Tanit shield', strength: 112,
    description: 'Carthage’s noble citizen guard clad in white and imperial purple, hacking downward with a heavy curved kopis.',
    hp: 162, scale: 1.03, speed: 3.65, mass: 94, armor: { torso: .58, head: .62, limb: .38 },
  },
  // --- EARLY MAN / PREHISTORIC (No heavy armor, high raw agility & ferocity) ---
  caveman: {
    name: 'Caveman', category: 'history', role: 'Stone Age bruiser', era: 'Prehistoric', gear: 'woodenClub',
    description: 'Early human draped in mammoth pelt with zero heavy armor — fast, wild, and smashing foes with a gnarled oak club.',
    hp: 126, scale: 1.02, speed: 4.55, mass: 82, armor: { torso: .08, head: .08, limb: .05 },
  },
  neanderthal: {
    name: 'Neanderthal', category: 'history', role: 'Ice Age hunter', era: 'Paleolithic', gear: 'stoneAxe', sidearm: 'flintSpear',
    description: 'Powerful broad-shouldered prehistoric hunter in shaggy hide cloak, chopping fast with a lashed flint hand-axe and backup mammoth spear.',
    hp: 152, scale: 1.07, speed: 4.45, mass: 96, armor: { torso: .12, head: .1, limb: .06 },
  },
  boneArcher: {
    name: 'Bone Archer', category: 'history', role: 'Agile hunter', era: 'Stone Age', gear: 'boneBow', sidearm: 'knife',
    description: 'Barefoot Paleolithic tracker wearing a bone antler crest — blindingly agile with a fast sinew bow.',
    hp: 96, scale: .98, speed: 5.0, mass: 66, armor: { torso: .06, head: .06, limb: .04 },
  },
  slinger: {
    name: 'Slinger', category: 'history', role: 'Fast skirmisher', era: 'Ancient Tribes', gear: 'slingStone', sidearm: 'knife',
    description: 'Zero-armor barefoot runner darting around heavy foes while whipping cracking stone bullets from a leather sling.',
    hp: 88, scale: .97, speed: 5.25, mass: 62, armor: { torso: .05, head: .05, limb: .04 },
  },
  // --- HIGH-AGILITY TRIBAL WARRIORS ---
  jungleHunter: {
    name: 'Tribal Hunter', category: 'history', role: 'Agile flanker', era: 'Jungle Tribes', gear: 'boneSpear',
    description: 'Feather-crowned tribal stalker unburdened by armor, streaking across the field with a barbed bone spear.',
    hp: 108, scale: .99, speed: 5.15, mass: 68, armor: { torso: .06, head: .06, limb: .04 },
  },
  masai: {
    name: 'Maasai', category: 'history', role: 'Lion hunter', era: 'East Africa', gear: 'masaiSpear', shield: 'Hide shield', strength: 88,
    description: 'Fearless Maasai Morani in crimson shuka cloth — razor-sharp agility, leaping thrust, and tall painted hide shield.',
    hp: 118, scale: 1.05, speed: 5.35, mass: 74, armor: { torso: .08, head: .06, limb: .05 },
  },
  apache: {
    name: 'Apache', category: 'history', role: 'Raider', era: 'North America', gear: 'tomahawk', sidearm: 'knife',
    description: 'Lightning-fast Apache scout in fringed buckskin and feathered headband, tearing in with rapid tomahawk slashes.',
    hp: 112, scale: 1.0, speed: 5.2, mass: 70, armor: { torso: .08, head: .06, limb: .05 },
  },
  amazon: {
    name: 'Amazon', category: 'history', role: 'Swift huntress', era: 'Ancient Myth', gear: 'palmBow', shield: 'Pelta shield', sidearm: 'sagaris', strength: 88,
    description: 'Athletic steppe huntress in light leather harness — blazing speed, recurve arrows, and a lethal sagaris sidearm.',
    hp: 120, scale: 1.0, speed: 4.95, mass: 72, armor: { torso: .18, head: .2, limb: .1 },
  },
  // --- UNIQUE MISSED ICONS ---
  assassin: {
    name: 'Assassin', category: 'history', role: 'Shadow blade', era: 'Crusades Era', gear: 'curvedDagger',
    description: 'Peaked-hood desert shadow with blazing agility — closes distance instantly and shreds unarmored targets with twin daggers.',
    hp: 116, scale: .99, speed: 5.5, mass: 68, armor: { torso: .14, head: .12, limb: .08 },
  },
  ronin: {
    name: 'Ronin', category: 'history', role: 'Wandering blade', era: 'Feudal Japan', gear: 'katana',
    description: 'Masterless samurai beneath a wide woven bamboo kasa hat, relying on pure speed and deadly flowing katana cuts.',
    hp: 138, scale: 1.02, speed: 4.65, mass: 78, armor: { torso: .22, head: .18, limb: .14 },
  },
  plagueDoctor: {
    name: 'Plague Doctor', category: 'history', role: 'Venom caster', era: '17th Century', gear: 'hexStaff', sidearm: 'knife',
    description: 'Eerie white beaked mask and black trench coat, lobbing toxic cursed orbs that shatter enemy formations.',
    hp: 108, scale: 1.02, speed: 3.95, mass: 72, armor: { torso: .18, head: .2, limb: .1 },
  },
  pict: {
    name: 'Pict Raider', category: 'history', role: 'Woad berserker', era: 'Ancient Scotland', gear: 'twin',
    description: 'Zero-armor Scottish warrior painted in swirling blue woad — manic speed and relentless twin-axe fury.',
    hp: 122, scale: 1.01, speed: 5.3, mass: 76, armor: { torso: .05, head: .05, limb: .04 },
  },
  // --- SPECIALISTS: BOOMERANG, THIEF, FLAMETHROWER, MEDIC ---
  boomerang: {
    name: 'Boomerang', category: 'history', role: 'Returning thrower', era: 'Outback Tribal', gear: 'boomerangBlade', sidearm: 'woodenClub',
    description: 'Agile ochre-painted tribal hunter throwing a heavy carved spinning boomerang that loops straight back after striking!',
    hp: 112, scale: 1.0, speed: 5.05, mass: 72, armor: { torso: .06, head: .06, limb: .04 },
  },
  thief: {
    name: 'Thief', category: 'history', role: 'Ultra-agile rogue', era: 'Medieval Street', gear: 'stiletto',
    description: 'Hooded alley cutthroat carrying a small razor-sharp knife — blazing speed, zero heavy armor, rapid lunges and dodge reflexes!',
    hp: 98, scale: .96, speed: 5.55, mass: 66, armor: { torso: .05, head: .08, limb: .04 },
  },
  flamethrower: {
    name: 'Flamethrower', category: 'modern', role: 'Fire specialist', era: 'World War II', gear: 'flamethrowerGun', sidearm: 'knife',
    description: 'Gas-masked fire trooper wearing dual pressurized fuel tanks, scorching whole squads with continuous roaring napalm jets and ground fire!',
    hp: 158, scale: 1.04, speed: 3.35, mass: 102, armor: { torso: .38, head: .45, limb: .24 },
  },
  medic: {
    name: 'Field Medic', category: 'modern', role: 'Healer & reviver', era: 'Battlefield Support', gear: 'medKit',
    description: 'Dedicated combat medic! Automatically rushes to injured allies to heal their wounds and REVIVES fallen comrades straight back into battle!',
    hp: 138, scale: .99, speed: 4.55, mass: 74, armor: { torso: .22, head: .44, limb: .12 },
  },
  // --- GLOBAL MYTHOLOGY: GOLEMS, TITANS & GODS ---
  golem: {
    name: 'Stone Golem', category: 'fantasy', role: 'Colossal construct', era: 'Folklore Myth', gear: 'golemFist',
    description: 'Towering animated granite boulder giant etched with a glowing amber rune. Nearly unstoppable HP and earth-shaking boulder fist slams!',
    hp: 620, scale: 1.48, speed: 2.25, mass: 460, armor: { torso: .76, head: .72, limb: .68 }, blood: 'none',
  },
  titan: {
    name: 'Fire Titan', category: 'fantasy', role: 'Primordial giant', era: 'Greek Mythology', gear: 'titanBlade',
    description: 'Colossal volcanic bronze-and-obsidian Titan crowned in solar flame. Every colossal swing ignites explosions and melts armor!',
    hp: 740, scale: 1.62, speed: 2.55, mass: 520, armor: { torso: .72, head: .74, limb: .64 }, blood: 'demon',
  },
  anubis: {
    name: 'Anubis', category: 'fantasy', role: 'Jackal god', era: 'Egyptian Mythology', gear: 'anubisCrook',
    description: 'Tall regal Egyptian god of the underworld with pointed jackal ears, gilded collar, and glowing eyes wielding a deadly scepter.',
    hp: 340, scale: 1.24, speed: 4.25, mass: 155, armor: { torso: .52, head: .56, limb: .44 }, blood: 'demon',
  },
  wukong: {
    name: 'Sun Wukong', category: 'fantasy', role: 'Monkey King', era: 'Chinese Mythology', gear: 'ruyiStaff',
    description: 'Agile immortal Monkey King wearing a golden circlet and twin pheasant feathers, whirling the legendary glowing Ruyi Jingu Bang staff!',
    hp: 320, scale: 1.06, speed: 5.15, mass: 98, armor: { torso: .44, head: .48, limb: .36 },
  },
  thor: {
    name: 'Thor', category: 'fantasy', role: 'Thunder God', era: 'Norse Mythology', gear: 'mjolnir',
    description: 'Mighty Norse god of thunder with winged silver helm and blazing blue Mjolnir warhammer unleashing explosive lightning impacts!',
    hp: 390, scale: 1.18, speed: 4.05, mass: 170, armor: { torso: .62, head: .58, limb: .48 },
  },
  garuda: {
    name: 'Garuda', category: 'fantasy', role: 'Solar eagle god', era: 'Hindu Mythology', gear: 'vajra',
    description: 'Radiant golden-winged eagle deity bearing a gilded crown and dazzling vajra thunderbolt trident — soaring speed and piercing might!',
    hp: 310, scale: 1.18, speed: 5.1, mass: 120, armor: { torso: .46, head: .48, limb: .38 },
  },
  medusa: {
    name: 'Gorgon', category: 'fantasy', role: 'Serpent archer', era: 'Greek Mythology', gear: 'gorgonBow', sidearm: 'curvedDagger',
    description: 'Emerald-scaled mythic archer crowned with writhing cobra snakes, firing venomous arcane hex bolts across the field!',
    hp: 210, scale: 1.06, speed: 4.35, mass: 86, armor: { torso: .34, head: .38, limb: .24 }, blood: 'green',
  },
  oni: {
    name: 'Oni Brute', category: 'monsters', role: 'Horned demon ogre', era: 'Japanese Mythology', gear: 'kanabo',
    description: 'Towering crimson-skinned Japanese ogre with wild white hair and tiger pelt, crushing shields with a massive iron-studded kanabo club!',
    hp: 380, scale: 1.32, speed: 3.45, mass: 220, armor: { torso: .42, head: .46, limb: .34 }, blood: 'demon',
  },

  // --- FANTASY HEROES ---
  valkyrie: {
    name: 'Valkyrie', category: 'fantasy', role: 'Winged warrior', era: 'Norse Mythology', gear: 'valkyrieSpear', shield: 'Winged shield', strength: 132,
    description: 'Radiant winged Norse battle-maiden descending into combat with a gleaming spear and golden winged shield.',
    hp: 205, scale: 1.04, speed: 4.45, mass: 88, armor: { torso: .62, head: .64, limb: .46 },
  },
  paladin: {
    name: 'Paladin', category: 'fantasy', role: 'Holy crusader', era: 'High Fantasy', gear: 'holyHammer', shield: 'Sun tower shield', strength: 160,
    description: 'Unbreakable holy knight clad in golden plate carrying a radiant warhammer and massive tower shield.',
    hp: 255, scale: 1.1, speed: 2.95, mass: 124, armor: { torso: .78, head: .78, limb: .62 },
  },
  wizard: {
    name: 'Wizard', category: 'fantasy', role: 'Arcane caster', era: 'High Fantasy', gear: 'staff', sidearm: 'knife',
    description: 'Channels blazing fireballs from an enchanted staff that explode on impact, blasting entire clusters of foes.',
    hp: 105, scale: 1.01, speed: 3.18, mass: 68, armor: { torso: .18, head: .15, limb: .1 },
  },
  witch: {
    name: 'Witch', category: 'fantasy', role: 'Hex weaver', era: 'Dark Fantasy', gear: 'hexStaff', sidearm: 'knife',
    description: 'Fires rapid cursed hex orbs from a gnarled staff that erupt in violet arcane bursts.',
    hp: 96, scale: .97, speed: 3.55, mass: 62, armor: { torso: .15, head: .14, limb: .09 },
  },
  elf: {
    name: 'Elf Ranger', category: 'fantasy', role: 'Master archer', era: 'Sylvan Realm', gear: 'elvenBow', sidearm: 'sword',
    description: 'Graceful immortal marksman with a rapid-fire elven recurve bow and a gleaming longsword for close combat.',
    hp: 112, scale: 1.03, speed: 4.55, mass: 66, armor: { torso: .32, head: .22, limb: .2 },
  },
  dwarf: {
    name: 'Dwarf', category: 'fantasy', role: 'Ironbreaker', era: 'Mountain Hold', gear: 'dwarfAxe', shield: 'Runic shield', strength: 145,
    description: 'Stout, unyielding mountain warrior clad in thick runic plate. Carves through enemies with an enchanted battleaxe.',
    hp: 215, scale: .84, speed: 2.75, mass: 122, armor: { torso: .72, head: .75, limb: .58 },
  },

  // --- DRAGONS, DEMONS, UNDEAD, MONSTERS & ALIENS ---
  dragon: {
    name: 'Dragon', category: 'monsters', role: 'Apex wyrm', era: 'Ancient Legend', gear: 'dragonBreath', sidearm: 'claws',
    description: 'Colossal winged dragon unleashing explosive torrents of dragonfire across entire armies.',
    hp: 760, mountHp: 760, scale: 1.15, speed: 3.9, mass: 620, armor: { torso: .68, head: .66, limb: .58 }, mount: 'dragon', blood: 'demon',
  },
  bear: {
    name: 'Grizzly Bear', category: 'monsters', role: 'Apex beast', era: 'Wilderness', gear: 'bearClaw',
    description: 'Massive 4-legged brown grizzly bear towering on thick clawed legs — crushing paw swipes and bone-rattling roars!',
    hp: 295, mountHp: 295, scale: 1.08, speed: 5.05, mass: 360, armor: { torso: .22, head: .24, limb: .16 }, mount: 'bear',
  },
  lion: {
    name: 'African Lion', category: 'monsters', role: 'Pride apex', era: 'Savanna', gear: 'lionBite',
    description: 'Sleek golden quadruped lion crowned with a massive dark-amber mane — blazing speed, pouncing bite, and thunderous roar!',
    hp: 215, mountHp: 215, scale: 1.04, speed: 6.15, mass: 220, armor: { torso: .16, head: .22, limb: .1 }, mount: 'lion',
  },
  sabertooth: {
    name: 'Sabertooth', category: 'monsters', role: 'Prehistoric cat', era: 'Ice Age', gear: 'saberBite',
    description: 'Deadly Ice Age quadruped predator armed with curved ivory saber fangs — blindingly fast armor-piercing ambush killer!',
    hp: 198, mountHp: 198, scale: 1.04, speed: 6.45, mass: 210, armor: { torso: .14, head: .16, limb: .08 }, mount: 'sabertooth',
  },
  direWolf: {
    name: 'Dire Wolf', category: 'monsters', role: 'Pack runner', era: 'Wilderness', gear: 'wolfBite',
    description: 'Fierce silver-grey quadruped wolf built for pure pack speed — sprints faster than almost any warrior on the battlefield!',
    hp: 142, mountHp: 142, scale: 1.0, speed: 6.85, mass: 130, armor: { torso: .1, head: .12, limb: .06 }, mount: 'wolf',
  },
  demon: {
    name: 'Demon Lord', category: 'monsters', role: 'Infernal juggernaut', era: 'Underworld', gear: 'hellBlade',
    description: 'Towering horned demon with dark bat wings swinging a blazing hellfire greatsword.',
    hp: 340, scale: 1.26, speed: 3.65, mass: 165, armor: { torso: .54, head: .58, limb: .42 }, blood: 'demon',
  },
  zombie: {
    name: 'Zombie', category: 'monsters', role: 'Undead horde', era: 'Apocalypse', gear: 'zombieClaws',
    description: 'Relentless shambling corpse that lunges at the living with rotting claws in overwhelming numbers.',
    hp: 94, scale: .99, speed: 2.55, mass: 70, armor: { torso: .08, head: .05, limb: .05 }, blood: 'zombie',
  },
  reaper: {
    name: 'Grim Reaper', category: 'monsters', role: 'Death wraith', era: 'Dark Folklore', gear: 'scythe',
    description: 'Hooded harbinger of doom sweeping a gigantic curved soul scythe that cleaves armor and bone alike.',
    hp: 240, scale: 1.12, speed: 4.15, mass: 78, armor: { torso: .38, head: .35, limb: .25 }, blood: 'demon',
  },
  giant: {
    name: 'Giant', category: 'monsters', role: 'Colossal titan', era: 'Mythic Age', gear: 'stoneClub',
    description: 'Towering mountain giant slamming a massive boulder-studded club that sends whole squads flying.',
    hp: 520, scale: 1.56, speed: 2.35, mass: 360, armor: { torso: .46, head: .4, limb: .38 },
  },
  minotaur: {
    name: 'Minotaur', category: 'monsters', role: 'Labyrinth beast', era: 'Greek Mythology', gear: 'labrys',
    description: 'Towering bull-headed juggernaut swinging a colossal double-headed labrys that cleaves multiple warriors.',
    hp: 310, scale: 1.28, speed: 3.4, mass: 175, armor: { torso: .36, head: .48, limb: .25 },
  },
  werewolf: {
    name: 'Werewolf', category: 'monsters', role: 'Apex predator', era: 'Dark Folklore', gear: 'claws',
    description: 'Relentless lycanthrope tearing into battle at terrifying speed with rapid twin claw slashes.',
    hp: 195, scale: 1.12, speed: 5.1, mass: 108, armor: { torso: .22, head: .25, limb: .16 },
  },
  vampire: {
    name: 'Vampire', category: 'monsters', role: 'Night lord', era: 'Gothic Folklore', gear: 'bloodBlade',
    description: 'Aristocratic creature of the night striking with supernatural agility and a razor-edged crimson sabre.',
    hp: 175, scale: 1.04, speed: 4.5, mass: 80, armor: { torso: .35, head: .25, limb: .2 },
  },
  troll: {
    name: 'Cave Troll', category: 'monsters', role: 'Giant smasher', era: 'Nordic Folklore', gear: 'club',
    description: 'Hulking moss-skinned giant wielding an uprooted spiked tree trunk that sends soldiers flying.',
    hp: 360, scale: 1.36, speed: 2.45, mass: 220, armor: { torso: .42, head: .35, limb: .32 },
  },
  skeleton: {
    name: 'Skeleton', category: 'monsters', role: 'Undead warrior', era: 'Necromancy', gear: 'scimitar', shield: 'Bone buckler', strength: 52,
    description: 'Animated skeletal fighter armed with a rusted scimitar and buckler. Immune to bleeding.',
    hp: 88, scale: .98, speed: 3.65, mass: 52, armor: { torso: .14, head: .18, limb: .08 }, blood: 'none',
  },
  alien: {
    name: 'Alien', category: 'monsters', role: 'Star trooper', era: 'Deep Space', gear: 'plasmaRifle', sidearm: 'ninjato',
    description: 'Extraterrestrial invader equipped with a glowing plasma blaster that melts straight through medieval plate.',
    hp: 130, scale: 1.02, speed: 4.05, mass: 74, armor: { torso: .44, head: .46, limb: .3 }, blood: 'green',
  },

  // --- MODERN, COWBOYS, GENERALS & SCI-FI ---
  general: {
    name: 'General', category: 'modern', role: 'Army commander', era: 'Modern Warfare', gear: 'officerPistol', sidearm: 'bloodBlade',
    description: 'Decorated battlefield general in peaked officer cap and medals, firing crisp pistol shots and drawing a sabre up close.',
    hp: 165, scale: 1.04, speed: 3.65, mass: 86, armor: { torso: .36, head: .28, limb: .2 },
  },
  cowboy: {
    name: 'Cowboy', category: 'modern', role: 'Gunslinger', era: 'Wild West', gear: 'revolver', sidearm: 'knife',
    description: 'Quick-draw frontier outlaw firing rapid six-shooter rounds with lethal accuracy.',
    hp: 104, scale: 1, speed: 3.85, mass: 74, armor: { torso: .16, head: .12, limb: .08 },
  },
  ww2British: {
    name: 'British Tommy', category: 'modern', role: 'Allied rifleman', era: 'World War II', gear: 'enfield', sidearm: 'knife',
    description: 'WWII British infantryman in a steel Brodie helmet armed with a bolt-action Lee-Enfield rifle.',
    hp: 118, scale: 1, speed: 3.45, mass: 80, armor: { torso: .26, head: .58, limb: .12 },
  },
  ww2German: {
    name: 'Axis Trooper', category: 'modern', role: 'WWII stormtrooper', era: 'World War II', gear: 'mp40', sidearm: 'knife',
    description: 'WWII German infantryman wearing a steel Stahlhelm helmet and spraying rapid fire from an MP40 submachine gun.',
    hp: 118, scale: 1.01, speed: 3.55, mass: 82, armor: { torso: .28, head: .62, limb: .14 },
  },
  usMarine: {
    name: 'US Rifleman', category: 'modern', role: 'Allied infantry', era: 'World War II', gear: 'm1Garand', sidearm: 'knife',
    description: 'American GI in a steel M1 helmet firing punchy semi-automatic rounds from an M1 Garand rifle.',
    hp: 124, scale: 1.01, speed: 3.62, mass: 82, armor: { torso: .3, head: .6, limb: .16 },
  },
  cyborg: {
    name: 'Cyborg', category: 'modern', role: 'Chrome soldier', era: 'Cyber Future', gear: 'laserCannon', sidearm: 'ninjato',
    description: 'Armored cybernetic trooper with a red targeting visor unleashing rapid bursts of superheated plasma.',
    hp: 195, scale: 1.06, speed: 3.9, mass: 128, armor: { torso: .68, head: .7, limb: .58 }, blood: 'red',
  },

  // --- MOUNTED UNITS (HORSES & ELEPHANTS) ---
  cavalry: {
    name: 'Warhorse', category: 'mounts', role: 'Heavy cavalry', era: 'Medieval Europe', gear: 'lance', sidearm: 'sword', shield: 'Heater shield', strength: 135,
    description: 'Armored knight atop a charging warhorse. Rider and horse have separate health—kill the rider and the horse rampages wildly!',
    hp: 155, mountHp: 215, scale: 1.08, speed: 5.7, mass: 260, armor: { torso: .62, head: .64, limb: .45 }, mount: 'horse',
  },
  hussar: {
    name: 'Winged Hussar', category: 'mounts', role: 'Shock cavalry', era: 'Polish-Lithuanian', gear: 'lance', sidearm: 'shashka', shield: 'Heater shield', strength: 140,
    description: 'Legendary Polish heavy cavalry crowned with towering feathered eagle wings, smashing formations at full gallop!',
    hp: 178, mountHp: 235, scale: 1.09, speed: 6.15, mass: 280, armor: { torso: .66, head: .66, limb: .48 }, mount: 'horse',
  },
  cataphract: {
    name: 'Cataphract', category: 'mounts', role: 'Armored lancer', era: 'Ancient Parthia', gear: 'contus', sidearm: 'scimitar',
    description: 'Ancient super-heavy cavalryman clad head-to-hoof in gleaming bronze scale armor, punching through lines with the massive contus pike.',
    hp: 196, mountHp: 255, scale: 1.08, speed: 5.55, mass: 300, armor: { torso: .78, head: .76, limb: .62 }, mount: 'horse',
  },
  horseArcher: {
    name: 'Mongol Rider', category: 'mounts', role: 'Horse archer', era: 'Mongol Empire', gear: 'elvenBow', sidearm: 'scimitar',
    description: 'Swift steppe nomad riding a fast warhorse. Kill the horse to force a foot duel, or snipe the rider to unleash a wild rampage!',
    hp: 115, mountHp: 175, scale: 1.02, speed: 6.1, mass: 210, armor: { torso: .34, head: .4, limb: .22 }, mount: 'horse',
  },
  elephant: {
    name: 'War Elephant', category: 'mounts', role: 'Colossal beast', era: 'Ancient Carthage & India', gear: 'tusk', sidearm: 'spear',
    description: 'Massive armored war elephant carrying a rider in a timber howdah. If the rider falls, the uncontrolled beast rampages everyone!',
    hp: 135, mountHp: 520, scale: 1.18, speed: 3.25, mass: 540, armor: { torso: .42, head: .4, limb: .28 }, mount: 'elephant',
  },

  // --- ANCIENT SIEGE WEAPONS ---
  catapult: {
    name: 'Catapult', category: 'siege', role: 'Siege artillery', era: 'Ancient Siege', gear: 'catapultArm', sidearm: 'knife',
    description: 'Wheeled timber onager hurling flaming boulders high across the battlefield with devastating splash explosions.',
    hp: 280, scale: 1.05, speed: 1.35, mass: 420, armor: { torso: .45, head: .35, limb: .32 }, siege: 'catapult', blood: 'red',
  },
  ballista: {
    name: 'Ballista', category: 'siege', role: 'Torsion launcher', era: 'Imperial Rome', gear: 'ballistaBow', sidearm: 'gladius',
    description: 'Giant Roman torsion launcher firing heavy iron-tipped spears that punch straight through shields and monsters.',
    hp: 245, scale: 1.02, speed: 1.45, mass: 360, armor: { torso: .42, head: .35, limb: .3 }, siege: 'ballista', blood: 'red',
  },
  cannon: {
    name: 'Siege Cannon', category: 'siege', role: 'Heavy artillery', era: 'Black Powder Era', gear: 'cannonBarrel', sidearm: 'arming',
    description: 'Bronze field cannon on spoked timber wheels firing explosive iron shells that shatter formations.',
    hp: 290, scale: 1.04, speed: 1.3, mass: 450, armor: { torso: .48, head: .4, limb: .35 }, siege: 'cannon', blood: 'red',
  },
  trebuchet: {
    name: 'Trebuchet', category: 'siege', role: 'Giant counterweight', era: 'Medieval Europe', gear: 'trebuchetArm', sidearm: 'sword',
    description: 'Towering Warwolf counterweight trebuchet — drops a heavy ballast box to hurl gigantic flaming boulders across the whole battlefield!',
    hp: 360, scale: 1.12, speed: .95, mass: 680, armor: { torso: .5, head: .4, limb: .35 }, siege: 'trebuchet', blood: 'red',
  },
  hwacha: {
    name: 'Hwacha', category: 'siege', role: 'Rocket volley cart', era: '15th c. Joseon Korea', gear: 'hwachaRack', sidearm: 'katana',
    description: 'Iconic Korean two-wheeled fire-arrow launcher packed with singijeon rockets — unleashes 6 blazing exploding arrows in one terrifying salvo!',
    hp: 255, scale: 1.02, speed: 1.75, mass: 320, armor: { torso: .38, head: .35, limb: .28 }, siege: 'hwacha', blood: 'red',
  },
  organGun: {
    name: 'Organ Gun', category: 'siege', role: 'Multi-barrel volley', era: 'Hundred Years’ War', gear: 'organVolley', sidearm: 'arming',
    description: 'Medieval ribauldequin carrying 7 parallel bronze gun barrels — blasts a shredding fan volley of 5 high-velocity iron balls at once!',
    hp: 265, scale: 1.02, speed: 1.65, mass: 340, armor: { torso: .44, head: .38, limb: .3 }, siege: 'organGun', blood: 'red',
  },
  bombard: {
    name: 'Great Bombard', category: 'siege', role: 'Colossal mortar', era: '14th–16th c. Ottoman', gear: 'bombardBarrel', sidearm: 'talwar',
    description: 'Monstrous hooped wrought-iron & bronze siege bombard on timber cribbing, firing colossal shells with massive 4.2m blast craters!',
    hp: 380, scale: 1.1, speed: .85, mass: 740, armor: { torso: .62, head: .45, limb: .4 }, siege: 'bombard', blood: 'red',
  },
  batteringRam: {
    name: 'Battering Ram', category: 'siege', role: 'Armored siege shed', era: 'Ancient & Medieval', gear: 'ramBeam', sidearm: 'gladius',
    description: 'Wheeled hide-draped timber shed (*cat*) sheltering a giant suspended iron-headed ram log — bulldozes straight through shield walls!',
    hp: 560, scale: 1.08, speed: 2.35, mass: 620, armor: { torso: .72, head: .55, limb: .5 }, siege: 'batteringRam', blood: 'red',
  },
  greekFire: {
    name: 'Greek Fire', category: 'siege', role: 'Byzantine siphon', era: '7th c. Byzantium', gear: 'siphonNozzle', sidearm: 'sword',
    description: 'Ornate imperial Byzantine bronze dragon-head siphon pumping pressurized sticky liquid fire jets that ignite whole armies!',
    hp: 275, scale: 1.04, speed: 1.55, mass: 360, armor: { torso: .46, head: .4, limb: .32 }, siege: 'greekFire', blood: 'red',
  },
  siegeTower: {
    name: 'Siege Tower', category: 'siege', role: 'Mobile fortress', era: 'Ancient & Medieval', gear: 'towerBow', sidearm: 'sword',
    description: 'Towering 3-story wheeled wooden belfry with battlements and drawbridge — an archer fires rapid arrow volleys from the high top deck!',
    hp: 680, scale: 1.08, speed: 1.15, mass: 780, armor: { torso: .76, head: .52, limb: .48 }, siege: 'siegeTower', blood: 'red',
  },
  nestOfBees: {
    name: 'Nest of Bees', category: 'siege', role: 'Rocket quiver cart', era: 'Song–Ming China', gear: 'beeRockets', sidearm: 'jiHalberd',
    description: 'Hexagonal Chinese bamboo-and-timber rocket box packed with fire-arrow tubes — unleashes 10 blistering whistling rockets in one storm!',
    hp: 245, scale: 1.02, speed: 1.85, mass: 290, armor: { torso: .38, head: .35, limb: .26 }, siege: 'nestOfBees', blood: 'red',
  },
  mortar: {
    name: 'Siege Mortar', category: 'siege', role: 'High-arc bomb lobber', era: '16th–18th c. Siege', gear: 'mortarShell', sidearm: 'arming',
    description: 'Stubby 45°-angled heavy bronze siege mortar lobbing explosive burning shells high over shields straight onto enemy backlines!',
    hp: 310, scale: 1.04, speed: 1.25, mass: 480, armor: { torso: .54, head: .42, limb: .36 }, siege: 'mortar', blood: 'red',
  },
};

export function army(partial: Partial<Composition> = {}): Composition {
  return Object.fromEntries(UNIT_TYPES.map(type => [type, partial[type] ?? 0])) as Composition;
}
export const compTotal = (c: Composition) => UNIT_TYPES.reduce((sum, type) => sum + c[type], 0);
export const MAX_ARMY = 50;
export const PRESETS = [
  { name: 'Siege Warfare', blue: army({ trebuchet: 1, hwacha: 1, organGun: 2, batteringRam: 2, siegeTower: 1, nestOfBees: 1, knight: 5 }), red: army({ bombard: 1, mortar: 2, greekFire: 2, cannon: 2, ballista: 2, catapult: 1, janissary: 5 }) },
  { name: 'Mythology Clash', blue: army({ titan: 1, thor: 1, wukong: 1, garuda: 1, golem: 1, medusa: 2 }), red: army({ anubis: 1, oni: 2, dragon: 1, demon: 2, minotaur: 2, reaper: 2 }) },
  { name: 'Tech & Tactics', blue: army({ flamethrower: 4, medic: 3, usMarine: 6, thief: 4, boomerang: 4 }), red: army({ ww2German: 8, flamethrower: 3, zombie: 12, bear: 2 }) },
  { name: 'Stone Age vs Beasts', blue: army({ caveman: 6, neanderthal: 5, boneArcher: 5, slinger: 4, boomerang: 4 }), red: army({ bear: 3, lion: 4, sabertooth: 4, direWolf: 5 }) },
  { name: 'Tribes & Assassins', blue: army({ apache: 5, masai: 5, jungleHunter: 5, amazon: 4, pict: 4 }), red: army({ assassin: 5, ronin: 5, plagueDoctor: 3, ninja: 5, cossack: 4 }) },
  { name: 'Ancient World Clash', blue: army({ phalanx: 5, carthaginian: 4, iberian: 4, kushite: 4, cataphract: 2, elephant: 1 }), red: army({ assyrian: 5, dacian: 4, scythian: 4, celtic: 4, varangian: 3, ballista: 1 }) },
  { name: 'Eastern Blades', blue: army({ kalari: 4, rajput: 4, gurkha: 4, shaolin: 4, kushite: 3 }), red: army({ samurai: 4, scythian: 4, mongol: 4, ninja: 4, terracotta: 3 }) },
  { name: 'Ottoman vs Hussars', blue: army({ hussar: 4, templar: 4, landsknecht: 4, napoleonic: 4, cannon: 1 }), red: army({ janissary: 6, grenadier: 4, mongol: 4, cannon: 2 }) },
  { name: 'Ancient Empires', blue: army({ immortal: 5, pharaoh: 3, spartan: 4, elephant: 1, ballista: 1 }), red: army({ terracotta: 5, legionary: 5, rajput: 4, elephant: 1, catapult: 1 }) },
  { name: 'Legends of War', blue: army({ zulu: 5, maori: 4, rajput: 3, shaolin: 3, jaguar: 3 }), red: army({ cossack: 4, samurai: 4, viking: 5, landsknecht: 3, pirate: 2 }) },
  { name: 'Kings vs Dragons', blue: army({ king: 1, valkyrie: 3, paladin: 3, knight: 4, archer: 4, ballista: 1 }), red: army({ dragon: 1, demon: 2, reaper: 2, minotaur: 2, skeleton: 6 }) },
  { name: 'Zombie Apocalypse', blue: army({ general: 1, farmer: 8, cowboy: 4, usMarine: 4 }), red: army({ zombie: 22, giant: 1, werewolf: 2 }) },
  { name: 'Vikings vs Mongols', blue: army({ viking: 8, berserker: 4, valkyrie: 2, chieftain: 1 }), red: army({ mongol: 6, horseArcher: 6, catapult: 2 }) },
  { name: 'WWII Frontline', blue: army({ general: 1, usMarine: 6, ww2British: 6, grenadier: 2, cannon: 2 }), red: army({ general: 1, ww2German: 12, grenadier: 2, cannon: 2 }) },
  { name: 'Cowboys vs Aliens', blue: army({ cowboy: 8, horseArcher: 4, cannon: 1 }), red: army({ alien: 8, cyborg: 4, giant: 1 }) },
  { name: 'Elephants & Siege', blue: army({ elephant: 2, hussar: 3, catapult: 2, ballista: 2, legionary: 5 }), red: army({ elephant: 2, janissary: 4, grenadier: 3, cannon: 2, pharaoh: 4 }) },
  { name: 'Total Chaos', blue: army({ king: 1, hussar: 2, wizard: 2, landsknecht: 2, shaolin: 2, napoleonic: 2, usMarine: 2, cyborg: 2, elephant: 1 }), red: army({ dragon: 1, demon: 1, reaper: 2, giant: 1, grenadier: 3, janissary: 2, zulu: 2, alien: 2, cannon: 1 }) },
];