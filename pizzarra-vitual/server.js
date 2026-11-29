import express from "express";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { ExpressPeerServer } from "peer";
import { registrarPizarra } from "./src/sockets/pizarraSocket.js";
import { registrarWebRTC } from "./src/sockets/webrtcSocket.js";
import { instrument } from "@socket.io/admin-ui";



function cargarIceServers() {
  const configuracion = process.env.RTC_ICE_SERVERS;
  if (!configuracion) return [];

  const iceServers = JSON.parse(configuracion);
  if (!Array.isArray(iceServers) || iceServers.some((servidor) => (
    !servidor
    || typeof servidor !== "object"
    || !(typeof servidor.urls === "string"
      || (Array.isArray(servidor.urls)
        && servidor.urls.length > 0
        && servidor.urls.every((url) => typeof url === "string" && url.length > 0)))
    || (servidor.username !== undefined && typeof servidor.username !== "string")
    || (servidor.credential !== undefined && typeof servidor.credential !== "string")
  ))) {
    throw new Error("RTC_ICE_SERVERS debe ser un arreglo JSON de servidores ICE válidos.");
  }

  return iceServers;
}

const iceServers = cargarIceServers();
const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: ["https://admin.socket.io"],
    credentials: true
  }
});
const ioUpgradeListeners = server.listeners("upgrade").slice();
server.removeAllListeners("upgrade");

const peerServer = ExpressPeerServer(server, { path: "/", proxied: true });
app.use("/peerjs", peerServer);
const peerUpgradeListeners = server.listeners("upgrade").slice();
server.removeAllListeners("upgrade");

server.on("upgrade", (req, socket, head) => {
  if (req.url?.startsWith("/peerjs")) {
    peerUpgradeListeners.forEach((fn) => fn.call(server, req, socket, head));
  } else if (req.url?.startsWith("/socket.io")) {
    ioUpgradeListeners.forEach((fn) => fn.call(server, req, socket, head));
  } else {
    socket.destroy();
  }
});

app.get("/favicon.ico", (_req, res) => {
  res.status(204).end();
});

app.get("/rtc-config", (_req, res) => {
  res.json({ iceServers });
});

const publicDirectory = fileURLToPath(new URL("./public/", import.meta.url));
app.use(express.static(publicDirectory));

const pizarra = io.of("/pizarra");
registrarPizarra(pizarra);
registrarWebRTC(pizarra);

export function iniciarServidor(port = Number(process.env.PORT) || 3000) {
  return server.listen(port, () => {
    console.info(`Servidor en http://localhost:${port}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  iniciarServidor();
}

instrument(io, {
  auth: false,
  mode: "development"
});
