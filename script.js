/* =====================================================================
   PictoYo — Mi voz con pictogramas
   Secciones:
     1. Datos por defecto y constantes
     2. Configuración (cargar / normalizar / guardar)
     3. Utilidades
     4. Pantalla del niño (inicio, categorías, voz, mensaje)
     5. Barrido con Switch
     6. Acceso de adultos (mantener presionado + PIN)
     7. Editor de adultos (categorías, palabras, imágenes, orden)
     8. Guardar / restaurar
     9. Inicio
   ===================================================================== */


/* ---------------------------------------------------------------------
   1. DATOS POR DEFECTO Y CONSTANTES
   --------------------------------------------------------------------- */
const STORAGE_KEY = 'pictoyoConfig';
const DEFAULT_PIN = '1234';
const DEFAULT_SPEED = 1500;
const EMPTY_MESSAGE = 'Elegí lo que querés decir…';
const IMAGE_MAX_SIZE = 320; // px del lado mayor al subir una imagen

const COLORS = {
  blue: 'Azul', yellow: 'Amarillo', red: 'Rojo', green: 'Verde',
  purple: 'Violeta', orange: 'Naranja', pink: 'Rosa', teal: 'Turquesa'
};

const EMOJI_PALETTE = [
  '🍎','🍌','🍞','🥛','🥤','💧','🍪','🍕','🥕','🍦',
  '🧸','🎮','⚽','🎨','📚','🎵','📺','🚗','🏫','🏠',
  '😄','😢','😡','😨','😴','😍','🤕','🤒','🥱','😮',
  '🙋','🤝','✅','❌','🆘','🚽','🛁','🛋️','🛏️','👕',
  '👨','👩','👧','👦','👵','👴','🐶','🐱','🌈','⭐',
  '❤️','👍','👎','🙏','🔊','🔇','☀️','🌧️','🎉','💬'
];

// Cada categoría: { id, name, emoji, image, color, items:[{ id, emoji, label, image }] }
const DEFAULT_CATEGORIES = [
  { id: 'quiero', name: 'QUIERO', emoji: '🙋', color: 'blue',
    items: [['🍎', 'Comer'], ['🥤', 'Beber'], ['🧸', 'Jugar'], ['😴', 'Dormir']] },
  { id: 'siento', name: 'ME SIENTO', emoji: '😊', color: 'yellow',
    items: [['😄', 'Feliz'], ['😢', 'Triste'], ['😡', 'Enojado'], ['😨', 'Con miedo']] },
  { id: 'ayuda', name: 'AYUDA', emoji: '🆘', color: 'red',
    items: [['🤝', 'Necesito ayuda'], ['🚽', 'Ir al baño'], ['🤕', 'Me duele'], ['🛋️', 'Descansar']] },
  { id: 'dia', name: 'QUIERO MÁS', emoji: '🎉', color: 'green',
    items: [['🎮', 'Entretenimiento'], ['✅', 'Sí'], ['❌', 'No']] }
];

function createDefaults() {
  return {
    pin: DEFAULT_PIN,
    speed: DEFAULT_SPEED,
    voice: '',
    categories: DEFAULT_CATEGORIES.map(c => ({
      id: c.id, name: c.name, emoji: c.emoji, image: '', color: c.color,
      items: c.items.map(([emoji, label]) => ({ id: uid(), emoji, label, image: '' }))
    }))
  };
}


/* ---------------------------------------------------------------------
   2. CONFIGURACIÓN
   --------------------------------------------------------------------- */
const EMOJI_START = /^\p{Extended_Pictographic}/u;
const OLD_DIA_PHRASES = '🏫 Escuela|🏠 Casa|✅ Terminé|🔄 ¿Qué sigue?';

/** Convierte "🍎 Comer" (formato viejo) en { emoji, label }. */
function parseLegacyPhrase(text) {
  const clean = String(text).trim();
  const [first, ...rest] = clean.split(' ');
  if (rest.length && EMOJI_START.test(first)) return { emoji: first, label: rest.join(' ') };
  return { emoji: '', label: clean };
}

function isImage(value) {
  return typeof value === 'string' && value.startsWith('data:image/');
}

function normalizeItem(raw) {
  if (typeof raw === 'string') raw = parseLegacyPhrase(raw);
  if (!raw || typeof raw !== 'object') return null;
  const label = String(raw.label || '').trim();
  if (!label) return null;
  return {
    id: raw.id || uid(),
    emoji: String(raw.emoji || '').trim(),
    label,
    image: isImage(raw.image) ? raw.image : ''
  };
}

