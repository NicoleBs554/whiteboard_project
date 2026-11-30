const STUN_POR_DEFECTO = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

function cargarPeerJS(entorno) {
  if (typeof entorno.Peer === "function") return Promise.resolve();
  const doc = entorno.document ?? globalThis.document;
  if (!doc) {
    return Promise.reject(new Error("No se encontró PeerJS en este entorno."));
  }
  return new Promise((resolve, reject) => {
    const script = doc.createElement("script");
    script.src = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("No se pudo cargar la librería PeerJS."));
    doc.head.appendChild(script);
  });
}

async function solicitarMediosDisponibles(mediaDevices) {
  const opciones = [
    { video: true, audio: true },
    { video: true, audio: false },
    { video: false, audio: true },
  ];
  let ultimoError;

  for (const restriccion of opciones) {
    try {
      return await mediaDevices.getUserMedia(restriccion);
    } catch (error) {
      ultimoError = error;
      if (error?.name !== "NotFoundError") {
        throw error;
      }
    }
  }

  throw ultimoError;
}

function alternarPistas(pistas, activo) {
  if (!Array.isArray(pistas) || pistas.length === 0) return false;
  const nuevoEstado = typeof activo === "boolean" ? activo : !pistas[0].enabled;
  pistas.forEach((pista) => {
    pista.enabled = nuevoEstado;
  });
  return nuevoEstado;
}

