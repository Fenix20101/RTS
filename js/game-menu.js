'use strict';

const GAME_MENU = {
  speed: 1,

  init() {
    const el = id => document.getElementById(id);
    el('btn-load').onclick = () => this.openSlots(false);
    el('btn-save').onclick = () => this.openSlots(true);
    el('slot-cancel').onclick = () => el('save-dialog').close();
    el('btn-settings').onclick = el('btn-pause-settings').onclick = () => this.openSettings();
    el('settings-done').onclick = () => el('settings-dialog').close();
    el('settings-dialog').onclose = () => this.writeSettings().catch(console.error);
  },

  async openSlots(saving) {
    const el = id => document.getElementById(id);
    const dialog = el('save-dialog'), list = el('slots-list'), name = el('slot-name');
    const confirmButton = el('slot-confirm'), message = el('slots-message');
    if (dialog.open) return;
    el('slots-title').textContent = saving ? 'Сохранить игру' : 'Загрузить игру';
    el('slot-name-row').hidden = !saving;
    confirmButton.textContent = saving ? 'Сохранить' : 'Загрузить';
    confirmButton.disabled = true;
    list.replaceChildren();
    message.textContent = 'Чтение сохранений…';
    dialog.showModal();
    const slots = await Promise.allSettled(Array.from({ length: 6 }, (_, index) => SAVES.read(index + 1)));
    if (!dialog.open) return;
    for (const [index, result] of slots.entries()) {
      const option = document.createElement('option');
      option.value = index + 1;
      try {
        const info = result.status === 'fulfilled' && result.value ? JSON.parse(result.value) : null;
        const label = info?.name || (info && SAVES.missions().get(info.mission)?.title);
        const date = info?.savedAt ? new Date(info.savedAt).toLocaleString('ru-RU') : '';
        option.textContent = (index + 1) + '. ' + (label || (result.status === 'fulfilled' ? 'Пусто' : 'Недоступно')) +
          (date ? ' · ' + date : '');
        option.disabled = result.status !== 'fulfilled' || (!saving && !info);
        option.dataset.name = label || '';
      } catch {
        option.textContent = (index + 1) + '. Повреждённое сохранение';
        option.disabled = !saving;
      }
      list.appendChild(option);
    }
    const available = [...list.options].find(option => !option.disabled && (saving ? !slots[option.index].value : true))
      || [...list.options].find(option => !option.disabled);
    if (available) list.value = available.value;
    const updateSelection = () => {
      const option = list.selectedOptions[0];
      confirmButton.disabled = !option || option.disabled;
      if (saving && option) name.value = option.dataset.name || G.mission.title;
    };
    list.onchange = updateSelection;
    updateSelection();
    message.textContent = available ? '' : 'Сохранений пока нет.';
    confirmButton.onclick = async () => {
      const slot = Number(list.value), raw = slots[slot - 1]?.value;
      if (saving && raw && !window.confirm('Заменить сохранение в ячейке ' + slot + '?')) return;
      if (saving && !name.value.trim()) { message.textContent = 'Введи имя сохранения.'; name.focus(); return; }
      confirmButton.disabled = true;
      try {
        if (saving) {
          await SAVES.write(SAVES.snapshot(name.value.trim()), slot);
          el('save-status').textContent = 'Игра сохранена в ячейку ' + slot + '.';
          dialog.close();
        } else {
          const state = SAVES.parse(raw);
          await startGame(state);
          dialog.close();
        }
      } catch (error) {
        console.error(error);
        message.textContent = saving ? 'Не удалось сохранить игру.' : 'Не удалось загрузить сохранение.';
        confirmButton.disabled = false;
      }
    };
  },

  async readSettings() {
    const api = window.pywebview?.api;
    const raw = api ? await api.read_settings() : localStorage.getItem('steelfront.settings');
    if (!raw) return;
    const { speed, volume } = JSON.parse(raw);
    if ([0.5, 1, 1.5, 2].includes(speed)) this.speed = speed;
    if (typeof volume === 'number' && Number.isFinite(volume)) AUDIO.setVolume(clamp(volume, 0, 1));
  },

  async writeSettings() {
    const raw = JSON.stringify({ speed: this.speed, volume: AUDIO.volume });
    const api = window.pywebview?.api;
    if (api) await api.write_settings(raw);
    else localStorage.setItem('steelfront.settings', raw);
  },

  openSettings() {
    const el = id => document.getElementById(id);
    const speed = el('settings-speed'), volume = el('settings-volume');
    speed.value = G.map && !G.over ? G.speed : this.speed;
    volume.value = Math.round(AUDIO.volume * 100);
    el('volume-value').textContent = volume.value + '%';
    speed.onchange = () => {
      this.speed = Number(speed.value);
      G.speed = this.speed;
      el('btn-speed').textContent = '×' + G.speed;
    };
    volume.oninput = () => {
      AUDIO.setVolume(Number(volume.value) / 100);
      el('volume-value').textContent = volume.value + '%';
    };
    el('settings-dialog').showModal();
  },
};
