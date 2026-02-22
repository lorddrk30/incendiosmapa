<template>
  <div class="ops-shell" :data-theme="state.theme">
    <main
      ref="mapElement"
      class="map-surface"
      :class="mapCursorClass"
      aria-label="Mapa operacional"
    ></main>

    <header class="top-bar" role="banner">
      <div class="brand-block">
        <span class="brand-mark" aria-hidden="true"></span>
        <div class="brand-copy">
          <strong>FIRE OPS</strong>
          <small>Sesion {{ state.sessionId }}</small>
        </div>
      </div>

      <div class="top-meta">
        <div class="meta-pill" :class="connectionPillClass">
          <span class="dot" aria-hidden="true"></span>
          <span>{{ connectionLabel }}</span>
        </div>
        <div class="meta-pill">
          <span>SIM</span>
          <strong>{{ simulationClockLabel }}</strong>
        </div>
        <div v-if="readOnlyMode" class="meta-pill warning">
          <span>Modo solo lectura</span>
        </div>
      </div>

      <div class="top-actions">
        <button
          type="button"
          class="ghost-btn"
          @click="openSettingsPanel"
          aria-label="Abrir ajustes"
          title="Ajustes"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm9 3-2.2-.7a7.7 7.7 0 0 0-.6-1.5l1.1-2-2-2-2 1.1c-.5-.2-1-.4-1.5-.6L12.5 3h-3l-.7 2.2c-.5.2-1 .4-1.5.6l-2-1.1-2 2 1.1 2c-.2.5-.4 1-.6 1.5L3 11.5v3l2.2.7c.2.5.4 1 .6 1.5l-1.1 2 2 2 2-1.1c.5.2 1 .4 1.5.6l.7 2.2h3l.7-2.2c.5-.2 1-.4 1.5-.6l2 1.1 2-2-1.1-2c.2-.5.4-1 .6-1.5l2.2-.7v-3Z"
            />
          </svg>
        </button>
      </div>
    </header>

    <aside v-if="state.role === 'admin'" class="tool-rail" aria-label="Herramientas de administrador">
      <button
        v-for="tool in TOOL_ITEMS"
        :key="tool.id"
        type="button"
        class="tool-btn"
        :class="{ active: state.activeTool === tool.id }"
        :aria-label="tool.label"
        :title="tool.label"
        @click="handleToolAction(tool.id)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path :d="tool.icon"></path>
        </svg>
      </button>
    </aside>

    <aside class="info-panel" :class="{ collapsed: state.panelCollapsed }" aria-label="Panel de informacion">
      <div class="panel-header">
        <strong>Panel de control</strong>
        <button
          type="button"
          class="ghost-btn"
          @click="state.panelCollapsed = !state.panelCollapsed"
          :aria-label="state.panelCollapsed ? 'Expandir panel' : 'Colapsar panel'"
          :title="state.panelCollapsed ? 'Expandir' : 'Colapsar'"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              v-if="state.panelCollapsed"
              d="M8 4h3v16H8V4Zm5 8 8-8v16l-8-8Z"
            ></path>
            <path
              v-else
              d="M13 4h3v16h-3V4ZM3 12l8-8v16l-8-8Z"
            ></path>
          </svg>
        </button>
      </div>

      <div v-if="!state.panelCollapsed" class="panel-tabs" role="tablist">
        <button
          v-for="tab in PANEL_TABS"
          :key="tab.id"
          type="button"
          class="tab-btn"
          :class="{ active: state.activeTab === tab.id }"
          role="tab"
          :aria-selected="state.activeTab === tab.id"
          @click="state.activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>

      <div v-if="!state.panelCollapsed" class="panel-body">
        <section v-if="state.activeTab === 'layers'" class="form-grid">
          <label class="field-toggle">
            <span>Mapa base</span>
            <input v-model="state.showBasemap" type="checkbox" />
          </label>
          <label class="field-toggle">
            <span>Capa de fuego</span>
            <input v-model="state.showFireLayer" type="checkbox" />
          </label>
          <label class="field-toggle">
            <span>Halo</span>
            <input v-model="state.showHalo" type="checkbox" />
          </label>
        </section>

        <section v-if="state.activeTab === 'fire'" class="form-grid">
          <label class="field-row">
            <span>Velocidad de propagacion (km/h)</span>
            <div class="field-inline">
              <input v-model.number="state.spreadSpeedKmh" type="range" min="0" max="80" />
              <input v-model.number="state.spreadSpeedKmh" type="number" min="0" max="80" />
            </div>
          </label>
          <label class="field-row">
            <span>Intensidad</span>
            <div class="field-inline">
              <input v-model.number="state.intensity" type="range" min="10" max="100" />
              <input v-model.number="state.intensity" type="number" min="10" max="100" />
            </div>
          </label>
          <label class="field-row">
            <span>Opacidad</span>
            <div class="field-inline">
              <input v-model.number="state.fireOpacity" type="range" min="0" max="100" />
              <input v-model.number="state.fireOpacity" type="number" min="0" max="100" />
            </div>
          </label>
          <label class="field-row">
            <span>Direccion del viento</span>
            <div class="field-inline">
              <input v-model.number="state.windDirection" type="range" min="0" max="359" />
              <input v-model.number="state.windDirection" type="number" min="0" max="359" />
            </div>
          </label>
          <div class="compass" aria-hidden="true">
            <div class="compass-ring"></div>
            <div class="compass-needle" :style="{ transform: `rotate(${state.windDirection}deg)` }"></div>
          </div>
        </section>

        <section v-if="state.activeTab === 'simulation'" class="form-grid">
          <label class="field-row">
            <span>Servidor</span>
            <input v-model.trim="state.serverUrl" type="text" placeholder="http://localhost:3000" />
          </label>
          <label class="field-row">
            <span>Sesion</span>
            <input v-model.trim="state.sessionId" type="text" />
          </label>
          <label class="field-row">
            <span>Rol</span>
            <select v-model="state.role">
              <option value="viewer">Visor</option>
              <option value="admin">Administrador</option>
            </select>
          </label>
          <label class="field-row">
            <span>Tema (conceptual)</span>
            <select v-model="state.theme">
              <option value="dark">Oscuro operacional</option>
              <option value="light">Claro conceptual</option>
            </select>
          </label>
          <label class="field-row" v-if="state.role === 'admin'">
            <span>Color de brocha</span>
            <input v-model="state.brushColor" type="color" />
          </label>
          <label class="field-row" v-if="state.role === 'admin'">
            <span>Tamano de brocha</span>
            <input v-model.number="state.brushSize" type="number" min="1" max="24" />
          </label>
          <label class="field-row" v-if="state.role === 'admin'">
            <span>Intervalo de envio (ms)</span>
            <input v-model.number="state.throttleMs" type="number" min="5" max="120" />
          </label>
          <label class="field-row" v-if="state.role === 'admin'">
            <span>Distancia minima (px)</span>
            <input v-model.number="state.minDistPx" type="number" min="1" max="24" />
          </label>
          <div class="field-actions">
            <button v-if="!isConnected" type="button" class="primary" @click="connectSocket">Conectar</button>
            <button v-else type="button" class="danger" @click="disconnectSocket">Desconectar</button>
          </div>
        </section>

        <section v-if="state.activeTab === 'logs'" class="log-list" aria-live="polite">
          <article v-for="entry in logEntries" :key="entry.id" class="log-row">
            <span class="log-time">{{ entry.time }}</span>
            <span class="log-level">{{ entry.level }}</span>
            <p>{{ entry.message }}</p>
          </article>
          <p v-if="logEntries.length === 0" class="empty-copy">Sin registros operativos.</p>
        </section>

        <section v-if="state.activeTab === 'help'" class="help-card" aria-live="polite">
          <h3>Como usar la plataforma</h3>
          <p>
            1) En <strong>Simulacion</strong>, define servidor, sesion y rol. Usa <strong>Conectar</strong>.
          </p>
          <p>
            2) Como <strong>Administrador</strong>, navega el mapa hasta la zona deseada y dibuja el frente
            con <strong>Frente</strong> o <strong>Brocha</strong>.
          </p>
          <p>
            3) Como <strong>Visor</strong>, solo entra a la misma sesion para ver la evolucion en vivo.
          </p>
          <h4>Que hace cada parametro</h4>
          <p>
            <strong>Velocidad de propagacion:</strong> aumenta la expansion del halo y la apertura del frente.
          </p>
          <p>
            <strong>Intensidad:</strong> incrementa brillo y grosor del nucleo de llama.
          </p>
          <p>
            <strong>Opacidad:</strong> controla cuanta energia visual del fuego se percibe.
          </p>
          <p>
            <strong>Direccion del viento:</strong> referencia operacional para orientar analisis.
          </p>
          <p class="help-note">
            Si no hay administrador conectado, la sesion puede entrar en modo simulacion automatica.
          </p>
        </section>
      </div>
    </aside>

    <footer class="status-strip" role="contentinfo">
      <span>Cursor {{ cursorLabel }}</span>
      <span>Zoom {{ state.zoom }}</span>
      <span>FPS {{ state.fps }}</span>
      <span>Latencia {{ latencyLabel }}</span>
      <span>Memoria {{ memoryLabel }}</span>
      <span>Trazos {{ state.strokeCount }}</span>
    </footer>

    <section v-if="activeState" class="state-overlay" aria-live="polite">
      <strong>{{ activeState.title }}</strong>
      <p>{{ activeState.copy }}</p>
    </section>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import L from "leaflet";