function normalizeCategory(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const source = Array.isArray(raw.items) ? raw.items : (Array.isArray(raw.phrases) ? raw.phrases : []);
  return {
    id: raw.id || uid(),
    name: String(raw.name || '').trim() || 'SIN NOMBRE',
    emoji: String(raw.emoji || '').trim(),
    image: isImage(raw.image) ? raw.image : '',
    color: COLORS[raw.color] ? raw.color : 'blue',
    items: source.map(normalizeItem).filter(Boolean)
  };
}

function loadConfig() {
  const defaults = createDefaults();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return defaults;

    const config = {
      pin: typeof saved.pin === 'string' && saved.pin ? saved.pin : defaults.pin,
      speed: Number(saved.speed) || defaults.speed,
      voice: typeof saved.voice === 'string' ? saved.voice : '',
      categories: defaults.categories
    };

    if (Array.isArray(saved.categories)) {
      config.categories = saved.categories.map(old => {
        // Migración: la versión anterior traía "MI DÍA"; ahora es "QUIERO MÁS".
        const legacy = Array.isArray(old?.phrases) ? old.phrases.join('|') : '';
        if (old?.id === 'dia' && old.name === 'MI DÍA' && legacy === OLD_DIA_PHRASES) {
          return defaults.categories.find(c => c.id === 'dia');
        }
        return normalizeCategory(old);
      }).filter(Boolean);
    }
    return config;
  } catch {
    return defaults;
  }
}

/** Devuelve true si se pudo guardar (puede fallar por falta de espacio). */
function saveConfig() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}


/* ---------------------------------------------------------------------
   3. UTILIDADES
   --------------------------------------------------------------------- */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]
  ));
}

/** Mueve un elemento de un array de una posición a otra (in place). */
function moveItem(list, from, to) {
  if (to < 0 || to >= list.length) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
}

/** Lee una imagen, la reduce y la devuelve como data URL (para guardarla en el navegador). */
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || IMAGE_MAX_SIZE;
      const h = img.naturalHeight || IMAGE_MAX_SIZE;
      const scale = Math.min(1, IMAGE_MAX_SIZE / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/webp', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagen inválida')); };
    img.src = url;
  });
}


/* ---------------------------------------------------------------------
   4. PANTALLA DEL NIÑO
   --------------------------------------------------------------------- */
let config = loadConfig();
let screenMode = 'home';
let activeCategory = null;
let selectedPhrase = '';

const $ = id => document.getElementById(id);
const screen = $('screen');
const messageText = $('messageText');
const backBtn = $('backBtn');
const adultDialog = $('adultDialog');

function makeTile({ emoji, image, label, color, hint = '', onSelect }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `tile ${color}`;
  const media = image
    ? `<img class="pic" src="${escapeHtml(image)}" alt="">`
    : `<span class="emoji" aria-hidden="true">${escapeHtml(emoji || '💬')}</span>`;
  button.innerHTML =
    `${media}<span>${escapeHtml(label)}</span>` +
    (hint ? `<span class="tile-hint">${escapeHtml(hint)}</span>` : '');
  button.addEventListener('click', onSelect);
  return button;
}

function showEmptyNotice(text) {
  const p = document.createElement('p');
  p.className = 'empty-notice';
  p.textContent = text;
  screen.appendChild(p);
}

function renderHome() {
  screenMode = 'home';
  activeCategory = null;
  screen.className = 'screen';
  backBtn.hidden = true;
  screen.innerHTML = '';

  if (!config.categories.length) {
    showEmptyNotice('No hay categorías. Un adulto puede agregarlas en ⚙️ Adultos.');
  }
  config.categories.forEach(c => {
    screen.appendChild(makeTile({
      emoji: c.emoji, image: c.image, label: c.name, color: c.color,
      hint: `Abrir ${c.name.toLowerCase()}`,
      onSelect: () => openCategory(c.id)
    }));
  });
  refreshScan();
}

