// Gráficos en pantalla e informe PDF. Usa las cuentas de logica.js.
(function (g) {
  const L = typeof module !== 'undefined' ? require('./logica.js') : g.L;
  const NOMBRES = ['Muy baja', 'Baja', 'En rango', 'Alta', 'Muy alta'];
  const COL = ['#e0325c', '#ff5c7a', '#3df5b0', '#ffbe55', '#e08a1e'];
  const n1 = x => x == null ? '—' : String(Math.round(x * 10) / 10).replace('.', ',');
  const fdia = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const tarjeta = (titulo, cuerpo, ayuda) => `<div class="card"><b>${titulo}</b><div class="mut" data-salida>${ayuda || 'Toca para ver el valor'}</div>${cuerpo}</div>`;
  const suave = pts => pts.reduce((d, p, i, a) => { if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const q = a[i - 1], mx = ((q[0] + p[0]) / 2).toFixed(1); return d + `C${mx} ${q[1].toFixed(1)} ${mx} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }, '');
  let uid = 0;

  function barras(diario, clave, unidad, c1, c2) {
    const v = diario.filter(d => d[clave] > 0);
    if (!v.length) return '<div class="mut">Sin datos en este periodo.</div>';
    const max = Math.max(...diario.map(d => d[clave])), w = 340 / diario.length, id = 'bg' + (++uid);
    return `<svg viewBox="0 0 340 100" style="margin-top:8px"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>${diario.map((d, i) => {
      const h = 72 * d[clave] / max, tip = `${fdia(d.t)}: ${n1(d[clave])} ${unidad}`;
      return `<g data-tip="${tip}"><rect x="${i * w}" y="0" width="${w}" height="90" fill="transparent"/><rect class="crece" style="animation-delay:${(i * 12)}ms" x="${i * w + 1}" y="${90 - h}" width="${Math.max(1, w - 2)}" height="${h}" rx="${Math.min(4, w / 3)}" fill="url(#${id})"/></g>`;
    }).join('')}<path d="M0 90.5H340" stroke="#ffffff33"/><text x="0" y="9" fill="#93a0c4" font-size="9">máx. ${n1(max)}</text></svg>`;
  }

  function perfil(p, A) {
    const v = p.filter(Boolean);
    if (v.length < 2) return '<div class="mut">Faltan mediciones para dibujar el día.</div>';
    const max = Math.max(A.alto + 20, ...v.map(x => x.p90)), Y = x => 130 - (x - 40) * 122 / (max - 40), X = x => 30 + (x.h + 1) * 306 / 24;
    const pts = k => v.map(x => [X(x), Y(x[k])]);
    return `<svg viewBox="0 0 340 146" style="margin-top:8px"><defs><linearGradient id="pf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d7bff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>
    <rect x="30" y="${Y(A.alto)}" width="310" height="${Y(A.bajo) - Y(A.alto)}" rx="6" fill="#3df5b012"/>
    ${[A.bajo, A.alto].map(x => `<path d="M30 ${Y(x)}H340" stroke="#ffffff26" stroke-dasharray="3 3"/><text x="0" y="${Y(x) + 3}" fill="#93a0c4" font-size="9">${x}</text>`).join('')}
    <path d="${suave(pts('p90'))}${suave(pts('p10').reverse()).replace('M', 'L')}Z" fill="url(#pf)" opacity=".28"/>
    <path class="traza" pathLength="1" d="${suave(pts('p50'))}" fill="none" stroke="url(#pf)" stroke-width="2.5" stroke-linecap="round"/>
    ${v.map(x => `<g data-tip="${x.h}–${x.h + 2} h: mediana ${Math.round(x.p50)} (de ${Math.round(x.p10)} a ${Math.round(x.p90)}), ${x.n} mediciones"><rect x="${X(x) - 12}" y="0" width="25" height="130" fill="transparent"/><circle cx="${X(x)}" cy="${Y(x.p50)}" r="4" fill="#fff" stroke="#10152a" stroke-width="2"/></g>`).join('')}
    ${[0, 6, 12, 18, 24].map(h => `<text x="${30 + h * 306 / 24}" y="143" fill="#93a0c4" font-size="9" text-anchor="middle">${h} h</text>`).join('')}</svg>`;
  }

  function calendario(lista, dias, ahora, A) {
    const m = {};
    for (const x of lista) if (x.glucosa && x.t > ahora - dias * 864e5 && x.t <= ahora) {
      const d = new Date(x.t), o = m[new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()] ??= { n: 0, s: 0 };
      o.n++; o.s += x.glucosa;
    }
    const h = new Date(ahora), cel = [];
    for (let i = dias - 1; i >= 0; i--) { const d = new Date(h.getFullYear(), h.getMonth(), h.getDate() - i); cel.push({ d, o: m[d.getTime()] }); }
    return `<div class="cal">${'LMXJVSD'.split('').map(l => `<span>${l}</span>`).join('')}${'<u></u>'.repeat((cel[0].d.getDay() + 6) % 7)}${cel.map(({ d, o }) => {
      const med = o && o.s / o.n, c = !o ? '' : med < A.bajo ? 'low' : med > A.alto ? 'hi' : 'ok';
      return `<i class="${c}" data-tip="${fdia(d)}: ${o ? `media ${Math.round(med)} mg/dL, ${o.n} ${o.n === 1 ? 'medición' : 'mediciones'}` : 'sin mediciones'}">${d.getDate()}</i>`;
    }).join('')}</div>`;
  }

  function vista(lista, dias, A) {
    const ahora = Date.now(), e = L.estadistica(lista, dias, ahora, A.bajo, A.alto);
    const chips = `<div class="seg">${[7, 14, 30, 90].map(d => `<button class="${d === dias ? 'on' : ''}" data-dias="${d}">${d} días</button>`).join('')}</div>`;
    if (!e.n) return `<h1>Gráficos</h1>${chips}<div class="card mut">No hay mediciones en este periodo.</div>`;
    const pct = i => 100 * e.rangos[i] / e.n, C = 2 * Math.PI * 40; let off = 0;
    const anillo = `<div class="anillo"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#ffffff10" stroke-width="11"/>${e.rangos.map((c, i) => {
      if (!c) return ''; const len = C * c / e.n, t = `<circle data-tip="${NOMBRES[i]}: ${c} ${c === 1 ? 'medición' : 'mediciones'} (${n1(pct(i))}%)" cx="50" cy="50" r="40" fill="none" stroke="${COL[i]}" stroke-width="11" stroke-dasharray="${Math.max(.5, len - 1.5).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`; off += len; return t;
    }).join('')}</svg><div><b>${Math.round(pct(2))}%</b><span class="mut">en rango</span></div></div>`;
    const kv = (k, v) => `<div class="kv"><span class="mut">${k}</span><b>${v}</b></div>`;
    const leyenda = e.rangos.map((c, i) => `<div class="kv" style="font-size:14px"><span><i class="punto" style="background:${COL[i]}"></i>${NOMBRES[i]}</span><span>${c} · ${n1(pct(i))}%</span></div>`).join('');
    const mmax = Math.max(...e.momentos.map(x => x.media));
    const peso = e.pesos.length ? `<div class="card"><b>Peso</b><div class="mut">Último: ${n1(e.pesos.at(-1).v)} kg · de ${n1(Math.min(...e.pesos.map(x => x.v)))} a ${n1(Math.max(...e.pesos.map(x => x.v)))} kg</div></div>` : '';
    return `<h1>Gráficos</h1>${chips}
    <div class="card"><div class="fila">${anillo}<div style="flex:1">${kv('Media', Math.round(e.media) + ' <small>mg/dL</small>')}${kv('HbA1c estimada', n1(e.hba1c) + '%')}${kv('Variabilidad', e.cv ? Math.round(e.cv) + '%' : '—')}${kv('Mín. / máx.', Math.round(e.min) + ' / ' + Math.round(e.max))}</div></div>
    <div class="mut" data-salida style="margin:10px 0 4px">${e.n} mediciones apuntadas. La HbA1c estimada no sustituye al análisis.</div>${leyenda}</div>
    ${tarjeta('Día a día', calendario(lista, dias, ahora, A), 'Verde: media en rango · ámbar: alta · rojo: baja. Toca un día')}
    ${tarjeta('Tu día tipo', perfil(L.perfil(lista, dias, ahora), A), 'Línea: mediana. Sombra: lo habitual (10–90)')}
    ${tarjeta('Insulina rápida por día', barras(e.diario, 'rapida', 'U', '#8d99ff', '#6d7bff55'), `Media ${n1(e.rapida)} U los días que hubo`)}
    ${tarjeta('Insulina lenta por día', barras(e.diario, 'lenta', 'U', '#22d3ee', '#22d3ee44'), `Media ${n1(e.lenta)} U`)}
    ${tarjeta('Raciones de hidratos por día', barras(e.diario, 'hc', 'raciones', '#ffbe55', '#ffbe5544'), `Media ${n1(e.hc)} los días apuntados`)}
    <div class="card"><b>Por momento del día</b><div class="mut">Media de glucosa y número de mediciones</div>${e.momentos.map(m => `<div class="mom"><span>${esc(m.m)} <small class="mut">(${m.n})</small></span><div><i class="${m.media < A.bajo ? 'low' : m.media > A.alto ? 'hi' : ''}" style="width:${Math.round(100 * m.media / mmax)}%"></i></div><b>${m.media}</b></div>`).join('')}</div>
    ${peso}<button class="btn" data-go="hoja">📄 Hoja e informe para el endocrino</button>`;
  }

  // PDF sencillo escrito a mano (A4, Helvetica), para no depender de nada externo.
  function pdf(e, pf, registros, dias, A, ahora, hoja) {
    const paginas = []; let c = [], y = 0;
    const limpio = s => String(s ?? '').replace(/[–—]/g, '-').replace(/[«»“”]/g, '"').replace(/[^\x20-\x7e\xa0-\xff]/g, '').replace(/([\\()])/g, '\\$1');
    const texto = (x, yy, s, tam = 10, negrita) => c.push(`BT /F${negrita ? 2 : 1} ${tam} Tf ${x} ${yy} Td (${limpio(s)}) Tj ET`);
    const rect = (x, yy, w, h, rgb) => c.push(`${rgb} rg ${x} ${yy} ${w} ${h} re f 0 0 0 rg`);
    const nueva = () => { if (c.length) paginas.push(c.join('\n')); c = []; y = 800; };
    nueva();
    if (hoja) { for (const [t, negrita] of hoja) { if (y < 40) nueva(); if (t) texto(40, y, t, negrita ? 12 : 10, negrita); y -= negrita ? 18 : 15; } nueva(); }
    texto(40, y, 'Informe de diabetes', 18, true); y -= 18;
    texto(40, y, `Últimos ${dias} días, hasta el ${ahora.toLocaleDateString('es-ES')}. Datos apuntados en el diario.`); y -= 26;
    const r = v => v == null ? '-' : Math.round(v);
    [['Mediciones', e.n], ['Glucosa media', r(e.media) + ' mg/dL'], ['HbA1c estimada (no es un análisis)', n1(e.hba1c) + ' %'], ['Variabilidad (CV)', r(e.cv) + ' %'],
      ['Más baja / más alta', `${r(e.min)} / ${r(e.max)} mg/dL`], ['Rápida por día (días con dosis)', n1(e.rapida) + ' U'], ['Lenta por día', n1(e.lenta) + ' U'], ['Raciones de HC por día', n1(e.hc)]]
      .forEach(([k, v]) => { texto(40, y, k); texto(300, y, v, 10, true); y -= 15; });
    y -= 12; texto(40, y, `Rangos (en rango: ${A.bajo}-${A.alto} mg/dL)`, 12, true); y -= 18;
    const rgb = ['0.75 0.1 0.25', '0.95 0.4 0.45', '0.2 0.7 0.45', '0.95 0.7 0.25', '0.8 0.45 0.05'];
    e.rangos.forEach((n, i) => { const p = e.n ? n / e.n : 0; texto(40, y, NOMBRES[i]); rect(120, y - 1, Math.max(.5, 260 * p), 9, rgb[i]); texto(390, y, `${n} (${n1(100 * p)} %)`); y -= 15; });
    y -= 14; texto(40, y, 'Por franja horaria (mg/dL)', 12, true); y -= 16;
    ['Franja', 'Mediana', 'P10', 'P90', 'Mediciones'].forEach((t, i) => texto(40 + i * 90, y, t, 9, true)); y -= 13;
    pf.filter(Boolean).forEach(f => { [`${f.h}-${f.h + 2} h`, r(f.p50), r(f.p10), r(f.p90), f.n].forEach((t, i) => texto(40 + i * 90, y, t, 9)); y -= 12; });
    const cab = () => { ['Fecha y hora', 'Momento', 'Glucosa', 'Rac.', 'Rápida', 'Lenta', 'Nota'].forEach((t, i) => texto([40, 120, 250, 300, 335, 380, 420][i], y, t, 9, true)); y -= 13; };
    nueva(); texto(40, y, 'Registros', 12, true); y -= 18; cab();
    registros.slice().sort((a, b) => a.t - b.t).forEach(x => {
      if (y < 40) { nueva(); cab(); }
      const d = new Date(x.t), p = n => String(n).padStart(2, '0');
      [`${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`, (x.momento || '').slice(0, 24), x.glucosa ? r(x.glucosa) : '', x.hc ? n1(x.hc) : '', x.rapida ? n1(x.rapida) : '', x.lenta ? n1(x.lenta) : '', (x.nota || '').replace(/\s+/g, ' ').slice(0, 34)]
        .forEach((t, i) => texto([40, 120, 250, 300, 335, 380, 420][i], y, t, 8));
      y -= 11;
    });
    paginas.push(c.join('\n'));
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
    const hijos = paginas.map(p => {
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${objs.length + 2} 0 R >>`);
      const id = objs.length;
      objs.push(`<< /Length ${p.length} >>\nstream\n${p}\nendstream`);
      return `${id} 0 R`;
    });
    objs[1] = `<< /Type /Pages /Kids [${hijos.join(' ')}] /Count ${hijos.length} >>`;
    let out = '%PDF-1.4\n'; const pos = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
    return Uint8Array.from(out, ch => ch.charCodeAt(0));
  }

  const api = { vista, pdf };
  if (typeof module !== 'undefined') module.exports = api; else g.Analisis = api;
})(this);
