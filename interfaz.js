'use strict';
// Capa de interfaz: paneles, inspector, deshacer y atajos.
// No dibuja ni modifica la receta: usa los controles y funciones que ya existen.
(() => {
  const body = document.body, el = id => document.getElementById(id);
  let insp = 'forma', panel = 'generar', parada = 'c1';

  // ── Orden de los controles del inspector ─────────────────────
  const row = key => el(key).closest('label');
  function grupo(host, title, keys) {
    const d = document.createElement('details'); d.className = 'ajustes';
    const s = document.createElement('summary'); s.textContent = title; d.append(s, ...keys.map(row)); host.append(d);
  }
  const titulos = { size: 'Escala dentro del área', studyLobes: 'Cantidad de lóbulos', studyDepth: 'Profundidad', studyUneven: 'Desigualdad', grain: 'Grano', core: 'Definición', coreRadius: 'Tamaño', coreBlur: 'Blur', edgeSoft: 'Suavidad', edgeBlur: 'Blur propio', grainSize: 'Tamaño del grano', studyDensity: 'Poros hacia centro o borde' };
  for (const [key, title] of Object.entries(titulos)) row(key).querySelector('span').firstChild.nodeValue = title;
  row('studyLobes').title = 'En 0 se usa el contorno original'; row('edgeBlur').title = 'En 0 usa el blur general';
  row('size').title = 'Tamaño del dibujo dentro del área del elemento';
  el('geometry').append(...['elongation', 'separation', 'ringWidth', 'arc', 'irregularity', 'rotation', 'filaments', 'size'].map(row));
  grupo(el('geometry'), 'Rasgos de la colonia', ['detail', 'zones', 'fiberWeight', 'branchSpread', 'branchLength', 'branchDensity', 'branchForks', 'foldWidth', 'foldBreak', 'featureSize', 'featureX', 'featureY', 'focusCount', 'focusSpread', 'focusSize', 'focusX', 'focusY']);
  grupo(el('geometry'), 'Lóbulos', ['studyLobes', 'studyDepth', 'studyUneven']);
  el('material').append(...['opacity', 'blur', 'halo', 'grain', 'porosity'].map(row));
  grupo(el('material'), 'Núcleo', ['core', 'coreRadius', 'coreBlur']);
  grupo(el('material'), 'Periferia', ['edgeSoft', 'edgeBlur']);
  grupo(el('material'), 'Grano y poros', ['grainSize', 'grainCenter', 'studyDensity']);
  el('blend').closest('label').firstChild.nodeValue = 'Mezcla';
  el('material').querySelector('details').before(el('blend').closest('label'));
  el('geometry').querySelector('details').open = true;

  // ── Color: la paleta se aplica a la parada elegida ───────────
  const paradas = [...document.querySelectorAll('[data-parada]')], muestras = [...el('paletteSwatches').children];
  function syncColors() {
    for (const b of paradas) { b.firstChild.style.background = state[b.dataset.parada]; b.setAttribute('aria-pressed', b.dataset.parada === parada); }
    for (const b of muestras) b.setAttribute('aria-pressed', b.dataset.color === state[parada]);
    for (const b of el('fondos').children) b.setAttribute('aria-pressed', state.transparent ? b.dataset.color === '' : b.dataset.color === state.background);
  }
  for (const b of paradas) b.onclick = () => { parada = b.dataset.parada; syncColors(); };
  for (const b of muestras) b.onclick = () => { el(parada).value = b.dataset.color; el(parada).dispatchEvent(new Event('input', { bubbles: true })); syncColors(); };

  // Fondo: las mismas muestras que Micro, sobre el selector y la casilla existentes.
  for (const [color, nombre] of [...[...el('background').options].map(o => [o.value, o.textContent]), ['', 'Transparente']]) {
    const b = document.createElement('button'); b.title = nombre; b.setAttribute('aria-label', nombre); b.dataset.color = color;
    if (color) b.style.background = color; else b.className = 'transparente';
    b.onclick = () => {
      el('transparent').checked = !color; if (color) el('background').value = color;
      for (const id of ['background', 'transparent']) el(id).dispatchEvent(new Event('input', { bubbles: true })); syncColors();
    };
    el('fondos').append(b);
  }

  // ── Miniaturas ───────────────────────────────────────────────
  const pendientes = [...document.querySelectorAll('[data-preset]')];
  for (const b of pendientes) { const c = document.createElement('canvas'); c.width = c.height = 128; b.prepend(c); }
  // Trazos finos reforzados solo en la miniatura, para que se distingan a este tamaño.
  const ajusteMiniatura = { ring: { blur: 3, ringWidth: 12 }, arc: { blur: 3, ringWidth: 12 }, branching: { size: 95, detail: 100, filaments: 100, c1: '#dce642', blur: 6 }, cotton: { size: 90 }, hairy: { size: 80, c1: '#6a983a' } };
  function miniatura() {
    const b = pendientes.shift(); if (!b) return;
    const name = b.dataset.preset, item = { style: { ...base, ...presets[name], seed: 125, blur: Math.max(10, presets[name].blur ?? base.blur), ...ajusteMiniatura[name] } };
    const image = sprite(item, 110), side = Math.min(image.width, 160);
    b.firstChild.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
    setTimeout(miniatura, 0);
  }
  setTimeout(miniatura, 200);

  // ── Estado visible ───────────────────────────────────────────
  const modo = () => el('microMode').getAttribute('aria-pressed') === 'true' ? 'micro' : mode;
  const mezcla = document.querySelector('#compositionTools .color-mix');
  function refresh() {
    const m = modo(), item = m === 'piece' ? active() : null, multi = m === 'piece' && boxSelectionIds.length > 1;
    const sel = m === 'single' ? 'shape' : multi ? 'multi' : item?.type ?? 'none', group = item && !multi ? groupFor(item) : null;
    const disponibles = sel === 'none' ? ['fondo'] : sel === 'multi' ? [] : [...(sel === 'text' ? ['texto'] : ['forma', 'color', 'textura']), ...(group ? ['grupo'] : []), ...(m === 'single' ? ['fondo'] : [])];
    const vista = disponibles.includes(insp) ? insp : disponibles[0] ?? 'nada';
    Object.assign(body.dataset, { ventana, modo: m, sel, panel, insp: vista });
    for (const b of document.querySelectorAll('[data-insp-tab]')) { b.hidden = !disponibles.includes(b.dataset.inspTab); b.setAttribute('aria-selected', b.dataset.inspTab === vista); }
    for (const b of document.querySelectorAll('[data-panel-tab]')) b.setAttribute('aria-selected', b.dataset.panelTab === panel);
    el('inspTabs').hidden = disponibles.length < 2;
    el('toCanvas').hidden = m !== 'piece' || sel === 'none';
    const forma = el('shape').selectedOptions[0]?.textContent;
    el('inspName').textContent = m === 'single' ? forma : multi ? `${boxSelectionIds.length} elementos` : item ? (item.type === 'text' ? item.text : item.name) : 'Lienzo';
    if (m === 'single') el('name').textContent = `Elemento / ${forma}`;
    // El panel de la palabra acompaña a la ventana Palabra o a la palabra elegida en Composición.
    const enPalabra = m === 'piece' && ventana === 'palabra', panelPalabra = el('colonyTextPanel'), lugar = enPalabra ? el('wordTools') : group?.colonyText ? el('groupTools') : null;
    el('panelTitulo').textContent = enPalabra ? 'Palabra' : { piece: 'Composición', single: 'Elemento', micro: 'Micro' }[m];
    panelPalabra.hidden = !lugar; if (lugar && panelPalabra.parentElement !== lugar) lugar === el('groupTools') ? el('groupName').after(panelPalabra) : lugar.append(panelPalabra);
    if (enPalabra !== panelPalabra.contains(mezcla)) enPalabra ? row('ctColor').after(mezcla) : el('newPiece').before(mezcla);
    for (const [id, v] of [['pieceMode', m === 'piece' && !enPalabra], ['wordMode', enPalabra]]) if (el(id).getAttribute('aria-pressed') !== String(v)) el(id).setAttribute('aria-pressed', v);
    for (const b of document.querySelectorAll('[data-preset]')) b.setAttribute('aria-pressed', m === 'single' && b.dataset.preset === current);
    el('undo').disabled = pasos.length < 2; el('redo').disabled = !rehacer.length;
    syncColors();
  }
  for (const b of document.querySelectorAll('[data-insp-tab]')) b.onclick = () => { insp = b.dataset.inspTab; refresh(); el('editPanel').scrollTop = 0; };
  for (const b of document.querySelectorAll('[data-panel-tab]')) b.onclick = () => { panel = b.dataset.panelTab; refresh(); el('creationPanel').scrollTop = 0; };
  el('toCanvas').onclick = () => select(null);
  el('shape').addEventListener('input', refresh);

  // ── Deshacer y rehacer (Composición) ─────────────────────────
  const pasos = [], rehacer = []; let espera = 0, apretado = false, origen = null;
  // Elegir una forma copia el fondo a su estilo; eso no cuenta como cambio.
  const limpios = () => items.map(i => i.style ? { ...i, style: { ...i.style, transparent: true, background: paper.background } } : i);
  const foto = () => JSON.stringify({ items: limpios(), groups, paper, density, colorWeights, compositionLogic, origen, format, customRatio, manualViewWidth, sceneSeed, bandAngle, bandPosition, structureScale, structureAir });
  function registrar() {
    clearTimeout(espera); if (modo() !== 'piece' || inlineEditingId !== null) return;
    if (apretado) { anotar(); return; }
    paper.background = state.background; paper.transparent = state.transparent; // el lienzo los copia recién al dibujar
    const f = foto(); if (f === pasos.at(-1)) return;
    dibujarCapas();
    pasos.push(f); if (pasos.length > 40) pasos.shift(); rehacer.length = 0; refresh();
  }
  function anotar() { clearTimeout(espera); espera = setTimeout(registrar, 250); }
  function aplicar(f) {
    ({ items, groups, paper, density, colorWeights, compositionLogic, origen, format, customRatio, manualViewWidth, sceneSeed, bandAngle, bandPosition, structureScale, structureAir } = JSON.parse(f));
    // Las piezas restauradas pueden tener identificadores mayores que el contador actual.
    idCounter = Math.max(idCounter, ...items.map(i => i.id)); groupCounter = Math.max(groupCounter, ...groups.map(g => g.id));
    pieceBaseline = null; el('format').value = format; el('compositionLogic').value = compositionLogic; el('density').value = density; el('densityValue').value = density; syncColorMixInputs();
    for (const [id, v] of [['structureScale', structureScale], ['structureAir', structureAir]]) { el(id).value = v; el(id + 'Value').value = v + '%'; }
    syncBand(); select(items.some(i => i.id === selected) ? selected : null); fit(); refresh();
  }
  function deshacer() { registrar(); if (modo() !== 'piece' || pasos.length < 2) return; rehacer.push(pasos.pop()); aplicar(pasos.at(-1)); }
  function volver() { registrar(); if (modo() !== 'piece' || !rehacer.length) return; const f = rehacer.pop(); pasos.push(f); aplicar(f); }
  el('undo').onclick = deshacer; el('redo').onclick = volver;
  window.addEventListener('pointerdown', () => { apretado = true; }, true);
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, () => { apretado = false; }, true);

  // ── Ventana Palabra ──────────────────────────────────────────
  // Composición y Palabra tienen escena e historial propios: cambiar de ventana guarda una y trae la otra.
  const escenas = {};
  function cambiarEscena(destino) {
    if (ventana === destino) return;
    registrar(); escenas[ventana] = { foto: foto(), pasos: [...pasos], rehacer: [...rehacer] };
    const e = escenas[destino]; ventana = destino; mode = 'piece'; insp = 'forma'; selected = null; boxSelectionIds = [];
    pasos.splice(0, Infinity, ...e?.pasos ?? []); rehacer.splice(0, Infinity, ...e?.rehacer ?? []);
    if (e) { aplicar(e.foto); return; }
    items = []; groups = []; origen = null; format = 'landscape'; manualViewWidth = null; pieceBaseline = null;
    structureScale = structureAir = 100; bandAngle = bandPosition = 0; paper = { ...paper };
    aplicar(foto());
  }
  function abrirVentana(destino) {
    cambiarEscena(destino);
    if (destino === 'palabra' && !items.length) { mode = 'piece'; buildColonyText(false); if (items.length) select(null); status(''); }
    if (items.length || destino === 'piece') setMode('piece'); else { mode = 'piece'; items = []; select(null); }
    refresh(); fit(); schedule();
  }
  el('microMode').after(el('wordMode'));
  el('pieceMode').onclick = () => abrirVentana('piece');
  el('wordMode').onclick = () => abrirVentana('palabra');
  // Mientras se escribe se respetan el cursor y los espacios; con una sola palabra no queda ninguna colonia elegida.
  const palabraAnterior = palabraEnVivo; palabraEnVivo = function () {
    const campo = el('colonyWord'), texto = campo.value, cursor = campo.selectionStart; palabraAnterior();
    if (ventana === 'palabra' && groups.filter(g => g.colonyText).length < 2) select(null);
    if (campo.value !== texto) campo.value = texto; if (document.activeElement === campo) campo.setSelectionRange(cursor, cursor);
    if (el('status').textContent.startsWith('Palabra creada')) status('');
  };
  el('wordToPiece').onclick = () => {
    if (!items.length) return; const copia = JSON.parse(JSON.stringify({ items, groups })), alto = ratio(); cambiarEscena('piece');
    if (items.length + copia.items.length > 1200) { cambiarEscena('palabra'); status('La composición admite hasta 1200 elementos.'); return; }
    const ids = new Map(), y = v => .5 + (v - .5) * alto / ratio();
    for (const i of copia.items) { ids.set(i.id, ++idCounter); i.id = idCounter; i.y = y(i.y); items.push(i); }
    for (const g of copia.groups) { g.id = ++groupCounter; g.cy = y(g.cy); g.memberIds = g.memberIds.map(id => ids.get(id)); groups.push(g); }
    pieceBaseline = null; insp = 'grupo'; setMode('piece'); select(copia.items[0].id); fit(); status('Palabra sumada a la composición.');
  };
  // Cada receta se abre en la ventana donde se guardó.
  const abrirReceta = el('file').onchange; el('file').onchange = async () => {
    try { const r = JSON.parse(await el('file').files[0].text()); if (r.version === 2 && Array.isArray(r.items)) cambiarEscena(r.ventana === 'palabra' ? 'palabra' : 'piece'); } catch { /* el error lo informa la función original */ }
    await abrirReceta(); refresh();
  };

  // ── Enlaces con las funciones existentes ─────────────────────
  const selectAnterior = select; select = function (...a) { selectAnterior(...a); refresh(); };
  const scheduleAnterior = schedule; schedule = function () { scheduleAnterior(); anotar(); };
  const listAnterior = list; list = function () { listAnterior(); pintarCapas(); };
  const syncAnterior = sync; sync = function () { syncAnterior(); mode === 'single' ? refresh() : syncColors(); };
  new MutationObserver(() => { refresh(); fit(); schedule(); }).observe(el('pieceMode').parentElement, { attributes: true, attributeFilter: ['aria-pressed'], subtree: true });

  // Mensajes: aparecen sobre el lienzo y se retiran solos.
  let aviso = 0; const estado = el('status');
  new MutationObserver(() => { clearTimeout(aviso); estado.classList.remove('oculto'); aviso = setTimeout(() => estado.classList.add('oculto'), 3500); }).observe(estado, { childList: true, characterData: true, subtree: true });
  for (const id of ['export', 'exportMp4', 'exportWeb']) el(id).addEventListener('click', () => el('exportMenu').hidePopover());
  // Micro intercepta estos botones en la ventana; el menú se cierra igual.
  window.addEventListener('click', e => { if (e.target.closest?.('#export,#exportWeb') && el('exportMenu').matches(':popover-open')) el('exportMenu').hidePopover(); }, true);

  // ── Generar: los ajustes se aplican en vivo ──────────────────
  // Cada pieza recuerda de qué ajuste salió. La misma semilla e identificadores
  // conservan la distribución mientras se mueve un control.
  function huella() { let h = 0; const t = JSON.stringify([limpios(), groups]); for (let i = 0; i < t.length; i++) h = Math.imul(h, 31) + t.charCodeAt(i) | 0; return h; }
  function producir(tipo, previo) {
    const o = previo ?? { seed: Math.floor(Math.random() * 1e9), id: idCounter, grupo: groupCounter }, vista = previo && { paper, format, manualViewWidth, customRatio };
    semillaFija = o.seed; idCounter = o.id; groupCounter = o.grupo;
    try { tipo === 'ambar' ? generateAmberPlate() : generate(); } finally { semillaFija = null; }
    if (vista) { ({ paper, format, manualViewWidth, customRatio } = vista); el('format').value = format; select(null); fit(); }
    origen = { tipo, seed: o.seed, id: o.id, grupo: o.grupo, huella: huella() }; status('');
  }
  let pendiente = '', cuadro = 0;
  function enVivo(que) { if (pendiente !== 'regenerar') pendiente = que; if (!cuadro) cuadro = setTimeout(actualizar, 16); }
  function actualizar() {
    const que = pendiente; cuadro = 0; pendiente = ''; if (modo() !== 'piece') return;
    if (ventana === 'palabra') { palabraEnVivo(); return; }
    const intacta = origen?.huella === huella();
    // El color de una pieza editada o de un ejemplo se cambia sin rehacer la composición.
    if (que === 'color' && !(intacta && origen.tipo === 'estructura')) { applyColorMix(); pieceBaseline = null; select(selected); return; }
    const ambar = que === 'regenerar' && origen?.tipo === 'ambar' && !cambioEstructura; cambioEstructura = false;
    producir(ambar ? 'ambar' : 'estructura', origen?.seed !== undefined ? origen : undefined);
    if (!intacta) status('La pieza anterior se reemplazó. Ctrl+Z la recupera.');
    if (!ambar) marcar(null);
  }
  let cambioEstructura = false;
  el('compositionLogic').addEventListener('change', () => { cambioEstructura = true; enVivo('regenerar'); });
  el('density').addEventListener('input', () => enVivo('regenerar'));
  for (const id of ['mixGreen', 'mixYellow', 'mixRose']) el(id).addEventListener('input', () => enVivo('color'));
  el('newPiece').onclick = () => { producir('estructura'); marcar(null); };
  el('lacticPlate').onclick = () => producir('ambar');

  const ejemplos = [...document.querySelectorAll('.ejemplos button')], nota = el('ejemploNota');
  function marcar(b) {
    for (const o of ejemplos) o.setAttribute('aria-current', o === b);
    nota.hidden = !b; if (b) { nota.textContent = b.dataset.nota; b.parentElement.after(nota); }
  }
  for (const b of ejemplos) b.addEventListener('click', () => { marcar(b); if (b.id !== 'lacticPlate') origen = { tipo: 'ejemplo', huella: huella() }; });

  // ── Capas con imagen ─────────────────────────────────────────
  // La lista nativa (#layers) queda oculta: guarda la selección que usan agrupar y el marco.
  const filas = new Map(), lista = el('layerList'), visibles = new Set(), dibujos = new Map(); let ancla = null;
  const observador = new IntersectionObserver(es => { for (const e of es) { e.isIntersecting ? visibles.add(e.target) : visibles.delete(e.target); } dibujarCapas(); }, { root: el('creationPanel'), rootMargin: '200px' });
  function dibujo(estilo) {
    const s = { ...estilo, transparent: true, opacity: 100, blend: 'source-over', background: '' }, key = JSON.stringify(s);
    if (dibujos.has(key)) return dibujos.get(key);
    const c = document.createElement('canvas'), previo = state, pad = Math.ceil(64 * Math.min(.35, texturePaddingFraction({ style: s })));
    state = { ...s, background: '#000000' }; try { singleRender(c, 64, pad); } finally { state = previo; }
    if (dibujos.size > 400) dibujos.clear(); dibujos.set(key, c); return c;
  }
  let tanda = 0;
  function dibujarCapas() { if (!tanda) tanda = setTimeout(() => {
    tanda = 0; const limite = performance.now() + 40;
    for (const fila of visibles) {
      const item = fila.item, c = fila.firstChild; if (!item?.style || c.tagName !== 'CANVAS') continue;
      const key = JSON.stringify(limpio(item.style)); if (fila.key === key) continue;
      if (performance.now() > limite) { dibujarCapas(); return; }
      const d = dibujo(item.style), g = c.getContext('2d'); g.clearRect(0, 0, 80, 80); g.drawImage(d, 0, 0, 80, 80); fila.key = key;
    }
  }, 10); }
  const limpio = s => ({ ...s, transparent: true, background: '' });
  function pintarCapas() {
    const elegidas = new Set([...el('layers').selectedOptions].map(o => +o.value)), vivos = new Set(), porId = new Map(items.map(i => [i.id, i])); let previa = null, primera = null;
    for (const o of el('layers').options) {
      const id = +o.value, item = porId.get(id); vivos.add(id); let fila = filas.get(id);
      const etiqueta = item.type === 'text' ? 'B' : 'CANVAS';
      if (fila && fila.firstChild.tagName !== etiqueta) { fila.remove(); observador.unobserve(fila); visibles.delete(fila); fila = null; }
      if (!fila) {
        fila = document.createElement('button'); fila.className = 'capa'; fila.setAttribute('role', 'option'); fila.dataset.id = id;
        const imagen = document.createElement(etiqueta); if (item.type === 'text') imagen.textContent = 'Aa'; else imagen.width = imagen.height = 80;
        fila.append(imagen, document.createElement('span')); filas.set(id, fila); observador.observe(fila);
      }
      fila.item = item; const texto = item.type === 'text' ? item.text : o.textContent.replace(/^\d+ · /, '');
      if (fila.lastChild.textContent !== texto) fila.lastChild.textContent = fila.title = texto;
      const elegida = elegidas.has(id); if (elegida && !primera) primera = fila;
      if (fila.getAttribute('aria-selected') !== String(elegida)) fila.setAttribute('aria-selected', elegida);
      if (previa ? previa.nextSibling !== fila : lista.firstChild !== fila) previa ? previa.after(fila) : lista.prepend(fila);
      previa = fila;
    }
    for (const [id, fila] of filas) if (!vivos.has(id)) { observador.unobserve(fila); visibles.delete(fila); fila.remove(); filas.delete(id); }
    if (primera && panel === 'capas' && !lista.contains(document.activeElement)) primera.scrollIntoView({ block: 'nearest' });
    dibujarCapas();
  }
  function elegirCapas(ids) { const s = new Set(ids); for (const o of el('layers').options) o.selected = s.has(+o.value); el('layers').onchange(); }
  lista.addEventListener('click', e => {
    const fila = e.target.closest('.capa'); if (!fila) return; const id = +fila.dataset.id, orden = [...el('layers').options].map(o => +o.value), ya = [...el('layers').selectedOptions].map(o => +o.value);
    if (e.shiftKey && orden.includes(ancla)) { const [a, b] = [orden.indexOf(ancla), orden.indexOf(id)].sort((x, y) => x - y); elegirCapas(orden.slice(a, b + 1)); return; }
    ancla = id; elegirCapas(e.ctrlKey || e.metaKey ? (ya.includes(id) ? ya.filter(x => x !== id) : [...ya, id]) : [id]);
  });
  lista.addEventListener('keydown', e => {
    const paso = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key], otra = paso && document.activeElement[paso]; if (!paso) return;
    e.preventDefault(); if (otra) { otra.focus(); otra.click(); }
  });

  // ── Atajos ───────────────────────────────────────────────────
  document.addEventListener('keydown', e => {
    if (modo() !== 'piece' || document.querySelector(':popover-open')) return;
    const t = e.target, escribe = t.matches('input:not([type=range],[type=checkbox])'), key = e.key.toLowerCase();
    if (escribe) return;
    if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); e.shiftKey ? volver() : deshacer(); }
    else if ((e.ctrlKey || e.metaKey) && key === 'y') { e.preventDefault(); volver(); }
    else if ((e.ctrlKey || e.metaKey) && key === 'd' && boxSelectionIds.length < 2 && active()) { e.preventDefault(); el('duplicate').click(); }
    else if ((key === 'delete' || key === 'backspace') && active()) { e.preventDefault(); el('delete').click(); }
    else if (key === 'escape' && active()) select(null);
  });

  // El lienzo se ajusta cuando cambia el espacio disponible (línea de tiempo, modo o ventana).
  new ResizeObserver(() => fit()).observe(document.querySelector('.workspace'));

  producir('estructura'); estado.textContent = ''; refresh(); fit(); schedule();
})();