function openCategory(id) {
  activeCategory = config.categories.find(c => c.id === id);
  if (!activeCategory) return;
  screenMode = 'category';
  screen.className = 'screen phrases';
  backBtn.hidden = false;
  screen.innerHTML = '';

  if (!activeCategory.items.length) {
    showEmptyNotice('Esta categoría todavía no tiene palabras.');
  }
  activeCategory.items.forEach(item => {
    screen.appendChild(makeTile({
      emoji: item.emoji, image: item.image, label: item.label, color: activeCategory.color,
      hint: 'Escuchar ' + item.label,
      onSelect: () => {
        selectedPhrase = item.label;
        messageText.textContent = item.label;
        speak(item.label);
      }
    }));
  });
  refreshScan();
}

function speak(text) {
  if (!('speechSynthesis' in window)) {
    alert('Este navegador no tiene voz disponible.');
    return;
  }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'es-AR';
  if (config.voice) {
    const voice = speechSynthesis.getVoices().find(v => v.name === config.voice);
    if (voice) utterance.voice = voice;
  }
  speechSynthesis.speak(utterance);
}

backBtn.addEventListener('click', renderHome);

$('clearMessage').addEventListener('click', () => {
  selectedPhrase = '';
  messageText.textContent = EMPTY_MESSAGE;
});

$('speakMessage').addEventListener('click', () => {
  const text = selectedPhrase || messageText.textContent;
  if (text && text !== EMPTY_MESSAGE) speak(text);
});


/* ---------------------------------------------------------------------
   5. BARRIDO CON SWITCH
   --------------------------------------------------------------------- */
let scanEnabled = false;
let scanTimer = null;
let scanIndex = 0;
let focusedTiles = [];

const switchToggle = $('switchToggle');
const switchSelect = $('switchSelect');
const switchStatus = $('switchStatus');

function refreshScan() {
  stopScan();
  if (!scanEnabled) return;
  focusedTiles = Array.from(screen.querySelectorAll('.tile'));
  if (!focusedTiles.length) return;
  scanIndex = 0;
  highlight();
  scanTimer = setInterval(() => {
    scanIndex = (scanIndex + 1) % focusedTiles.length;
    highlight();
  }, Number(config.speed) || DEFAULT_SPEED);
}

function highlight() {
  focusedTiles.forEach((t, i) => t.classList.toggle('focused', i === scanIndex));
}

function stopScan() {
  if (scanTimer) clearInterval(scanTimer);
  scanTimer = null;
  focusedTiles.forEach(t => t.classList.remove('focused'));
}

function selectFocused() {
  if (!scanEnabled || !focusedTiles.length) return;
  focusedTiles[scanIndex]?.click();
}

switchToggle.addEventListener('click', () => {
  scanEnabled = !scanEnabled;
  switchToggle.classList.toggle('active', scanEnabled);
  switchToggle.textContent = scanEnabled ? '🟢 Switch activado' : '🔘 Activar Switch';
  switchStatus.textContent = scanEnabled ? 'Barrido activo · Space / Enter' : 'Switch apagado';
  document.querySelector('.app-shell').classList.toggle('switch-on', scanEnabled);
  refreshScan();
});

switchSelect.addEventListener('click', selectFocused);

document.addEventListener('keydown', e => {
  if (!scanEnabled || adultDialog.open) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    selectFocused();
  }
});


/* ---------------------------------------------------------------------
   6. ACCESO DE ADULTOS (mantener 3 s + PIN)
   --------------------------------------------------------------------- */
const HOLD_MS = 3000;
const adultButton = $('adultHold');
let holdTimer;

