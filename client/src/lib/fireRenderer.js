const DEFAULTS = {
  expansionPxPerSec: 8,
  haloOpacity: 0.2,
  coreOpacity: 0.95,
  intensity: 0.88,
  visible: true,
  maxHaloPx: 26,
  maxPointsPerStroke: 5000,
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizePoint(rawPoint) {
  if (!Array.isArray(rawPoint) || rawPoint.length < 2) return null;
  const lng = Number(rawPoint[0]);
  const lat = Number(rawPoint[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return [lat, lng];
}

export class FireCanvasRenderer {
  constructor(map, options = {}) {
    this.map = map;
    this.options = { ...DEFAULTS, ...options };
    this.strokes = new Map();
    this.strokeOrder = [];
    this.pendingStrokeIds = new Set();
    this.needsFullRedraw = true;
    this.frameId = null;

    const pane = this.map.getPanes().overlayPane;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "fire-overlay-canvas";
    this.canvas.style.pointerEvents = "none";
    this.canvas.style.position = "absolute";
    this.canvas.style.top = "0";
    this.canvas.style.left = "0";
    pane.appendChild(this.canvas);

    this.ctx = this.canvas.getContext("2d", {
      alpha: true,
      desynchronized: true,
    });

    this.onMapMove = () => {
      this.needsFullRedraw = true;
      this.scheduleFrame();
    };

    this.map.on("move zoom resize", this.onMapMove);
    this.resize();
  }

  setOptions(nextOptions = {}) {
    this.options = { ...this.options, ...nextOptions };
    this.needsFullRedraw = true;
    this.scheduleFrame();
  }

  resize() {
    const size = this.map.getSize();
    const dpr = window.devicePixelRatio || 1;

    this.canvas.width = Math.max(1, Math.floor(size.x * dpr));
    this.canvas.height = Math.max(1, Math.floor(size.y * dpr));
    this.canvas.style.width = `${size.x}px`;
    this.canvas.style.height = `${size.y}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.needsFullRedraw = true;
    this.scheduleFrame();
  }

  clear() {
    this.strokes.clear();
    this.strokeOrder.length = 0;
    this.pendingStrokeIds.clear();
    this.needsFullRedraw = true;
    this.scheduleFrame();
  }

  destroy() {
    this.map.off("move zoom resize", this.onMapMove);
    if (this.frameId !== null) {
      cancelAnimationFrame(this.frameId);
      this.frameId = null;
    }
    this.canvas.remove();
  }

  startStroke(payload) {
    const strokeId = String(payload.strokeId || "");
    if (!strokeId || this.strokes.has(strokeId)) return;

    const stroke = {
      strokeId,
      color: payload.color || "#ff4d2e",
      size: Number(payload.size) || 6,
      t0: Number(payload.t0 || payload.timestamp || Date.now()),
      seq: -1,
      points: [],
      drawnCount: 0,
      ended: false,
    };

    this.strokes.set(strokeId, stroke);
    this.strokeOrder.push(strokeId);
    this.pendingStrokeIds.add(strokeId);
    this.scheduleFrame();
  }

  appendPoints(payload) {
    const strokeId = String(payload.strokeId || "");
    if (!strokeId) return;

    if (!this.strokes.has(strokeId)) {
      this.startStroke(payload);
    }

    const stroke = this.strokes.get(strokeId);
    if (!stroke) return;

    const seq = Number(payload.seq);
    if (Number.isFinite(seq) && seq <= stroke.seq) return;
    if (Number.isFinite(seq)) stroke.seq = seq;

    const pts = Array.isArray(payload.pts) ? payload.pts : [];
    if (pts.length === 0) return;

    const normalized = [];
    for (const rawPoint of pts) {
      const point = normalizePoint(rawPoint);
      if (point) normalized.push(point);
    }
    if (normalized.length === 0) return;

    for (const point of normalized) stroke.points.push(point);

    if (stroke.points.length > this.options.maxPointsPerStroke) {
      const overflow = stroke.points.length - this.options.maxPointsPerStroke;
      stroke.points.splice(0, overflow);
      stroke.drawnCount = Math.max(0, stroke.drawnCount - overflow);
      this.needsFullRedraw = true;
    }

    this.pendingStrokeIds.add(strokeId);
    this.scheduleFrame();
  }

  endStroke(payload) {
    const strokeId = String(payload.strokeId || "");
    const stroke = this.strokes.get(strokeId);
    if (!stroke) return;
    stroke.ended = true;
    this.pendingStrokeIds.add(strokeId);
    this.scheduleFrame();
  }

  setSnapshot(strokes = []) {
    this.strokes.clear();
    this.strokeOrder.length = 0;
    this.pendingStrokeIds.clear();

    for (const snapshotStroke of strokes) {
      this.startStroke(snapshotStroke);
      this.appendPoints(snapshotStroke);
      if (snapshotStroke.ended) this.endStroke(snapshotStroke);
    }

    this.needsFullRedraw = true;
    this.scheduleFrame();
  }

  hasGrowingHalo(nowMs) {
    const speed = Number(this.options.expansionPxPerSec);
    if (!Number.isFinite(speed) || speed <= 0) return false;

    const maxHaloPx = Number(this.options.maxHaloPx) || 0;
    if (maxHaloPx <= 0) return false;

    const durationMs = (maxHaloPx / speed) * 1000;
    for (const strokeId of this.strokeOrder) {
      const stroke = this.strokes.get(strokeId);
      if (!stroke) continue;
      if (nowMs - stroke.t0 < durationMs) return true;
    }
    return false;
  }

  growthPx(stroke, nowMs) {
    const speed = Number(this.options.expansionPxPerSec);
    if (!Number.isFinite(speed) || speed <= 0) return 0;
    const elapsedSec = Math.max(0, nowMs - stroke.t0) / 1000;
    return clamp(elapsedSec * speed, 0, Number(this.options.maxHaloPx) || 0);
  }

  scheduleFrame() {
    if (this.frameId !== null) return;
    this.frameId = requestAnimationFrame(() => this.drawFrame());
  }

  drawFrame() {
    this.frameId = null;
    if (!this.options.visible) {
      const size = this.map.getSize();
      this.ctx.clearRect(0, 0, size.x, size.y);
      this.pendingStrokeIds.clear();
      this.needsFullRedraw = false;
      return;
    }

    const now = Date.now();
    const needsHaloAnimation = this.hasGrowingHalo(now);

    if (this.needsFullRedraw || needsHaloAnimation) {
      this.drawAll(now);
      this.pendingStrokeIds.clear();
    } else if (this.pendingStrokeIds.size > 0) {
      for (const strokeId of this.pendingStrokeIds) {
        const stroke = this.strokes.get(strokeId);
        if (!stroke) continue;
        this.drawIncremental(stroke, now);
      }
      this.pendingStrokeIds.clear();
    }

    if (this.needsFullRedraw || this.pendingStrokeIds.size > 0 || this.hasGrowingHalo(Date.now())) {
      this.scheduleFrame();
    }
  }

  drawAll(now) {
    const size = this.map.getSize();
    this.ctx.clearRect(0, 0, size.x, size.y);

    for (const strokeId of this.strokeOrder) {
      const stroke = this.strokes.get(strokeId);
      if (!stroke || stroke.points.length < 2) continue;
      this.drawStrokeRange(stroke, 1, stroke.points.length, now);
      stroke.drawnCount = stroke.points.length;
    }

    this.needsFullRedraw = false;
  }

  drawIncremental(stroke, now) {
    if (!stroke || stroke.points.length < 2) return;

    const startIndex = Math.max(1, stroke.drawnCount);
    const endIndex = stroke.points.length;
    if (startIndex >= endIndex) {
      stroke.drawnCount = endIndex;
      return;
    }

    this.drawStrokeRange(stroke, startIndex, endIndex, now);
    stroke.drawnCount = endIndex;
  }

  drawStrokeRange(stroke, startIndex, endIndex, now) {
    if (endIndex - startIndex <= 0) return;

    const ctx = this.ctx;
    const intensity = clamp(Number(this.options.intensity) || 0.85, 0.1, 1);
    const haloOpacity = clamp(Number(this.options.haloOpacity) || 0, 0, 1);
    const coreOpacity = clamp(Number(this.options.coreOpacity) || 0, 0, 1);
    const growthPx = this.growthPx(stroke, now);
    const isEraseStroke = String(stroke.color || "").toLowerCase() === "#0e1116";
    const flicker = 0.9 + Math.sin((now + stroke.t0 + startIndex * 17) * 0.01) * 0.1;

    if (isEraseStroke) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0e1116";
      ctx.globalAlpha = 0.96;
      ctx.lineWidth = stroke.size + 1;
      this.tracePath(stroke.points, startIndex, endIndex);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const outerWidth = stroke.size + growthPx * (0.9 + intensity * 0.55) + 2;
    const midWidth = stroke.size + growthPx * (0.35 + intensity * 0.2) + 1.25;
    const coreWidth = Math.max(1.2, stroke.size * (0.5 + intensity * 0.45));

    if (haloOpacity > 0.001 && outerWidth > stroke.size) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#d9381e";
      ctx.globalAlpha = clamp(haloOpacity * (0.62 + intensity * 0.32) * flicker, 0, 1);
      ctx.lineWidth = outerWidth;
      this.tracePath(stroke.points, startIndex, endIndex);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ff5a00";
    ctx.globalAlpha = clamp((0.4 + intensity * 0.42) * coreOpacity, 0, 1);
    ctx.lineWidth = midWidth;
    this.tracePath(stroke.points, startIndex, endIndex);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffb000";
    ctx.globalAlpha = clamp((0.36 + intensity * 0.54) * coreOpacity * flicker, 0, 1);
    ctx.lineWidth = coreWidth;
    this.tracePath(stroke.points, startIndex, endIndex);
    ctx.stroke();
    ctx.restore();
  }

  tracePath(points, startIndex, endIndex) {
    const ctx = this.ctx;
    ctx.beginPath();

    for (let i = startIndex; i < endIndex; i += 1) {
      const prev = points[i - 1];
      const curr = points[i];
      if (!prev || !curr) continue;

      // Canvas lives in Leaflet overlay pane, so layer points keep alignment with pane transforms.
      const a = this.map.latLngToLayerPoint([prev[0], prev[1]]);
      const b = this.map.latLngToLayerPoint([curr[0], curr[1]]);

      if (i === startIndex) ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
}
