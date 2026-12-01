# Pizarra virtual

Pizarra colaborativa con salas en tiempo real. Los trazos se conservan en memoria mientras el servidor está activo; la persistencia en base de datos queda como extensión opcional.

## Requisitos

- Node.js 18 o posterior
- npm

## Iniciar

```sh
cd pizzarra-vitual
npm install
npm --prefix client install
npm start
```

`npm start` compila automáticamente la interfaz antes de iniciar el servidor. Abre <http://localhost:3000> en hasta tres navegadores e ingresa el mismo ID de sala para compartir la pizarra. Para ejecutar las pruebas: `npm test`.

Para desarrollar la interfaz React con recarga en caliente, deja `npm start` ejecutándose en una terminal y ejecuta `npm run dev` desde `pizzarra-vitual/client`. Abre <http://localhost:5173>; Vite envía las conexiones de Socket.IO, PeerJS, la configuración RTC y los módulos existentes al servidor de Express.

## Organización

El proyecto se ejecuta desde `pizzarra-vitual/`, con una separación pequeña por responsabilidad:

- `pizzarra-vitual/client/`: interfaz React/Vite. El build se genera directamente en `public/`.
- `pizzarra-vitual/public/js/`: módulos existentes de canvas, Socket.IO y WebRTC; se conservan y React reutiliza sus IDs de DOM.
- `pizzarra-vitual/public/`: frontend compilado y módulos existentes servidos por Express. El build no vacía esta carpeta.
- `pizzarra-vitual/server.js`: servidor Express, Socket.io, PeerJS (`/peerjs`) y configuración ICE (`/rtc-config`).
- `pizzarra-vitual/src/sockets/`: eventos de pizarra y señalización WebRTC.
- `pizzarra-vitual/src/services/`: historial en memoria por sala.
- `pizzarra-vitual/src/utils/`: validación del protocolo y logs.
- `pizzarra-vitual/turnserver.conf.example`: plantilla de Coturn, que se despliega fuera de Node.js.

## Protocolo

El cliente se conecta a `/pizarra`, se une con `unirseSala` y recibe su historial con `historial`. Al completar un trazo envía `dibujar`; el servidor valida y guarda el trazo, y lo reenvía a los demás miembros de esa sala. `limpiar` vacía el historial de la sala y sincroniza los canvas.

Las coordenadas `x` e `y` se expresan como proporciones entre `0` y `1`, según `CONTRATO.md`, para conservar la posición del dibujo en distintos tamaños de canvas. El color debe ser `#rrggbb` y el grosor un número entre `1` y `20`.

El módulo existente `public/js/socket.js` adapta los eventos del namespace `/pizarra` a la interfaz; no define el servidor ni un protocolo alternativo. La entrada React proporciona el cliente Socket.IO y PeerJS instalados en `client/`, y Vite reenvía las conexiones al servidor en desarrollo. El estado de conexión se muestra en pantalla; el canvas solo permite dibujar después de recibir el historial de la sala, y las solicitudes de limpieza realizadas durante una interrupción se envían tras recuperar la conexión y unirse a la sala.

## Videollamada

La videollamada usa **PeerJS** para conectar a los participantes directamente entre navegadores y admite hasta tres personas por sala (hasta dos conexiones P2P por navegador). El servidor Express proporciona la señalización de PeerJS en `/peerjs` y la configuración ICE en `GET /rtc-config`. El video y el audio se envían directamente entre los navegadores; cada participante solo se conecta con personas de la misma sala.

### Formas de participar

- **Transmitir cámara y micrófono:** pulsa `Activar cámara y micrófono` y permite el acceso cuando el navegador lo solicite. Si no está disponible uno de los dispositivos, la aplicación intenta iniciar solo con el otro. Mientras transmites, puedes apagar o volver a activar la cámara y silenciar o reactivar el micrófono.
- **Unirse solo para ver:** pulsa `Unirse solo para ver`. No solicita acceso a la cámara ni al micrófono; prepara la conexión para recibir video de quienes estén transmitiendo. El espectador no envía video ni audio propio.
- **Detener la videollamada:** pulsa `Detener videollamada` para cerrar las conexiones y detener los medios locales. Si estás en modo espectador y después quieres transmitir, detén la llamada y selecciona `Activar cámara y micrófono`.

### Probar con dos participantes

1. Abre la aplicación en dos ventanas o dispositivos usando la misma dirección del servidor.
2. En ambos, entra al mismo ID de sala.
3. En una ventana, pulsa `Activar cámara y micrófono` y concede los permisos.
4. En la otra, pulsa `Unirse solo para ver`. El video del participante que transmite debe aparecer en el panel de participantes sin que el espectador active su cámara.

El contador de participantes indica quién está conectado a la sala de la pizarra; por sí solo no confirma que alguien haya iniciado la videollamada. El espectador debe pulsar `Unirse solo para ver` para incorporarse a la conexión de video. Todas las ventanas deben usar el mismo servidor y la misma sala.

Define `RTC_ICE_SERVERS` como un arreglo JSON en el entorno del servidor para configurar STUN/TURN (Coturn). Ejemplo de desarrollo:

```powershell
$env:RTC_ICE_SERVERS='[{"urls":"stun:TU_SERVIDOR:3478"},{"urls":"turn:TU_SERVIDOR:3478?transport=udp","username":"USUARIO","credential":"CONTRASENA"}]'
npm start
```

Coturn es un servicio separado para Linux, no una dependencia npm. `pizzarra-vitual/turnserver.conf.example` incluye la plantilla lista para `/etc/turnserver.conf` junto con los pasos de instalación (`sudo apt install -y coturn`, habilitar `/etc/default/coturn`, abrir `3478/tcp`, `3478/udp`, `5349/tcp`, `49152:65535/udp` en `ufw` y ejecutar `sudo systemctl enable --now coturn`). Reemplaza todos los valores de ejemplo y no uses credenciales de prueba en producción. La cámara requiere HTTPS fuera de `localhost`; TURN puede ser necesario cuando las conexiones directas no atraviesan NAT o firewalls.
