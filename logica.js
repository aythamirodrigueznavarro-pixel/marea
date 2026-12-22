// Funciones sin pantalla: se usan en la app y en las pruebas. No contienen datos personales.
(function (g) {
  const L = {};
  L.num = s => { const n = parseFloat(String(s ?? '').trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };

  L.parseCSV = text => {
    text = text.replace(/^\uFEFF/, '');
    const head = text.split(/\r?\n/).slice(0, 5).join('\n');
    const sep = [';', ',', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  };

  // Nombres posibles de cada columna; se ajustarán al ver la cabecera real de la exportación.
  const COLS = {
    fecha: ['datetime', 'date', 'fecha', 'fechahora', 'time stamp', 'timestamp'],
    hora: ['time', 'hora'],
    glucosa: ['glucose', 'glucemia', 'glucosa', 'bg'],
    hc: ['carbs', 'hc', 'carbohydrates', 'hidratos', 'raciones'],
    rapida: ['carb_bolus', 'bolus', 'rapida', 'fast insulin', 'bolo'],
    correccion: ['correction_bolus', 'correction', 'correccion'],
    lenta: ['basal', 'lenta', 'long insulin'],
    nota: ['notes', 'note', 'comment', 'comentarios', 'nota'],
    momento: ['category', 'categoria', 'momento'],
    peso: ['weight', 'peso']
  };
  const norm = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  L.fecha = (f, h) => {
    const s = (f + ' ' + (h || '')).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T]*(\d{1,2})?:?(\d{2})?/);
    let y, mo, d, H, M;
    if (m) [, y, mo, d, H, M] = m;
    else {
      m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})[ ,]*(\d{1,2})?:?(\d{2})?/);
      if (!m) return null;
      [, d, mo, y, H, M] = m;
    }
    const t = new Date(+y, mo - 1, +d, +(H || 0), +(M || 0));
    return t.getMonth() === mo - 1 && t.getDate() === +d ? t.getTime() : null;
  };

  // Exportación de Diabetes:M: glucosa en mmol/L e hidratos en gramos, sea cual sea la unidad que muestre su pantalla.
  // Categorías 9, 11, 12 y 13 comprobadas contra la app; las demás, deducidas por la hora habitual.
  const CATDM = { 1: 'Antes del desayuno', 2: 'Después del desayuno', 3: 'Antes de la comida', 4: 'Después de la comida', 5: 'Antes de la cena', 6: 'Después de la cena', 7: 'Antes de acostarse', 8: 'Tentempié', 9: 'En ayunas', 11: 'Desayuno', 12: 'Comida', 13: 'Cena' };
  function diabetesM(rows, h) {
    const H = rows[h].map(s => s.trim()), registros = []; let saltadas = 0;
    for (const r of rows.slice(h + 1)) {
      const get = k => (r[H.indexOf(k)] ?? '').trim();
      const pos = k => { const n = L.num(get(k)); return n > 0 ? n : null; };
      const t = L.fecha(get('DateTimeFormatted'));
      if (t === null) { saltadas++; continue; }
      const mmol = pos('glucose'), g = pos('carbs');
      const rap = (pos('carb_bolus') || 0) + (pos('correction_bolus') || 0) + (pos('extended_bolus') || 0);
      // Se conserva la fila original (sin vacíos) para no perder nada, p. ej. el código de la zona de pinchazo.
      const orig = {}; H.forEach((k, i) => { const v = (r[i] ?? '').trim(); if (v && !/^(-1|0|0\.0+|false)$/.test(v)) orig[k] = v; });
      registros.push({ t, momento: CATDM[get('category')] || 'Otro', glucosa: mmol && Math.round(mmol * 18.0182), hc: g && Math.round(g * 10) / 100, rapida: rap || null, lenta: pos('basal'), peso: pos('weight_entry'), ejercicio: pos('exercise_duration'), nota: get('notes'), orig });
    }
    return { registros, saltadas, columnas: H };
  }

  L.importar = (text, hcEnGramos) => {
    const rows = L.parseCSV(text);
    const dm = rows.slice(0, 6).findIndex(r => r.some(x => x.trim() === 'DateTimeFormatted'));
    if (dm >= 0) return diabetesM(rows, dm);
    let h = -1, idx = {};
    for (let i = 0; i < Math.min(rows.length, 6) && h < 0; i++) {
      const names = rows[i].map(norm), found = {};
      for (const k in COLS) { const j = names.findIndex(n => COLS[k].includes(n)); if (j >= 0) found[k] = j; }
      if (found.fecha >= 0 && Object.keys(found).length > 1) { h = i; idx = found; }
    }
    if (h < 0) return { error: 'No reconozco las columnas', cabecera: rows[0] || [], registros: [] };
    const registros = []; let saltadas = 0;
    for (const r of rows.slice(h + 1)) {
      const get = k => idx[k] >= 0 ? (r[idx[k]] ?? '').trim() : '';
      const t = L.fecha(get('fecha'), get('hora'));
      if (t === null) { saltadas++; continue; }
      const pos = k => { const n = L.num(get(k)); return n > 0 ? n : null; };
      let hc = pos('hc'); if (hc && hcEnGramos) hc = Math.round(hc) / 10;
      const rap = (pos('rapida') || 0) + (pos('correccion') || 0);
      const reg = { t, momento: get('momento') && !/^\d+$/.test(get('momento')) ? get('momento') : '', glucosa: pos('glucosa'), hc, rapida: rap || null, lenta: pos('lenta'), peso: pos('peso'), nota: get('nota') };
      if (reg.glucosa || reg.hc || reg.rapida || reg.lenta || reg.peso || reg.nota) registros.push(reg); else saltadas++;
    }
    return { registros, saltadas, columnas: Object.keys(idx) };
  };

  L.clave = r => [r.t, r.glucosa || '', r.hc || '', r.rapida || '', r.lenta || ''].join('|');
  L.fundir = (actuales, nuevos) => {
    const vistos = new Set(actuales.map(L.clave)), out = actuales.slice(); let n = 0;
    for (const r of nuevos) if (!vistos.has(L.clave(r))) { vistos.add(L.clave(r)); out.push({ ...r, id: r.id || L.id() }); n++; }
    return { lista: out.sort((a, b) => b.t - a.t), nuevos: n };
  };
  L.id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  L.resumen = (lista, dias, ahora, bajo, alto) => {
    const v = lista.filter(r => r.glucosa && r.t > ahora - dias * 864e5 && r.t <= ahora).map(r => r.glucosa);
    if (!v.length) return null;
    const media = v.reduce((a, b) => a + b, 0) / v.length;
    return { n: v.length, media: Math.round(media), enRango: Math.round(100 * v.filter(x => x >= bajo && x <= alto).length / v.length), min: Math.min(...v), max: Math.max(...v) };
  };

  L.aCSV = lista => ['fecha;hora;momento;glucosa;raciones;rapida;lenta;zona;dedo;peso;nota', ...lista.map(r => {
    const d = new Date(r.t), p = n => String(n).padStart(2, '0');
    const esc = x => { let s = String(x ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [`${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`, `${p(d.getHours())}:${p(d.getMinutes())}`, r.momento, r.glucosa, r.hc, r.rapida, r.lenta, r.zona, r.dedo, r.peso, r.nota].map(esc).join(';');
  })].join('\n');

  // Respuesta del servidor propio con la última lectura del Libre.
  L.lectura = (j, ahora) => {
    if (!j || !j.ok) return { fallo: (j && j.fallo) || 'sin lectura' };
    const v = Math.round(+j.mgdl), t = Date.parse(j.hora), min = Math.round((ahora - t) / 60000);
    if (!(v >= 20 && v <= 600) || !Number.isFinite(t) || min < -5) return { fallo: 'lectura no válida' };
    if (min > 15) return { fallo: `la última lectura es de hace ${min} min` };
    return { v, t, min: Math.max(0, min), flecha: ['', '↓', '↘', '→', '↗', '↑'][j.tendencia] || '' };
  };

  if (typeof module !== 'undefined') module.exports = L; else g.L = L;
})(this);
