'use strict';
// ============================================================
//  Стальной рубеж — данные: фракции, оружие, юниты
// ============================================================

const TILE = 24;

const FACTIONS = {
  ger: {
    id: 'ger', name: 'Германия', adj: 'немецкие',
    body: '#62655c', dark: '#41433c', light: '#7e8276', inf: '#5d6152', helmet: '#4a4e44',
    mark: 'cross', flag: '#2b2b2b', flag2: '#e8e8e8',
  },
  usa: {
    id: 'usa', name: 'США', adj: 'американские',
    body: '#615d3a', dark: '#423f26', light: '#7a7550', inf: '#7a7148', helmet: '#5b5634',
    mark: 'star_white', flag: '#2c3f7a', flag2: '#ffffff',
  },
  ussr: {
    id: 'ussr', name: 'СССР', adj: 'советские',
    body: '#4b5733', dark: '#323a22', light: '#64714a', inf: '#6b7046', helmet: '#46562d',
    mark: 'star_red', flag: '#b3201b', flag2: '#f2d24b',
  },
};

// type: bullet — стрелковое, ap — бронебойный снаряд/граната, he — фугас по площади
const WEAPONS = {
  rifle:   { name: 'Винтовка',       type: 'bullet', range: 7,   reload: 1.8, dmg: 15, pen: 3,  acc: 0.55, ammo: 64 },
  smg:     { name: 'Пист.-пулемёт',  type: 'bullet', range: 4.5, reload: 1.4, dmg: 7,  pen: 2,  acc: 0.45, burst: 4, gap: 0.09, ammo: 240 },
  mg:      { name: 'Пулемёт',        type: 'bullet', range: 9,   reload: 1.5, dmg: 12, pen: 6,  acc: 0.35, burst: 7, gap: 0.08, ammo: 200, suppress: 1.8 },
  coax:    { name: 'Спарка',         type: 'bullet', range: 8,   reload: 2.2, dmg: 10, pen: 6,  acc: 0.3,  burst: 5, gap: 0.09, suppress: 1.4 },
  sniper:  { name: 'Снайп. винтовка',type: 'bullet', range: 13,  reload: 4,   dmg: 60, pen: 4,  acc: 0.85, ammo: 40 },
  schreck: { name: 'Панцершрек',     type: 'ap', range: 5.5, reload: 6,   dmg: 160, pen: 150, acc: 0.65, ammo: 6, speed: 260, rocket: true, softDmg: 30, splash: 0.7, snd: 'panzerschreck' },
  bazooka: { name: 'Базука M9',      type: 'ap', range: 5,   reload: 5,   dmg: 140, pen: 110, acc: 0.62, ammo: 4, speed: 240, rocket: true, softDmg: 30, splash: 0.7, snd: 'bazooka_m9' },
  ptrd:    { name: 'ПТРД',           type: 'ap', range: 8,   reload: 3.2, dmg: 45,  pen: 40,  acc: 0.7,  ammo: 96, speed: 900, softDmg: 30, snd: 'ptrd', fireFromBuilding: true },
  atgren:  { name: 'Граната РПГ-43', type: 'ap', range: 2.2, reload: 7,   dmg: 150, pen: 75,  acc: 0.75, ammo: 3, speed: 120, softDmg: 30, splash: 0.8, thrown: true, antitank: true },
  // ручные гранаты: осколочная — по пехоте в укрытии и залёгшей; противотанковая — вплотную к технике
  frag:    { name: 'Ручная граната',  type: 'frag', range: 3.2, minRange: 0.7, reload: 9, dmg: 65, pen: 4, splash: 0.7, acc: 0.6, ammo: 2, speed: 110, thrown: true },
  atbundle:{ name: 'Противотанковая граната', type: 'ap', range: 1.7, reload: 8, dmg: 140, pen: 70, acc: 0.8, ammo: 1, speed: 100, softDmg: 30, splash: 0.8, thrown: true, antitank: true },
};

const HALFTRACK = {
  cls: 'veh', hp: 158, speed: 1.53, vision: 8, turn: 1, accel: 0.48,
  size: [26, 10], short: 'БТР', capacity: 10, truck: true, transport: true,
  halftrack: true, onlyFaction: 'ger',
};

