// Modo entreno: registra y recuerda. Nunca propone dosis ni cuánto comer. Sin datos personales.
(function (g) {
  const E = {}, M = 6e4;
  E.TIPOS = ['Fuerza', 'Resistencia', 'Intervalos', 'Equipo o pala', 'Otro'];
  E.CADA = 30; // minutos entre avisos para mirar el sensor
  E.minutos = (s, ahora) => Math.max(0, Math.round((ahora - s.ini) / M));
  E.tocaMirar = (s, ahora) => ahora - (s.visto || s.ini) >= E.CADA * M;
  // Al terminar se guarda como un registro más del diario.
  E.registro = (s, ahora, id) => ({
    id, t: s.ini, ejercicio: Math.min(600, Math.max(1, E.minutos(s, ahora))), momento: 'Antes del ejercicio',
    glucosa: s.glucosa || null, hc: s.hc || null, rapida: null, lenta: null, peso: null, plato: '', zona: '', zonaL: '', dedo: '', grasa: false,
    nota: ['Entreno', s.tipo, s.competicion ? 'competición' : '', s.hc ? 'raciones tomadas durante el entreno' : ''].filter(Boolean).join(' · ')
  });
  const reloj = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  E.vista = (s, sensor, ahora, bajo) => {
    const gl = sensor ? `<b class="medio ${sensor.v < bajo ? 'low' : ''}">${sensor.v} ${sensor.flecha || ''}</b><div class="mut">mg/dL · hace ${sensor.min} min</div>` : '<b class="medio">—</b><div class="mut">sin lectura del sensor: mira el Libre</div>';
    if (!s) return `<h1>Entreno</h1>
    <div class="card heroe">${gl}</div>
    <div class="card"><b>Antes de empezar</b><div class="mut">Elige el tipo y empieza. Te recordará mirar el sensor mientras la app esté abierta.</div>
    <div class="chips" style="flex-wrap:wrap;margin:10px 0">${E.TIPOS.map((t, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-etipo="${t}">${t}</button>`).join('')}</div>
    <label class="f">Competición<input type="checkbox" id="e_compe" style="width:auto"></label>
    <button class="btn" data-eini>Empezar entreno</button></div>
    <div class="card mut">Compitiendo, los nervios pueden subir la glucosa. Tras esfuerzos largos o de tarde, la bajada puede llegar horas después, también de madrugada. El sensor va con retraso cuando la glucosa cambia deprisa: ante la duda, mide en el dedo. Confirma tus pautas de deporte con tu equipo médico.</div>`;
    const m = E.minutos(s, ahora);
    return `<h1>En entreno</h1>
    <button class="btn h-boton ${sensor && sensor.v < bajo ? 'urge' : ''}" data-go="hipo">Tengo una hipo</button>
    <div class="card heroe"><div class="mut">${s.tipo}${s.competicion ? ' · competición' : ''}</div><div class="h-reloj">${reloj(m)}</div>${gl}</div>
    ${E.tocaMirar(s, ahora) ? `<div class="card aviso">Mira el sensor ahora.<button class="btn alt" data-evisto>Ya lo he mirado</button></div>` : ''}
    <div class="card"><div class="fila"><div><b>Hidratos tomados</b><div class="mut">${String(s.hc || 0).replace('.', ',')} raciones</div></div><button class="chip" data-ehc="0.5">+ ½</button><button class="chip" data-ehc="1">+ 1</button><button class="chip" data-ehc="-0.5">−</button></div></div>
    <button class="btn" data-efin>Terminar y guardar</button><button class="btn del" data-eanular>Descartar</button>`;
  };
  // Líneas del Atajo de Salud: W|tipo|inicio|fin (entreno) y S|inicio|fin|fase (sueño). El resto se ignora.
  E.salud = (texto, ahora) => {
    const out = { entrenos: [], sueno: [] }, desde = ahora - 30 * 864e5;
    for (const l of String(texto || '').split(/\r?\n/)) {
      const c = l.split('|').map(x => x.trim());
      const [a, b] = c[0] === 'W' ? [Date.parse(c[2]), Date.parse(c[3])] : c[0] === 'S' ? [Date.parse(c[1]), Date.parse(c[2])] : [NaN, NaN];
      if (!(b > a) || b < desde || b - a > 864e5) continue;
      if (c[0] === 'W') out.entrenos.push({ t: a, min: Math.round((b - a) / M), tipo: c[1] || 'Entreno' });
      else if (!/despiert|awake|en cama|in ?bed/i.test(c[3] || '')) out.sueno.push([a, b]);
    }
    return out;
  };
  // Horas dormidas en las últimas 24 h (vale también para quien duerme de día por turnos).
  E.dormido = (sueno, ahora) => {
    let total = 0, fin = 0;
    for (const [a, b] of [...sueno].filter(x => x[1] > ahora - 864e5 && x[0] < ahora).sort((x, y) => x[0] - y[0])) {
      const ini = Math.max(a, fin, ahora - 864e5);
      if (b > ini) { total += b - ini; fin = b; }
    }
    return total ? Math.round(total / M) : null;
  };
  // Entrenos del reloj que no estén ya apuntados en el diario.
  E.sinApuntar = (entrenos, registros) => entrenos.filter(w => !registros.some(r => r.ejercicio && Math.abs(r.t - w.t) < 45 * M)).map(w => ({ t: w.t, ejercicio: w.min }));
  if (typeof module !== 'undefined') module.exports = E; else g.Entreno = E;
})(this);
