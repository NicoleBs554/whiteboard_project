import { createRoot } from "react-dom/client";
import Peer from "peerjs";
import { io } from "socket.io-client";
import App from "./App.jsx";

window.Peer = Peer;
window.io = io;

createRoot(document.getElementById("root")).render(<App />);