// базовые классы юнитов
const BASE = {
  rifle:  { cls: 'inf', hp: 40, speed: 1.0, vision: 9,  radius: 4, weapons: ['rifle', 'frag', 'atbundle'], short: 'Стр' },
  smg:    { cls: 'inf', hp: 40, speed: 1.1,  vision: 8,  radius: 4, weapons: ['smg', 'frag', 'atbundle'], short: 'Авт' },
  mg:     { cls: 'inf', hp: 45, speed: 0.75, vision: 9,  radius: 4, weapons: ['mg', 'frag'], short: 'Пул' },
  at:     { cls: 'inf', hp: 40, speed: 0.9,  vision: 8,  radius: 4, weapons: [], short: 'ПТ' },
  sniper: { cls: 'inf', hp: 35, speed: 0.95, vision: 13, radius: 4, weapons: ['sniper', 'frag'], short: 'Снп', stealth: 4 },
  light:  { cls: 'veh', hp: 190, speed: 3.4, vision: 9,  turn: 2.6, turretTurn: 2.4, size: [22, 13], ammo: 70, short: 'ЛТ' },
  medium: { cls: 'veh', hp: 330, speed: 2.5, vision: 9,  turn: 1.8, turretTurn: 1.5, size: [27, 16], ammo: 55, short: 'СТ' },
  heavy:  { cls: 'veh', hp: 500, speed: 1.7, vision: 9,  turn: 1.2, turretTurn: 0.9, size: [31, 19], ammo: 45, short: 'ТТ' },
  atgun:  { cls: 'gun', hp: 100, speed: 0.35, vision: 9, turn: 0.9, size: [20, 14], ammo: 60, short: 'ПТО', stealth: 7 },
  mounted_mg: { cls: 'gun', crewCapacity: 2, setupTime: 1.5, hp: 65, speed: 0.48, vision: 9, turn: 1.6, size: [14, 9], ammo: 500, short: 'Ст.Пул', stealth: 7, rosterLabel: 'Станковый пулемёт' },
  howitzer:{cls: 'gun', hp: 120, speed: 0.25, vision: 7, turn: 0.6, size: [24, 16], ammo: 30, short: 'Габ' },
  truck:  { cls: 'veh', hp: 120, speed: 3.6, vision: 7,  turn: 2.2, size: [26, 12], short: 'Снб', supply: 600, truck: true },
  transport: { cls: 'veh', hp: 120, speed: 1.4, vision: 7, turn: 1, accel: 0.45, size: [26, 12], short: 'Тр', capacity: 6, truck: true, transport: true },
  medic:  { cls: 'inf', name: 'Военный санитар', hp: 40, speed: 1.0, vision: 9, radius: 4, weapons: ['rifle'], short: 'Сан', supply: 80, medic: true },
  t34_1941: { cls: 'veh', hp: 330, speed: 1.5, vision: 9, turn: 0.75, turretTurn: 0.5, size: [27, 16], short: 'Т-34', onlyFaction: 'ussr' },
  kv1: { cls: 'veh', hp: 430, speed: 1.0, vision: 9, turn: 0.57, turretTurn: 0.36, size: [29, 16], short: 'КВ-1', onlyFaction: 'ussr', tankTier: 'heavy', rosterLabel: 'Тяжёлый танк (КВ-1)' },
  kv2: { cls: 'veh', hp: 455, speed: 0.82, vision: 8, turn: 0.51, turretTurn: 0.27, size: [29, 16], short: 'КВ-2', onlyFaction: 'ussr', tankTier: 'heavy', rosterLabel: 'Тяжёлый танк (КВ-2)' },
  ba20: { cls: 'veh', hp: 125, speed: 2.0, vision: 12, turn: 1.65, turretTurn: 0.64, size: [19, 9], short: 'БА-20', onlyFaction: 'ussr', tankTier: 'light', wheeled: true, rosterLabel: 'Бронеавтомобиль' },
  pz2_f: { cls: 'veh', hp: 170, speed: 1.14, vision: 9, turn: 1.05, turretTurn: 0.39, size: [20, 10], short: 'Pz.II', onlyFaction: 'ger', tankTier: 'light', rosterLabel: 'Лёгкий танк (ранний)' },
  pz3_l: { cls: 'veh', hp: 270, speed: 1.15, vision: 9, turn: 0.82, turretTurn: 0.46, size: [24, 13], short: 'Pz.III', onlyFaction: 'ger', tankTier: 'medium', rosterLabel: 'Средний танк (III L)' },
  pz4_f1: { cls: 'veh', hp: 285, speed: 1.03, vision: 9, turn: 0.75, turretTurn: 0.45, size: [26, 13], short: 'Pz.IV F1', onlyFaction: 'ger', tankTier: 'medium', rosterLabel: 'Средний танк (F1)' },
  halftrack_1941: { ...HALFTRACK, rosterLabel: 'Бронетранспортёр (1941)' },
  halftrack_1943: { ...HALFTRACK, rosterLabel: 'Бронетранспортёр (1943)' },
};