adultButton.addEventListener('pointerdown', () => { holdTimer = setTimeout(openAdults, HOLD_MS); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev =>
  adultButton.addEventListener(ev, () => clearTimeout(holdTimer)));
adultButton.addEventListener('click', e => e.preventDefault());
adultButton.addEventListener('contextmenu', e => e.preventDefault()); // evita el menú al mantener presionado

function openAdults() {
  clearTimeout(holdTimer);
  $('adultPin').value = '';
  $('pinError').textContent = '';
  $('pinView').hidden = false;
  $('settingsView').hidden = true;
  adultDialog.showModal();
  $('adultPin').focus();
}

function submitPin() {
  if ($('adultPin').value === config.pin) {
    $('pinView').hidden = true;
    $('settingsView').hidden = false;
    startEditing();
  } else {
    $('pinError').textContent = 'PIN incorrecto. Probá otra vez.';
  }
}

$('pinSubmit').addEventListener('click', submitPin);
$('adultPin').addEventListener('keydown', e => { if (e.key === 'Enter') submitPin(); });

$('closeAdult').addEventListener('click', () => {
  if (dirty && !confirm('Hay cambios sin guardar. ¿Cerrar igual?')) return;
  adultDialog.close();
});

adultDialog.addEventListener('close', () => {
  draft = null;
  dirty = false;
  expanded.clear();
});


/* ---------------------------------------------------------------------
   7. EDITOR DE ADULTOS
   El editor trabaja sobre una copia ("draft"); nada cambia en la app
   hasta que se toca "Guardar configuración".
   --------------------------------------------------------------------- */
const editor = $('categoryEdit');
let draft = null;          // copia editable de config.categories
let dirty = false;         // hay cambios sin guardar
const expanded = new Set(); // ids de categorías desplegadas

function startEditing() {
  draft = structuredClone(config.categories);
  dirty = false;
  expanded.clear();
  if (draft.length) expanded.add(draft[0].id);
  $('settingsError').textContent = '';
  $('newPin').value = '';
  $('scanSpeed').value = String(config.speed);
  if ($('scanSpeed').value !== String(config.speed)) $('scanSpeed').value = String(DEFAULT_SPEED);
  populateVoices();
  renderEditor();
}

function populateVoices() {
  const select = $('voiceSelect');
  const wanted = select.value || config.voice;
  select.innerHTML = '<option value="">Voz predeterminada</option>';
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.getVoices()
    .filter(v => v.lang.toLowerCase().startsWith('es'))
    .forEach(v => {
      const option = document.createElement('option');
      option.value = v.name;
      option.textContent = `${v.name} (${v.lang})`;
      select.appendChild(option);
    });
  select.value = wanted;
}

if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = populateVoices;
}

/* ---- HTML del editor ---- */

function thumbHtml(obj) {
  return obj.image
    ? `<img src="${escapeHtml(obj.image)}" alt="">`
    : escapeHtml(obj.emoji || '💬');
}

function moveButtons(prefix, index, total) {
  return `
    <button type="button" class="icon-btn" data-action="${prefix}-up" aria-label="Subir" ${index === 0 ? 'disabled' : ''}>▲</button>
    <button type="button" class="icon-btn" data-action="${prefix}-down" aria-label="Bajar" ${index === total - 1 ? 'disabled' : ''}>▼</button>`;
}

/** Campos de emoji + imagen, compartidos por categorías y palabras. */
function mediaFields(obj) {
  return `
    <div class="media">
      <div class="media-controls">
        <input class="f-emoji" maxlength="8" value="${escapeHtml(obj.emoji)}" placeholder="Emoji" aria-label="Emoji">
        <button type="button" class="secondary small" data-action="pick-emoji">😀 Elegir</button>
        <label class="secondary small upload">🖼️ ${obj.image ? 'Cambiar imagen' : 'Subir imagen'}
          <input type="file" class="f-file" accept="image/*" hidden>
        </label>
        ${obj.image ? '<button type="button" class="secondary small" data-action="img-remove">Quitar imagen</button>' : ''}
      </div>
      <div class="picker-slot"></div>
    </div>`;
}

function itemHtml(item, index, total) {
  return `
    <div class="item-row" data-item="${item.id}">
      <span class="thumb">${thumbHtml(item)}</span>
      <div class="item-fields">
        <input class="f-label" value="${escapeHtml(item.label)}" placeholder="Palabra o frase (ej: Comer)" aria-label="Palabra o frase">
        ${mediaFields(item)}
      </div>
      <span class="row-actions">
        ${moveButtons('item', index, total)}
        <button type="button" class="icon-btn danger" data-action="item-del" aria-label="Quitar palabra">🗑️</button>
      </span>
    </div>`;
}

