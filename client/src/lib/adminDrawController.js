import { EVENTS } from "./protocol";

const DEFAULTS = {
  throttleMs: 30,
  minDistPx: 1,
  color: "#ff4d2e",
  size: 6,
};

function roundCoord(value) {
  return Number(Number(value).toFixed(5));
}

function makeStrokeId(prefix = "stroke") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export class AdminDrawController {
  constructor({ map, renderer, getSocket, getSessionId }) {
    this.map = map;
    this.renderer = renderer;
    this.getSocket = getSocket;
    this.getSessionId = getSessionId;
    this.options = { ...DEFAULTS };
    this.enabled = false;
    this.drawing = false;
    this.strokeId = "";
    this.pending = [];
    this.flushTimer = null;
    this.lastFlushTs = 0;
    this.outSeq = 0;
    this.localSeq = 0;
    this.lastPointPx = null;

    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);

    this.map.on("mousedown", this.onDown);
    this.map.on("mousemove", this.onMove);
    this.map.on("mouseup", this.onUp);
    this.map.on("touchstart", this.onDown);
    this.map.on("touchmove", this.onMove);
    this.map.on("touchend", this.onUp);
    this.map.on("mouseout", this.onUp);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled && this.drawing) this.finishStroke();
  }

  setOptions(nextOptions = {}) {
    this.options = { ...this.options, ...nextOptions };
  }

  destroy() {
    this.finishStroke();
    this.map.off("mousedown", this.onDown);
    this.map.off("mousemove", this.onMove);
    this.map.off("mouseup", this.onUp);
    this.map.off("touchstart", this.onDown);
    this.map.off("touchmove", this.onMove);
    this.map.off("touchend", this.onUp);
    this.map.off("mouseout", this.onUp);
  }

  onDown(event) {
    if (!this.enabled || this.drawing) return;
    if (event.originalEvent?.button !== undefined && event.originalEvent.button !== 0) return;
    if (!event.latlng) return;

    this.drawing = true;
    this.pending.length = 0;
    this.strokeId = makeStrokeId("admin");
    this.outSeq = 0;
    this.localSeq = 0;
    this.lastPointPx = null;

    this.map.dragging.disable();

    const startPayload = {
      sessionId: this.getSessionId(),
      strokeId: this.strokeId,
      color: this.options.color,
      size: this.options.size,
      seq: 0,
      t0: Date.now(),
      timestamp: Date.now(),
    };

    this.renderer.startStroke(startPayload);
    this.emit(EVENTS.STROKE_START, startPayload);
    this.capturePoint(event.latlng, true);
  }

  onMove(event) {
    if (!this.enabled || !this.drawing) return;
    if (!event.latlng) return;
    this.capturePoint(event.latlng, false);
  }

  onUp() {
    if (!this.enabled || !this.drawing) return;
    this.finishStroke();
  }

  finishStroke() {
    if (!this.drawing) return;

    this.flush(true);
    this.renderer.endStroke({
      strokeId: this.strokeId,
      sessionId: this.getSessionId(),
      seq: this.outSeq,
      timestamp: Date.now(),
    });
    this.emit(EVENTS.STROKE_END, {
      sessionId: this.getSessionId(),
      strokeId: this.strokeId,
      seq: this.outSeq,
      timestamp: Date.now(),
    });

    this.drawing = false;
    this.strokeId = "";
    this.pending.length = 0;
    this.lastPointPx = null;
    this.outSeq = 0;
    this.localSeq = 0;

    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    this.map.dragging.enable();
  }

  capturePoint(latlng, force) {
    const pointPx = this.map.latLngToContainerPoint(latlng);
    if (
      !force &&
      this.lastPointPx &&
      pointPx.distanceTo(this.lastPointPx) < Number(this.options.minDistPx || 0)
    ) {
      return;
    }

    this.lastPointPx = pointPx;

    const point = [roundCoord(latlng.lng), roundCoord(latlng.lat)];
    this.pending.push(point);

    this.localSeq += 1;
    this.renderer.appendPoints({
      sessionId: this.getSessionId(),
      strokeId: this.strokeId,
      seq: this.localSeq,
      pts: [point],
      timestamp: Date.now(),
    });

    this.flush(false);
  }

  flush(force = false) {
    if (!this.drawing || this.pending.length === 0) return;

    const throttleMs = Math.max(0, Number(this.options.throttleMs || 0));
    const now = Date.now();
    const elapsed = now - this.lastFlushTs;

    if (!force && elapsed < throttleMs) {
      if (!this.flushTimer) {
        this.flushTimer = setTimeout(() => {
          this.flushTimer = null;
          this.flush(false);
        }, throttleMs - elapsed);
      }
      return;
    }

    const batch = this.pending.splice(0, this.pending.length);
    if (batch.length === 0) return;

    this.outSeq += 1;
    this.lastFlushTs = now;

    this.emit(EVENTS.STROKE_POINTS, {
      sessionId: this.getSessionId(),
      strokeId: this.strokeId,
      seq: this.outSeq,
      pts: batch,
      timestamp: now,
    });
  }

  emit(eventName, payload) {
    const socket = this.getSocket();
    if (!socket || !socket.connected) return;
    socket.emit(eventName, payload);
  }
}