// пушки техники: генерируются в makeGun
function makeGun(name, o) {
  return Object.assign({
    name, type: 'ap', range: 10, reload: 3.5, dmg: 100, pen: 90, acc: 0.6, speed: 700,
    softDmg: 45, softSplash: 1.0, main: true,
  }, o);
}
function makeHowitzer(name, o) {
  return Object.assign({
    name, type: 'he', range: 40, minRange: 8, reload: 7, dmg: 140, pen: 45, splash: 2.1,
    acc: 1, main: true, indirect: true,
  }, o);
}

function makeMountedMg(name, snd, muzzle) {
  return { name, gun: { ...WEAPONS.mg, name, snd, muzzle, main: true, range: 11, burst: 10, suppress: 2.4 } };
}

const FACTION_UNITS = {
  ger: {
    rifle:  { name: 'Стрелок (Kar98k)' },
    smg:    { name: 'Автоматчик (MP 40)' },
    mg:     { name: 'Пулемётчик (MG 42)', wmod: { mg: { ammo: 200, reload: 1.3, burst: 9, gap: 0.06 } } },
    at:     { name: 'Гранатомётчик (Панцершрек)', weapons: ['schreck', 'frag'] },
    sniper: { name: 'Снайпер' },
    light:  { name: 'Pz.II «Luchs»', ammo: 320, coaxAmmo: 1000, speed: 1.5, turn: 1.1, accel: 0.55, turretTurn: 0.35, armor: { f: 30, s: 20, r: 15 }, gun: makeGun('20-мм KwK 38', { snd: 'kwk38', range: 8, reload: 1.6, dmg: 16, pen: 28, burst: 4, gap: 0.22, softDmg: 14, softSplash: 0.4 }) },
    medium: { name: 'Pz.IV Ausf.H', ammo: 122, coaxAmmo: 2700, speed: 1.0, turn: 0.7, accel: 0.35, turretTurn: 0.45, armor: { f: 80, s: 30, r: 20 }, gun: makeGun('75-мм KwK 40', { snd: 'kwk40', range: 10.5, reload: 3.8, dmg: 110, pen: 105 }) },
    pz2_f: { name: 'Pz.II Ausf. F', ammo: 180, coaxAmmo: 900, accel: 0.48, armor: { f: 30, s: 16, r: 14 }, gun: makeGun('20-мм KwK 30', { snd: 'kwk30', range: 7.5, reload: 1.8, dmg: 15, pen: 24, burst: 3, gap: 0.25, softDmg: 13, softSplash: 0.35 }) },
    pz3_l: { name: 'Pz.III Ausf. L', ammo: 72, coaxAmmo: 1800, accel: 0.40, armor: { f: 48, s: 28, r: 20 }, gun: makeGun('50-мм KwK 39', { snd: 'm6', range: 9.2, reload: 2.8, dmg: 67, pen: 67, softDmg: 30, softSplash: 0.65 }) },
    pz4_f1: { name: 'Pz.IV Ausf. F1', ammo: 80, coaxAmmo: 2000, accel: 0.37, armor: { f: 50, s: 30, r: 20 }, gun: makeGun('75-мм KwK 37', { snd: 'kwk40', range: 8.5, reload: 3.6, dmg: 78, pen: 52, softDmg: 53, softSplash: 1.25 }) },
    halftrack_1941: { name: 'Sd.Kfz. 251/1 Ausf. C', armor: { f: 14, s: 8, r: 8 } },
    halftrack_1943: { name: 'Sd.Kfz. 251/1 Ausf. D', armor: { f: 14, s: 8, r: 8 } },
    heavy:  { name: 'Tiger I', ammo: 94, coaxAmmo: 5100, speed: 0.85, turn: 0.5, accel: 0.22, turretTurn: 0.3, hp: 520, armor: { f: 100, s: 80, r: 80 }, gun: makeGun('88-мм KwK 36', { snd: 'kwk36', range: 11.5, reload: 5.5, dmg: 170, pen: 140, acc: 0.68 }) },
    atgun:  { name: 'PaK 40', armor: { f: 10, s: 0, r: 0 }, gun: makeGun('75-мм PaK 40', { snd: 'pak40', range: 11, reload: 3.5, dmg: 120, pen: 115, acc: 0.65 }) },
    mounted_mg: makeMountedMg('MG 34 на станке', 'mg34', [11.34, 0, 8.22]),
    howitzer:{name: 'leFH 18', armor: { f: 6, s: 0, r: 0 }, gun: makeHowitzer('105-мм leFH 18', { snd: 'lefh18', dmg: 130, splash: 2.0 }) },
    truck:  { name: 'Opel Blitz', speed: 1.45, turn: 1.0, accel: 0.45, armor: { f: 5, s: 5, r: 5 } },
  },
  usa: {
    rifle:  { name: 'Стрелок (M1 Garand)', wmod: { rifle: { reload: 1.4, dmg: 14 } } },
    smg:    { name: 'Автоматчик (Томпсон)' },
    mg:     { name: 'Пулемётчик (M1919)', wmod: { mg: { ammo: 80 } } },
    at:     { name: 'Гранатомётчик (Базука)', weapons: ['bazooka', 'frag'] },
    sniper: { name: 'Снайпер' },
    light:  { name: 'M5A1 «Стюарт»', ammo: 123, coaxAmmo: 6250, speed: 1.8, turn: 1.2, accel: 0.6, turretTurn: 0.6, armor: { f: 45, s: 28, r: 25 }, gun: makeGun('37-мм M6', { snd: 'm6', range: 9, reload: 2, dmg: 55, pen: 50, softDmg: 25, softSplash: 0.6 }) },
    medium: { name: 'M4A3 «Шерман»', ammo: 97, coaxAmmo: 4750, speed: 1.25, turn: 0.65, accel: 0.38, turretTurn: 0.42, armor: { f: 75, s: 38, r: 38 }, gun: makeGun('75-мм M3', { snd: 'm3_75', range: 10, reload: 3.2, dmg: 105, pen: 88 }) },
    heavy:  { name: 'M26 «Першинг»', ammo: 28, coaxAmmo: 5000, speed: 1.0, turn: 0.6, accel: 0.28, turretTurn: 0.4, armor: { f: 100, s: 76, r: 50 }, gun: makeGun('90-мм M3', { snd: 'm3_90', range: 11.5, reload: 5, dmg: 160, pen: 135, acc: 0.66 }) },
    atgun:  { name: '57-мм M1', armor: { f: 10, s: 0, r: 0 }, gun: makeGun('57-мм M1', { snd: 'm1_57', range: 10.5, reload: 2.8, dmg: 95, pen: 95, acc: 0.65 }) },
    mounted_mg: makeMountedMg('Browning M1917A1', 'm1919', [11.52, 0, 8.18]),
    howitzer:{name: 'M2A1 105-мм', armor: { f: 6, s: 0, r: 0 }, gun: makeHowitzer('105-мм M2A1', { snd: 'm2a1', dmg: 130, splash: 2.0, reload: 6.5 }) },
    truck:  { name: 'GMC CCKW', speed: 1.45, turn: 0.9, accel: 0.42, armor: { f: 5, s: 5, r: 5 } },
    transport: { name: 'M3A1 Half-track', short: 'БТР', capacity: 10, size: [27, 10], halftrack: true, armor: { f: 13, s: 6, r: 6 } },
  },
  ussr: {
    rifle:  { name: 'Стрелок (Мосинка)' },
    smg:    { name: 'Автоматчик (ППШ)', wmod: { smg: { ammo: 280, burst: 6, gap: 0.06 } } },
    mg:     { name: 'Пулемётчик (ДП-27)', wmod: { mg: { ammo: 280 } } },
    at:     { name: 'Бронебойщик (ПТРД)', weapons: ['ptrd', 'atgren', 'frag'] },
    sniper: { name: 'Снайпер' },
    light:  { name: 'Т-70', ammo: 70, coaxAmmo: 945, speed: 1.25, turn: 1.0, accel: 0.5, turretTurn: 0.35, armor: { f: 45, s: 15, r: 25 }, gun: makeGun('45-мм 20-К', { snd: 'twenty_k', range: 9, reload: 2.3, dmg: 55, pen: 50, softDmg: 28, softSplash: 0.6 }) },
    medium: { name: 'Т-34-85', ammo: 60, coaxAmmo: 1920, speed: 1.5, turn: 0.75, accel: 0.42, turretTurn: 0.5, armor: { f: 75, s: 45, r: 45 }, gun: makeGun('85-мм ЗИС-С-53', { snd: 'zis_s53', range: 10.5, reload: 4, dmg: 115, pen: 102 }) },
    t34_1941: { name: 'Т-34 обр. 1941 г.', ammo: 55, coaxAmmo: 1920, accel: 0.42, armor: { f: 45, s: 45, r: 45 }, gun: makeGun('76-мм Ф-34', { snd: 'zis3' }) },
    kv1: { name: 'КВ-1', ammo: 65, coaxAmmo: 1800, accel: 0.29, armor: { f: 75, s: 75, r: 60 }, gun: makeGun('76-мм Ф-32', { snd: 'zis3' }) },
    kv2: { name: 'КВ-2', ammo: 30, accel: 0.22, armor: { f: 75, s: 75, r: 60 }, gun: makeGun('152-мм М-10Т', { snd: 'm30', reload: 9, dmg: 150, softDmg: 100, softSplash: 2 }) },
    ba20: { name: 'БА-20', ammo: 650, accel: 0.65, armor: { f: 8, s: 5, r: 5 }, gun: { ...WEAPONS.coax, name: 'ДТ', snd: 'dt', main: true, muzzle: [3.84, 0, 7.98] } },
    heavy:  { name: 'ИС-2', ammo: 28, coaxAmmo: 2331, speed: 0.9, turn: 0.45, accel: 0.22, turretTurn: 0.3, hp: 540, armor: { f: 120, s: 90, r: 60 }, gun: makeGun('122-мм Д-25Т', { snd: 'd25t', range: 11.5, reload: 8, dmg: 210, pen: 145, acc: 0.6, softDmg: 70, softSplash: 1.5 }) },
    atgun:  { name: 'ЗиС-3', armor: { f: 10, s: 0, r: 0 }, gun: makeGun('76-мм ЗиС-3', { snd: 'zis3', range: 10.5, reload: 2.8, dmg: 100, pen: 88, acc: 0.65 }) },
    mounted_mg: makeMountedMg('Максим М1910', 'dt', [11.52, 0, 7.76]),
    howitzer:{name: 'М-30 122-мм', armor: { f: 6, s: 0, r: 0 }, gun: makeHowitzer('122-мм М-30', { snd: 'm30', dmg: 165, splash: 2.4, reload: 8 }) },
    truck:  { name: 'ЗиС-5', speed: 1.35, turn: 0.9, accel: 0.4, armor: { f: 5, s: 5, r: 5 } },
  },
};

