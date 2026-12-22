// Turnos de trabajo: se marca cada día y se compara cómo va la glucosa en cada turno.
(function (g) {
  const T = {};
  T.TIPOS = { M: ['Mañana', '#ffbe55'], T: ['Tarde', '#22d3ee'], N: ['Noche', '#8b7bff'], L: ['Libre', '#3df5b0'] };
  T.dia = t => { const d = new Date(t), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

  // Lo apuntado antes de las 8:00 tras un turno de noche cuenta en el día en que empezó el turno.
  T.diaDe = (t, turnos) => { const d = new Date(t); if (d.getHours() < 8) { const a = new Date(t); a.setDate(a.getDate() - 1); if (turnos[T.dia(a)] === 'N') return T.dia(a); } return T.dia(t); };
  T.resumen = (registros, turnos, desde, hasta, bajo, alto) => Object.keys(T.TIPOS).map(k => {
    const rs = registros.filter(r => r.t > desde && r.t <= hasta && turnos[T.diaDe(r.t, turnos)] === k);
    const dias = new Set(rs.map(r => T.diaDe(r.t, turnos))).size, gl = rs.map(r => r.glucosa).filter(x => x > 0);
    const suma = c => rs.reduce((a, r) => a + (+r[c] || 0), 0), uno = x => Math.round(x * 10) / 10;
    return {
      k, dias, mediciones: gl.length,
      media: gl.length ? Math.round(gl.reduce((a, b) => a + b, 0) / gl.length) : null,
      enRango: gl.length ? Math.round(100 * gl.filter(x => x >= bajo && x <= alto).length / gl.length) : null,
      bajas: gl.filter(x => x < bajo).length,
      rapida: dias ? uno(suma('rapida') / dias) : null,
      raciones: dias ? uno(suma('hc') / dias) : null,
    };
  });

  // mes: 'AAAA-MM'. pincel: el turno que se pone al tocar un día.
  T.vista = ({ turnos, registros, mes, pincel, dias, ahora, bajo, alto }) => {
    const [a, m] = mes.split('-').map(Number), primero = new Date(a, m - 1, 1), n = new Date(a, m, 0).getDate(), hueco = (primero.getDay() + 6) % 7;
    const celdas = [...Array(hueco).fill('<span></span>'), ...Array.from({ length: n }, (_, i) => {
      const d = `${mes}-${String(i + 1).padStart(2, '0')}`, k = turnos[d], c = T.TIPOS[k];
      return `<button type="button" data-turno="${d}" style="${c ? `background:${c[1]};color:#061018;` : ''}${d === T.dia(ahora) ? 'outline:2px solid #fff;' : ''}">${i + 1}<small>${c ? k : ''}</small></button>`;
    })].join('');
    const filas = T.resumen(registros, turnos, ahora - dias * 864e5, ahora, bajo, alto).map(r => {
      const [nombre, color] = T.TIPOS[r.k];
      return `<div class="card"><div class="fila"><b style="color:${color}">${nombre}</b><span class="mut">${r.dias} ${r.dias === 1 ? 'día' : 'días'}</span></div>${r.mediciones ? `<div class="fila" style="margin-top:6px"><span><b class="medio">${r.enRango}%</b> <span class="mut">en rango</span></span><span class="mut der">media ${r.media} · ${r.bajas} ${r.bajas === 1 ? 'baja' : 'bajas'}<br>${r.mediciones} ${r.mediciones === 1 ? 'medición' : 'mediciones'}</span></div>` : '<div class="mut" style="margin-top:6px">Sin mediciones todavía.</div>'}${r.dias ? `<div class="mut">Al día: ${String(r.rapida).replace('.', ',')} U de rápida · ${String(r.raciones).replace('.', ',')} raciones</div>` : ''}</div>`;
    }).join('');
    return `<h1>Turnos</h1><div class="mut">Elige un turno y toca los días. Vuelve a tocar un día para quitarlo.</div>
    <div class="card" style="margin-top:12px"><div class="chips" style="justify-content:center">${Object.entries(T.TIPOS).map(([k, [nombre]]) => `<button type="button" class="chip ${pincel === k ? 'on' : ''}" data-pincel="${k}">${nombre}</button>`).join('')}</div>
    <div class="fila" style="margin:10px 0 6px"><button type="button" class="chip" data-mes="-1">‹</button><b>${primero.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</b><button type="button" class="chip" data-mes="1">›</button></div>
    <div class="t-cal">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<span class="mut">${x}</span>`).join('')}${celdas}</div></div>
    <h2>Cómo te va en cada turno</h2><div class="seg">${[30, 90, 180].map(d => `<button class="${d === dias ? 'on' : ''}" data-tdias="${d}">${d} días</button>`).join('')}</div>${filas}
    <div class="mut b-pie">Sale de lo que apuntas en el diario. En los turnos de noche, lo apuntado antes de las 8:00 cuenta con la noche anterior. Con pocas mediciones no saques conclusiones.</div>
    <button class="btn alt" data-go="hoy">Volver</button>`;
  };
  if (typeof module !== 'undefined') module.exports = T; else g.Turnos = T;
})(this);
