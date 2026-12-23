// Camera over the world SVG (user units = screen px) + free-area layout.
// camera.focus(bbox, safeRect): fit a world bbox into the screen rectangle that is NOT covered by the mentor, the
// dialog, the top bar, «Далее» or a lab dock. freeRect() finds the largest empty rectangle among those obstacles.

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Camera {
  constructor(svg, g) {
    this.svg = svg; this.g = g; this.s = 4; this.tx = 0; this.ty = 0; this.anim = null; this.target = null;
    this.apply();
  }
  apply() { this.g.setAttribute('transform', `matrix(${this.s} 0 0 ${this.s} ${this.tx.toFixed(2)} ${this.ty.toFixed(2)})`); }
  set(s, tx, ty) { this.s = s; this.tx = tx; this.ty = ty; this.anim = null; this.apply(); }
  // compute transform that fits bbox [x0,y0,x1,y1] into rect {x,y,w,h}
  fit(b, r, { pad = 0.1, maxS = 60, minS = 0.5 } = {}) {
    const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
    let s = Math.min(r.w / (bw * (1 + 2 * pad)), r.h / (bh * (1 + 2 * pad)));
    s = Math.max(minS, Math.min(maxS, s));
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    return { s, tx: r.x + r.w / 2 - cx * s, ty: r.y + r.h / 2 - cy * s };
  }
  focus(b, r, opts = {}) {
    if (!b || !r || r.w < 10 || r.h < 10) return;
    const f = this.fit(b, r, opts); this.target = { b, r };
    const cur = this.anim ? this.anim.to : this; // already there or already on the way: do not start again
    if (Math.abs(cur.s - f.s) < 1e-3 && Math.abs(cur.tx - f.tx) < 0.5 && Math.abs(cur.ty - f.ty) < 0.5) { if (opts.instant) this.set(f.s, f.tx, f.ty); return; }
    if (opts.instant) { this.set(f.s, f.tx, f.ty); return; }
    this.anim = { from: { s: this.s, tx: this.tx, ty: this.ty }, to: f, t0: performance.now(), dur: opts.dur ?? 650 };
  }
  update(now = performance.now()) {
    const a = this.anim; if (!a) return false;
    const k = Math.min(1, (now - a.t0) / a.dur); const e = ease(k);
    // zoom in log space so it feels even
    const ls = Math.log(a.from.s) + (Math.log(a.to.s) - Math.log(a.from.s)) * e; this.s = Math.exp(ls);
    // keep the bbox centre on a straight screen path
    const lerp = (p, q) => p + (q - p) * e;
    const fx = a.from, tx = a.to;
    const cxw = (a.to.s ? (this.target.b[0] + this.target.b[2]) / 2 : 0), cyw = (this.target.b[1] + this.target.b[3]) / 2;
    const sx0 = fx.tx + cxw * fx.s, sy0 = fx.ty + cyw * fx.s, sx1 = tx.tx + cxw * tx.s, sy1 = tx.ty + cyw * tx.s;
    this.tx = lerp(sx0, sx1) - cxw * this.s; this.ty = lerp(sy0, sy1) - cyw * this.s;
    if (k >= 1) { this.s = tx.s; this.tx = tx.tx; this.ty = tx.ty; this.anim = null; }
    this.apply(); return true;
  }
  finish() { if (this.anim) { const t = this.anim.to; this.set(t.s, t.tx, t.ty); } }
  toScreen(x, y) { return [x * this.s + this.tx, y * this.s + this.ty]; }
  // final (post-animation) screen rect of a world bbox
  screenRect(b) {
    const t = this.anim ? this.anim.to : { s: this.s, tx: this.tx, ty: this.ty };
    return { x: b[0] * t.s + t.tx, y: b[1] * t.s + t.ty, w: (b[2] - b[0]) * t.s, h: (b[3] - b[1]) * t.s };
  }
  toWorld(clientX, clientY) {
    const r = this.svg.getBoundingClientRect();
    return [(clientX - r.left - this.tx) / this.s, (clientY - r.top - this.ty) / this.s];
  }
  // user pan / zoom (inspector, builder)
  zoomAt(clientX, clientY, k, lim = [0.5, 80]) {
    const r = this.svg.getBoundingClientRect(); const px = clientX - r.left, py = clientY - r.top;
    const s = Math.max(lim[0], Math.min(lim[1], this.s * k)); const f = s / this.s;
    this.set(s, px - (px - this.tx) * f, py - (py - this.ty) * f);
  }
  pan(dx, dy) { this.set(this.s, this.tx + dx, this.ty + dy); }
}

// ------------------------------------------------------------------------------------------------ free area
export const rectOf = (el) => { if (!el || el.classList.contains('hidden') || el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return null; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; return { x: r.left, y: r.top, w: r.width, h: r.height }; };
export const inter = (a, b, m = 0) => a && b && a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

// largest empty rectangle inside the viewport given obstacle rects; score by fit of an aspect (w/h) if given
export function freeRect(obstacles, W, H, aspect = null, gap = 10) {
  const obs = obstacles.filter(Boolean);
  const xs = new Set([gap, W - gap]), ys = new Set([gap, H - gap]);
  for (const o of obs) { xs.add(o.x - gap); xs.add(o.x + o.w + gap); ys.add(o.y - gap); ys.add(o.y + o.h + gap); }
  const X = [...xs].filter((v) => v >= 0 && v <= W).sort((a, b) => a - b), Y = [...ys].filter((v) => v >= 0 && v <= H).sort((a, b) => a - b);
  let best = null, bestScore = -1;
  for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) {
    const x0 = X[i], x1 = X[j]; if (x1 - x0 < 60) continue;
    for (let k = 0; k < Y.length; k++) for (let l = k + 1; l < Y.length; l++) {
      const y0 = Y[k], y1 = Y[l]; if (y1 - y0 < 60) continue;
      const r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      if (obs.some((o) => inter(r, o, -0.5))) continue;
      const score = aspect ? Math.min(r.w / aspect, r.h) * (1 + 1e-6 * r.w * r.h) : r.w * r.h;
      if (score > bestScore) { bestScore = score; best = r; }
    }
  }
  return best || { x: gap, y: gap, w: W - 2 * gap, h: H - 2 * gap };
}
