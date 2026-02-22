import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";

const MAX_STROKES_PER_SESSION = 180;
const MAX_POINTS_PER_STROKE = 5000;
const SESSION_IDLE_TTL_MS = 30 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 1000;

const EVENTS = {
  SESSION_JOIN: "session:join",
  SESSION_META: "session:meta",
  SESSION_RESET: "session:reset",
  STROKE_START: "fire:stroke:start",
  STROKE_POINTS: "fire:stroke:points",
  STROKE_END: "fire:stroke:end",
  SNAPSHOT_REQUEST: "snapshot:request",
  SNAPSHOT_STATE: "snapshot:state",
  SYSTEM_PING: "system:ping",
  ERROR: "error:message",
};

const sessions = new Map();

const app = Fastify({ logger: true });
await app.register(cors, { origin: true, credentials: true });

app.get("/", async (request) => {
  const hostHeader = request.headers.host || `localhost:${PORT}`;
  const hostOnly = String(hostHeader).split(":")[0] || "localhost";
  return {
    ok: true,
    service: "incendiosmapa-realtime-backend",
    now: Date.now(),
    routes: {
      health: `http://${hostHeader}/health`,
      websocket: `ws://${hostHeader}/socket.io/`,
      frontendDev: `http://${hostOnly}:5173`,
    },
    note: "Este puerto es backend/socket. La interfaz web corre en 5173.",
  };
});

app.get("/health", async () => ({ ok: true, now: Date.now() }));

const io = new Server(app.server, {
  cors: { origin: true, credentials: true },
  transports: ["websocket", "polling"],
  perMessageDeflate: false,
});

function nowMs() {
  return Date.now();
}

function asSessionId(raw) {
  const normalized = String(raw || "").trim().slice(0, 64);
  return normalized || "default";
}

