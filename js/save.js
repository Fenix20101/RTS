'use strict';

const SAVES = {
  key: 'steelfront.save.v1',
  missions() {
    return new Map([['demo', MISSION], ['training', TRAINING_RANGE], ['tank-battle', TANK_BATTLE],
      ...CAMPAIGNS.map(mission => ['campaign-' + mission.playerFaction +
        (mission.operationId ? '-' + mission.operationId : ''), mission])]);
  },

  snapshot(name = G.mission?.title) {
    const mission = [...this.missions()].find(([, value]) => value === G.mission)?.[0];
    if (!mission || !G.map || G.over) throw new Error('No active mission');
    const nodes = [], seen = new Map();
    const encode = value => {
      if (value === undefined) return null;
      if (typeof value === 'number' && !Number.isFinite(value)) return { number: String(value) };
      if (!value || typeof value !== 'object') return value;
      if (seen.has(value)) return { ref: seen.get(value) };
      const id = nodes.length;
      seen.set(value, id);
      const node = {};
      nodes.push(node);
      if (ArrayBuffer.isView(value)) {
        node.type = value.constructor.name;
        node.data = Array.from(value);
      } else if (Array.isArray(value) || value instanceof Set) {
        node.type = Array.isArray(value) ? 'array' : 'set';
        node.data = Array.from(value, encode);
      } else {
        node.type = value instanceof Unit ? 'unit' : value instanceof GameMap ? 'map' : 'object';
        node.data = [];
        for (const [key, item] of Object.entries(value)) {
          if (typeof item === 'function' || item === undefined || key.startsWith('_spr')) continue;
          node.data.push([key, encode(item)]);
        }
      }
      return { ref: id };
    };
    const root = encode({ game: G, camera: R.cam, trees: R.trees, vegetationVersion: R.vegetationVersion,
      rng: G.map.rng.state(), pendingPaths: [...groupPaths] });
    return JSON.stringify({ version: 1, mission, name, savedAt: new Date().toISOString(), root, nodes });
  },

  parse(raw) {
    const { version, mission, root, nodes } = JSON.parse(raw);
    const template = this.missions().get(mission);
    if (version !== 1 || !template || !Array.isArray(nodes)) throw new Error('Unsupported save');
    const arrays = { Uint8Array, Int16Array, Uint32Array, Int32Array, Float32Array };
    const objects = nodes.map(({ type, data }) => {
      switch (type) {
        case 'array': return [];
        case 'set': return new Set();
        case 'unit': return Object.create(Unit.prototype);
        case 'map': return Object.create(GameMap.prototype);
        case 'object': return {};
        default:
          if (!Object.hasOwn(arrays, type)) throw new Error('Invalid save data');
          return new arrays[type](data);
      }
    });
    const decode = value => value && typeof value === 'object'
      ? (Object.hasOwn(value, 'ref') ? objects[value.ref] : Number(value.number)) : value;
    nodes.forEach(({ type, data }, i) => {
      const obj = objects[i];
      if (type === 'array') for (const item of data) obj.push(decode(item));
      else if (type === 'set') for (const item of data) obj.add(decode(item));
      else if (!ArrayBuffer.isView(obj)) {
        for (const [key, item] of data) {
          if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new Error('Invalid save field');
          obj[key] = decode(item);
        }
      }
    });
    const state = decode(root);
    const { game } = state;
    if (!(game.map instanceof GameMap) || !(game.selection instanceof Set) || !Array.isArray(game.units)) {
      throw new Error('Invalid game state');
    }
    game.map.rng = RNG(state.rng);
    for (const building of game.map.buildings) game.map.bindCombatTarget(building);
    state.template = CAMPAIGNS.includes(template) && !template.operationId
      ? CAMPAIGNS.find(entry => entry.playerFaction === template.playerFaction && entry.title === game.mission.title) || template
      : template;
    return state;
  },

  restore(state) {
    const { game, template, pendingPaths } = state;
    Object.assign(template, game.mission);
    Object.assign(G, game, { mission: template, paused: false });
    groupPaths.clear();
    for (const [unit, order] of pendingPaths) groupPaths.set(unit, order);
  },

  async read(slot = 1) {
    const api = window.pywebview?.api;
    return api ? await api.read_save(slot) : localStorage.getItem(slot === 1 ? this.key : this.key + "." + slot);
  },

  async write(raw, slot = 1) {
    const api = window.pywebview?.api;
    if (api) await api.write_save(raw, slot);
    else localStorage.setItem(slot === 1 ? this.key : this.key + "." + slot, raw);
  },
};
