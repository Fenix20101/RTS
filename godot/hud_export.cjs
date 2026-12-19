// Read the browser's actual command list, help, portraits' captions and terrain palette.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const context = vm.createContext({combat:require('./combat_export.cjs')});
for (const name of ['data', 'map', 'engine', 'ai', 'mission', 'save', 'render', 'ui']) {
  vm.runInContext(read('js/' + name + '.js'), context, {filename: name});
}
const hud = vm.runInContext(`(() => {
  const cards = {}, missions = {};
  for (const [id, m] of SAVES.missions()) {
    missions[id] = {start:m.startMessage, win:m.victoryText, lose:m.defeatText, zoom:m.zoom ?? 1.6,
      waves:m.waves, reserve:m.reserve, east:m.playerFaction === 'ger', enemy:m.enemyFaction};
  }
  for (const faction in FACTIONS) for (const type in BASE) {
    if (BASE[type].onlyFaction && BASE[type].onlyFaction !== faction) continue;
    const u = new Unit(type, 'player', 0, 0, 0, faction);
    const key = faction + (u.cls === 'inf' ? '_inf_' : '_') + type;
    cards[key] = {type, name:u.name || u.short, short:u.short, hp:u.maxHp,
      combat:combat(u), speed:u.speed, vision:u.vision, supply:u.maxSupply, medic:!!u.tpl.medic,
      ammo:u.weapons.map(w=>w.ammo), mainIndex:u.weapons.findIndex(w=>w.def.main),
      truck:!!u.tpl.truck, capacity:u.crewCapacity || u.tpl.capacity || 0, setup:u.tpl.setupTime || 0, main:u.weapons.some(w=>w.def.main),
      html:UI.unitCard(u)};
  }
  return {missions, cards, palette:Array.from({length:9},(_,i)=>R.tileColor(i))};
})()`, context);
for (const card of Object.values(hud.cards)) {
  const plain = s => s.replace(/<[^>]*>/g, '');
  card.caption = plain(card.html.match(/<div class="cc">(.*?)<\/div>/)[1]);
  card.details = Array.from(card.html.matchAll(/<div class="row[^"]*">(.*?)<\/div>/g), m=>plain(m[1]))
    .filter(row => !row.startsWith('Состояние'));
  delete card.html;
}
hud.commands = Array.from(html.matchAll(/<button id="btn-([^"]+)"(?: title="([^"]+)")?><kbd>(.)<\/kbd> (.*?)<\/button>/g),
  ([,id,tip,key,label])=>({id,tip:tip || label,key,label}));
hud.help = Array.from(html.matchAll(/<tr><td>(.*?)<\/td><td>(.*?)<\/td><\/tr>/g), m=>m.slice(1));
hud.mechanics = html.match(/<h3>Механика<\/h3>\s*<p class="row">(.*?)<\/p>/)[1];
if (hud.commands.length !== 9 || !hud.help.length) throw Error('Browser HUD markup changed');
fs.mkdirSync(path.join(__dirname,'generated'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'generated','hud.json'), JSON.stringify(hud));
