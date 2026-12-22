// Alimentos (mis platos, código de barras, foto) y extras (ejercicio, patrones, recordatorio). Sin datos personales.
(function (g) {
  const C = {};
  const FOTO_URL = 'https://n8n.arnpropiedades.com/webhook/marea-foto';
  const n1 = x => String(Math.round(x * 10) / 10).replace('.', ',');
  // Una ración son 10 g de hidratos.
  C.raciones = (gramos, hc100) => gramos > 0 && hc100 >= 0 ? Math.round(gramos * hc100 / 100) / 10 : 0;
  C.total = alimentos => Math.round(alimentos.reduce((a, x) => a + C.raciones(x.gramos, x.hc_por_100g), 0) * 10) / 10;
  C.producto = j => {
    const p = j && j.status === 1 && j.product, hc = p && p.nutriments && p.nutriments.carbohydrates_100g;
    return p && Number.isFinite(+hc) && hc !== '' ? { nombre: p.product_name_es || p.product_name || 'Producto', hc_por_100g: +hc } : null;
  };
  // Qué pasó con la glucosa entre 1 h 30 y 3 h después, la última vez que comiste ese plato.
  C.despues = (registros, plato) => {
    const orden = registros.filter(r => r.plato === plato).sort((a, b) => b.t - a.t);
    for (const r of orden) {
      const d = registros.filter(x => x.glucosa && x.t - r.t >= 90 * 6e4 && x.t - r.t <= 180 * 6e4).sort((a, b) => a.t - b.t)[0];
      if (d) return { t: r.t, antes: r.glucosa || null, despues: d.glucosa };
    }
    return null;
  };
  C.ejercicios = (registros, bajo) => registros.filter(r => r.ejercicio > 0 || /ejercicio/i.test(r.momento || '')).sort((a, b) => b.t - a.t).slice(0, 15).map(r => {
    const con = registros.filter(x => x.glucosa);
    const antes = con.filter(x => r.t - x.t >= 0 && r.t - x.t <= 90 * 6e4).sort((a, b) => b.t - a.t)[0];
    const dia = con.filter(x => x.t > r.t && x.t - r.t <= 864e5).sort((a, b) => a.t - b.t);
    return { t: r.t, min: r.ejercicio || null, antes: antes ? antes.glucosa : null, despues: dia[0] ? dia[0].glucosa : null, bajas: dia.filter(x => x.glucosa < bajo).length };
  });
  // Solo cuenta hechos; no propone cambios de tratamiento.
  C.patrones = (registros, ahora, bajo, alto) => {
    const f = Array.from({ length: 12 }, () => ({ n: 0, bajas: 0, altas: 0 }));
    for (const r of registros) if (r.glucosa && r.t > ahora - 14 * 864e5 && r.t <= ahora) {
      const x = f[Math.floor(new Date(r.t).getHours() / 2)];
      x.n++; if (r.glucosa < bajo) x.bajas++; else if (r.glucosa > alto) x.altas++;
    }
    const out = [];
    f.forEach((x, i) => {
      const franja = `entre las ${i * 2} y las ${i * 2 + 2} h`;
      if (x.bajas >= 2) out.push({ tipo: 'low', texto: `${x.bajas} de ${x.n} mediciones ${franja} estuvieron bajas.` });
      if (x.n >= 4 && x.altas / x.n >= .5) out.push({ tipo: 'hi', texto: `${x.altas} de ${x.n} mediciones ${franja} estuvieron altas.` });
    });
    return out;
  };
  // Evento diario para el Calendario del iPhone, que sí avisa con la app cerrada.
  C.ics = (hhmm, texto, hoy) => {
    const d = `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, '0')}${String(hoy.getDate()).padStart(2, '0')}T${hhmm.replace(':', '')}00`;
    const limpio = texto.replace(/[\r\n]+/g, ' ').replace(/([,;\\])/g, '\\$1');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Marea//ES', 'BEGIN:VEVENT', `UID:marea-${d}@marea`, `DTSTAMP:${d}`, `DTSTART:${d}`, 'RRULE:FREQ=DAILY', `SUMMARY:${limpio}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${limpio}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  };

  // ---- pantallas ----
  C.analisis = null; // última foto o producto, pendiente de que se revise
  const fecha = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const filas = a => a.alimentos.map((x, i) => `<label class="f"><span>${esc(x.nombre)}<div class="mut">${n1(x.hc_por_100g)} g de hidratos por 100 g</div></span><input inputmode="decimal" data-gramos="${i}" value="${x.gramos || ''}" placeholder="gramos"></label>`).join('');
  C.vista = (platos, registros) => {
    const a = C.analisis;
    return `<h1>Comida</h1>
    <h2>Foto del plato</h2><div class="card"><div class="mut">Es una estimación y puede fallar en varias raciones. Revisa los gramos.</div>
    <label class="btn">📷 Hacer o elegir foto<input type="file" id="foto" accept="image/*" hidden></label></div>
    <h2>Código de barras</h2><div class="card"><input inputmode="numeric" id="codigo" placeholder="Escribe los números del código" style="width:100%"><button class="btn alt" data-codigo>Buscar producto</button><div class="mut">Datos de Open Food Facts; comprueba la etiqueta.</div></div>
    <div id="estadoComida" class="card aviso" hidden></div>
    ${a ? `<div class="card"><b>Revisa antes de usar</b>${filas(a)}${a.duda ? `<div class="mut">${esc(a.duda)}</div>` : ''}<div style="font-size:30px;margin-top:8px" class="ok" id="totalRac">${n1(C.total(a.alimentos))} raciones</div>
      <button class="btn" data-usar>Apuntar en un registro</button><button class="btn alt" data-aplato>Guardar en Mis platos</button></div>` : ''}
    <h2>Mis platos</h2><div class="card">${platos.map((p, i) => { const d = C.despues(registros, p.nombre); return `<div class="item"><div data-plato="${i}" style="flex:1">${esc(p.nombre)} ${p.grasa ? '🧈' : ''}<div class="mut">${n1(p.hc)} raciones${d ? ` · ${fecha(d.t)}: ${d.antes ? Math.round(d.antes) + ' → ' : 'después '}${Math.round(d.despues)} mg/dL` : ''}</div></div><button class="chip" data-quitaplato="${i}">✕</button></div>`; }).join('') || '<div class="mut">Guarda aquí lo que comes a menudo.</div>'}
    <label class="f">Nombre<input type="text" id="p_nombre" maxlength="60"></label><label class="f">Raciones<input inputmode="decimal" id="p_hc"></label><label class="f">Comida grasa (pizza, fritos…)<input type="checkbox" id="p_grasa" style="width:auto"></label><button class="btn alt" data-nuevoplato>Añadir plato</button></div>`;
  };
  C.vistaExtras = (registros, A) => {
    const p = C.patrones(registros, Date.now(), A.bajo, A.alto), e = C.ejercicios(registros, A.bajo);
    const v = x => x == null ? '—' : Math.round(x);
    return `<h1>Ejercicio y patrones</h1>
    <h2>Últimos 14 días</h2><div class="card">${p.map(x => `<div class="item ${x.tipo}">${x.texto}</div>`).join('') || '<div class="mut">Sin patrones repetidos con las mediciones apuntadas.</div>'}<div class="mut">Coméntalos con tu equipo médico antes de cambiar nada.</div></div>
    <h2>Deporte: antes → después</h2><div class="card">${e.map(x => `<div class="item"><div>${fecha(x.t)}${x.min ? ` · ${x.min} min` : ''}<div class="mut">antes ${v(x.antes)} → después ${v(x.despues)} mg/dL${x.bajas ? ` · <span class="low">${x.bajas} bajas en 24 h</span>` : ''}</div></div></div>`).join('') || '<div class="mut">Apunta los minutos de ejercicio en un registro para compararlo.</div>'}</div>`;
  };

  const aviso = t => { const e = document.getElementById('estadoComida'); if (e) { e.hidden = !t; e.textContent = t || ''; } };
  async function reducir(file) {
    const img = await createImageBitmap(file), k = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .8).split(',')[1];
  }
  C.foto = async (file, clave) => {
    if (!clave) return aviso('Primero conecta el sensor en Más: la foto usa la misma clave.');
    aviso('Analizando la foto…');
    try {
      const r = await fetch(FOTO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Plan-Key': clave }, body: JSON.stringify({ imagen: await reducir(file) }), signal: AbortSignal.timeout(60000) });
      if (r.status === 404) return aviso('La foto todavía no está activada en tu servidor.');
      const j = await r.json();
      if (!r.ok || !j.ok || !Array.isArray(j.alimentos)) return aviso('No se ha podido analizar: ' + (j.fallo || 'error ' + r.status) + '.');
      C.analisis = { alimentos: j.alimentos, duda: j.duda }; pintar();
    } catch { aviso('No se ha podido analizar la foto. Puede que aún no esté activada o que no haya conexión.'); }
  };
  C.codigo = async codigo => {
    if (!/^\d{8,14}$/.test(codigo)) return aviso('El código tiene entre 8 y 14 números.');
    aviso('Buscando…');
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=product_name,product_name_es,nutriments`, { signal: AbortSignal.timeout(15000) });
      const p = C.producto(await r.json());
      if (!p) return aviso('No está en la base de datos o no tiene hidratos. Mira la etiqueta.');
      C.analisis = { alimentos: [{ ...p, gramos: 0 }], duda: 'Pon los gramos que vas a comer.' }; pintar();
    } catch { aviso('No se ha podido buscar. Revisa la conexión.'); }
  };
  if (typeof module !== 'undefined') module.exports = C; else g.Comida = C;
})(this);