// названия гранат по армиям
const GREN_NAMES = {
  ger:  { frag: 'Граната M24 «колотушка»', atbundle: 'Связка гранат (Geballte Ladung)' },
  usa:  { frag: 'Граната Mk 2', atbundle: 'Ружейная ПТ-граната M9A1' },
  ussr: { frag: 'Граната Ф-1', atbundle: 'Граната РПГ-43' },
};
const INFANTRY_SHOTS = {
  ger:  { rifle: 'kar98k', smg: 'mp40', mg: 'mg42', sniper: 'kar98k', coax: 'mg34' },
  usa:  { rifle: 'garand', smg: 'thompson', mg: 'm1919', sniper: 'springfield', coax: 'm1919_coax' },
  ussr: { rifle: 'mosin', smg: 'ppsh', mg: 'dp27', sniper: 'mosin', coax: 'dt' },
};

function weaponCopy(key, faction) {
  const w = Object.assign({ key }, WEAPONS[key]);
  w.snd = INFANTRY_SHOTS[faction][key] || w.snd;
  const nm = GREN_NAMES[faction] && GREN_NAMES[faction][key];
  if (nm) w.name = nm;
  if (key === 'atbundle' && faction === 'usa') Object.assign(w, { range: 3.2, pen: 55, dmg: 100, snd: 'm9a1' });   // ружейная граната летит дальше, но слабее
  return w;
}