import { io } from "socket.io-client";
import { AdminDrawController } from "./lib/adminDrawController";
import { FireCanvasRenderer } from "./lib/fireRenderer";
import { EVENTS } from "./lib/protocol";

const TOOL_ITEMS = [
  { id: "draw", label: "Frente", icon: "M4 18v2h2l11-11-2-2L4 18Zm12.6-12.6 2 2L20 6a1.5 1.5 0 0 0-2-2l-1.4 1.4Z" },
  { id: "brush", label: "Brocha", icon: "M5 17c0 2 1.6 3 3.5 3H12a5 5 0 0 0 5-5V8L9 3 5 7v10Zm11-9h3l-1-4-3 2 1 2Z" },
  { id: "expand", label: "Expandir", icon: "M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8" },
  { id: "erase", label: "Borrar", icon: "M3 15 10 8l7 7-4 4H7l-4-4Zm10-7 2-2 6 6-2 2-6-6Z" },
  { id: "pause", label: "Pausa", icon: "M7 5h4v14H7V5Zm6 0h4v14h-4V5Z" },
  { id: "reset", label: "Reiniciar", icon: "M12 5a7 7 0 1 1-6.7 9h2.2A5 5 0 1 0 12 7v3L7 6l5-4v3Z" },
];

const PANEL_TABS = [
  { id: "layers", label: "Capas" },
  { id: "fire", label: "Fuego" },
  { id: "simulation", label: "Simulacion" },
  { id: "logs", label: "Registros" },
  { id: "help", label: "Ayuda" },
];

