// Última vez con un plato, hoja para la consulta, antes de conducir, caducidades, modo enfermo y noche tras ejercicio.
// Recordatorios generales: nunca proponen dosis ni dicen que algo sea seguro.
(function (g) {
  const V = {};
  const H = 36e5, D = 864e5;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const n1 = x => String(Math.round(x * 10) / 10).replace('.', ',');
  const fecha = t => new Date(t).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
  const lecturas = (registros, curva) => [...registros.filter(r => r.glucosa > 0).map(r => ({ t: r.t, v: +r.glucosa })), ...(curva || []).map(p => ({ t: p[0], v: p[1] }))];

  // Las tres últimas veces que se apuntó un plato y qué pasó de 1 a 3 horas después.
  // Comidas parecidas: el mismo plato guardado, o las mismas palabras de comida en el plato o la nota.
  const RELLENO = new Set('glucosa azucar rapida lenta unidades unidad racion raciones gramos hidratos carbono comida comiendo comido cena cenando desayuno desayunando almuerzo antes despues ejercicio entreno minutos puesto pinchado tengo estoy insulina media para como plato poco algo tambien blanco cocido frito plancha'.split(' '));
  const palabras = t => [...new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-zñ]{4,}/g) || [])].map(w => w.replace(/(es|s)$/, '')).filter(w => w.length > 2 && !RELLENO.has(w) && !RELLENO.has(w + 's'));
  const resumen = (r, gl) => {
    const d = gl.filter(x => x.t - r.t >= H && x.t - r.t <= 3 * H).map(x => x.v);
    const curva = gl.filter(x => x.t >= r.t - H / 2 && x.t <= r.t + 4 * H).sort((a, b) => a.t - b.t).map(x => [Math.round((x.t - r.t) / 6e4), x.v]);
    return { t: r.t, antes: r.glucosa || null, rapida: r.rapida || null, hc: r.hc || null, maxima: d.length ? Math.max(...d) : null, minima: d.length ? Math.min(...d) : null, curva };
  };
  V.veces = (registros, curva, plato) => {
    if (!plato) return [];
    const gl = lecturas(registros, curva);
    return registros.filter(r => r.plato === plato).sort((a, b) => b.t - a.t).slice(0, 3).map(r => resumen(r, gl));
  };
  V.parecidas = (registros, curva, texto, ahora) => {
    const q = palabras(texto);
    if (!q.length) return [];
    const gl = lecturas(registros, curva);
    return registros.filter(r => r.t < ahora - H && (r.hc || r.rapida || r.plato))
      .map(r => { const p = palabras(`${r.plato || ''} ${r.nota || ''}`); return [r, q.filter(w => p.includes(w)).length]; })
      .filter(x => x[1] >= Math.min(2, q.length) || (x[1] && q.length <= 2))
      .sort((a, b) => b[1] - a[1] || b[0].t - a[0].t).slice(0, 3).map(x => resumen(x[0], gl));
  };
  // Curva desde media hora antes hasta cuatro horas después; la franja es el rango 70-180.
  V.chispa = curva => {
    if (!curva || curva.length < 3) return '';
    const W = 300, A = 56, tope = Math.max(250, ...curva.map(p => p[1])), x = m => ((m + 30) / 270 * W).toFixed(1), y = v => (A - (Math.max(40, v) - 40) / (tope - 40) * A).toFixed(1);
    return `<svg viewBox="0 0 ${W} ${A}" width="100%" height="${A}" preserveAspectRatio="none" aria-label="Curva de glucosa de esa vez" style="display:block;margin:4px 0"><rect x="0" y="${y(180)}" width="${W}" height="${(y(70) - y(180)).toFixed(1)}" fill="#5ce0a0" opacity=".13"/><line x1="${x(0)}" x2="${x(0)}" y1="0" y2="${A}" stroke="#ffbe55" stroke-dasharray="3 3"/><polyline fill="none" stroke="#7fd8ff" stroke-width="2.2" vector-effect="non-scaling-stroke" points="${curva.map(p => x(p[0]) + ',' + y(p[1])).join(' ')}"/></svg>`;
  };
  V.vistaVeces = veces => veces.length ? `<div class="mut" style="margin:8px 0 2px"><b>La última vez que comiste esto</b></div>${veces.map(v => `<div class="mut">${fecha(v.t)}: ${v.antes ? Math.round(v.antes) : '—'} antes · ${v.hc ? n1(v.hc) + ' rac' : 'sin raciones'} · ${v.rapida ? n1(v.rapida) + ' U' : 'sin rápida apuntada'} · ${v.maxima ? `después ${Math.round(v.minima)}–${Math.round(v.maxima)}` : 'sin medida después'}</div>${V.chispa(v.curva)}`).join('')}<div class="mut">Es lo que pasó, no una dosis propuesta.</div>` : '';

  // Resumen de una página para la consulta: lista de [texto, negrita].
  V.hoja = ({ registros, dias, ahora, bajo, alto, turnos, diaDe, preguntas }) => {
    const tramo = (a, b) => registros.filter(r => r.t > ahora - b * D && r.t <= ahora - a * D);
    const cifras = rs => { const v = rs.map(r => r.glucosa).filter(x => x > 0), p = f => v.length ? Math.round(100 * v.filter(f).length / v.length) : null;
      return { n: v.length, media: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null, rango: p(x => x >= 70 && x <= 180), bajas: p(x => x < 70), muyBajas: p(x => x < 54) }; };
    const x = cifras(tramo(0, dias)), y = cifras(tramo(dias, 2 * dias)), si = v => v == null ? '-' : v;
    const L = [[`Resumen para la consulta: últimos ${dias} días`, true], [`Datos apuntados en el diario (${x.n} mediciones), no todo el sensor.`], [''],
      ['Objetivos habituales (confirmar los míos)', true],
      [`En rango 70-180: ${si(x.rango)} %  (objetivo más de 70 %; antes ${si(y.rango)} %)`],
      [`Por debajo de 70: ${si(x.bajas)} %  (objetivo menos de 4 %; antes ${si(y.bajas)} %)`],
      [`Por debajo de 54: ${si(x.muyBajas)} %  (objetivo menos de 1 %; antes ${si(y.muyBajas)} %)`],
      [`Glucosa media: ${si(x.media)} mg/dL  (antes ${si(y.media)})`], [''], ['Bajadas por hora del día', true]];
    const rs = tramo(0, dias), bajas = rs.filter(r => r.glucosa > 0 && r.glucosa < bajo);
    for (const [a, b] of [[0, 8], [8, 14], [14, 20], [20, 24]]) L.push([`De ${a} a ${b} h: ${bajas.filter(r => { const h = new Date(r.t).getHours(); return h >= a && h < b; }).length}`]);
    const nombres = { M: 'Mañana', T: 'Tarde', N: 'Noche', L: 'Libre' };
    const porTurno = Object.keys(nombres).map(k => [k, cifras(rs.filter(r => turnos[diaDe(r.t, turnos)] === k))]).filter(t => t[1].n);
    if (porTurno.length) L.push([''], ['Por turno de trabajo', true], ...porTurno.map(([k, c]) => [`${nombres[k]}: media ${c.media}, en rango ${c.rango} %, bajo 70 ${c.bajas} % (${c.n} mediciones)`]));
    const dep = rs.filter(r => r.ejercicio > 0);
    if (dep.length) {
      const tras = dep.filter(e => registros.some(r => r.glucosa > 0 && r.glucosa < bajo && r.t > e.t && r.t <= e.t + D)).length;
      L.push([''], ['Deporte', true], [`${dep.length} sesiones apuntadas, ${dep.reduce((a, r) => a + r.ejercicio, 0)} minutos en total`], [`Con alguna bajada apuntada en las 24 h siguientes: ${tras} de ${dep.length}`]);
    }
    const q = String(preguntas || '').split('\n').map(s => s.trim()).filter(Boolean);
    if (q.length) L.push([''], ['Preguntas que quiero hacer', true], ...q.flatMap(s => ('- ' + s).match(/.{1,95}(\s|$)|.{1,95}/g).map(x => [x.trim()])));
    return L;
  };
  V.vistaHoja = (lineas, preguntas, dias) => `<h1>Hoja para la consulta</h1><div class="card">${lineas.map(([t, b]) => t ? `<div class="${b ? '' : 'mut'}">${b ? '<b>' + esc(t) + '</b>' : esc(t)}</div>` : '<br>').join('')}</div>
    <div class="card"><div class="mut">Preguntas para tu endocrino (una por línea)</div><textarea id="v_preg" rows="4" style="width:100%">${esc(preguntas)}</textarea></div>
    <button class="btn" data-pdf>📄 PDF con esta hoja y el diario (${dias} días)</button><button class="btn alt" data-go="graficos">Volver</button>`;

  V.conducir = ({ sensor, registros, ahora }) => {
    const reciente = registros.some(r => r.glucosa > 0 && r.glucosa < 90 && ahora - r.t >= 0 && ahora - r.t <= 45 * 6e4);
    const ult = registros.filter(r => r.rapida > 0 && r.t <= ahora).sort((a, b) => b.t - a.t)[0];
    const baja = !!sensor && sensor.v < 90, cayendo = !!sensor && /[↓↘]/.test(sensor.flecha || '');
    return { baja, cayendo, reciente, alerta: baja || cayendo || reciente, rapida: ult && ahora - ult.t < 5 * H ? { u: ult.rapida, min: Math.round((ahora - ult.t) / 6e4) } : null };
  };
  V.vistaConducir = ({ sensor, registros, ahora }) => {
    const c = V.conducir({ sensor, registros, ahora });
    return `<h1>Antes de conducir</h1>${c.alerta ? `<div class="card b-hipo"><b class="medio low">No conduzcas todavía</b><div class="mut">${c.reciente ? 'Has marcado menos de 90 hace poco: espera al menos 45 minutos desde que te recuperes.' : c.baja ? 'Estás por debajo de 90.' : 'El sensor marca que estás bajando.'} Mídete en el dedo, come algo y vuelve a comprobarlo.</div></div>` : ''}
    <div class="card heroe"><div class="mut">Sensor</div><div class="h-reloj">${sensor ? Math.round(sensor.v) + ' ' + esc(sensor.flecha || '') : '—'}</div><div class="mut">${sensor ? '' : 'Sin lectura: mídete antes de salir.'}</div></div>
    <div class="card"><div class="mut">${c.rapida ? `Rápida apuntada: ${n1(c.rapida.u)} U hace ${c.rapida.min} min. Puede seguir bajándote.` : 'Sin rápida apuntada en las últimas 5 horas.'}</div><div class="mut" style="margin-top:8px">Lleva azúcar a mano. En viajes largos, para y mídete cada 2 horas. Esta pantalla no dice que puedas conducir: confirma tus límites con tu educadora.</div></div>
    <button class="btn" data-v="conducir">Apuntar que me he medido</button><button class="btn alt" data-go="hipo">Tengo una hipo</button><button class="btn alt" data-go="hoy">Volver</button>`;
  };

  const dias = n => n === 1 ? '1 día' : n + ' días';
  V.COSAS = { plumaR: ['Pluma de rápida abierta', 28], plumaL: ['Pluma de lenta abierta', 28], sensor: ['Sensor puesto', 14], receta: ['Receta o pedido de agujas y tiras', 30] };
  // Lo que caduca: {fecha:'AAAA-MM-DD', dias}. Devuelve los días que quedan.
  V.quedan = (c, ahora) => { if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(c.fecha || '') || !(c.dias > 0)) return null; const [a, m, d] = c.fecha.split('-').map(Number), h = new Date(ahora); h.setHours(0, 0, 0, 0); return Math.round((new Date(a, m - 1, d + +c.dias) - h) / D); };
  V.avisosCaducidad = (cosas, ahora) => Object.entries(V.COSAS).map(([k, [t]]) => ({ t, q: V.quedan(cosas[k], ahora) })).filter(x => x.q !== null && x.q <= 2)
    .map(x => `${x.t}: ${x.q < 0 ? 'caducada hace ' + dias(-x.q) : x.q === 0 ? 'vence hoy' : (x.q === 1 ? 'queda ' : 'quedan ') + dias(x.q)}.`);
  V.vistaCaducidades = (cosas, ahora) => `<h1>Caducidades</h1><div class="mut">Pon la fecha de apertura o colocación. Los días los marca el prospecto: cámbialos si el tuyo dice otra cosa.</div>
    ${Object.entries(V.COSAS).map(([k, [t, def]]) => { const c = cosas[k] || {}, q = V.quedan(c, ahora); return `<div class="card"><b>${t}</b>${q === null ? '' : `<div class="${q <= 2 ? 'low' : 'ok'}">${q < 0 ? 'Caducada hace ' + dias(-q) : (q === 1 ? 'Queda ' : 'Quedan ') + dias(q)}</div>`}<label class="f">Desde<input type="date" data-cad="${k}:fecha" value="${esc(c.fecha || '')}"></label><label class="f">Dura (días)<input inputmode="numeric" data-cad="${k}:dias" value="${c.dias || def}"></label></div>`; }).join('')}
    <div class="card"><div class="mut">Cambia de sitio en cada pinchazo y revisa una vez al mes que no haya bultos. Aguja nueva cada vez.</div></div><button class="btn alt" data-go="hoy">Volver</button>`;

  V.vistaEnfermo = (desde, ahora) => `<h1>Estoy enfermo</h1>
    <div class="card b-hipo"><b>Llama a urgencias (112) si</b><div class="mut">vomitas sin parar o no retienes líquidos, respiras raro o muy hondo, te notas confuso o muy dormido, el aliento huele a fruta o las cetonas salen altas.</div><a class="btn del h-112" href="tel:112">Llamar al 112</a></div>
    <div class="card"><div class="mut">· Mídete la glucosa cada 2 a 4 horas, también de noche.<br>· Mide cetonas si pasas de 250 o te encuentras mal.<br>· Bebe líquidos a menudo.<br>· No dejes la insulina lenta sin hablarlo con tu médico, aunque comas poco.<br>· Las dosis extra, solo con la pauta escrita de tu endocrino.</div></div>
    ${desde ? `<div class="card"><label class="f">Cetonas (mmol/L)<input inputmode="decimal" id="v_cet"></label><label class="f">Glucosa<input inputmode="numeric" id="v_glu"></label><button class="btn" data-v="medida">Guardar medida</button></div><button class="btn alt" data-v="sano">Ya estoy bien: cerrar</button>` : '<button class="btn" data-v="enfermo">Activar el modo enfermo</button>'}
    <button class="btn alt" data-go="hoy">Volver</button>`;

  // Tras un día con ejercicio: avisar de noche y contar cuántas de esas noches hubo bajada.
  V.noche = ({ registros, curva, ahora, bajo }) => {
    const h = new Date(ahora).getHours(); if (h < 20 && h >= 4) return null;
    if (!registros.some(r => r.ejercicio > 0 && ahora - r.t < 24 * H && r.t <= ahora)) return null;
    const gl = lecturas(registros, curva), noches = new Map();
    for (const r of registros) if (r.ejercicio > 0 && ahora - r.t >= 24 * H && ahora - r.t < 90 * D) { const d = new Date(r.t); d.setHours(23, 0, 0, 0); noches.set(+d, d); }
    let con = 0, baja = 0;
    for (const t of noches.keys()) { const v = gl.filter(x => x.t >= t && x.t <= t + 9 * H); if (v.some(x => x.v < bajo || x.t >= t + H)) { con++; if (v.some(x => x.v < bajo)) baja++; } }
    return { con, baja };
  };

  if (typeof module !== 'undefined') module.exports = V; else g.Vida = V;
})(this);