// Точки выхода спаренных пулемётов на спрайтах, относительно оси башни.
// Координаты в игровых единицах: вперёд, вправо, вверх.
const TANK_COAX_MUZZLES = {
  ger:  { light: [5.53, 0.62, 8.09], medium: [4.95, 1.11, 9.37], heavy: [5.97, 1.55, 10.17], pz2_f: [4.29, 0.84, 7.65], pz3_l: [5.17, 1.19, 8.75], pz4_f1: [4.95, 1.11, 8.8] },
  usa:  { light: [4.20, 0.80, 8.22], medium: [4.55, 1.50, 10.12], heavy: [5.78, 1.77, 9.81] },
  ussr: { light: [3.49, 1.06, 7.07], medium: [5.79, 1.15, 8.75], heavy: [6.85, 1.77, 9.64], t34_1941: [5.36, 1.15, 9.06], kv1: [5.67, 1.47, 9.41] },
};

// Собрать полный шаблон юнита
function unitTemplate(type, faction) {
  const b = BASE[type];
  const f = FACTION_UNITS[faction][type] || {};
  const t = Object.assign({ type, faction }, b, f);
  if (t.transport && !t.name) t.name = FACTION_UNITS[faction].truck.name + ' · транспорт';
  t.armor = f.armor || (t.transport && FACTION_UNITS[faction].truck.armor) || { f: 0, s: 0, r: 0 };
  const ws = [];
  if (t.gun) ws.push({ ...t.gun, ammo: t.ammo });
  const wkeys = f.weapons || b.weapons || [];
  for (const k of wkeys) {
    const w = weaponCopy(k, faction);
    const mod = type === 'medic' ? FACTION_UNITS[faction].rifle.wmod : f.wmod;
    if (mod && mod[k]) Object.assign(w, mod[k]);
    ws.push(w);
  }
  if (t.coaxAmmo) {
    ws.push({ ...WEAPONS.coax, key: 'coax', snd: INFANTRY_SHOTS[faction].coax, ammo: t.coaxAmmo, muzzle: TANK_COAX_MUZZLES[faction][type] });
  }
  t.weaponDefs = ws;
  return t;
}