const mapElement = ref(null);
const mapRef = ref(null);
const rendererRef = ref(null);
const drawControllerRef = ref(null);
const socketRef = ref(null);
const tileLayerRef = ref(null);
const activeServerUrl = ref("");

const knownStrokes = ref(new Set());
const logEntries = ref([]);

let latencyTimerId = null;
let fpsRafId = null;
let fpsFrames = 0;
let fpsLastTs = 0;
let clockTimerId = null;
let memoryTimerId = null;

const state = reactive({
  theme: "dark",
  serverUrl: "http://localhost:3000",
  sessionId: "demo",
  role: "viewer",
  brushColor: "#ff5a00",
  brushSize: 6,
  throttleMs: 30,
  minDistPx: 1,
  spreadSpeedKmh: 22,
  intensity: 88,
  fireOpacity: 32,
  windDirection: 205,
  expansionPxPerSec: 4.8,
  haloOpacity: 0.32,
  coreOpacity: 0.88,
  showBasemap: true,
  showFireLayer: true,
  showHalo: true,
  admins: 0,
  viewers: 0,
  simulating: false,
  strokeCount: 0,
  connectionState: "offline",
  lastError: "",
  activeTool: "draw",
  activeTab: "layers",
  panelCollapsed: false,
  isPaused: false,
  mapReady: false,
  cursorLat: null,
  cursorLng: null,
  zoom: 6,
  fps: 0,
  latencyMs: null,
  memoryMb: null,
  simulationEpochMs: null,
  simulationClockSec: 0,
});

