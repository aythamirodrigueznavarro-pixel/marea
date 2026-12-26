// Calculadora de bolo. NO es un producto sanitario validado: orienta, y la dosis la decide siempre la persona.
// Sin datos personales: el ratio, la sensibilidad y el objetivo se escriben en el móvil y se guardan solo allí.
(function (g) {
  const B = {};
  const num = s => { const n = parseFloat(String(s ?? '').trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const dentro = (v, [a, b]) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
  const limpio = x => Math.round(x * 1e4) / 1e4;

  // Límites de cordura: fuera de ellos no se calcula.
  B.LIM = { ratio: [0.1, 4], sens: [10, 400], objetivo: [80, 200], dia: [2, 8], max: [1, 30], glucosa: [20, 600], raciones: [0, 30] };
  B.AJUSTES = [0, -25, -50];
  B.CADUCA = 10 * 6e4; // lo tecleado en la calculadora deja de valer
  B.RECIENTE = 30 * 6e4; // una glucosa apuntada cuenta como conocida

  // La glucosa mostrada es siempre la lectura actual, salvo la tecleada a mano hace poco.
  B.refrescar = (e, sensor, ahora) => {
    if (e.tocado && ahora - (e.hg || 0) > B.CADUCA) { e.tocado = false; e.g = ''; e.sensor = false; }
    if (e.hora && ahora - e.hora > B.CADUCA) { e.hora = 0; e.r = ''; e.aj = 0; }
    if (e.tocado) return e;
    if (sensor) { e.g = String(Math.round(sensor.v)); e.sensor = true; }
    else if (e.sensor) { e.g = ''; e.sensor = false; }
    return e;
  };

  // Última glucosa que se conoce (sensor o diario), para no ignorar una bajada con el campo vacío.
  B.conocida = (registros, sensor, ahora) => [sensor, ...(registros || []).map(r => ({ v: num(r.glucosa), t: r.t }))]
    .filter(x => x && x.v > 0 && Number.isFinite(x.t) && ahora - x.t <= B.RECIENTE && x.t - ahora < 5 * 6e4)
    .sort((a, b) => b.t - a.t)[0] || null;

  // La medida más baja de los últimos 30 minutos, venga del diario, del sensor o de la curva guardada.
  B.minima = (registros, sensor, curva, ahora) => [sensor, ...(registros || []).map(r => ({ v: num(r.glucosa), t: r.t })), ...(curva || []).map(p => ({ v: num(p[1]), t: p[0] }))]
    .filter(x => x && x.v > 0 && Number.isFinite(x.t) && ahora - x.t <= B.RECIENTE && x.t - ahora < 5 * 6e4)
    .sort((a, b) => a.v - b.v)[0] || null;

  B.minutos = h => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(h || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };

  // Tramo vigente a una hora: el último que empieza antes o a esa hora; de madrugada, el último del día anterior.
  B.tramo = (lista, fecha) => {
    const t = (lista || []).map(x => ({ m: B.minutos(x.h), h: x.h, v: x.v })).filter(x => x.m !== null).sort((a, b) => a.m - b.m);
    if (!t.length) return null;
    const ahora = fecha.getHours() * 60 + fecha.getMinutes();
    let r = t[t.length - 1];
    for (const x of t) if (x.m <= ahora) r = x;
    return r;
  };

  B.validar = c => {
    const e = []; c = c || {};
    const lista = (l, lim, nombre) => {
      if (!Array.isArray(l) || !l.length) return e.push(`Falta ${nombre}.`);
      const horas = new Set();
      for (const x of l) {
        const m = B.minutos(x.h);
        if (m === null) e.push(`Hay una hora sin poner en ${nombre}.`);
        else if (horas.has(m)) e.push(`Hay una hora repetida en ${nombre}.`); else horas.add(m);
        if (!dentro(x.v, lim)) e.push(`En ${nombre}, cada valor debe estar entre ${String(lim[0]).replace('.', ',')} y ${lim[1]}.`);
      }
    };
    lista(c.ratios, B.LIM.ratio, 'el ratio'); lista(c.sens, B.LIM.sens, 'la sensibilidad');
    if (!dentro(c.objetivo, B.LIM.objetivo)) e.push('Falta el objetivo (entre 80 y 200 mg/dL).');
    if (!dentro(c.dia, B.LIM.dia)) e.push('Falta la duración de la insulina (entre 2 y 8 horas).');
    if (c.paso !== 1) e.push('La precisión de la dosis debe ser 1 U (plumas de unidades enteras).');
    if (!dentro(c.max, B.LIM.max)) e.push('Falta tu dosis máxima de una vez (entre 1 y 30 U).');
    return [...new Set(e)];
  };

  // Insulina rápida que sigue haciendo efecto: descenso lineal a lo largo de la duración.
  B.activa = (regs, ahora, horas) => limpio((regs || []).reduce((s, r) => {
    const u = num(r.rapida); if (!(u > 0) || !Number.isFinite(r.t)) return s;
    const edad = (ahora - r.t) / 36e5;
    if (edad >= horas || edad < -24) return s;
    return s + u * (edad <= 0 ? 1 : 1 - edad / horas);
  }, 0));

  // Al múltiplo más cercano; si queda justo en medio, hacia abajo.
  B.redondear = (x, paso) => Math.max(0, Math.ceil(limpio(x) / paso - 0.5 - 1e-9) * paso);

  B.calcular = ({ glucosa = null, raciones = null, ajuste = 0, ahora, registros, cfg, bajo = 70, sensor = null, curva = null }) => {
    const err = B.validar(cfg); if (err.length) return { ok: false, motivo: err[0] };
    if (!Number.isFinite(ahora)) return { ok: false, motivo: 'Hora no válida.' };
    if (glucosa !== null && !dentro(glucosa, B.LIM.glucosa)) return { ok: false, motivo: 'La glucosa debe estar entre 20 y 600 mg/dL.' };
    const rac = raciones ?? 0;
    if (!dentro(rac, B.LIM.raciones)) return { ok: false, motivo: 'Las raciones deben estar entre 0 y 30.' };
    if (!B.AJUSTES.includes(ajuste)) return { ok: false, motivo: 'Ajuste no válido.' };
    if (glucosa === null && !rac) return { ok: false, motivo: 'Pon tu glucosa, las raciones o las dos cosas.' };
    const umbral = Math.max(70, +bajo || 70);
    if (glucosa !== null && glucosa < umbral) return { ok: false, hipo: true, motivo: `Glucosa baja (${Math.round(glucosa)} mg/dL). Trata primero la bajada con hidratos rápidos y no te pongas insulina ahora.` };
    const sabida = B.minima(registros, sensor, curva, ahora);
    if (sabida && sabida.v < umbral) return { ok: false, hipo: true, motivo: `Has marcado ${Math.round(sabida.v)} mg/dL hace ${Math.max(0, Math.round((ahora - sabida.t) / 6e4))} min. Tras una bajada la calculadora se bloquea 30 minutos: no te pongas insulina sin medirte otra vez y decide con tu pauta.` };
    const ultima = glucosa === null ? B.conocida(registros, sensor, ahora) : null;
    const f = new Date(ahora), ratio = B.tramo(cfg.ratios, f), sens = B.tramo(cfg.sens, f);
    const comida = limpio(rac * ratio.v);
    const correccion = glucosa !== null ? limpio((glucosa - cfg.objetivo) / sens.v) : ultima && ultima.v < cfg.objetivo ? limpio((ultima.v - cfg.objetivo) / sens.v) : 0;
    const activa = B.activa(registros, ahora, cfg.dia);
    const bruto = limpio(comida + correccion - activa);
    const exacta = bruto > 0 ? limpio(bruto * (1 + ajuste / 100)) : bruto;
    let dosis = B.redondear(exacta, cfg.paso);
    const avisos = []; let tope = false;
    if (glucosa === null) avisos.push(correccion < 0 ? `Sin glucosa escrita: se ha restado por tu última medida (${Math.round(ultima.v)} mg/dL).` : 'Sin glucosa: solo se ha contado la comida, sin corrección.');
    if (dosis > cfg.max) return { ok: false, motivo: `La cuenta da ${String(dosis).replace('.', ',')} U y supera tu máximo de ${String(cfg.max).replace('.', ',')} U. No se propone dosis: revisa lo que has escrito.` };
    if (exacta <= 0 && (correccion < 0 || activa > 0)) avisos.push('Con tu glucosa y la insulina que aún tienes activa, la cuenta no da insulina. Vigila una posible bajada.');
    if (glucosa !== null && glucosa >= 250) avisos.push('Glucosa muy alta: sigue la pauta de tu endocrino y mira cetonas si no baja.');
    return { ok: true, dosis, exacta, bruto, comida, correccion, activa, ratio, sens, objetivo: cfg.objetivo, raciones: rac, glucosa, ajuste, tope, avisos };
  };

  // Ajustes desde un archivo propio: solo se toman los campos conocidos; lo demás se ignora.
  B.leerAjustes = texto => {
    let d; try { d = JSON.parse(texto); } catch { return null; }
    const c = d && d.calculadora; if (!c || typeof c !== 'object') return null;
    const tramos = l => Array.isArray(l) && l.length ? l.map(x => ({ h: String(x?.h ?? ''), v: num(x?.v) })) : null;
    const r = {}, ratios = tramos(c.ratios), sens = tramos(c.sens);
    if (ratios) r.ratios = ratios;
    if (sens) r.sens = sens;
    for (const k of ['objetivo', 'dia', 'paso', 'max']) if (num(c[k]) !== null) r[k] = num(c[k]);
    return Object.keys(r).length ? r : null;
  };

  // ---------- Pantalla (solo en el navegador) ----------
  const n = x => String(Math.round(x * 100) / 100).replace('.', ',');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const vacio = () => ({ acepto: 0, ratios: [{ h: '00:00', v: null }], sens: [{ h: '00:00', v: null }], objetivo: null, dia: null, paso: null, max: null });
  B.est = { g: '', r: '', aj: 0, sensor: false, editar: false };
  B.cfg = A => A.bolo || (A.bolo = vacio());

  const AVISO = 'No es un producto sanitario ni está validada por nadie. Repasa la cuenta y decide tú la dosis.';

  const cuenta = x => {
    const e = B.refrescar(B.est, x.sensor, Date.now());
    if (x.hipo) return { ok: false, hipo: true, motivo: 'Tienes una bajada sin cerrar. No te pongas insulina: termina antes «Tengo una hipo».' };
    if (x.pendiente) return { ok: false, motivo: 'Tienes un registro a medias con insulina rápida. Guárdalo o vacíalo antes de calcular.' };
    if (x.fallo) return { ok: false, motivo: 'No se ha podido guardar en el móvil: puede faltar insulina por contar. No uses la calculadora hasta guardar bien (haz una copia).' };
    return B.calcular({ glucosa: num(e.g), raciones: num(e.r), ajuste: e.aj, ahora: Date.now(), registros: x.R, cfg: B.cfg(x.A), bajo: x.A.bajo, sensor: x.sensor, curva: x.curva });
  };
  const origen = (e, s) => e.sensor && s ? `Glucosa del sensor, hace ${Math.max(0, Math.round((Date.now() - s.t) / 6e4))} min ${s.flecha || ''} (puedes cambiarla)` : 'Glucosa ahora (mg/dL)';

  // Pone al día la pantalla sin rehacerla (no cierra el teclado).
  B.actualizar = x => {
    const res = document.getElementById('b_res'); if (!res) return;
    const h = B.resultado(x), e = B.est, set = (id, v) => { const el = document.getElementById(id); if (el && el.value !== v) el.value = v; };
    if (res.innerHTML !== h) res.innerHTML = h;
    set('b_g', e.g); set('b_r', e.r);
    const o = document.getElementById('b_origen'); if (o) o.textContent = origen(e, x.sensor);
    document.querySelectorAll('[data-baj]').forEach(b => b.classList.toggle('on', +b.dataset.baj === e.aj));
  };

  B.resultado = x => {
    const r = cuenta(x), c = B.cfg(x.A), e = B.est;
    if (!r.ok) return `<div class="card b-res ${r.hipo ? 'b-hipo' : ''}"><b class="medio ${r.hipo ? 'low' : ''}">${r.hipo ? 'No te pongas insulina' : 'Dosis orientativa'}</b><div class="mut" style="margin-top:6px">${esc(r.motivo)}</div></div>`;
    const s = x.sensor, av = [...r.avisos];
    if (x.enfermo) av.unshift('Estás en modo enfermo: la cuenta no lo tiene en cuenta. Sigue la pauta de tu endocrino y mira cetonas.');
    if (e.sensor && s && /[↓↘]/.test(s.flecha || '')) av.unshift('El sensor marca que estás bajando y la calculadora no lo tiene en cuenta.');
    const fila = (t, d, v) => `<div class="b-fila"><span>${t}<small>${d}</small></span><b>${v}</b></div>`;
    const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + n(Math.abs(v));
    return `<div class="card b-res"><div class="mut">Dosis orientativa de ${esc(x.A.rapida)}</div><div class="b-dosis">${n(r.dosis)}<span>U</span></div>
    ${fila('Comida', `${n(r.raciones)} ${r.raciones === 1 ? 'ración' : 'raciones'} × ${n(r.ratio.v)} (ratio desde las ${esc(r.ratio.h)})`, sg(r.comida))}
    ${fila('Corrección', r.glucosa === null ? 'sin glucosa' : `(${n(r.glucosa)} − ${n(r.objetivo)}) ÷ ${n(r.sens.v)}`, sg(r.correccion))}
    ${fila('Insulina activa', `rápida de las últimas ${n(c.dia)} h`, sg(-r.activa))}
    ${r.ajuste && r.bruto > 0 ? fila('Ajuste por ejercicio', `${r.ajuste} %`, sg(r.exacta - r.bruto)) : ''}
    ${fila('Cuenta exacta', `redondeada a ${n(c.paso)} U`, (r.exacta < 0 ? '−' : '') + n(Math.abs(r.exacta)))}
    ${av.map(t => `<div class="b-av">${esc(t)}</div>`).join('')}
    ${r.dosis > 0 && !r.tope ? `<button class="btn" data-b="apuntar" data-u="${r.dosis}">Me pongo ${n(r.dosis)} U: guardar en el diario</button>` : ''}</div>`;
  };

  const fin = err => err.length ? `<div class="card b-hipo"><b>Falta por completar</b>${err.map(t => `<div class="mut">· ${esc(t)}</div>`).join('')}</div>` : '<button class="btn" data-b="listo">Usar la calculadora</button>';
  const ajustes = (x, err) => {
    const c = B.cfg(x.A);
    const tramos = (k, unidad) => c[k].map((t, i) => `<div class="b-tramo"><span class="mut">desde</span><input type="time" data-bt="${k}:${i}:h" value="${esc(t.h)}"><input inputmode="decimal" data-bt="${k}:${i}:v" value="${t.v == null ? '' : n(t.v)}" placeholder="${unidad}">${c[k].length > 1 ? `<button type="button" data-bq="${k}:${i}">✕</button>` : ''}</div>`).join('') + `<button type="button" class="chip" data-bmas="${k}">＋ Añadir otra hora</button>`;
    const uno = (k, t, ph) => `<label class="f">${t}<input inputmode="decimal" data-bs="${k}" value="${c[k] == null ? '' : n(c[k])}" placeholder="${ph}"></label>`;
    return `<h1>Ajustes de la calculadora</h1>
    <div class="card"><div class="mut">Cópialos de Diabetes:M: <b>Configuración → Tratamiento</b> (ratio, sensibilidad, duración y precisión) y <b>Rangos de la glucemia</b> (objetivo). Se guardan solo en este móvil.</div><label class="btn alt">Cargar mis ajustes desde un archivo<input type="file" id="bfile" hidden></label></div>
    <h2>Ratio</h2><div class="card"><div class="mut" style="margin-bottom:6px">Unidades de rápida por cada ración (10 g de hidratos).</div>${tramos('ratios', 'U por ración')}</div>
    <h2>Sensibilidad</h2><div class="card"><div class="mut" style="margin-bottom:6px">Cuántos mg/dL te baja la glucosa 1 unidad de rápida.</div>${tramos('sens', 'mg/dL por U')}</div>
    <h2>Lo demás</h2><div class="card">${uno('objetivo', 'Objetivo (mg/dL)', '—')}${uno('dia', 'Duración de la rápida (horas)', '—')}
    <label class="f">Precisión de la dosis<select data-bs="paso"><option value="">—</option><option value="1" ${c.paso === 1 ? 'selected' : ''}>1 U</option></select></label>
    ${uno('max', 'Dosis máxima de una vez (U)', '—')}<div class="mut" style="margin-top:6px">La dosis máxima es un tope de seguridad: si la cuenta sale mayor, casi seguro que hay un dato mal escrito.</div></div>
    <div id="b_fin">${fin(err)}</div>
    <button class="btn alt" data-go="mas">Volver</button>`;
  };

  B.vista = x => {
    const c = B.cfg(x.A), e = B.est;
    if (!c.acepto) return `<h1>Calculadora</h1><div class="card b-hipo"><b class="medio">Antes de activarla</b>
      <div class="mut" style="margin-top:8px">Esta calculadora propone una dosis de insulina rápida con tu ratio, tu sensibilidad, tu objetivo y la insulina que aún tienes activa.</div>
      <div class="mut" style="margin-top:8px"><b>No es un producto sanitario y nadie la ha validado.</b> Un dato mal puesto o un fallo del programa puede dar una dosis equivocada, y una dosis de más puede causar una hipoglucemia grave.</div>
      <div class="mut" style="margin-top:8px">Úsala para orientarte, repasa siempre la cuenta que te enseña y, si algo no te cuadra, no te la pongas.</div></div>
      <button class="btn" data-b="aceptar">Lo entiendo: activarla en este móvil</button><button class="btn alt" data-go="mas">Volver</button>`;
    const err = B.validar(c);
    if (err.length || e.editar) return ajustes(x, err);
    const s = x.sensor;
    B.refrescar(e, s, Date.now());
    return `<h1>Calculadora</h1>
    <div class="card heroe"><div class="mut" id="b_origen">${esc(origen(e, s))}</div><input class="gl" inputmode="numeric" id="b_g" value="${esc(e.g)}" placeholder="—"></div>
    <div class="card"><label class="f">Raciones (10 g)<span class="paso"><button type="button" data-bp="-0.5">−</button><input inputmode="decimal" id="b_r" value="${esc(e.r)}" placeholder="—"><button type="button" data-bp="0.5">+</button></span></label>
    <div class="mut" style="margin:8px 0 6px">¿Has hecho o vas a hacer ejercicio?</div><div class="chips">${[[0, 'No'], [-25, 'Sí: 25 % menos'], [-50, 'Sí: 50 % menos']].map(([v, t]) => `<button type="button" class="chip ${e.aj === v ? 'on' : ''}" data-baj="${v}">${t}</button>`).join('')}</div></div>
    <div id="b_res">${B.resultado(x)}</div>
    <div class="mut b-pie">${AVISO}</div>
    <button class="btn alt" data-b="editar">Mis ajustes (ratio, sensibilidad, objetivo)</button><button class="btn alt" data-go="mas">Volver</button>`;
  };

  // x(): { A, R, sensor, guardar, pintar, apuntar }
  B.conecta = x => {
    const res = () => B.actualizar(x());
    document.addEventListener('input', ev => {
      const el = ev.target, e = B.est;
      if (el.id === 'b_g') { e.g = el.value; e.sensor = false; e.tocado = true; e.hg = Date.now(); res(); }
      if (el.id === 'b_r') { e.r = el.value; e.hora = Date.now(); res(); }
    });
    const repasar = () => { const d = document.getElementById('b_fin'); if (d) d.innerHTML = fin(B.validar(B.cfg(x().A))); };
    document.addEventListener('change', ev => {
      const el = ev.target, c = () => B.cfg(x().A);
      if (el.id === 'bfile') {
        const file = el.files[0]; if (!file) return;
        return file.text().then(t => {
          const nuevos = B.leerAjustes(t);
          if (!nuevos) return alert('Ese archivo no tiene ajustes de la calculadora.');
          Object.assign(c(), nuevos); B.est.editar = true; x().guardar(); x().pintar();
          alert('Ajustes cargados. Repásalos antes de usar la calculadora.');
        });
      }
      if (el.dataset.bt) { const [k, i, campo] = el.dataset.bt.split(':'); c()[k][+i][campo] = campo === 'h' ? el.value : num(el.value); B.est.editar = true; x().guardar(); repasar(); }
      else if (el.dataset.bs) { c()[el.dataset.bs] = num(el.value); B.est.editar = true; x().guardar(); repasar(); }
    });
    document.addEventListener('click', ev => {
      const t = s => ev.target.closest(s), e = B.est, c = () => B.cfg(x().A); let b;
      if (b = t('[data-bp]')) { ev.preventDefault(); const v = Math.min(30, Math.max(0, Math.round(((num(e.r) || 0) + +b.dataset.bp) * 10) / 10)); e.r = v ? n(v) : ''; e.hora = Date.now(); document.getElementById('b_r').value = e.r; return res(); }
      if (b = t('[data-baj]')) { e.aj = +b.dataset.baj; e.hora = Date.now(); return res(); }
      if (b = t('[data-bmas]')) { c()[b.dataset.bmas].push({ h: '', v: null }); x().guardar(); return x().pintar(); }
      if (b = t('[data-bq]')) { const [k, i] = b.dataset.bq.split(':'); c()[k].splice(+i, 1); x().guardar(); return x().pintar(); }
      if (!(b = t('[data-b]'))) return;
      const a = b.dataset.b;
      if (a === 'aceptar') { if (!confirm('Vas a activar una calculadora de insulina que no está validada como producto sanitario. Un error puede causar una hipoglucemia grave. ¿La activas?')) return; c().acepto = Date.now(); e.editar = true; x().guardar(); return x().pintar(); }
      if (a === 'editar') { e.editar = true; x().pintar(); return scrollTo(0, 0); }
      if (a === 'listo') { e.editar = false; x().pintar(); return scrollTo(0, 0); }
      if (a === 'apuntar') {
        const u = +b.dataset.u, ahora = cuenta(x());
        if (!ahora.ok || ahora.dosis !== u || ahora.tope) { res(); return alert('La cuenta ha cambiado. Revísala antes de ponerte nada.'); }
        if (x().apuntar(ahora.glucosa, ahora.raciones, u)) { B.est = { g: '', r: '', aj: 0, sensor: false, editar: false }; x().pintar(); }
      }
    });
  };

  if (typeof module !== 'undefined') module.exports = B; else g.Bolo = B;
})(this);
