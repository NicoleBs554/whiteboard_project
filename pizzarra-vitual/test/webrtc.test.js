import test from "node:test";
import assert from "node:assert/strict";
import { crearVideollamada } from "../public/js/webrtc.js";

function reemplazarGlobal(nombre, valor, t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, nombre);
  Object.defineProperty(globalThis, nombre, { configurable: true, writable: true, value: valor });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, nombre, descriptor);
    else delete globalThis[nombre];
  });
}

function prepararNavegador(t) {
  const conexiones = [];
  class PeerConnectionFalsa {
    constructor(configuracion) {
      this.configuracion = configuracion;
      this.candidatos = [];
      conexiones.push(this);
    }

    addTrack() {}
    async createOffer() {
      return { type: "offer", sdp: "sdp oferta" };
    }
    async createAnswer() {
      return { type: "answer", sdp: "sdp respuesta" };
    }
    async setLocalDescription(descripcion) {
      this.localDescription = descripcion;
    }
    async setRemoteDescription(descripcion) {
      this.remoteDescription = descripcion;
    }
    async addIceCandidate(candidato) {
      this.candidatos.push(candidato);
    }
    close() {
      this.connectionState = "closed";
    }
  }

  reemplazarGlobal("RTCPeerConnection", PeerConnectionFalsa, t);
  reemplazarGlobal("navigator", {
    mediaDevices: {
      async getUserMedia() {
        return { getTracks: () => [{ stop() {} }] };
      },
    },
  }, t);
  reemplazarGlobal("fetch", async () => ({
    ok: true,
    async json() {
      return { iceServers: [{ urls: "turn:turn.example.test" }] };
    },
  }), t);
  reemplazarGlobal("addEventListener", () => {}, t);

  return conexiones;
}

function crearSocket(id, pares = []) {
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
      if (evento === "obtener-pares") datos[0](pares);
    },
    async recibir(evento, ...datos) {
      return listeners.get(evento)?.(...datos);
    },
  };
}

test("inicia ofertas solo desde el peer designado y aplica candidatos pendientes", async (t) => {
  const conexiones = prepararNavegador(t);
  const socket = crearSocket("a", ["b"]);
  const errores = [];
  const video = crearVideollamada(socket, {
    alStreamLocal() {},
    alRecibirStream() {},
    alDesconectar() {},
    alError(mensaje) {
      errores.push(mensaje);
    },
  });

  assert.equal(await video.iniciar(), true);
  assert.deepEqual(socket.emisiones, []);
  video.entrarSala();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.deepEqual(socket.emisiones.map(([evento]) => evento), [
    "webrtc-ready",
    "obtener-pares",
    "webrtc-offer",
  ]);
  assert.equal(socket.emisiones[2][1].to, "b");
  assert.equal(conexiones.length, 1);
  assert.deepEqual(errores, []);
});

test("responde ofertas entrantes después de aplicar candidatos ICE en espera", async (t) => {
  const conexiones = prepararNavegador(t);
  const socket = crearSocket("z");
  const video = crearVideollamada(socket, {
    alStreamLocal() {},
    alRecibirStream() {},
    alDesconectar() {},
    alError(mensaje) {
      assert.fail(mensaje);
    },
  });
  const candidato = { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 };

  await video.iniciar();
  video.entrarSala();
  await socket.recibir("webrtc-ice-candidate", { from: "a", candidate });
  await socket.recibir("webrtc-offer", {
    from: "a",
    sdp: { type: "offer", sdp: "sdp oferta" },
  });

  assert.equal(conexiones.length, 1);
  assert.deepEqual(conexiones[0].candidatos, [candidato]);
  assert.equal(socket.emisiones.at(-1)[0], "webrtc-answer");
  assert.equal(socket.emisiones.at(-1)[1].to, "a");
});
