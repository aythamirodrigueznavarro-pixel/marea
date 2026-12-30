// Las tres portadas que se eligen: anillo (día, semana o mes), mar vivo y marcador. Sin datos personales.
(function (g) {
  const A = {}, H = 36e5, M = 6e4, HUECO = 31 * M, TRAMO = 5 * M;
  const C = 180, R = 138;
  const COL = { low: '#ff5468', ok: '#2ee6a6', hi: '#ffc247' };
  A.VISTAS = [['anillo', 'Anillo'], ['mar', 'Mar vivo'], ['marcador', 'Marcador']];
  A.PERIODOS = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']];
  const clase = (v, bajo, alto) => v < bajo ? 'low' : v > alto ? 'hi' : 'ok';
  const f = x => x.toFixed(2);
  const punto = (frac, r) => { const a = frac * 2 * Math.PI; return [C + r * Math.sin(a), C - r * Math.cos(a)]; };
  // Arco de «desde» a «hasta» (0 = arriba, 1 = una vuelta), en el sentido del reloj.
  A.arco = (desde, hasta, r) => {
    const h = Math.min(hasta, desde + .9999), [x1, y1] = punto(desde, r), [x2, y2] = punto(h, r);
    return `M${f(x1)} ${f(y1)}A${r} ${r} 0 ${h - desde > .5 ? 1 : 0} 1 ${f(x2)} ${f(y2)}`;
  };
  const horaFrac = t => { const d = new Date(t); return (d.getHours() + d.getMinutes() / 60) / 24; };
  // Una lectura cada 5 minutos como mucho: tener la app abierta un rato no pesa más que el resto del día.
  const muestras = (curva, registros, desde, hasta) => {
    const s = new Map();
    for (const [t, v] of curva) if (t >= desde && t < hasta && !s.has(Math.floor(t / TRAMO))) s.set(Math.floor(t / TRAMO), v);
    return [...s.values()].concat(registros.filter(r => r.glucosa > 0 && r.t >= desde && r.t < hasta).map(r => r.glucosa));
  };
  // Los últimos n días naturales, del más antiguo a hoy.
  A.dias = ({ registros, curva, ahora, bajo, alto }, n) => [...Array(n)].map((_, i) => {
    const d = new Date(ahora); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (n - 1 - i));
    const fin = new Date(d); fin.setDate(fin.getDate() + 1);
    const v = muestras(curva, registros, +d, +fin), c = { low: 0, ok: 0, hi: 0 };
    for (const x of v) c[clase(x, bajo, alto)]++;
    return { t: +d, atras: n - 1 - i, n: v.length, suma: v.reduce((a, b) => a + b, 0), ...c };
  });
  A.resumen = dias => {
    const t = dias.reduce((a, d) => ({ n: a.n + d.n, suma: a.suma + d.suma, ok: a.ok + d.ok, bajas: a.bajas + (d.low ? 1 : 0) }), { n: 0, suma: 0, ok: 0, bajas: 0 });
    return { n: t.n, enRango: t.n ? Math.round(100 * t.ok / t.n) : null, media: t.n ? Math.round(t.suma / t.n) : null, diasConBajas: t.bajas };
  };
  const pista = `<circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="#ffffff0f" stroke-width="24"/>`;
  const trazo = (d, color, ancho = 24, mas = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${ancho}"${mas}/>`;
  const texto = (frac, r, t, mas = '') => { const [x, y] = punto(frac, r); return `<text x="${f(x)}" y="${f(y + 3.5)}" text-anchor="middle"${mas}>${t}</text>`; };
  const disco = (frac, r, radio, color, mas = '') => { const [x, y] = punto(frac, r); return `<circle cx="${f(x)}" cy="${f(y)}" r="${radio}" fill="${color}"${mas}/>`; };

  // Las últimas 24 horas colocadas en su hora del reloj. Donde no hubo lecturas, queda hueco.
  A.dia = ({ registros, curva, ahora, bajo, alto }) => {
    const desde = ahora - 24 * H + 10 * M, en = t => t > desde && t <= ahora + M;
    const s = curva.filter(p => en(p[0])).sort((a, b) => a[0] - b[0]);
    const trozos = [];
    for (const [t, v] of s) {
      const c = clase(v, bajo, alto), u = trozos.at(-1), seguido = u && t - u.fin <= HUECO;
      if (seguido && u.c === c) u.fin = t;
      else { if (seguido) u.fin = t; trozos.push({ c, ini: t, fin: t }); }
    }
    let svg = pista + trozos.map(z => { const a = horaFrac(z.ini), largo = Math.max(.004, (z.fin - z.ini) / (24 * H)); return trazo(A.arco(a, a + largo, R), COL[z.c]); }).join('');
    for (const r of registros.filter(r => en(r.t))) {
      const a = horaFrac(r.t);
      if (r.ejercicio > 0) svg += trazo(A.arco(a, a + Math.max(.006, r.ejercicio / 1440), 160), '#6cb8ff66', 6, ' stroke-linecap="round"');
      if (r.glucosa > 0) svg += disco(a, R, 5.5, COL[clase(r.glucosa, bajo, alto)], ' stroke="#08111a" stroke-width="2.5"');
      let radio = 160;
      for (const [k, color] of [['hc', '#ffc247'], ['rapida', '#6cb8ff'], ['lenta', '#c69bff']]) if (r[k] > 0) { svg += disco(a, radio, 4.5, color); radio += 11; }
    }
    svg += [0, 6, 12, 18].map(h => texto(h / 24, 110, h + ' h', ' class="an-h"')).join('');
    const ult = s.at(-1);
    if (ult && ahora - ult[0] <= 15 * M) svg += disco(horaFrac(ult[0]), R, 10, '#fff', ' class="an-ahora"');
    return svg;
  };

  // Semana y mes: un sector por día, repartido según lo que estuvo en rango, alto y bajo. Tocar abre ese día.
  A.periodo = (dias, ahora) => {
    const n = dias.length, hueco = n > 10 ? .004 : .009;
    return pista + dias.map((d, i) => {
      const a = i / n + hueco / 2, largo = 1 / n - hueco;
      let x = a, s = '';
      for (const k of ['low', 'ok', 'hi']) if (d[k]) { const l = largo * d[k] / d.n; s += trazo(A.arco(x, x + l, R), COL[k]); x += l; }
      const fecha = new Date(d.t), medio = (i + .5) / n;
      if (n <= 10) s += texto(medio, 164, 'DLMXJVS'[fecha.getDay()], ` class="an-h${d.atras ? '' : ' hoy'}"`);
      else if (!d.atras || (i % 5 === 0 && d.atras > 2)) s += texto(medio, 164, fecha.getDate(), ` class="an-h${d.atras ? '' : ' hoy'}"`);
      const nombre = fecha.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      return s + trazo(A.arco(a, a + largo, R), 'transparent', 44, ` data-andia="${d.atras}" role="button" aria-label="Ver el ${nombre}"`);
    }).join('');
  };

  A.vista = (vista, datos, centro) => {
    let svg, medio = centro;
    if (vista === 'dia') svg = A.dia(datos);
    else {
      const dias = A.dias(datos, vista === 'mes' ? 30 : 7), r = A.resumen(dias);
      svg = A.periodo(dias, datos.ahora);
      medio = r.n ? `<div class="faro-e">${vista === 'mes' ? '30 días' : '7 días'}</div><b class="an-pc">${r.enRango}<small>%</small></b><div class="faro-u">en rango · media ${r.media}</div><div class="an-nota">${r.diasConBajas ? `${r.diasConBajas} ${r.diasConBajas === 1 ? 'día' : 'días'} con bajas` : 'sin bajas'} · sobre lo registrado</div>`
        : '<div class="faro-u">sin datos todavía</div>';
    }
    return `<div class="an-caja"><svg class="an-svg" viewBox="0 0 360 360">${svg}</svg><div class="an-centro">${medio}</div></div>`;
  };
  const botones = (lista, elegido, dato, clase) => `<div class="seg ${clase}">${lista.map(([k, t]) => `<button class="${k === elegido ? 'on' : ''}" data-${dato}="${k}">${t}</button>`).join('')}</div>`;
  A.chips = (vista, periodo) => botones(A.VISTAS, vista, 'vista', 'an-chips') + (vista !== 'mar' ? botones(A.PERIODOS, periodo, 'periodo', 'an-chips an-sub') : '');

  // Mar vivo: el agua sube y baja con la glucosa, las olas corren según la flecha y lo apuntado flota como boyas.
  A.paso = flecha => /[↑↓]/.test(flecha || '') ? 2.6 : /[↗↘]/.test(flecha || '') ? 4.5 : 9;
  A.nivel = v => 12 + Math.max(0, Math.min(1, (v - 40) / 260)) * 62;
  const OLA = 'M0 20Q150 0 300 20T600 20T900 20T1200 20V40H0Z';
  A.mar = ({ registros, ahora, bajo, alto }, { glucosa, flecha, clase: c }, centro) => {
    const n = glucosa ? A.nivel(glucosa) : 0, color = COL[c] || '#8fa3ad', v = A.paso(flecha);
    const ola = (cl, dur) => `<svg class="mv-ola ${cl}" style="animation-duration:${f(dur)}s" viewBox="0 0 1200 40" preserveAspectRatio="none"><path d="${OLA}"/></svg>`;
    const boyas = registros.filter(r => r.t > ahora - 3 * H && r.t <= ahora && (r.hc > 0 || r.rapida > 0 || r.ejercicio > 0)).sort((a, b) => a.t - b.t).slice(-4)
      .map((r, i) => {
        const x = 12 + 76 * (r.t - (ahora - 3 * H)) / (3 * H);
        const [color2, txt] = r.rapida > 0 ? ['#6cb8ff', `${r.rapida} U`] : r.hc > 0 ? ['#ffc247', `${r.hc} rac`] : ['#c69bff', `${r.ejercicio} min`];
        return `<span class="mv-boya" style="left:${f(x)}%;--c:${color2};animation-delay:${-i * .7}s">${txt.replace('.', ',')}</span>`;
      }).join('');
    const burbujas = /[↑↗]/.test(flecha || '') ? [18, 37, 61, 82].map((x, i) => `<i class="mv-burbuja" style="left:${x}%;animation-delay:${i * .9}s"></i>`).join('') : '';
    const limite = (val, t) => `<i class="lim" style="bottom:${f(A.nivel(val))}%"><em>${t}</em></i>`;
    return `<div class="mv" style="--c:${color}"><div class="mv-agua" style="height:${f(n)}%">${ola('o2', v * 1.6)}${ola('', v)}${boyas}${burbujas}</div>${limite(alto, alto)}${limite(bajo, bajo)}<div class="mv-centro">${centro}</div></div>`;
  };

  // Marcador: la cifra y, según el periodo, hoy, los últimos 7 días o los últimos 30.
  A.marcador = (datos, { clase: c, extra, periodo = 'dia' }, centro) => {
    const todos = A.dias(datos, 30), semana = todos.slice(-7);
    const dias = periodo === 'mes' ? todos : periodo === 'semana' ? semana : todos.slice(-1);
    const r = A.resumen(dias), conDatos = dias.filter(d => d.n).length;
    const min = datos.registros.filter(x => x.t >= dias[0].t && x.t <= datos.ahora).reduce((a, x) => a + (x.ejercicio || 0), 0);
    // El color dice cuánto estuvo en rango; el punto rojo, que hubo alguna baja.
    const tono = d => !d.n ? '' : (100 * d.ok / d.n >= 70 ? 'ok' : 'hi') + (d.low ? ' baja' : '');
    const bloque = (valor, nombre, cl = '') => `<div class="mc-b ${cl}"><b>${valor}</b><span>${nombre}</span></div>`;
    const rango = r.enRango == null ? '—' : r.enRango + '<small>%</small>';
    const rangoCl = r.enRango == null ? 'mc-rango' : 'mc-rango ' + (periodo === 'dia' && dias[0].low ? 'low' : r.enRango >= 70 ? 'ok' : 'hi');
    const tiempo = !min ? '—' : periodo === 'dia' || min < 120 ? min + "'" : String(Math.round(min / 6) / 10).replace('.', ',') + '<small> h</small>';
    const tercero = periodo === 'dia' ? bloque(extra || '—', 'sueño') : bloque(r.n ? r.diasConBajas : '—', 'días con bajas');
    const casilla = (d, dentro) => {
      const nombre = new Date(d.t).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      return `<button class="mc-d ${tono(d)}${d.atras ? '' : ' hoy'}" data-andia="${d.atras}" aria-label="Ver el ${nombre}">${dentro}</button>`;
    };
    let tira;
    if (periodo === 'mes') {
      const hueco = (new Date(todos[0].t).getDay() + 6) % 7; // el calendario empieza en lunes
      tira = `<div class="mc-semana mc-mes">${[...'LMXJVSD'].map(l => `<span>${l}</span>`).join('')}${'<i></i>'.repeat(hueco)}${todos.map(d => casilla(d, `<b>${new Date(d.t).getDate()}</b>`)).join('')}</div>`;
    } else tira = `<div class="mc-semana">${semana.map(d => casilla(d, `<span>${'DLMXJVS'[new Date(d.t).getDay()]}</span><b>${d.n ? Math.round(100 * d.ok / d.n) : '·'}</b>`)).join('')}</div>`;
    // Comparar solo semanas, y solo si las dos tienen datos suficientes.
    let comparado = '';
    if (periodo === 'semana') {
      const antes = todos.slice(-14, -7);
      if (conDatos >= 4 && antes.filter(d => d.n).length >= 4) {
        const dif = r.enRango - A.resumen(antes).enRango;
        comparado = `<div class="mc-comp ${dif < 0 ? 'baja' : ''}">${dif ? `${dif > 0 ? '▲' : '▼'} ${Math.abs(dif)} puntos en rango` : 'Igual en rango'} que la semana anterior</div>`;
      }
    }
    const nota = (periodo === 'dia' ? '% en rango por día' : `${conDatos} de ${dias.length} días con datos`) + ' · punto rojo: hubo alguna baja · sobre lo registrado';
    return `<div class="mc"><div class="mc-ahora ${c}">${centro}</div>
      <div class="mc-tres">${bloque(rango, { dia: 'en rango hoy', semana: 'en rango 7 días', mes: 'en rango 30 días' }[periodo], rangoCl)}${bloque(tiempo, 'ejercicio')}${tercero}</div>
      ${comparado}${tira}<div class="an-nota">${nota}</div></div>`;
  };

  if (typeof module !== 'undefined') module.exports = A; else g.Anillo = A;
})(this);
