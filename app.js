/* =========================================================
   Anotador de Truco — lógica de la app
   - Todo el estado vive en un único objeto `estado`.
   - Cada cambio pasa por guardarYRender(): persiste en
     localStorage y redibuja la pantalla con render().
   - Los nombres de equipo se muestran siempre con textContent
     o value (nunca innerHTML), así no hace falta escapar HTML.
   ========================================================= */
'use strict';

(() => {
  // ---------------------------------------------------------
  // Constantes
  // ---------------------------------------------------------
  const CLAVE_STORAGE = 'truco-anotador:v1';
  const MAX_HISTORIAL = 30;   // partidas guardadas como máximo
  const MAX_LOG = 500;        // movimientos que se pueden deshacer
  const MAX_NOMBRE = 20;      // caracteres por nombre de equipo
  const NOMBRES_POR_DEFECTO = ['Nosotros', 'Ellos'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const DEMORA_ENTRE_PALITOS_MS = 110; // escalonado al sumar varios juntos

  // Trazos de un grupo de 5, en el orden del anotador de papel:
  // arriba, derecha, abajo, izquierda y la diagonal que cierra el cuadrado.
  // Están dibujados en sentido horario para que la animación "siga el lápiz".
  const TRAZOS = [
    'M8 8 L40 8',   // arriba
    'M40 8 L40 40', // derecha
    'M40 40 L8 40', // abajo
    'M8 40 L8 8',   // izquierda
    'M8 8 L40 40',  // diagonal
  ];

  // ---------------------------------------------------------
  // Estado
  // ---------------------------------------------------------

  /**
   * Estado inicial de la app.
   * log: movimientos para deshacer. Hay dos tipos:
   *   { equipo: 0|1, delta: n }                       → suma/resta de puntos
   *   { tipo: 'modo', desde, hacia, puntos: [a, b] }  → cambio de modo (guarda
   *                                                     los puntos previos al recorte)
   * historial: partidas terminadas, la más nueva primero.
   * ganadas: contador de partidas ganadas por cada equipo.
   */
  function estadoInicial() {
    return {
      modo: 30,
      equipos: [
        { nombre: NOMBRES_POR_DEFECTO[0], puntos: 0 },
        { nombre: NOMBRES_POR_DEFECTO[1], puntos: 0 },
      ],
      log: [],
      historial: [],
      ganadas: [0, 0],
    };
  }

  // Se carga en el arranque (al final), cuando ya están definidas las utilidades.
  let estado = estadoInicial();

  // ---------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------
  const $ = (selector, raiz = document) => raiz.querySelector(selector);
  const limitar = (n, min, max) => Math.min(max, Math.max(min, n));
  const esModo = (m) => m === 15 || m === 30;
  const esEquipo = (i) => i === 0 || i === 1;

  /** Devuelve un entero dentro de [min, max] o `porDefecto` si no es válido. */
  function entero(valor, min, max, porDefecto = min) {
    const n = Number(valor);
    return Number.isInteger(n) ? limitar(n, min, max) : porDefecto;
  }

  /** Limpia un nombre: saca caracteres de control, espacios sobrantes y lo recorta. */
  function limpiarNombre(valor) {
    if (typeof valor !== 'string') return '';
    return valor.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NOMBRE);
  }

  /** Nombres listos para mostrar (si alguno quedó vacío, usa el de por defecto). */
  function nombresVisibles() {
    return estado.equipos.map((eq, i) => limpiarNombre(eq.nombre) || NOMBRES_POR_DEFECTO[i]);
  }

  /** "falta 1" / "faltan 3" */
  function faltan(n) {
    return n === 1 ? 'falta 1' : `faltan ${n}`;
  }

  /** Índice del equipo que llegó al máximo, o -1 si la partida sigue. */
  function indiceGanador() {
    return estado.equipos.findIndex((eq) => eq.puntos >= estado.modo);
  }

  // ---------------------------------------------------------
  // Persistencia (localStorage con try/catch)
  // ---------------------------------------------------------
  function guardar() {
    try {
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(estado));
    } catch (e) {
      // Modo privado, almacenamiento lleno o bloqueado: la app sigue en memoria.
    }
  }

  function cargar() {
    const base = estadoInicial();
    try {
      const crudo = localStorage.getItem(CLAVE_STORAGE);
      return crudo ? sanear(JSON.parse(crudo), base) : base;
    } catch (e) {
      return base;
    }
  }

  /** Valida lo que vino de localStorage para no romper la app con datos viejos o corruptos. */
  function sanear(datos, base) {
    if (!datos || typeof datos !== 'object') return base;

    const modo = esModo(datos.modo) ? datos.modo : base.modo;
    const equiposGuardados = Array.isArray(datos.equipos) ? datos.equipos : [];

    const equipos = base.equipos.map((porDefecto, i) => {
      const eq = equiposGuardados[i] || {};
      return {
        nombre: limpiarNombre(eq.nombre) || porDefecto.nombre,
        puntos: entero(eq.puntos, 0, modo, 0),
      };
    });

    const log = Array.isArray(datos.log)
      ? datos.log.filter(movimientoValido).slice(-MAX_LOG)
      : [];

    const historial = Array.isArray(datos.historial)
      ? datos.historial.filter(partidaValida).map(normalizarPartida).slice(0, MAX_HISTORIAL)
      : [];

    const ganadasGuardadas = Array.isArray(datos.ganadas) ? datos.ganadas : [];
    const ganadas = [0, 1].map((i) => entero(ganadasGuardadas[i], 0, 1e6, 0));

    return { modo, equipos, log, historial, ganadas };
  }

  function movimientoValido(m) {
    if (!m || typeof m !== 'object') return false;
    if (m.tipo === 'modo') {
      return esModo(m.desde) && esModo(m.hacia) &&
        Array.isArray(m.puntos) && m.puntos.length === 2 &&
        m.puntos.every((p) => Number.isInteger(p) && p >= 0 && p <= 30);
    }
    return esEquipo(m.equipo) && Number.isInteger(m.delta) &&
      m.delta !== 0 && Math.abs(m.delta) <= 30;
  }

  function partidaValida(p) {
    return !!p && typeof p === 'object' && esEquipo(p.ganador) && esModo(p.modo) &&
      Array.isArray(p.nombres) && p.nombres.length === 2 &&
      Array.isArray(p.puntos) && p.puntos.length === 2;
  }

  function normalizarPartida(p) {
    return {
      ganador: p.ganador,
      modo: p.modo,
      nombres: p.nombres.map((n, i) => limpiarNombre(n) || NOMBRES_POR_DEFECTO[i]),
      puntos: p.puntos.map((n) => entero(n, 0, 30, 0)),
      fecha: Number.isFinite(p.fecha) ? p.fecha : null,
    };
  }

  // ---------------------------------------------------------
  // Acciones (modifican el estado)
  // ---------------------------------------------------------

  /** Suma (o resta) puntos a un equipo, sin bajar de 0 ni pasar del máximo. */
  function sumar(equipo, delta) {
    if (!esEquipo(equipo) || indiceGanador() >= 0) return;

    const eq = estado.equipos[equipo];
    const nuevo = limitar(eq.puntos + delta, 0, estado.modo);
    const aplicado = nuevo - eq.puntos; // lo que realmente cambió (ej.: +4 en 28 → +2)
    if (aplicado === 0) return;

    eq.puntos = nuevo;
    registrar({ equipo, delta: aplicado });
    guardarYRender();
  }

  /** Revierte el último movimiento, sea del equipo que sea. */
  function deshacer() {
    const mov = estado.log.pop();
    if (!mov) return;

    if (mov.tipo === 'modo') {
      estado.modo = mov.desde;
      mov.puntos.forEach((p, i) => { estado.equipos[i].puntos = limitar(p, 0, mov.desde); });
    } else {
      const eq = estado.equipos[mov.equipo];
      eq.puntos = limitar(eq.puntos - mov.delta, 0, estado.modo);
    }
    guardarYRender();
  }

  /** Cambia entre partida a 15 y a 30. Al bajar a 15, recorta lo que sobra. */
  function cambiarModo(modo) {
    if (!esModo(modo) || modo === estado.modo) return;

    // Si los dos ya tienen 15 o más, al recortar quedarían empatados en el máximo.
    if (modo === 15 && estado.equipos.every((eq) => eq.puntos >= 15)) {
      render(); // vuelve a marcar el modo actual en el selector
      pedirConfirmacion({
        titulo: 'No se puede pasar a 15',
        texto: 'Los dos equipos ya tienen 15 puntos o más. Deshacé algunos puntos o empezá una nueva partida.',
        textoAceptar: 'Entendido',
        soloAviso: true,
      });
      return;
    }

    registrar({
      tipo: 'modo',
      desde: estado.modo,
      hacia: modo,
      puntos: estado.equipos.map((eq) => eq.puntos),
    });
    estado.modo = modo;
    estado.equipos.forEach((eq) => { eq.puntos = Math.min(eq.puntos, modo); });
    guardarYRender();
  }

  /** Guarda la partida terminada en el historial y arranca otra. */
  function otraPartida() {
    const ganador = indiceGanador();
    if (ganador < 0) return;

    estado.historial.unshift({
      ganador,
      modo: estado.modo,
      nombres: nombresVisibles(),
      puntos: estado.equipos.map((eq) => eq.puntos),
      fecha: Date.now(),
    });
    estado.historial = estado.historial.slice(0, MAX_HISTORIAL);
    estado.ganadas[ganador] += 1;
    reiniciarPuntos();
    guardarYRender();
  }

  /** Pone los puntos en 0 (sin tocar nombres, modo ni historial). */
  function reiniciarPuntos() {
    estado.equipos.forEach((eq) => { eq.puntos = 0; });
    estado.log = [];
  }

  function borrarHistorial() {
    estado.historial = [];
    estado.ganadas = [0, 0];
    guardarYRender();
  }

  function registrar(movimiento) {
    estado.log.push(movimiento);
    if (estado.log.length > MAX_LOG) estado.log.shift();
  }

  function guardarYRender() {
    guardar();
    render();
  }

  // ---------------------------------------------------------
  // Referencias al DOM
  // ---------------------------------------------------------
  const dom = {
    radiosModo: document.querySelectorAll('input[name="modo"]'),
    deshacer: $('#btn-deshacer'),
    nueva: $('#btn-nueva'),
    equipos: $('#equipos'),
    marcador: $('#marcador'),
    lista: $('#lista-historial'),
    vacio: $('#historial-vacio'),
    borrarHistorial: $('#btn-borrar-historial'),

    modalFin: $('#modal-fin'),
    finTitulo: $('#fin-titulo'),
    finResultado: $('#fin-resultado'),
    finModo: $('#fin-modo'),
    finDeshacer: $('#fin-deshacer'),
    finOtra: $('#fin-otra'),

    modalConf: $('#modal-confirmar'),
    confTitulo: $('#conf-titulo'),
    confTexto: $('#conf-texto'),
    confCancelar: $('#conf-cancelar'),
    confAceptar: $('#conf-aceptar'),
  };

  /** Vista de cada equipo: referencias a sus elementos y lo último que se dibujó. */
  const vistas = [];

  function crearColumnasDeEquipo() {
    const plantilla = $('#tpl-equipo');
    for (let i = 0; i < 2; i++) {
      const fragmento = plantilla.content.cloneNode(true);
      const raiz = fragmento.querySelector('.equipo');
      raiz.dataset.equipo = String(i);

      vistas.push({
        raiz,
        nombre: $('.nombre', raiz),
        numero: $('.numero', raiz),
        estado: $('.estado', raiz),
        palitos: $('.palitos', raiz),
        botones: Array.from(raiz.querySelectorAll('[data-delta]')),
        dibujado: null, // { puntos, modo } de los palitos en pantalla
      });
      dom.equipos.append(fragmento);
    }
  }

  // ---------------------------------------------------------
  // Render
  // ---------------------------------------------------------
  function render() {
    const ganador = indiceGanador();
    const nombres = nombresVisibles();

    // Selector de modo
    dom.radiosModo.forEach((radio) => {
      radio.checked = Number(radio.value) === estado.modo;
    });

    // Deshacer global
    const ultimo = estado.log[estado.log.length - 1];
    dom.deshacer.disabled = !ultimo;
    dom.deshacer.title = ultimo ? `Deshacer: ${describirMovimiento(ultimo, nombres)}` : 'Nada para deshacer';
    dom.deshacer.setAttribute('aria-label', dom.deshacer.title);

    // Nueva partida: solo tiene sentido si hay algo para borrar
    dom.nueva.disabled = estado.equipos.every((eq) => eq.puntos === 0) && estado.log.length === 0;

    estado.equipos.forEach((_, i) => renderEquipo(i, ganador, nombres));
    renderHistorial(nombres);
    renderFin(ganador, nombres);
  }

  function describirMovimiento(mov, nombres) {
    if (mov.tipo === 'modo') return `cambio a partida a ${mov.hacia}`;
    const signo = mov.delta > 0 ? '+' : '−';
    return `${signo}${Math.abs(mov.delta)} a ${nombres[mov.equipo]}`;
  }

  function renderEquipo(i, ganador, nombres) {
    const eq = estado.equipos[i];
    const v = vistas[i];
    const max = estado.modo;
    const terminada = ganador >= 0;

    // No pisamos el input mientras la persona está escribiendo
    if (document.activeElement !== v.nombre && v.nombre.value !== eq.nombre) {
      v.nombre.value = eq.nombre;
    }

    v.numero.textContent = String(eq.puntos);
    v.estado.textContent = textoEstado(eq.puntos, max);
    v.raiz.classList.toggle('es-ganador', ganador === i);

    v.botones.forEach((boton) => {
      const delta = Number(boton.dataset.delta);
      boton.disabled = terminada || (delta > 0 ? eq.puntos >= max : eq.puntos <= 0);
      boton.setAttribute('aria-label',
        delta > 0 ? `Sumar ${delta} a ${nombres[i]}` : `Restar 1 a ${nombres[i]}`);
    });

    v.palitos.disabled = terminada || eq.puntos >= max;
    v.palitos.setAttribute('aria-label',
      `${nombres[i]}: ${eq.puntos} ${eq.puntos === 1 ? 'punto' : 'puntos'}. Tocá para sumar 1.`);

    // Redibujamos los palitos solo si cambiaron; animamos únicamente los nuevos
    const previo = v.dibujado;
    if (!previo || previo.puntos !== eq.puntos || previo.modo !== max) {
      const desde = previo && previo.modo === max && eq.puntos > previo.puntos ? previo.puntos : null;
      dibujarPalitos(v.palitos, eq.puntos, max, desde);
      v.dibujado = { puntos: eq.puntos, modo: max };
    }
  }

  /** Texto de estado debajo del puntaje. */
  function textoEstado(puntos, max) {
    if (puntos >= max) return '¡Ganó la partida!';
    if (max === 15) return faltan(15 - puntos);
    if (puntos < 15) return `malas · ${faltan(15 - puntos)} para buenas`;
    return `buenas · ${faltan(30 - puntos)}`;
  }

  /**
   * Dibuja los palitos en grupos de 5 (un SVG por grupo, uno debajo del otro).
   * `desde`: índice del primer palito nuevo a animar, o null para no animar.
   */
  function dibujarPalitos(contenedor, puntos, modo, desde) {
    const fragmento = document.createDocumentFragment();
    const cantidadGrupos = modo / 5;

    for (let g = 0; g < cantidadGrupos; g++) {
      // En partida a 30, después de las 15 malas va el separador de buenas
      if (modo === 30 && g === 3) {
        const separador = document.createElement('div');
        separador.className = 'buenas';
        separador.textContent = 'BUENAS';
        fragmento.append(separador);
      }

      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 48 48');
      svg.setAttribute('class', 'grupo');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');

      // Cuadrado guía tenue
      const guia = document.createElementNS(SVG_NS, 'rect');
      guia.setAttribute('class', 'guia');
      guia.setAttribute('x', '8');
      guia.setAttribute('y', '8');
      guia.setAttribute('width', '32');
      guia.setAttribute('height', '32');
      svg.append(guia);

      for (let k = 0; k < 5; k++) {
        const n = g * 5 + k; // número de palito (0 = el primero)
        if (n >= puntos) break;

        const trazo = document.createElementNS(SVG_NS, 'path');
        trazo.setAttribute('d', TRAZOS[k]);
        trazo.setAttribute('pathLength', '1'); // permite animar con dashoffset 1 → 0
        trazo.setAttribute('class', 'palito');

        if (desde !== null && n >= desde) {
          trazo.classList.add('nuevo');
          trazo.style.animationDelay = `${(n - desde) * DEMORA_ENTRE_PALITOS_MS}ms`;
        }
        svg.append(trazo);
      }
      fragmento.append(svg);
    }

    contenedor.replaceChildren(fragmento);
  }

  function renderHistorial(nombres) {
    // Marcador: "Nosotros 3 – 2 Ellos"
    dom.marcador.replaceChildren(
      crearSpan(nombres[0], 'marcador-nombre'),
      crearSpan(String(estado.ganadas[0]), 'marcador-num'),
      crearSpan('–', 'marcador-guion'),
      crearSpan(String(estado.ganadas[1]), 'marcador-num'),
      crearSpan(nombres[1], 'marcador-nombre'),
    );
    dom.marcador.setAttribute('aria-label',
      `Partidas ganadas: ${nombres[0]} ${estado.ganadas[0]}, ${nombres[1]} ${estado.ganadas[1]}`);

    dom.lista.replaceChildren(...estado.historial.map(crearItemHistorial));

    const hayAlgo = estado.historial.length > 0 || estado.ganadas.some((n) => n > 0);
    dom.vacio.hidden = estado.historial.length > 0;
    dom.borrarHistorial.disabled = !hayAlgo;
  }

  function crearItemHistorial(partida) {
    const g = partida.ganador;
    const item = document.createElement('li');

    const detalle = [
      `${partida.puntos[g]} a ${partida.puntos[1 - g]}`,
      `a ${partida.modo}`,
    ];
    if (partida.fecha) {
      detalle.push(new Date(partida.fecha).toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }));
    }

    item.append(
      crearSpan(`Ganó ${partida.nombres[g]}`, 'hist-ganador'),
      crearSpan(detalle.join(' · '), 'hist-detalle'),
    );
    return item;
  }

  function crearSpan(texto, clase) {
    const span = document.createElement('span');
    span.className = clase;
    span.textContent = texto;
    return span;
  }

  /** Abre o cierra el modal de fin según haya ganador. */
  function renderFin(ganador, nombres) {
    const modal = dom.modalFin;
    if (ganador >= 0) {
      const [a, b] = estado.equipos.map((eq) => eq.puntos);
      dom.finTitulo.textContent = `¡Ganó ${nombres[ganador]}!`;
      dom.finResultado.textContent = `${nombres[0]} ${a} – ${b} ${nombres[1]}`;
      dom.finModo.textContent = `Partida a ${estado.modo}`;
      if (!modal.open) abrirModal(modal);
    } else if (modal.open) {
      modal.close();
    }
  }

  // ---------------------------------------------------------
  // Modales
  // ---------------------------------------------------------
  function abrirModal(dialogo) {
    if (dialogo.open) return;
    try {
      dialogo.showModal();
    } catch (e) {
      dialogo.setAttribute('open', ''); // navegadores muy viejos
    }
  }

  let accionAlConfirmar = null;

  /** Muestra el modal de confirmación propio (reemplaza a confirm/alert). */
  function pedirConfirmacion({ titulo, texto, textoAceptar = 'Aceptar', soloAviso = false }, accion) {
    dom.confTitulo.textContent = titulo;
    dom.confTexto.textContent = texto;
    dom.confAceptar.textContent = textoAceptar;
    dom.confCancelar.hidden = soloAviso;
    accionAlConfirmar = typeof accion === 'function' ? accion : null;
    abrirModal(dom.modalConf);
    // El foco arranca en la opción segura
    (soloAviso ? dom.confAceptar : dom.confCancelar).focus();
  }

  // ---------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------
  function conectarEventos() {
    // Botones de puntos y zona de palitos (delegación en el contenedor)
    dom.equipos.addEventListener('click', (e) => {
      const columna = e.target.closest('.equipo');
      if (!columna) return;
      const equipo = Number(columna.dataset.equipo);

      const boton = e.target.closest('[data-delta]');
      if (boton) {
        sumar(equipo, Number(boton.dataset.delta));
        return;
      }
      if (e.target.closest('.palitos')) sumar(equipo, 1);
    });

    // Edición de nombres
    dom.equipos.addEventListener('input', (e) => {
      if (!e.target.matches('.nombre')) return;
      const equipo = Number(e.target.closest('.equipo').dataset.equipo);
      estado.equipos[equipo].nombre = e.target.value.slice(0, MAX_NOMBRE);
      guardarYRender();
    });

    dom.equipos.addEventListener('focusout', (e) => {
      if (!e.target.matches('.nombre')) return;
      const equipo = Number(e.target.closest('.equipo').dataset.equipo);
      const limpio = limpiarNombre(e.target.value) || NOMBRES_POR_DEFECTO[equipo];
      estado.equipos[equipo].nombre = limpio;
      e.target.value = limpio;
      e.target.scrollLeft = 0;
      guardarYRender();
    });

    dom.equipos.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('.nombre')) e.target.blur();
    });

    // Modo de partida
    dom.radiosModo.forEach((radio) => {
      radio.addEventListener('change', () => cambiarModo(Number(radio.value)));
    });

    // Deshacer global
    dom.deshacer.addEventListener('click', deshacer);

    // Nueva partida (con confirmación, no guarda en el historial)
    dom.nueva.addEventListener('click', () => {
      pedirConfirmacion({
        titulo: '¿Nueva partida?',
        texto: 'Los puntos vuelven a 0 y esta partida no se guarda en el historial.',
        textoAceptar: 'Empezar de nuevo',
      }, () => {
        reiniciarPuntos();
        guardarYRender();
      });
    });

    // Borrar historial (con confirmación)
    dom.borrarHistorial.addEventListener('click', () => {
      pedirConfirmacion({
        titulo: '¿Borrar historial?',
        texto: 'Se borran las partidas de la lista y el contador de partidas ganadas.',
        textoAceptar: 'Borrar',
      }, borrarHistorial);
    });

    // Modal de fin
    dom.finDeshacer.addEventListener('click', deshacer);
    dom.finOtra.addEventListener('click', otraPartida);
    // Escape no lo cierra: hay que elegir "Deshacer" u "Otra partida"
    dom.modalFin.addEventListener('cancel', (e) => e.preventDefault());
    // Si el navegador igual lo cerró (algunos fuerzan el segundo Escape), lo reabrimos
    dom.modalFin.addEventListener('close', () => {
      if (indiceGanador() >= 0) requestAnimationFrame(render);
    });

    // Modal de confirmación
    dom.confAceptar.addEventListener('click', () => {
      const accion = accionAlConfirmar;
      accionAlConfirmar = null;
      dom.modalConf.close();
      if (accion) accion();
    });
    dom.confCancelar.addEventListener('click', () => {
      accionAlConfirmar = null;
      dom.modalConf.close();
    });
    dom.modalConf.addEventListener('close', () => {
      accionAlConfirmar = null;
    });
  }

  // ---------------------------------------------------------
  // Screen Wake Lock: que la pantalla no se apague en la mesa
  // ---------------------------------------------------------
  let bloqueoPantalla = null;
  let pidiendoBloqueo = false;

  async function pedirBloqueoPantalla() {
    if (!('wakeLock' in navigator) || bloqueoPantalla || pidiendoBloqueo) return;
    if (document.visibilityState !== 'visible') return;

    pidiendoBloqueo = true;
    try {
      bloqueoPantalla = await navigator.wakeLock.request('screen');
      bloqueoPantalla.addEventListener('release', () => { bloqueoPantalla = null; });
    } catch (e) {
      // No soportado, sin HTTPS, batería baja, etc.: se ignora en silencio.
      bloqueoPantalla = null;
    } finally {
      pidiendoBloqueo = false;
    }
  }

  function iniciarBloqueoPantalla() {
    if (!('wakeLock' in navigator)) return;
    // El navegador lo libera al ocultar la pestaña: lo pedimos de nuevo al volver
    document.addEventListener('visibilitychange', pedirBloqueoPantalla);
    // Algunos navegadores lo exigen después de un toque del usuario
    document.addEventListener('pointerdown', pedirBloqueoPantalla, { passive: true });
    pedirBloqueoPantalla();
  }

  // ---------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------
  estado = cargar();
  crearColumnasDeEquipo();
  conectarEventos();
  render();
  iniciarBloqueoPantalla();
})();