function makeStrokeId() {
  return `stroke_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function roundCoord(value) {
  return Number(Number(value).toFixed(5));
}

function normalizePoint(value) {
  if (!Array.isArray(value) || value.length < 2) return null;
  const lng = Number(value[0]);
  const lat = Number(value[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return [roundCoord(lng), roundCoord(lat)];
}

function ensureSession(sessionId) {
  let session = sessions.get(sessionId);
  if (session) {
    session.lastActivity = nowMs();
    return session;
  }

  session = {
    sessionId,
    strokes: new Map(),
    strokeOrder: [],
    admins: new Set(),
    viewers: new Set(),
    simTimer: null,
    simCenter: [20.5888, -100.3899],
    lastActivity: nowMs(),
  };

  sessions.set(sessionId, session);
  return session;
}

function buildEmptyBBox() {
  return [Infinity, Infinity, -Infinity, -Infinity];
}

function updateBBox(bbox, point) {
  const lng = point[0];
  const lat = point[1];
  if (lng < bbox[0]) bbox[0] = lng;
  if (lat < bbox[1]) bbox[1] = lat;
  if (lng > bbox[2]) bbox[2] = lng;
  if (lat > bbox[3]) bbox[3] = lat;
}

function createStroke({
  strokeId,
  color = "#ff4d2e",
  size = 6,
  t0 = nowMs(),
  source = "admin",
}) {
  return {
    strokeId,
    color,
    size: Number(size) || 6,
    t0: Number(t0) || nowMs(),
    source,
    ended: false,
    seq: -1,
    points: [],
    bbox: buildEmptyBBox(),
    createdAt: nowMs(),
  };
}

function pruneSessionStrokes(session) {
  while (session.strokeOrder.length > MAX_STROKES_PER_SESSION) {
    const oldestStrokeId = session.strokeOrder.shift();
    if (!oldestStrokeId) break;
    session.strokes.delete(oldestStrokeId);
  }
}

function appendStrokePoints(stroke, pts) {
  for (const point of pts) {
    stroke.points.push(point);
    updateBBox(stroke.bbox, point);
  }

  if (stroke.points.length > MAX_POINTS_PER_STROKE) {
    const overflow = stroke.points.length - MAX_POINTS_PER_STROKE;
    stroke.points.splice(0, overflow);
  }
}

function snapshotFromSession(session) {
  return session.strokeOrder
    .map((strokeId) => session.strokes.get(strokeId))
    .filter(Boolean)
    .map((stroke) => ({
      sessionId: session.sessionId,
      strokeId: stroke.strokeId,
      color: stroke.color,
      size: stroke.size,
      t0: stroke.t0,
      seq: stroke.seq,
      ended: stroke.ended,
      timestamp: nowMs(),
      bbox: Number.isFinite(stroke.bbox[0]) ? stroke.bbox : null,
      points: stroke.points,
    }));
}

function emitSnapshot(socket, sessionId) {
  const session = sessions.get(sessionId);
  if (!session) {
    socket.emit(EVENTS.SNAPSHOT_STATE, {
      sessionId,
      timestamp: nowMs(),
      strokes: [],
    });
    return;
  }

  socket.emit(EVENTS.SNAPSHOT_STATE, {
    sessionId,
    timestamp: nowMs(),
    strokes: snapshotFromSession(session),
  });
}

function emitSessionMeta(sessionId, session) {
  io.to(sessionId).emit(EVENTS.SESSION_META, {
    sessionId,
    timestamp: nowMs(),
    admins: session.admins.size,
    viewers: session.viewers.size,
    simulating: Boolean(session.simTimer),
  });
}

function canSimulate(session) {
  return session.admins.size === 0 && session.viewers.size > 0;
}

function stopSimulation(session) {
  if (!session.simTimer) return;
  clearInterval(session.simTimer);
  session.simTimer = null;
}

function broadcastStrokeStart(sessionId, payload) {
  io.to(sessionId).emit(EVENTS.STROKE_START, payload);
}

function broadcastStrokePoints(sessionId, payload) {
  io.to(sessionId).emit(EVENTS.STROKE_POINTS, payload);
}

function broadcastStrokeEnd(sessionId, payload) {
  io.to(sessionId).emit(EVENTS.STROKE_END, payload);
}

function startSimulation(session) {
  if (!canSimulate(session) || session.simTimer) return;

  session.simTimer = setInterval(() => {
    if (!canSimulate(session)) {
      stopSimulation(session);
      emitSessionMeta(session.sessionId, session);
      return;
    }

    session.lastActivity = nowMs();

    const strokeId = makeStrokeId();
    const t0 = nowMs();
    const stroke = createStroke({
      strokeId,
      color: "#ff6a3d",
      size: 6,
      t0,
      source: "sim",
    });

    session.strokes.set(strokeId, stroke);
    session.strokeOrder.push(strokeId);
    pruneSessionStrokes(session);

    const startPayload = {
      sessionId: session.sessionId,
      strokeId,
      color: stroke.color,
      size: stroke.size,
      t0,
      seq: 0,
      timestamp: nowMs(),
      source: "sim",
    };

    broadcastStrokeStart(session.sessionId, startPayload);

    let lat = session.simCenter[0] + (Math.random() - 0.5) * 0.4;
    let lng = session.simCenter[1] + (Math.random() - 0.5) * 0.4;
    const totalPoints = 36;
    const batchSize = 6;
    let generated = 0;
    let seq = 0;

    const stepTimer = setInterval(() => {
      if (!sessions.has(session.sessionId)) {
        clearInterval(stepTimer);
        return;
      }

      const currentSession = sessions.get(session.sessionId);
      if (!currentSession || !currentSession.strokes.has(strokeId)) {
        clearInterval(stepTimer);
        return;
      }

      const currentStroke = currentSession.strokes.get(strokeId);
      const pts = [];

      for (let i = 0; i < batchSize && generated < totalPoints; i += 1) {
        lat += (Math.random() - 0.5) * 0.06;
        lng += (Math.random() - 0.5) * 0.06;
        const point = normalizePoint([lng, lat]);
        if (point) pts.push(point);
        generated += 1;
      }

      if (pts.length > 0) {
        seq += 1;
        currentStroke.seq = seq;
        appendStrokePoints(currentStroke, pts);

        const pointsPayload = {
          sessionId: currentSession.sessionId,
          strokeId,
          seq,
          timestamp: nowMs(),
          source: "sim",
          pts,
        };

        broadcastStrokePoints(currentSession.sessionId, pointsPayload);
      }

      if (generated >= totalPoints) {
        clearInterval(stepTimer);
        currentStroke.ended = true;
        currentStroke.timestamp = nowMs();

        broadcastStrokeEnd(currentSession.sessionId, {
          sessionId: currentSession.sessionId,
          strokeId,
          seq,
          timestamp: nowMs(),
          source: "sim",
        });
      }
    }, 120);
  }, 2400);
}

function handleRoleSwap(socket, nextSessionId, nextRole) {
  const prevSessionId = socket.data.sessionId;
  const prevRole = socket.data.role;

  if (prevSessionId && prevRole) {
    const prevSession = sessions.get(prevSessionId);
    if (prevSession) {
      prevSession.admins.delete(socket.id);
      prevSession.viewers.delete(socket.id);
      prevSession.lastActivity = nowMs();
      socket.leave(prevSessionId);

      if (canSimulate(prevSession)) startSimulation(prevSession);
      emitSessionMeta(prevSessionId, prevSession);
    }
  }

  const nextSession = ensureSession(nextSessionId);
  socket.join(nextSessionId);

  if (nextRole === "admin") {
    nextSession.admins.add(socket.id);
    stopSimulation(nextSession);
  } else {
    nextSession.viewers.add(socket.id);
    if (canSimulate(nextSession)) startSimulation(nextSession);
  }

  nextSession.lastActivity = nowMs();
  socket.data.sessionId = nextSessionId;
  socket.data.role = nextRole;
  emitSessionMeta(nextSessionId, nextSession);
}

function validateAdminSocket(socket) {
  return socket.data?.role === "admin" && socket.data?.sessionId;
}

io.on("connection", (socket) => {
  socket.on(EVENTS.SESSION_JOIN, (payload = {}, ack) => {
    const sessionId = asSessionId(payload.sessionId);
    const role = payload.role === "admin" ? "admin" : "viewer";
    handleRoleSwap(socket, sessionId, role);
    emitSnapshot(socket, sessionId);

    if (ack) {
      ack({
        ok: true,
        sessionId,
        role,
        timestamp: nowMs(),
      });
    }
  });

  socket.on(EVENTS.SNAPSHOT_REQUEST, (payload = {}) => {
    const sessionId = asSessionId(payload.sessionId || socket.data.sessionId);
    emitSnapshot(socket, sessionId);
  });

  socket.on(EVENTS.SYSTEM_PING, (payload = {}, ack) => {
    if (ack) {
      ack({
        ok: true,
        ts: nowMs(),
        echo: Number(payload.ts || nowMs()),
      });
    }
  });

  socket.on(EVENTS.STROKE_START, (payload = {}) => {
    if (!validateAdminSocket(socket)) return;

    const sessionId = asSessionId(payload.sessionId || socket.data.sessionId);
    if (sessionId !== socket.data.sessionId) return;

    const session = sessions.get(sessionId);
    if (!session) return;

    const strokeId = String(payload.strokeId || makeStrokeId()).slice(0, 80);
    if (session.strokes.has(strokeId)) return;

    const stroke = createStroke({
      strokeId,
      color: payload.color,
      size: payload.size,
      t0: payload.t0 || payload.timestamp || nowMs(),
      source: "admin",
    });

    stroke.seq = Number(payload.seq ?? 0) || 0;
    session.strokes.set(strokeId, stroke);
    session.strokeOrder.push(strokeId);
    pruneSessionStrokes(session);
    session.lastActivity = nowMs();

    socket.to(sessionId).emit(EVENTS.STROKE_START, {
      sessionId,
      strokeId,
      color: stroke.color,
      size: stroke.size,
      t0: stroke.t0,
      seq: stroke.seq,
      timestamp: nowMs(),
      source: "admin",
    });
  });

  socket.on(EVENTS.STROKE_POINTS, (payload = {}) => {
    if (!validateAdminSocket(socket)) return;

    const sessionId = asSessionId(payload.sessionId || socket.data.sessionId);
    if (sessionId !== socket.data.sessionId) return;

    const session = sessions.get(sessionId);
    if (!session) return;

    const strokeId = String(payload.strokeId || "").slice(0, 80);
    if (!strokeId) return;

    let stroke = session.strokes.get(strokeId);
    if (!stroke) {
      stroke = createStroke({ strokeId, source: "admin" });
      session.strokes.set(strokeId, stroke);
      session.strokeOrder.push(strokeId);
      pruneSessionStrokes(session);
    }

    const seq = Number(payload.seq);
    if (!Number.isFinite(seq) || seq <= stroke.seq) return;

    const incomingPts = Array.isArray(payload.pts) ? payload.pts : [];
    if (incomingPts.length === 0) return;

    const pts = incomingPts.map(normalizePoint).filter(Boolean);
    if (pts.length === 0) return;

    stroke.seq = seq;
    appendStrokePoints(stroke, pts);
    session.lastActivity = nowMs();

    socket.to(sessionId).emit(EVENTS.STROKE_POINTS, {
      sessionId,
      strokeId,
      seq,
      timestamp: nowMs(),
      source: "admin",
      pts,
    });
  });

  socket.on(EVENTS.STROKE_END, (payload = {}) => {
    if (!validateAdminSocket(socket)) return;

    const sessionId = asSessionId(payload.sessionId || socket.data.sessionId);
    if (sessionId !== socket.data.sessionId) return;

    const session = sessions.get(sessionId);
    if (!session) return;

    const strokeId = String(payload.strokeId || "").slice(0, 80);
    if (!strokeId) return;

    const stroke = session.strokes.get(strokeId);
    if (!stroke) return;

    stroke.ended = true;
    session.lastActivity = nowMs();

    socket.to(sessionId).emit(EVENTS.STROKE_END, {
      sessionId,
      strokeId,
      seq: Number(payload.seq ?? stroke.seq) || stroke.seq,
      timestamp: nowMs(),
      source: "admin",
    });
  });

  socket.on(EVENTS.SESSION_RESET, (payload = {}, ack) => {
    if (!validateAdminSocket(socket)) {
      if (ack) ack({ ok: false, message: "forbidden" });
      return;
    }

    const sessionId = asSessionId(payload.sessionId || socket.data.sessionId);
    if (sessionId !== socket.data.sessionId) {
      if (ack) ack({ ok: false, message: "invalid_session" });
      return;
    }

    const session = sessions.get(sessionId);
    if (!session) {
      if (ack) ack({ ok: false, message: "session_not_found" });
      return;
    }

    session.strokes.clear();
    session.strokeOrder.length = 0;
    session.lastActivity = nowMs();

    io.to(sessionId).emit(EVENTS.SNAPSHOT_STATE, {
      sessionId,
      timestamp: nowMs(),
      strokes: [],
    });

    if (ack) ack({ ok: true, timestamp: nowMs() });
  });

  socket.on("disconnect", () => {
    const sessionId = socket.data?.sessionId;
    if (!sessionId) return;

    const session = sessions.get(sessionId);
    if (!session) return;

    session.admins.delete(socket.id);
    session.viewers.delete(socket.id);
    session.lastActivity = nowMs();

    if (canSimulate(session)) startSimulation(session);
    emitSessionMeta(sessionId, session);
  });
});

setInterval(() => {
  const t = nowMs();

  for (const [sessionId, session] of sessions.entries()) {
    const hasMembers = session.admins.size > 0 || session.viewers.size > 0;
    const stale = t - session.lastActivity > SESSION_IDLE_TTL_MS;
    if (!hasMembers && stale) {
      stopSimulation(session);
      sessions.delete(sessionId);
    }
  }
}, CLEANUP_INTERVAL_MS);

app.listen({ host: HOST, port: PORT }).then(() => {
  app.log.info(`Socket server listening on http://${HOST}:${PORT}`);
});
