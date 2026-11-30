import test from "node:test";
import assert from "node:assert/strict";
import { crearVideollamada } from "../public/js/webrtc.js";
import { registrarWebRTC } from "../src/sockets/webrtcSocket.js";

function crearPeerFalso() {
  const instancias = [];

  class PeerFalso {
    constructor(id, opciones) {
      this.id = id;
      this.opciones = opciones;
      this.listeners = new Map();
      this.llamadas = [];
      instancias.push(this);
      queueMicrotask(() => this.listeners.get("open")?.());
    }

    on(evento, listener) {
      this.listeners.set(evento, listener);
    }

    call(idPeer, stream) {
      const listeners = new Map();
      const llamada = {
        peer: idPeer,
        stream,
        on(evento, listener) {
          listeners.set(evento, listener);
        },
        answer(streamLocal) {
          this.streamLocal = streamLocal;
        },
        close() {},
      };
      this.llamadas.push(llamada);
      return llamada;
    }

    destroy() {}
  }

  return { PeerFalso, instancias };
}

function crearSocket(id, pares = [], espectadores = []) {
  const listeners = new Map();
  const emisiones = [];
  return {
    id,
    connected: true,
    emisiones,
    on(evento, listener) {
      listeners.set(evento, listener);
    },
    emit(evento, ...datos) {
      emisiones.push([evento, ...datos]);
      if (evento === "obtener-pares") datos[0](pares, espectadores);
    },
    recibir(evento, ...datos) {
      return listeners.get(evento)?.(...datos);
    },
  };
}

function crearEntorno(Peer, stream) {
  return {
    Peer,
    location: { hostname: "localhost", port: "3000", protocol: "http:" },
    fetch: async () => ({
      ok: true,
      async json() {
        return { iceServers: [] };
      },
    }),
    navigator: stream
      ? { mediaDevices: { async getUserMedia() { return stream; } } }
      : {},
    addEventListener() {},
  };
}

function crearCallbacks() {
  return {
    alStreamLocal() {},
    alRecibirStream() {},
    alDesconectar() {},
    alError(mensaje) {
      assert.fail(mensaje);
    },
  };
}

test("un espectador se une a PeerJS sin solicitar cámara ni micrófono", async () => {
  const { PeerFalso, instancias } = crearPeerFalso();
  const socket = crearSocket("viewer");
  const llamada = crearVideollamada(socket, crearCallbacks(), crearEntorno(PeerFalso));

  assert.equal(await llamada.unirseSoloParaVer(), true);
  llamada.entrarSala();
  await new Promise((resolve) => setImmediate(resolve));

  const eventoListo = socket.emisiones.find(([evento]) => evento === "webrtc-ready");
  assert.deepEqual(eventoListo[1], { soloRecibir: true });
  assert.equal(instancias.length, 1);
  assert.equal(socket.emisiones.some(([evento]) => evento === "webrtc-offer"), false);

  let streamRespondido;
  const llamadaEntrante = {
    peer: "sender",
    answer(streamLocal) {
      streamRespondido = streamLocal;
    },
    on() {},
    close() {},
  };
  instancias[0].listeners.get("call")(llamadaEntrante);
  assert.equal(streamRespondido, undefined);

  llamada.detener();
  assert.equal(socket.emisiones.at(-1)[0], "webrtc-stop");
});

test("el transmisor inicia llamada hacia el espectador sin depender del orden de IDs", async () => {
  const { PeerFalso, instancias } = crearPeerFalso();
  const stream = { getTracks: () => [{ stop() {} }] };
  const socket = crearSocket("z-transmisor", ["a-espectador"], ["a-espectador"]);
  const llamada = crearVideollamada(socket, crearCallbacks(), crearEntorno(PeerFalso, stream));

  assert.equal(await llamada.iniciar(), true);
  llamada.entrarSala();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(instancias[0].llamadas.length, 1);
  assert.equal(instancias[0].llamadas[0].peer, "a-espectador");
  assert.equal(instancias[0].llamadas[0].stream, stream);

  llamada.detener();
});

test("el servidor anuncia y devuelve la lista de espectadores", () => {
  const sockets = new Map();
  const manejadores = new Map();
  const avisos = [];
  const nsp = {
    adapter: { rooms: new Map([["sala", new Set(["viewer", "sender"]) ]]) },
    sockets: { get: (id) => sockets.get(id) },
    on(evento, listener) {
      manejadores.set(evento, listener);
    },
  };
  const viewer = {
    id: "viewer",
    data: { sala: "sala" },
    eventos: new Map(),
    on(evento, listener) {
      this.eventos.set(evento, listener);
    },
    to(sala) {
      return { emit: (...args) => avisos.push([sala, ...args]) };
    },
  };
  const sender = { id: "sender", data: { sala: "sala", webrtcReady: true } };
  sockets.set(viewer.id, viewer);
  sockets.set(sender.id, sender);

  registrarWebRTC(nsp);
  manejadores.get("connection")(viewer);
  viewer.eventos.get("webrtc-ready")({ soloRecibir: true });

  assert.deepEqual(avisos[0], ["sala", "peer-ready", "viewer", true]);

  let pares;
  let espectadores;
  viewer.eventos.get("obtener-pares")((lista, listaEspectadores) => {
    pares = lista;
    espectadores = listaEspectadores;
  });
  assert.deepEqual(pares, ["sender"]);
  assert.deepEqual(espectadores, []);

  let paresDelTransmisor;
  let espectadoresDelTransmisor;
  sender.eventos = new Map();
  sender.on = (evento, listener) => sender.eventos.set(evento, listener);
  sender.to = viewer.to.bind(viewer);
  manejadores.get("connection")(sender);
  sender.eventos.get("obtener-pares")((lista, listaEspectadores) => {
    paresDelTransmisor = lista;
    espectadoresDelTransmisor = listaEspectadores;
  });
  assert.deepEqual(paresDelTransmisor, ["viewer"]);
  assert.deepEqual(espectadoresDelTransmisor, ["viewer"]);
});