function categoryHtml(cat, index, total) {
  const open = expanded.has(cat.id);
  const colorOptions = Object.entries(COLORS)
    .map(([key, name]) => `<option value="${key}" ${key === cat.color ? 'selected' : ''}>${name}</option>`)
    .join('');

  const body = open ? `
    <div class="card-body">
      <div class="cat-options">
        <label>Color
          <select class="f-color">${colorOptions}</select>
        </label>
        ${mediaFields(cat)}
      </div>
      <h4>Palabras (${cat.items.length})</h4>
      <div class="items">
        ${cat.items.map((it, i) => itemHtml(it, i, cat.items.length)).join('') ||
          '<p class="hint">Todavía no hay palabras en esta categoría.</p>'}
      </div>
      <button type="button" class="secondary" data-action="item-add">➕ Agregar palabra</button>
    </div>` : '';

  return `
    <section class="edit-card" data-cat="${cat.id}">
      <div class="card-head">
        <button type="button" class="icon-btn" data-action="toggle" aria-expanded="${open}" aria-label="${open ? 'Cerrar' : 'Abrir'} categoría">${open ? '▾' : '▸'}</button>
        <span class="thumb ${cat.color}">${thumbHtml(cat)}</span>
        <input class="f-name" value="${escapeHtml(cat.name)}" placeholder="Nombre de la categoría" aria-label="Nombre de la categoría">
        <span class="row-actions">
          ${moveButtons('cat', index, total)}
          <button type="button" class="icon-btn danger" data-action="cat-del" aria-label="Quitar categoría">🗑️</button>
        </span>
      </div>
      ${body}
    </section>`;
}

function renderEditor() {
  const scrollTop = adultDialog.scrollTop;
  editor.innerHTML = draft.length
    ? draft.map((c, i) => categoryHtml(c, i, draft.length)).join('')
    : '<p class="hint">No hay categorías. Tocá «Agregar categoría» para crear una.</p>';
  adultDialog.scrollTop = scrollTop;
}

/* ---- Localizar qué categoría / palabra se está tocando ---- */

function locate(element) {
  const catEl = element.closest('[data-cat]');
  const itemEl = element.closest('[data-item]');
  const cat = draft.find(c => c.id === catEl?.dataset.cat);
  const item = cat && itemEl ? cat.items.find(i => i.id === itemEl.dataset.item) : null;
  return { cat, item, catEl, itemEl };
}

function refreshThumb({ cat, item, catEl, itemEl }) {
  const target = item || cat;
  const thumb = item ? itemEl.querySelector('.thumb') : catEl.querySelector('.card-head .thumb');
  if (thumb) thumb.innerHTML = thumbHtml(target);
}

function togglePalette(slot) {
  if (slot.firstChild) { slot.innerHTML = ''; return; }
  slot.innerHTML = '<div class="palette">' + EMOJI_PALETTE
    .map(e => `<button type="button" data-action="emoji-choice" data-emoji="${e}">${e}</button>`)
    .join('') + '</div>';
}

/* ---- Clics ---- */

editor.addEventListener('click', e => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  const where = locate(button);
  const { cat, item } = where;
  if (!cat) return;
  const action = button.dataset.action;
  const catIndex = draft.indexOf(cat);
  const itemIndex = item ? cat.items.indexOf(item) : -1;
  let changed = true;

  switch (action) {
    case 'toggle':
      expanded.has(cat.id) ? expanded.delete(cat.id) : expanded.add(cat.id);
      changed = false;
      break;
    case 'cat-up':   moveItem(draft, catIndex, catIndex - 1); break;
    case 'cat-down': moveItem(draft, catIndex, catIndex + 1); break;
    case 'cat-del':
      if (!confirm(`¿Quitar la categoría «${cat.name || 'sin nombre'}» y sus ${cat.items.length} palabras?`)) return;
      draft.splice(catIndex, 1);
      break;
    case 'item-up':   moveItem(cat.items, itemIndex, itemIndex - 1); break;
    case 'item-down': moveItem(cat.items, itemIndex, itemIndex + 1); break;
    case 'item-del':  cat.items.splice(itemIndex, 1); break;
    case 'item-add':
      cat.items.push({ id: uid(), emoji: '', label: '', image: '' });
      break;
    case 'img-remove':
      (item || cat).image = '';
      break;
    case 'pick-emoji':
      togglePalette(button.closest('.media').querySelector('.picker-slot'));
      return; // no cambia datos
    case 'emoji-choice': {
      const target = item || cat;
      target.emoji = button.dataset.emoji;
      const media = button.closest('.media');
      media.querySelector('.f-emoji').value = target.emoji;
      media.querySelector('.picker-slot').innerHTML = '';
      refreshThumb(where);
      dirty = true;
      return;
    }
    default: return;
  }

  if (changed) dirty = true;
  renderEditor();

  if (action === 'item-add') {
    const rows = editor.querySelectorAll(`[data-cat="${cat.id}"] .item-row`);
    rows[rows.length - 1]?.querySelector('.f-label')?.focus();
  }
});