// Терраин
const T = { GRASS: 0, FIELD: 1, FOREST: 2, WATER: 3, ROAD: 4, BRIDGE: 5, HOUSE: 6, RUBBLE: 7, SAND: 8 };
const TERR_NAME = ['Трава', 'Поле', 'Лес', 'Вода', 'Дорога', 'Мост', 'Здание', 'Руины', 'Берег'];
// стоимость движения [пехота, техника]
// следы техники: цвет и сила продавленной колеи по типу местности; null — следа нет (мост, руины, мощёное)
const TRACK_SOFT = [
  [46, 44, 20, 0.2],    // трава — примятая, с грязью
  [72, 52, 28, 0.24],   // поле — вспаханная земля
  [40, 42, 22, 0.16],   // лес
  null,                 // вода
  [58, 40, 22, 0.3],    // земляная дорога — глубокая колея
  null,                 // мост
  null,                 // здание
  null,                 // руины
  [84, 66, 40, 0.24],   // песчаный берег
];
const MOVE_COST = {
  inf: [1, 1.1, 1.35, 0, 0.9, 0.9, 0, 1.5, 1.1],
  veh: [1, 1.25, 2.6, 0, 0.62, 0.62, 0, 2.2, 1.35],
};
// непрозрачность для обзора
const OPACITY = [0, 0, 1, 0, 0, 0, 3, 0, 0];