const isConnected = computed(() => Boolean(socketRef.value?.connected));
const readOnlyMode = computed(() => state.role === "viewer");
const mapCursorClass = computed(() => {
  const canDraw = state.role === "admin" && isConnected.value && !state.isPaused;
  if (!canDraw) return "cursor-default";

  if (["draw", "brush", "expand", "erase"].includes(state.activeTool)) {
    return "cursor-pencil";
  }

  return "cursor-default";
});

const connectionLabel = computed(() => {
  if (state.connectionState === "online") return "En linea";
  if (state.connectionState === "connecting") return "Conectando";
  if (state.connectionState === "reconnecting") return "Reconectando";
  return "Desconectado";
});

const connectionPillClass = computed(() => ({
  online: state.connectionState === "online",
  pending: state.connectionState === "connecting" || state.connectionState === "reconnecting",
  offline: state.connectionState === "offline",
}));

const simulationClockLabel = computed(() => formatClock(state.simulationClockSec));
const cursorLabel = computed(() => {
  if (state.cursorLat === null || state.cursorLng === null) return "-- / --";
  return `${state.cursorLat.toFixed(5)}, ${state.cursorLng.toFixed(5)}`;
});
const latencyLabel = computed(() => (state.latencyMs === null ? "--" : `${state.latencyMs} ms`));
const memoryLabel = computed(() => (state.memoryMb === null ? "--" : `${state.memoryMb.toFixed(0)} MB`));

const viewerWaitingForAdmin = computed(
  () =>
    state.role === "viewer" &&
    isConnected.value &&
    state.admins === 0 &&
    !state.simulating,
);

const emptySession = computed(
  () => isConnected.value && state.strokeCount === 0 && state.admins > 0,
);