/* ---- Escritura en campos de texto ---- */

editor.addEventListener('input', e => {
  const field = e.target;
  const where = locate(field);
  const { cat, item } = where;
  if (!cat) return;

  if (field.classList.contains('f-name')) cat.name = field.value;
  else if (field.classList.contains('f-label') && item) item.label = field.value;
  else if (field.classList.contains('f-emoji')) {
    (item || cat).emoji = field.value.trim();
    refreshThumb(where);
  } else return;

  dirty = true;
});

/* ---- Selects y subida de imágenes ---- */

editor.addEventListener('change', async e => {
  const field = e.target;
  const where = locate(field);
  const { cat, item, catEl } = where;
  if (!cat) return;

  if (field.classList.contains('f-color')) {
    cat.color = field.value;
    catEl.querySelector('.card-head .thumb').className = `thumb ${cat.color}`;
    dirty = true;
    return;
  }

  if (field.classList.contains('f-file')) {
    const file = field.files[0];
    if (!file) return;
    try {
      (item || cat).image = await fileToDataUrl(file);
      dirty = true;
      renderEditor();
    } catch {
      alert('No se pudo leer esa imagen. Probá con otra (JPG, PNG o WEBP).');
      field.value = '';
    }
  }
});

/* ---- Agregar categoría ---- */

$('addCategory').addEventListener('click', () => {
  const colorKeys = Object.keys(COLORS);
  const cat = {
    id: uid(), name: '', emoji: '', image: '',
    color: colorKeys[draft.length % colorKeys.length],
    items: []
  };
  draft.push(cat);
  expanded.add(cat.id);
  dirty = true;
  renderEditor();
  editor.querySelector(`[data-cat="${cat.id}"] .f-name`)?.focus();
});


/* ---------------------------------------------------------------------
   8. GUARDAR / RESTAURAR
   --------------------------------------------------------------------- */

/** Revisa el borrador. Devuelve { categories } o { error, catId }. */
function validateDraft() {
  const categories = [];
  for (const cat of draft) {
    const name = cat.name.trim();
    if (!name) return { error: 'Hay una categoría sin nombre. Escribile uno o quitala.', catId: cat.id };

    const items = [];
    for (const it of cat.items) {
      const label = it.label.trim();
      const empty = !label && !it.emoji.trim() && !it.image;
      if (empty) continue; // fila nueva sin completar: se descarta
      if (!label) return { error: `En «${name}» hay una palabra sin texto. Escribila o quitala.`, catId: cat.id };
      items.push({ id: it.id, emoji: it.emoji.trim(), label, image: it.image });
    }
    categories.push({ id: cat.id, name, emoji: cat.emoji.trim(), image: cat.image, color: cat.color, items });
  }
  if (!categories.length) return { error: 'Tiene que haber al menos una categoría.' };
  return { categories };
}

function showSettingsError(text, catId) {
  $('settingsError').textContent = text;
  if (catId) {
    expanded.add(catId);
    renderEditor();
  }
}

$('saveSettings').addEventListener('click', () => {
  $('settingsError').textContent = '';

  const newPin = $('newPin').value.trim();
  if (newPin && !/^\d{4,8}$/.test(newPin)) {
    showSettingsError('El PIN nuevo debe tener entre 4 y 8 números.');
    return;
  }

  const result = validateDraft();
  if (result.error) {
    showSettingsError(result.error, result.catId);
    return;
  }

  const backup = structuredClone(config);
  config.categories = result.categories;
  config.speed = Number($('scanSpeed').value) || DEFAULT_SPEED;
  config.voice = $('voiceSelect').value;
  if (newPin) config.pin = newPin;

  if (!saveConfig()) {
    config = backup;
    showSettingsError('No se pudo guardar: no hay espacio suficiente en el navegador. Probá con menos imágenes o más chicas.');
    return;
  }

  dirty = false;
  adultDialog.close();
  renderHome();
});

$('resetSettings').addEventListener('click', () => {
  if (!confirm('¿Restaurar categorías, palabras y ajustes iniciales? Se pierden las imágenes y cambios guardados (el PIN vuelve a 1234).')) return;
  config = createDefaults();
  saveConfig();
  startEditing();
  renderHome();
});


/* ---------------------------------------------------------------------
   9. INICIO
   --------------------------------------------------------------------- */
renderHome();