export function crearVideollamada(socket, callbacks, entorno = globalThis) {
  const llamadas = new Map();
  let streamLocal = null;
  let peer = null;
  let peerAbierto = false;
  let salaLista = false;
  let preparacion = null;
  let modoSoloRecibir = false;
  let anunciado = false;

  function reportarError(error) {
    callbacks.alError(error instanceof Error ? error.message : String(error));
  }

  function cerrarLlamada(idPeer) {
    const llamada = llamadas.get(idPeer);
    if (llamada) {
      llamadas.delete(idPeer);
      try {
        llamada.close();
      } catch {
        // ignorar si ya estaba cerrada
      }
      callbacks.alDesconectar(idPeer);
    }
  }

  function cerrarLlamadas() {
    for (const idPeer of Array.from(llamadas.keys())) {
      cerrarLlamada(idPeer);
    }
    llamadas.clear();
  }

  function registrarLlamada(idPeer, llamada) {
    llamadas.set(idPeer, llamada);

    llamada.on("stream", (streamRemoto) => {
      callbacks.alRecibirStream(idPeer, streamRemoto);
    });

    llamada.on("close", () => {
      cerrarLlamada(idPeer);
    });

    llamada.on("error", (error) => {
      reportarError(error);
      cerrarLlamada(idPeer);
    });

    const pc = llamada.peerConnection;
    pc?.addEventListener?.("iceconnectionstatechange", () => {
      const estado = pc.iceConnectionState;
      if (estado === "failed") {
        reportarError("No se pudo atravesar el NAT/firewall (configura un servidor TURN/Coturn en RTC_ICE_SERVERS).");
      } else if (estado === "connected" || estado === "completed") {
        callbacks.alEstado?.("Videollamada P2P conectada.");
      }
    });
  }

  function conectarPeer(idPeer, soloRecibir = false) {
    if (!peer || !peerAbierto || !streamLocal || !salaLista || llamadas.has(idPeer)) return;
    if (!soloRecibir && socket.id && socket.id.localeCompare(idPeer) >= 0) return;

    const llamada = peer.call(idPeer, streamLocal);
    if (llamada) {
      registrarLlamada(idPeer, llamada);
    }
  }

  function anunciarListo() {
    if (!salaLista || !socket.connected || !peer || !peerAbierto) return;

    socket.emit("webrtc-ready", { soloRecibir: modoSoloRecibir });
    anunciado = true;
    socket.emit("obtener-pares", (pares, espectadores = []) => {
      if (!Array.isArray(pares)) {
        reportarError("El servidor devolvió una lista de participantes inválida.");
        return;
      }
      const idsEspectadores = new Set(Array.isArray(espectadores) ? espectadores : []);
      pares.forEach((idPeer) => {
        if (typeof idPeer === "string") {
          conectarPeer(idPeer, idsEspectadores.has(idPeer));
        }
      });
    });
  }

  socket.on("peer-ready", (idPeer, soloRecibir = false) => {
    if (typeof idPeer === "string") {
      conectarPeer(idPeer, soloRecibir);
    }
  });

  socket.on("peer-disconnected", (idPeer) => {
    cerrarLlamada(idPeer);
  });

  socket.on("disconnect", () => {
    cerrarLlamadas();
    anunciado = false;
  });

  async function cargarConfiguracion() {
    const fetchFn = entorno.fetch ?? globalThis.fetch;
    if (typeof fetchFn !== "function") return [];
    const respuesta = await fetchFn("/rtc-config");
    if (!respuesta.ok) throw new Error("No se pudo cargar la configuración de ICE.");
    const configuracion = await respuesta.json();
    if (!configuracion || !Array.isArray(configuracion.iceServers)) {
      throw new Error("La configuración de ICE del servidor no es válida.");
    }
    return configuracion.iceServers;
  }

  async function cargarIceServers() {
    await cargarPeerJS(entorno);
    const configurados = await cargarConfiguracion();
    return configurados.length > 0 ? configurados : STUN_POR_DEFECTO;
  }

  function crearPeer(iceServers) {
    if (peer) return;

    const loc = entorno.location ?? { hostname: "localhost", port: "3000", protocol: "http:" };
    const puerto = loc.port ? Number(loc.port) : (loc.protocol === "https:" ? 443 : 80);
    const PeerCtor = entorno.Peer;
    if (typeof PeerCtor !== "function") {
      throw new Error("No se encontró PeerJS en este entorno.");
    }

    peerAbierto = false;
    peer = new PeerCtor(socket.id, {
      host: loc.hostname || "localhost",
      port: puerto,
      path: "/peerjs",
      secure: loc.protocol === "https:",
      config: { iceServers },
    });

    peer.on("open", () => {
      peerAbierto = true;
      anunciarListo();
    });

    peer.on("call", (llamada) => {
      llamada.answer(streamLocal ?? undefined);
      registrarLlamada(llamada.peer, llamada);
    });

    peer.on("error", (error) => {
      reportarError(error);
    });
  }

  async function preparar(soloRecibir) {
    if (soloRecibir ? (peer && peerAbierto) : streamLocal) return true;
    if (preparacion) return preparacion;

    modoSoloRecibir = soloRecibir;
    preparacion = (async () => {
      let stream;
      try {
        if (!soloRecibir) {
          const mediaDevices = entorno.navigator?.mediaDevices;
          if (!mediaDevices?.getUserMedia) {
            throw new Error("El navegador no permite acceso a cámara y micrófono.");
          }

          stream = await solicitarMediosDisponibles(mediaDevices);
        }

        const iceServers = await cargarIceServers();
        if (stream) {
          streamLocal = stream;
          callbacks.alStreamLocal(streamLocal);
        }

        crearPeer(iceServers);
        return true;
      } catch (error) {
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
          if (streamLocal === stream) streamLocal = null;
        }
        throw error;
      }
    })();

    try {
      return await preparacion;
    } catch (error) {
      modoSoloRecibir = false;
      reportarError(error);
      return false;
    } finally {
      preparacion = null;
    }
  }

  function iniciar() {
    return preparar(false);
  }

  function unirseSoloParaVer() {
    return preparar(true);
  }

  function alternarCamara(activo) {
    return alternarPistas(streamLocal?.getVideoTracks(), activo);
  }

  function alternarMicrofono(activo) {
    return alternarPistas(streamLocal?.getAudioTracks(), activo);
  }

  function obtenerTotalConexiones() {
    return llamadas.size;
  }

  function entrarSala() {
    salaLista = true;
    anunciarListo();
  }

  function detener(abandonarSala = false) {
    if (anunciado && socket.connected) {
      socket.emit("webrtc-stop");
    }
    anunciado = false;
    cerrarLlamadas();
    if (streamLocal) {
      streamLocal.getTracks().forEach((t) => t.stop());
      streamLocal = null;
    }
    if (peer) {
      peer.destroy();
      peer = null;
    }
    peerAbierto = false;
    preparacion = null;
    modoSoloRecibir = false;
    if (abandonarSala) {
      salaLista = false;
    }
  }

  entorno.addEventListener?.("pagehide", () => detener(true));

  return {
    iniciar,
    unirseSoloParaVer,
    entrarSala,
    detener,
    alternarCamara,
    alternarMicrofono,
    alternarVideo: alternarCamara,
    alternarAudio: alternarMicrofono,
    obtenerTotalConexiones,
  };
}