const activeState = computed(() => {
  if (!state.mapReady) {
    return {
      title: "Cargando",
      copy: "Inicializando el mapa operacional.",
    };
  }

  if (state.lastError) {
    return {
      title: "Error de socket",
      copy: state.lastError,
    };
  }

  if (state.connectionState === "reconnecting") {
    return {
      title: "Reconectando",
      copy: "Restableciendo el canal en tiempo real con el servidor.",
    };
  }

  if (viewerWaitingForAdmin.value) {
    return {
      title: "Visor esperando al administrador",
      copy: "No hay administrador activo en esta sesion.",
    };
  }

  if (emptySession.value) {
    return {
      title: "Sesion vacia",
      copy: "Sesion activa. Aun no hay frentes de fuego publicados.",
    };
  }

  return null;
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatClock(totalSeconds) {
  const value = Number(totalSeconds || 0);
  const hours = String(Math.floor(value / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((value % 3600) / 60)).padStart(2, "0");
  const seconds = String(value % 60).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function pushLog(level, message) {
  const time = new Date();
  logEntries.value.unshift({
    id: `${Date.now()}_${Math.random().toString(16).slice(2, 7)}`,
    level,
    message,
    time: `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}:${String(
      time.getSeconds(),
    ).padStart(2, "0")}`,
  });

  if (logEntries.value.length > 120) logEntries.value.length = 120;
}

function updateSimulationClockEpoch(epochMs) {
  if (!Number.isFinite(epochMs) || epochMs <= 0) return;
  if (state.simulationEpochMs === null || epochMs < state.simulationEpochMs) {
    state.simulationEpochMs = epochMs;
  }
}

function resetSimulationClock() {
  state.simulationEpochMs = null;
  state.simulationClockSec = 0;
}

function applyRendererOptions() {
  rendererRef.value?.setOptions({
    expansionPxPerSec: state.isPaused ? 0 : state.expansionPxPerSec,
    haloOpacity: state.showHalo ? state.haloOpacity : 0,
    coreOpacity: state.coreOpacity,
    intensity: clamp(Number(state.intensity) / 100, 0.1, 1),
    visible: state.showFireLayer,
  });
}

function applyLayerVisibility() {
  if (tileLayerRef.value) tileLayerRef.value.setOpacity(state.showBasemap ? 1 : 0);
}

function rebuildKnownStrokes(strokes) {
  knownStrokes.value = new Set(strokes.map((stroke) => stroke.strokeId).filter(Boolean));
  state.strokeCount = knownStrokes.value.size;
}

function markStrokeSeen(strokeId) {
  if (!strokeId) return;
  if (knownStrokes.value.has(strokeId)) return;
  knownStrokes.value.add(strokeId);
  state.strokeCount = knownStrokes.value.size;
}

function buildSocket(url) {
  const socket = io(url, {
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 350,
    reconnectionDelayMax: 2200,
    transports: ["websocket"],
  });

  socket.on("connect", () => {
    state.connectionState = "online";
    state.lastError = "";
    pushLog("info", `Conectado ${socket.id}`);
    joinSession();
    startLatencyProbe();
  });

  socket.on("disconnect", (reason) => {
    state.connectionState = reason === "io client disconnect" ? "offline" : "reconnecting";
    if (reason !== "io client disconnect") pushLog("warn", `Desconectado (${reason})`);
    stopLatencyProbe();
  });

  socket.io.on("reconnect_attempt", () => {
    state.connectionState = "reconnecting";
  });

  socket.io.on("reconnect", () => {
    state.connectionState = "online";
    pushLog("info", "Canal en tiempo real restaurado");
  });

  socket.on("connect_error", (error) => {
    state.lastError = error.message || "Error de conexion";
    state.connectionState = "offline";
    pushLog("error", state.lastError);
  });

  socket.on(EVENTS.ERROR, (payload) => {
    state.lastError = payload?.message || "Error de socket";
    pushLog("error", state.lastError);
  });

  socket.on(EVENTS.SESSION_META, (payload) => {
    if (payload?.sessionId !== state.sessionId) return;
    state.admins = Number(payload.admins || 0);
    state.viewers = Number(payload.viewers || 0);
    state.simulating = Boolean(payload.simulating);
  });

  socket.on(EVENTS.SNAPSHOT_STATE, (payload) => {
    if (payload?.sessionId !== state.sessionId) return;

    const strokes = Array.isArray(payload.strokes) ? payload.strokes : [];
    rendererRef.value?.setSnapshot(strokes);
    rebuildKnownStrokes(strokes);

    if (strokes.length > 0) {
      const firstT0 = Math.min(...strokes.map((stroke) => Number(stroke.t0 || stroke.timestamp || Date.now())));
      updateSimulationClockEpoch(firstT0);
    } else {
      resetSimulationClock();
    }

    pushLog("info", `Snapshot cargado (${strokes.length} trazos)`);
  });

  socket.on(EVENTS.STROKE_START, (payload) => {
    if (payload?.sessionId !== state.sessionId) return;
    rendererRef.value?.startStroke(payload);
    markStrokeSeen(payload.strokeId);
    updateSimulationClockEpoch(Number(payload.t0 || payload.timestamp || Date.now()));
    pushLog("evento", `Inicio de trazo ${payload.strokeId}`);
  });

  socket.on(EVENTS.STROKE_POINTS, (payload) => {
    if (payload?.sessionId !== state.sessionId) return;
    rendererRef.value?.appendPoints(payload);
    markStrokeSeen(payload.strokeId);
  });

  socket.on(EVENTS.STROKE_END, (payload) => {
    if (payload?.sessionId !== state.sessionId) return;
    rendererRef.value?.endStroke(payload);
    pushLog("evento", `Fin de trazo ${payload.strokeId}`);
  });

  return socket;
}

function setupMap() {
  const map = L.map(mapElement.value, {
    zoomControl: false,
    attributionControl: false,
    keyboard: true,
    preferCanvas: true,
  }).setView([20.5888, -100.3899], 11);

  tileLayerRef.value = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png", {
    maxZoom: 20,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; CARTO',
  }).addTo(map);

  L.control
    .attribution({ position: "bottomleft", prefix: false })
    .addTo(map)
    .addAttribution('&copy; <a href="https://carto.com/">CARTO</a>');

  L.control.zoom({ position: "bottomright" }).addTo(map);

  mapRef.value = map;
  state.zoom = map.getZoom();

  map.on("mousemove", (event) => {
    state.cursorLat = event.latlng.lat;
    state.cursorLng = event.latlng.lng;
  });

  map.on("mouseout", () => {
    state.cursorLat = null;
    state.cursorLng = null;
  });

  map.on("zoomend", () => {
    state.zoom = map.getZoom();
  });

  rendererRef.value = new FireCanvasRenderer(map, {
    expansionPxPerSec: state.expansionPxPerSec,
    haloOpacity: state.haloOpacity,
    coreOpacity: state.coreOpacity,
    intensity: clamp(Number(state.intensity) / 100, 0.1, 1),
    visible: state.showFireLayer,
  });

  drawControllerRef.value = new AdminDrawController({
    map,
    renderer: rendererRef.value,
    getSocket: () => socketRef.value,
    getSessionId: () => state.sessionId,
  });

  drawControllerRef.value.setOptions({
    color: state.brushColor,
    size: state.brushSize,
    throttleMs: state.throttleMs,
    minDistPx: state.minDistPx,
  });

  applyLayerVisibility();
  applyRendererOptions();

  state.mapReady = true;
}

function setupSocketIfNeeded() {
  const url = state.serverUrl.trim();
  if (!url) return;

  if (socketRef.value && activeServerUrl.value === url) return;

  if (socketRef.value) {
    socketRef.value.removeAllListeners();
    socketRef.value.disconnect();
    socketRef.value = null;
  }

  socketRef.value = buildSocket(url);
  activeServerUrl.value = url;
}

function joinSession() {
  if (!socketRef.value?.connected) return;
  if (!state.sessionId.trim()) state.sessionId = "demo";

  const payload = {
    sessionId: state.sessionId.trim(),
    role: state.role,
    timestamp: Date.now(),
  };

  socketRef.value.emit(EVENTS.SESSION_JOIN, payload, (ack) => {
    if (!ack?.ok) {
      state.lastError = "No fue posible unirse a la sesion";
      return;
    }

    pushLog("info", `Sesion ${ack.sessionId} unida como ${ack.role}`);

    socketRef.value?.emit(EVENTS.SNAPSHOT_REQUEST, {
      sessionId: state.sessionId.trim(),
      timestamp: Date.now(),
    });
  });

  drawControllerRef.value?.setEnabled(state.role === "admin" && !state.isPaused);
}

function connectSocket() {
  setupSocketIfNeeded();
  if (!socketRef.value) return;
  state.connectionState = "connecting";
  state.lastError = "";
  socketRef.value.connect();
}

function disconnectSocket() {
  drawControllerRef.value?.setEnabled(false);
  socketRef.value?.disconnect();
  state.connectionState = "offline";
  stopLatencyProbe();
}

function openSettingsPanel() {
  state.panelCollapsed = false;
  state.activeTab = "simulation";
}

function togglePause() {
  state.isPaused = !state.isPaused;
  applyRendererOptions();
  drawControllerRef.value?.setEnabled(state.role === "admin" && isConnected.value && !state.isPaused);
  pushLog("evento", state.isPaused ? "Simulacion pausada" : "Simulacion reanudada");
}

function resetSession() {
  if (state.role !== "admin") return;
  if (!socketRef.value?.connected) return;

  socketRef.value.emit(
    EVENTS.SESSION_RESET,
    {
      sessionId: state.sessionId,
      timestamp: Date.now(),
    },
    (ack) => {
      if (!ack?.ok) {
        pushLog("error", "Reinicio de sesion rechazado");
        return;
      }

      rendererRef.value?.clear();
      knownStrokes.value = new Set();
      state.strokeCount = 0;
      resetSimulationClock();
      pushLog("evento", "Sesion reiniciada por administrador");
    },
  );
}

function handleToolAction(toolId) {
  if (toolId === "pause") {
    state.activeTool = "pause";
    togglePause();
    return;
  }

  if (toolId === "reset") {
    state.activeTool = "reset";
    resetSession();
    return;
  }

  state.activeTool = toolId;

  if (toolId === "draw") {
    state.brushColor = "#ff5a00";
    state.brushSize = 6;
  }

  if (toolId === "brush") {
    state.brushColor = "#ffb000";
    state.brushSize = 10;
  }

  if (toolId === "expand") {
    state.brushColor = "#ff5a00";
    state.brushSize = 8;
    state.spreadSpeedKmh = clamp(state.spreadSpeedKmh + 4, 0, 80);
  }

  if (toolId === "erase") {
    state.brushColor = "#0e1116";
    state.brushSize = 12;
  }
}

function startLatencyProbe() {
  stopLatencyProbe();

  latencyTimerId = setInterval(() => {
    const socket = socketRef.value;
    if (!socket?.connected) return;

    const sentAt = performance.now();
    socket.emit(EVENTS.SYSTEM_PING, { ts: sentAt }, (ack) => {
      if (!ack?.ok) return;
      state.latencyMs = Math.round(performance.now() - sentAt);
    });
  }, 3000);
}

function stopLatencyProbe() {
  if (!latencyTimerId) return;
  clearInterval(latencyTimerId);
  latencyTimerId = null;
}

function startFpsMonitor() {
  const tick = (ts) => {
    fpsFrames += 1;
    if (fpsLastTs === 0) fpsLastTs = ts;

    if (ts - fpsLastTs >= 1000) {
      state.fps = Math.round((fpsFrames * 1000) / (ts - fpsLastTs));
      fpsFrames = 0;
      fpsLastTs = ts;
    }

    fpsRafId = requestAnimationFrame(tick);
  };

  fpsRafId = requestAnimationFrame(tick);
}

function stopFpsMonitor() {
  if (!fpsRafId) return;
  cancelAnimationFrame(fpsRafId);
  fpsRafId = null;
}

function startClockTicker() {
  clockTimerId = setInterval(() => {
    if (state.simulationEpochMs === null) {
      state.simulationClockSec = 0;
      return;
    }

    state.simulationClockSec = Math.max(0, Math.floor((Date.now() - state.simulationEpochMs) / 1000));
  }, 1000);
}

function stopClockTicker() {
  if (!clockTimerId) return;
  clearInterval(clockTimerId);
  clockTimerId = null;
}

function startMemoryProbe() {
  memoryTimerId = setInterval(() => {
    if (!performance?.memory?.usedJSHeapSize) {
      state.memoryMb = null;
      return;
    }

    state.memoryMb = performance.memory.usedJSHeapSize / (1024 * 1024);
  }, 4000);
}

function stopMemoryProbe() {
  if (!memoryTimerId) return;
  clearInterval(memoryTimerId);
  memoryTimerId = null;
}

watch(
  () => [state.role, state.sessionId],
  () => {
    if (socketRef.value?.connected) joinSession();
    drawControllerRef.value?.setEnabled(
      Boolean(socketRef.value?.connected && state.role === "admin" && !state.isPaused),
    );
  },
);

watch(
  () => [state.brushColor, state.brushSize, state.throttleMs, state.minDistPx],
  ([color, size, throttleMs, minDistPx]) => {
    drawControllerRef.value?.setOptions({
      color,
      size: Number(size),
      throttleMs: Number(throttleMs),
      minDistPx: Number(minDistPx),
    });
  },
);

watch(
  () => [state.showBasemap, state.showFireLayer, state.showHalo],
  () => {
    applyLayerVisibility();
    applyRendererOptions();
  },
);

watch(
  () => state.spreadSpeedKmh,
  (value) => {
    state.expansionPxPerSec = Number(value) * 0.22;
    applyRendererOptions();
  },
);

watch(
  () => state.intensity,
  (value) => {
    state.coreOpacity = clamp(Number(value) / 100, 0.15, 1);
    applyRendererOptions();
  },
);

watch(
  () => state.fireOpacity,
  (value) => {
    state.haloOpacity = clamp(Number(value) / 100, 0, 1);
    applyRendererOptions();
  },
);

onMounted(() => {
  setupMap();
  setupSocketIfNeeded();
  startFpsMonitor();
  startClockTicker();
  startMemoryProbe();
});

onBeforeUnmount(() => {
  stopLatencyProbe();
  stopFpsMonitor();
  stopClockTicker();
  stopMemoryProbe();

  drawControllerRef.value?.destroy();
  drawControllerRef.value = null;

  rendererRef.value?.destroy();
  rendererRef.value = null;

  if (socketRef.value) {
    socketRef.value.removeAllListeners();
    socketRef.value.disconnect();
    socketRef.value = null;
  }

  mapRef.value?.remove();
  mapRef.value = null;
});
</script>
