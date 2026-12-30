// La película del día: curva de glucosa con comidas, insulina y ejercicio debajo. Sin datos personales.
(function (g) {
  const P = {}, H = 36e5, M = 6e4, HUECO = 31 * M;
  const W = 340, X0 = 8, ANCHO = 324, ARRIBA = 12, ABAJO = 128, ALTO = 188;
  P.VENTANAS = [3, 6, 12, 24];
  // atras = 0: las últimas «horas» hasta ahora. atras > 0: ese día entero.
  P.tramo = (ahora, horas, atras) => {
    if (!atras) return { desde: ahora - horas * H, hasta: ahora };
    const d = new Date(ahora); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - atras);
    const f = new Date(d); f.setDate(f.getDate() + 1);
    return { desde: d.getTime(), hasta: f.getTime() };
  };
  P.datos = ({ registros, curva, desde, hasta }) => {
    const en = t => t >= desde && t <= hasta;
    const sensor = curva.filter(p => en(p[0])).map(p => ({ t: p[0], g: p[1] })).sort((a, b) => a.t - b.t);
    const dedo = registros.filter(r => r.glucosa > 0 && en(r.t)).map(r => ({ t: r.t, g: r.glucosa }));
    // La línea se corta donde no hubo lecturas: no se inventa lo que no se vio.
    const trozos = [];
    for (const p of sensor) {
      const u = trozos.at(-1);
      if (u && p.t - u.at(-1).t <= HUECO) u.push(p); else trozos.push([p]);
    }
    const eventos = registros.filter(r => en(r.t) && (r.hc || r.rapida || r.lenta || r.ejercicio)).sort((a, b) => a.t - b.t);
    return { sensor, dedo, trozos, eventos };
  };
  const n = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const hora = t => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  P.svg = ({ registros, curva, desde, hasta, bajo, alto }) => {
    const d = P.datos({ registros, curva, desde, hasta });
    const todos = d.sensor.concat(d.dedo);
    if (!todos.length && !d.eventos.length) return { html: '', puntos: [], enRango: null };
    const max = Math.max(alto + 40, ...todos.map(p => p.g)), min = Math.min(bajo - 20, ...todos.map(p => p.g));
    const X = t => X0 + (t - desde) / (hasta - desde) * ANCHO, Y = v => ABAJO - (v - min) * (ABAJO - ARRIBA) / (max - min);
    const f = v => v.toFixed(1), tono = v => v < bajo ? '#ff5468' : v > alto ? '#ffc247' : '#2ee6a6';
    const paso = (hasta - desde) / H > 12 ? 6 : (hasta - desde) / H > 6 ? 3 : 1;
    let eje = '';
    const h0 = new Date(desde); h0.setMinutes(0, 0, 0);
    for (let t = h0.getTime() + H; t < hasta; t += H) if (new Date(t).getHours() % paso === 0)
      eje += `<path d="M${f(X(t))} ${ARRIBA}V${ABAJO}" stroke="#ffffff10"/><text x="${f(X(t))}" y="${ALTO - 2}" text-anchor="middle" class="eje">${new Date(t).getHours()}h</text>`;
    // El color de la línea cambia en los límites alto y bajo.
    const corte = v => f(Math.max(0, Math.min(1, (Y(v) - ARRIBA) / (ABAJO - ARRIBA))));
    const degradado = `<linearGradient id="pl" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${ARRIBA}" y2="${ABAJO}"><stop offset="${corte(alto)}" stop-color="#ffc247"/><stop offset="${corte(alto)}" stop-color="#2ee6a6"/><stop offset="${corte(bajo)}" stop-color="#2ee6a6"/><stop offset="${corte(bajo)}" stop-color="#ff5468"/></linearGradient>`;
    const lineas = d.trozos.map(t => t.length > 1
      ? `<polyline class="traza" pathLength="1" fill="none" stroke="url(#pl)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${t.map(p => f(X(p.t)) + ',' + f(Y(p.g))).join(' ')}"/>`
      : `<circle cx="${f(X(t[0].t))}" cy="${f(Y(t[0].g))}" r="2.2" fill="${tono(t[0].g)}"/>`).join('');
    const dedos = d.dedo.map(p => `<circle cx="${f(X(p.t))}" cy="${f(Y(p.g))}" r="3.4" fill="#0a0f14" stroke="${tono(p.g)}" stroke-width="2"/>`).join('');
    // Carril inferior: un renglón por tipo; el texto se omite si pisaría al anterior.
    const libre = {};
    const marca = (r, y, color, texto) => {
      const x = X(r.t), cabe = !(libre[y] > x - 26);
      if (cabe) libre[y] = x;
      return `<path d="M${f(x)} ${y - 9}V${ARRIBA + 4}" stroke="${color}" stroke-opacity=".22" stroke-dasharray="2 3"/><circle cx="${f(x)}" cy="${y - 4}" r="3.2" fill="${color}"/>${cabe ? `<text x="${f(Math.min(x + 5, W - 30))}" y="${y}" class="eje" style="fill:${color}">${texto}</text>` : ''}`;
    };
    const carril = d.eventos.map(r => [
      r.ejercicio ? `<rect x="${f(X(r.t))}" y="${ARRIBA}" width="${f(Math.max(3, X(Math.min(hasta, r.t + r.ejercicio * M)) - X(r.t)))}" height="${ABAJO - ARRIBA}" rx="4" fill="#6cb8ff" opacity=".14"/>` : '',
      r.hc ? marca(r, 145, '#ffc247', n(r.hc) + ' rac') : '',
      r.rapida ? marca(r, 159, '#6cb8ff', n(r.rapida) + ' U') : '',
      r.lenta ? marca(r, 173, '#c69bff', n(r.lenta) + ' U') : ''].join('')).join('');
    const puntos = todos.sort((a, b) => a.t - b.t).map(p => ({ t: p.t, g: p.g, x: X(p.t), y: Y(p.g) }));
    const ult = d.sensor.at(-1);
    const enRango = d.sensor.length >= 6 ? Math.round(100 * d.sensor.filter(p => p.g >= bajo && p.g <= alto).length / d.sensor.length) : null;
    const resumen = `Glucosa de ${hora(desde)} a ${hora(hasta)}${todos.length ? `, entre ${Math.round(Math.min(...todos.map(p => p.g)))} y ${Math.round(Math.max(...todos.map(p => p.g)))}` : ''}`;
    const html = `<svg data-curva viewBox="0 0 ${W} ${ALTO}" role="img" aria-label="${resumen}"><defs>${degradado}</defs>
      <rect y="${f(Y(alto))}" width="${W}" height="${f(Y(bajo) - Y(alto))}" rx="6" fill="#2ee6a612"/>${eje}
      <text x="3" y="${f(Y(alto) - 3)}" class="eje">${alto}</text><text x="3" y="${f(Y(bajo) + 10)}" class="eje">${bajo}</text>
      ${carril}${lineas}${dedos}${ult && hasta - ult.t < 15 * M ? `<circle class="pulso" cx="${f(X(ult.t))}" cy="${f(Y(ult.g))}" r="5" fill="${tono(ult.g)}"/>` : ''}
      <g id="cursor" opacity="0"><path d="M0 ${ARRIBA}V${ABAJO}" stroke="#ffffff66"/><circle id="cursorP" r="5" fill="#fff"/></g></svg>`;
    return { html, puntos, enRango };
  };
  P.tarjeta = (o, horas, atras) => {
    const { desde, hasta } = P.tramo(o.ahora, horas, atras);
    const s = P.svg({ ...o, desde, hasta });
    const titulo = !atras ? `Últimas ${horas} h` : atras === 1 ? 'Ayer' : new Date(desde).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
    return {
      puntos: s.puntos,
      html: `<div class="card peli"><div class="fila"><button class="nav-d" data-dia="1" aria-label="Día anterior">‹</button><div style="text-align:center"><b>${titulo}</b><div class="mut" id="scrub">${s.enRango == null ? 'Desliza el dedo por la curva' : `${s.enRango} % en rango · desliza el dedo`}</div></div><button class="nav-d" data-dia="-1" aria-label="Día siguiente"${atras ? '' : ' disabled'}>›</button></div>
      ${s.html || '<div class="mut" style="text-align:center;padding:30px 0">Sin datos en este tramo.</div>'}
      ${atras ? '<button class="chip" data-dia="0">Volver a hoy</button>' : `<div class="seg">${P.VENTANAS.map(v => `<button class="${v === horas ? 'on' : ''}" data-vent="${v}">${v} h</button>`).join('')}</div>`}
      <div class="ley"><span style="--c:#ffc247">comida</span><span style="--c:#6cb8ff">rápida</span><span style="--c:#c69bff">lenta</span><span style="--c:#6cb8ff55">ejercicio</span></div></div>`
    };
  };
  if (typeof module !== 'undefined') module.exports = P; else g.Pelicula = P;
})(this);
