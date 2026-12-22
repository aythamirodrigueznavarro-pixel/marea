// Guía para una bajada de azúcar (regla de los 15). No sustituye a las indicaciones del endocrino.
(function (g) {
  const H = {};
  H.ESPERA = 15 * 6e4;
  H.CADUCA = 2 * 36e5; // un episodio abandonado deja de contar
  H.umbral = bajo => Math.max(70, +bajo || 70);
  H.vigente = (ep, ahora) => !!ep && ahora - ep.desde < H.CADUCA;
  H.tomar = (ep, ahora) => ({ inicio: ep ? ep.inicio : ahora, desde: ahora, tomas: (ep ? ep.tomas : 0) + 1 });
  H.quedan = (ep, ahora) => Math.max(0, Math.ceil((ep.desde + H.ESPERA - ahora) / 1000));
  H.reloj = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  H.remedida = (glucosa, bajo) => glucosa >= H.umbral(bajo) ? 'superada' : 'repetir';

  H.lectura = s => s ? `El sensor marca ${Math.round(s.v)} mg/dL ${s.flecha || ''}. Va con retraso: mejor mide en el dedo.` : '';
  H.vista = ({ ep, ahora, sensor, bajo }) => {
    const urgencia = `<div class="card b-hipo"><b>Si no puede tragar, está confuso o inconsciente</b><div class="mut" style="margin-top:6px">Nada por la boca. Glucagón si lo hay y llama ya.</div><a class="btn del h-112" href="tel:112">Llamar al 112</a></div>`;
    const lectura = `<div class="mut" style="margin-top:8px" id="h_sensor">${H.lectura(sensor)}</div>`;
    const campo = t => `<div class="card heroe"><div class="mut">${t}</div><input class="gl" inputmode="numeric" id="h_g" placeholder="—">${lectura}</div>`;
    const azucar = `<div class="card"><b class="medio">Toma 15 g de azúcar rápido</b><div class="mut" style="margin-top:8px">Una de estas: 150 ml de zumo o refresco normal (no light) · 3 sobres de azúcar · pastillas de glucosa que sumen 15 g.</div><div class="mut" style="margin-top:6px">Chocolate o galletas no: la grasa lo frena.</div></div>`;
    if (!H.vigente(ep, ahora)) return `<h1>Tengo una hipo</h1>${urgencia}${azucar}${campo('¿Cuánto marcas? (si puedes medirte)')}<button class="btn" data-h="tomar">Ya he tomado azúcar</button><button class="btn alt" data-go="hoy">Cancelar</button>`;
    const s = H.quedan(ep, ahora);
    return `<h1>Tengo una hipo</h1>${urgencia}
    <div class="card heroe"><div class="mut">Toma ${ep.tomas} · ${s ? 'espera y no comas más todavía' : 'ya han pasado 15 minutos'}</div><div class="h-reloj" id="h_reloj">${s ? H.reloj(s) : 'Mídete'}</div><div class="mut">El aviso solo se ve con la app abierta: pon también el temporizador del iPhone. No conduzcas.</div></div>
    ${campo('Glucosa ahora')}<button class="btn" data-h="medir">Guardar la medida</button><button class="btn alt" data-h="terminar">Cerrar el episodio</button>`;
  };
  if (typeof module !== 'undefined') module.exports = H; else g.Hipo = H;
})(this);
