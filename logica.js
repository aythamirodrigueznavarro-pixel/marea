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
    peso: ['weight', 'peso'],
    zona: ['zona_rapida'], zonaL: ['zona_lenta'], dedo: ['dedo'], ejercicio: ['ejercicio'], plato: ['plato'], grasa: ['comida_grasa']
  };
  const norm = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  L.fecha = (f, h) => {
    let s = (f + ' ' + (h || '')).trim();
    const ap = /\s*([ap])\.?\s?m\.?$/i.exec(s); if (ap) s = s.slice(0, ap.index);
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T]*(\d{1,2})?:?(\d{2})?(?::\d{2})?/);
    let y, mo, d, H, M;
    if (m) [, y, mo, d, H, M] = m;
    else {
      m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})[ ,]*(\d{1,2})?:?(\d{2})?/);
      if (!m) return null;
      [, d, mo, y, H, M] = m;
    }
    if (ap) { if (!(H >= 1 && H <= 12)) return null; H = +H % 12 + (ap[1].toLowerCase() === 'p' ? 12 : 0); }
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
      // Columnas propias de Marea: solo se añaden si traen algo.
      for (const k of ['zona', 'zonaL', 'dedo', 'plato']) if (get(k)) reg[k] = get(k).replace(/^'(?=[=+\-@])/, '');
      if (pos('ejercicio')) reg.ejercicio = pos('ejercicio');
      if (get('grasa') === 'si') reg.grasa = true;
      if (reg.glucosa || reg.hc || reg.rapida || reg.lenta || reg.peso || reg.nota || reg.ejercicio) registros.push(reg); else saltadas++;
    }
    return { registros, saltadas, columnas: Object.keys(idx) };
  };

  // Hay una lenta sin apuntar si ya pasó su hora (hace menos de 12 h) y no consta desde 6 h antes.
  L.lentaPendiente = (hora, registros, ahora) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hora || ''); if (!m) return false;
    const d = new Date(ahora); d.setHours(+m[1], +m[2], 0, 0);
    if (d.getTime() >= ahora) d.setDate(d.getDate() - 1);
    const s = d.getTime();
    return ahora - s < 12 * 36e5 && !registros.some(r => r.lenta && r.t >= s - 6 * 36e5 && r.t <= ahora);
  };

  // Lo dicho o escrito en una frase → campos del registro. No adivina: lo dudoso se deja vacío y se avisa.
  L.dictado = texto => {
    const palabras = { cero: 0, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, treinta: 30 };
    let s = ' ' + String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + ' ';
    s = s.replace(/[a-z]+/g, w => Object.hasOwn(palabras, w) ? String(palabras[w]) : w)
      .replace(/(\d),(\d)/g, '$1.$2').replace(/[,;.](?!\d)/g, ' | ')
      .replace(/(\d+) (racion(?:es)?) y media/g, (_, a, r) => `${+a + .5} ${r}`).replace(/media racion/g, '0.5 racion');
    const out = { dudas: [] };
    const N = '(\\d+(?:\\.\\d+)?)';
    const coger = (re, f) => { const m = s.match(new RegExp(re)); if (!m) return null; s = s.replace(m[0], ' | '); return f ? f(m) : +m[1]; };
    const g = coger(`(?:glucosa|azucar|glucemia)(?: (?:en|de|a|esta en|tengo en))? ${N}`) ?? coger(`${N} de (?:glucosa|azucar|glucemia)`) ?? coger(`(?:estoy|tengo) (?:en|a) ${N}(?! ?(?:unidades|u |racion|gramos|min|de ))`);
    if (g != null) g >= 20 && g <= 600 ? out.glucosa = Math.round(g) : out.dudas.push('glucosa');
    const min = coger(`${N} (?:minutos|min) (?:de )?(?:ejercicio|entreno|entrenamiento|entrenando|deporte|correr|corriendo|carrera|bici|gimnasio|pesas|padel|natacion|nadando|caminar|caminando|andando|futbol)`)
      ?? coger(`${N} horas? (?:de )?(?:ejercicio|entreno|entrenamiento|entrenando|deporte|correr|corriendo|carrera|bici|gimnasio|pesas|padel|natacion|nadando|caminar|caminando|andando|futbol)`, m => +m[1] * 60);
    if (min != null) out.ejercicio = Math.round(min);
    const gr = coger(`${N} (?:gramos|gr|g) de (?:hidratos|carbohidratos|hc)(?: de carbono)?`);
    const rac = coger(`${N} racion(?:es)?`) ?? (gr != null ? gr / 10 : null);
    if (rac != null) rac <= 40 ? out.hc = Math.round(rac * 10) / 10 : out.dudas.push('raciones');
    if (/no (?:me )?(?:he |voy a )?(?:puesto|pinchado|puse|pinche|pongo|ponerme|pincharme)/.test(s)) out.dudas.push('insulina');
    else for (const [k, nombres, max] of [['rapida', '(?:rapida|novorapid|humalog|fiasp|apidra)', 40], ['lenta', '(?:lenta|basal|toujeo|lantus|tresiba|levemir|abasaglar)', 80]]) {
      const v = coger(`${N} (?:(?:unidades|u) )?de (?:la )?(?:insulina )?${nombres}`) ?? coger(`${N} (?:unidades|u) ${nombres}`)
        ?? coger(`${nombres} (?:de |: )?${N}(?! ?(?:racion|gramos|min|de ))`) ?? coger(`${N} ${nombres}`);
      if (v == null) { if (new RegExp(nombres).test(s)) out.dudas.push(k); continue; }
      Number.isInteger(v) && v > 0 && v <= max ? out[k] = v : out.dudas.push(k);
    }
    const momentos = [['antes (?:del |de )?desayun', 'Antes del desayuno'], ['despues (?:del |de )?desayun', 'Después del desayuno'], ['antes (?:de la |de )?(?:comida|comer|almuerzo)', 'Antes de la comida'], ['despues (?:de la |de )?(?:comida|comer|almuerzo)', 'Después de la comida'],
      ['antes (?:de la |de )?cena', 'Antes de la cena'], ['despues (?:de la |de )?cena', 'Después de la cena'], ['antes (?:del |de )?(?:ejercicio|entren)', 'Antes del ejercicio'], ['despues (?:del |de )?(?:ejercicio|entren)', 'Después del ejercicio'], ['antes de (?:acostar|dormir)', 'Antes de acostarse'],
      ['ayunas', 'En ayunas'], ['desayun', 'Desayuno'], ['(?:comida|comiendo|almuerzo|almorzando|he comido)', 'Comida'], ['(?:cena|cenando|cene)', 'Cena']];
    const m = momentos.find(([re]) => new RegExp(re).test(' ' + String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
    if (m) out.momento = m[1];
    return out;
  };
  L.clave = r => [Math.floor(r.t / 6e4), r.glucosa || '', r.hc || '', r.rapida || '', r.lenta || ''].join('|');
  // Las cifras llegadas como texto se convierten; si una no se entiende, el archivo no vale.
  L.normalizar = r => {
    const o = { ...r };
    for (const k of ['glucosa', 'hc', 'rapida', 'lenta', 'peso', 'ejercicio']) {
      if (typeof o[k] !== 'string') continue;
      const s = o[k].trim();
      if (s && !/^\d+([.,]\d+)?$/.test(s)) throw new Error('cifra no válida en ' + k);
      o[k] = s ? +s.replace(',', '.') : null;
    }
    return o;
  };
  L.fundir = (actuales, nuevos) => {
    const vistos = new Map(), ids = new Set(actuales.map(r => r.id)), out = actuales.slice(); let n = 0;
    const ver = r => { const k = L.clave(r); if (!vistos.has(k)) vistos.set(k, []); vistos.get(k).push(r); };
    const repetido = r => (vistos.get(L.clave(r)) || []).some(o => ['nota', 'ejercicio', 'peso'].every(c => !o[c] || !r[c] || o[c] === r[c]));
    actuales.forEach(ver);
    for (const bruto of nuevos) {
      const r = L.normalizar(bruto);
      if (r.id && ids.has(r.id)) continue; // ya está: manda el del móvil
      if (!repetido(r)) { const id = r.id || L.id(); ver(r); ids.add(id); out.push({ ...r, id }); n++; }
    }
    return { lista: out.sort((a, b) => b.t - a.t), nuevos: n };
  };
  // Posibles repetidos: a menos de 10 min, sin cifras contradictorias y uno no aporta nada que el otro no tenga. Nunca borra solo.
  const CIFRAS = ['glucosa', 'hc', 'rapida', 'lenta'], EXTRAS = ['peso', 'ejercicio', 'nota', 'zona', 'zonaL', 'dedo', 'plato', 'grasa'];
  L.repetidos = lista => {
    const l = lista.slice().sort((a, b) => b.t - a.t), out = [], fuera = new Set();
    const lleno = v => v !== null && v !== undefined && v !== '' && v !== false;
    const dentroDe = (a, b) => CIFRAS.concat(EXTRAS).every(k => !lleno(a[k]) || a[k] === b[k]);
    for (let i = 0; i < l.length; i++) {
      for (let j = i + 1; j < l.length && l[i].t - l[j].t <= 10 * 6e4; j++) {
        const a = l[i], b = l[j];
        if (fuera.has(a.id) || fuera.has(b.id) || !CIFRAS.some(k => lleno(a[k]) && a[k] === b[k])) continue;
        const sobra = dentroDe(a, b) ? a : dentroDe(b, a) ? b : null;
        if (!sobra) continue;
        fuera.add(sobra.id); out.push({ sobra, queda: sobra === a ? b : a });
      }
    }
    return out;
  };
  L.id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  L.resumen = (lista, dias, ahora, bajo, alto) => {
    const v = lista.filter(r => r.glucosa && r.t > ahora - dias * 864e5 && r.t <= ahora).map(r => r.glucosa);
    if (!v.length) return null;
    const media = v.reduce((a, b) => a + b, 0) / v.length;
    return { n: v.length, media: Math.round(media), enRango: Math.round(100 * v.filter(x => x >= bajo && x <= alto).length / v.length), min: Math.min(...v), max: Math.max(...v) };
  };

  L.aCSV = lista => ['fecha;hora;momento;glucosa;raciones;rapida;lenta;zona_rapida;zona_lenta;dedo;peso;nota;ejercicio;plato;comida_grasa', ...lista.map(r => {
    const d = new Date(r.t), p = n => String(n).padStart(2, '0');
    const dec = x => typeof x === 'number' ? String(x).replace('.', ',') : x;
    const esc = x => { let s = String(x ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [`${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`, `${p(d.getHours())}:${p(d.getMinutes())}`, r.momento, ...[r.glucosa, r.hc, r.rapida, r.lenta].map(dec), r.zona, r.zonaL, r.dedo, dec(r.peso), r.nota, dec(r.ejercicio), r.plato, r.grasa ? 'si' : ''].map(esc).join(';');
  })].join('\n');

  // Respuesta del servidor propio con la última lectura del Libre.
  L.lectura = (j, ahora) => {
    if (!j || !j.ok) return { fallo: (j && j.fallo) || 'sin lectura' };
    const v = Math.round(+j.mgdl), t = Date.parse(j.hora), min = Math.round((ahora - t) / 60000);
    if (!(v >= 20 && v <= 600) || !Number.isFinite(t) || min < -5) return { fallo: 'lectura no válida' };
    if (min > 15) return { fallo: `la última lectura es de hace ${min} min` };
    return { v, t, min: Math.max(0, min), flecha: ['', '↓', '↘', '→', '↗', '↑'][j.tendencia] || '' };
  };

  // Curva guardada [t, mg/dL] más las lecturas nuevas (la de ahora y las 12 h que guarda el sensor).
  // Rellena los ratos con la app cerrada sin repetir lo que ya había (menos de 2 min de diferencia).
  L.unirCurva = (curva, nuevas, ahora) => {
    const r = (curva || []).filter(p => p[0] > ahora - 30 * 864e5);
    for (const [t, v] of nuevas || [])
      if (v >= 20 && v <= 600 && t > ahora - 30 * 864e5 && t < ahora + 3e5 && !r.some(p => Math.abs(p[0] - t) < 12e4)) r.push([t, Math.round(v)]);
    return r.sort((a, b) => a[0] - b[0]);
  };

  // Estadística del diario en un periodo de N días que termina en «ahora».
  L.estadistica = (lista, dias, ahora, bajo, alto) => {
    const r = lista.filter(x => x.t > ahora - dias * 864e5 && x.t <= ahora), g = r.filter(x => x.glucosa).map(x => x.glucosa);
    const media = g.length ? g.reduce((a, b) => a + b, 0) / g.length : null;
    const dt = g.length > 1 ? Math.sqrt(g.reduce((a, v) => a + (v - media) ** 2, 0) / (g.length - 1)) : null;
    // Muy baja < 54 y muy alta > 250; baja y alta según los ajustes.
    const rangos = [0, 0, 0, 0, 0];
    for (const v of g) rangos[v < Math.min(54, bajo) ? 0 : v < bajo ? 1 : v <= alto ? 2 : v <= Math.max(250, alto) ? 3 : 4]++;
    const porDia = {};
    for (const x of r) {
      const d = new Date(x.t), k = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const o = porDia[k] ??= { t: k, rapida: 0, lenta: 0, hc: 0 };
      o.rapida += x.rapida || 0; o.lenta += x.lenta || 0; o.hc += x.hc || 0;
    }
    const diario = Object.values(porDia).sort((a, b) => a.t - b.t);
    const mediaDe = k => { const v = diario.filter(d => d[k] > 0); return v.length ? v.reduce((a, d) => a + d[k], 0) / v.length : null; };
    const cat = {};
    for (const x of r) if (x.glucosa) { const c = cat[x.momento || 'Sin momento'] ??= { n: 0, s: 0 }; c.n++; c.s += x.glucosa; }
    return {
      registros: r.length, n: g.length, media, dt, cv: dt && 100 * dt / media,
      hba1c: media && (media + 46.7) / 28.7, min: g.length ? Math.min(...g) : null, max: g.length ? Math.max(...g) : null,
      rangos, diario, rapida: mediaDe('rapida'), lenta: mediaDe('lenta'), hc: mediaDe('hc'),
      momentos: Object.entries(cat).map(([m, c]) => ({ m, n: c.n, media: Math.round(c.s / c.n) })).sort((a, b) => b.n - a.n),
      pesos: r.filter(x => x.peso).map(x => ({ t: x.t, v: x.peso })).sort((a, b) => a.t - b.t)
    };
  };
  // Perfil del día: para cada franja de 2 horas, mediana y percentiles 10 y 90.
  L.perfil = (lista, dias, ahora) => {
    const f = Array.from({ length: 12 }, () => []);
    for (const x of lista) if (x.glucosa && x.t > ahora - dias * 864e5 && x.t <= ahora) f[Math.floor(new Date(x.t).getHours() / 2)].push(x.glucosa);
    const q = (v, p) => { const i = (v.length - 1) * p, a = Math.floor(i); return v[a] + (v[Math.ceil(i)] - v[a]) * (i - a); };
    return f.map((v, i) => { v.sort((a, b) => a - b); return v.length ? { h: i * 2, n: v.length, p10: q(v, .1), p50: q(v, .5), p90: q(v, .9) } : null; });
  };

  if (typeof module !== 'undefined') module.exports = L; else g.L = L;
})(this);
