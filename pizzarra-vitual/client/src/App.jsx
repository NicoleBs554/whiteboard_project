import { useEffect, useState } from "react";
import {
  Eraser,
  Eye,
  Mic,
  PhoneOff,
  PenTool,
  Trash2,
  Video,
} from "lucide-react";
import "./App.css";

const COLORES = ["#000000", "#ff0000", "#0000ff", "#00ff00", "#ffff00"];

export default function App() {
  const [color, setColor] = useState(COLORES[0]);

  useEffect(() => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/js/app.js";
    script.onerror = () => {
      const estado = document.getElementById("estado-conexion");
      if (estado) {
        estado.textContent = "No se pudo iniciar la interfaz.";
        estado.dataset.estado = "error";
      }
    };
    document.body.appendChild(script);

    return () => script.remove();
  }, []);

  function seleccionarColor(nuevoColor) {
    const controlColor = document.getElementById("color");
    if (controlColor) controlColor.value = nuevoColor;
    setColor(nuevoColor);
  }

  return (
    <>
      <section id="pantalla-sala">
        <form id="form-sala" className="tarjeta-entrada">
          <p className="eyebrow">COLABORA EN TIEMPO REAL</p>
          <h1>Pizarra virtual</h1>
          <p className="descripcion">Ingresa el ID de la sala para comenzar.</p>
          <label htmlFor="id-sala">ID de la sala</label>
          <input
            id="id-sala"
            type="text"
            maxLength="30"
            placeholder="Ej: clase1"
            autoComplete="off"
            required
          />
          <button className="boton-principal" type="submit">Entrar a la sala</button>
          <p id="error-sala" role="alert" hidden />
          <p id="estado-conexion" data-estado="conectando" role="status" aria-live="polite">
            Conectando al servidor...
          </p>
        </form>
      </section>

      <section id="pantalla-pizarra" hidden>
        <header id="barra" className="barra-superior">
          <h1>Pizarra virtual</h1>
          <div className="detalles-sala">
            <span id="nombre-sala" />
            <span
              id="estado-conexion-barra"
              data-estado="conectando"
              role="status"
              aria-live="polite"
            >
              Conectando al servidor...
            </span>
          </div>
        </header>

        <main className="area-trabajo">
          <nav className="herramientas" aria-label="Herramientas de dibujo">
            <span className="etiqueta-panel">HERRAMIENTAS</span>
            <button id="btn-lapiz" className="herramienta activo" type="button" title="Lápiz">
              <PenTool size={20} aria-hidden="true" />
              <span>Lápiz</span>
            </button>
            <button id="btn-borrador" className="herramienta" type="button" title="Borrador">
              <Eraser size={20} aria-hidden="true" />
              <span>Borrador</span>
            </button>

            <span className="etiqueta-panel">COLORES</span>
            <div className="paleta-colores" aria-label="Paleta de colores">
              {COLORES.map((valor) => (
                <button
                  key={valor}
                  className={`color-btn${color === valor ? " seleccionado" : ""}`}
                  style={{ backgroundColor: valor }}
                  type="button"
                  aria-label={`Seleccionar color ${valor}`}
                  aria-pressed={color === valor}
                  onClick={() => seleccionarColor(valor)}
                />
              ))}
            </div>
            <input id="color" className="control-color-actual" type="color" defaultValue={color} />

            <label className="control-ajuste control-grosor" htmlFor="grosor">
              <span>Grosor</span>
              <input id="grosor" type="range" min="1" max="20" defaultValue="3" />
            </label>
            <span className="separador" />
            <button id="btn-limpiar" className="boton-limpiar" type="button">
              <Trash2 size={17} aria-hidden="true" />
              <span>Limpiar pizarra</span>
            </button>
          </nav>

          <section id="lienzo" aria-label="Lienzo de dibujo">
            <div className="lienzo-hoja">
              <canvas id="pizarra" width="1200" height="600" />
            </div>
          </section>

          <aside id="video-panel" aria-label="Videollamada">
            <div className="encabezado-videos">
              <div>
                <span className="etiqueta-panel">ENCUENTRO</span>
                <h2>Participantes</h2>
              </div>
              <span id="participantes" className="contador-participantes">1 participante</span>
            </div>
            <div id="video-controles">
              <button id="btn-activar-video" type="button">
                <Video size={17} aria-hidden="true" />
                <span>Activar cámara y micrófono</span>
              </button>
              <button id="btn-solo-ver" type="button">
                <Eye size={17} aria-hidden="true" />
                <span>Unirse solo para ver</span>
              </button>
              <button id="btn-toggle-camara" type="button" hidden>Cámara: ON</button>
              <button id="btn-toggle-microfono" type="button" hidden>
                <Mic size={17} aria-hidden="true" />
                <span>Micrófono: ON</span>
              </button>
              <button id="btn-detener-video" type="button" hidden>
                <PhoneOff size={17} aria-hidden="true" />
                <span>Detener videollamada</span>
              </button>
              <p id="estado-video" role="status" aria-live="polite">
                Videollamada desactivada.
              </p>
            </div>
            <div id="videos">
              <figure id="video-local-contenedor" hidden>
                <video id="video-local" autoPlay playsInline muted />
                <figcaption>Tu cámara</figcaption>
              </figure>
              <div id="videos-remotos" />
            </div>
          </aside>
        </main>
      </section>
    </>
  );
}
