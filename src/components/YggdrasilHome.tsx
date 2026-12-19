import React, { useEffect, useRef } from 'react';

interface YggdrasilHomeProps {
  onEnterProject: () => void;
}

export function YggdrasilHome({ onEnterProject }: YggdrasilHomeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const zinRef = useRef<HTMLButtonElement>(null);
  const zoutRef = useRef<HTMLButtonElement>(null);
  const onEnterRef = useRef(onEnterProject);

  useEffect(() => {
    onEnterRef.current = onEnterProject;
  }, [onEnterProject]);

  useEffect(() => {
    const cv = canvasRef.current;
    const panel = panelRef.current;
    const zinBtn = zinRef.current;
    const zoutBtn = zoutRef.current;
    if (!cv || !panel || !zinBtn || !zoutBtn) return;

    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let W = 0,
      H = 0,
      S = 0,
      SX = 0,
      DPR = 1;
    let rafId = 0;
    let intervalId: number | null = null;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const rnd = (s: number) => {
      const x = Math.sin(s * 127.1 + 3.7) * 43758.5453;
      return x - Math.floor(x);
    };
    const gauss = (s: number) => (rnd(s) + rnd(s + 9.7) + rnd(s + 3.3) - 1.5) * 1.6;

    interface NodeItem {
      l: number;
      i: number;
      id: number;
      ox: number;
      ny: number;
      out: EdgeItem[];
      inn: EdgeItem[];
      glow: number;
      v: number;
      tv: number;
      p: { x: number; y: number };
    }

    interface EdgeItem {
      a: NodeItem;
      b: NodeItem;
      w: number;
      k: number;
      v: number;
      tv: number;
      sp: number;
      ph: number;
    }

    interface BranchItem {
      owner: NodeItem;
      d: number;
      len: number;
      w: number;
      da: number;
      bend: number;
      seed: number;
      kids: BranchItem[];
      sp: number;
      col: string;
      maxD: number;
      sx?: number;
      sy?: number;
      cx?: number;
      cy?: number;
      ex: number;
      ey: number;
      mx: number;
      my: number;
    }

    const L = 8;
    const counts = [2, 20, 20, 20, 20, 20, 20, 2];
    const NY = [0.86, 0.79, 0.74, 0.69, 0.64, 0.59, 0.54, 0.47];
    const WD = [0.02, 0.06, 0.08, 0.09, 0.085, 0.07, 0.05, 0.05];
    const layers: NodeItem[][] = [];
    const nodes: NodeItem[] = [];
    const edges: EdgeItem[] = [];
    const branches: BranchItem[] = [];
    const trees: { owner: NodeItem; root: BranchItem }[] = [];
    let sc = 1;

    const label = (l: number, i: number) =>
      l === 0 ? 'Input ' + (i + 1) : l === L - 1 ? (i ? 'Class A' : 'Class B') : 'Hidden ' + l + ', neuron ' + (i + 1);

    for (let l = 0; l < L; l++) {
      layers[l] = [];
      for (let i = 0; i < counts[l]; i++) {
        const n = counts[l];
        const nd: NodeItem = {
          l,
          i,
          id: nodes.length,
          ox:
            (n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * WD[l]) +
            Math.sin(l * 1.3 + i * 0.9) * 0.012 +
            (rnd(l * 17 + i) - 0.5) * 0.012,
          ny: NY[l] + (rnd(l * 5 + i) - 0.5) * 0.012,
          out: [],
          inn: [],
          glow: 0,
          v: 1,
          tv: 1,
          p: { x: 0, y: 0 },
        };
        layers[l].push(nd);
        nodes.push(nd);
      }
    }

    for (let l = 0; l < L - 1; l++) {
      layers[l].forEach((a) => {
        layers[l + 1].forEach((b) => {
          const e: EdgeItem = {
            a,
            b,
            w: gauss(a.id * 31 + b.id),
            k: edges.length,
            v: 0.5,
            tv: 0.5,
            sp: 0.05 + rnd(edges.length) * 0.1,
            ph: rnd(edges.length * 2),
          };
          a.out.push(e);
          b.inn.push(e);
          edges.push(e);
        });
      });
    }

    const gen = (
      owner: NodeItem,
      d: number,
      maxD: number,
      len: number,
      w: number,
      da: number,
      spread: number,
      col: string
    ): BranchItem => {
      const s = sc++;
      const b: BranchItem = {
        owner,
        d,
        len,
        w,
        da,
        bend: (rnd(s * 3) - 0.5) * 0.8,
        seed: s,
        kids: [],
        sp: 0.07 + rnd(s) * 0.1,
        col,
        maxD,
        ex: 0,
        ey: 0,
        mx: 0,
        my: 0,
      };
      branches.push(b);
      if (d < maxD) {
        const k = d === 0 ? 5 : rnd(s + 1) < 0.45 ? 2 : 3;
        for (let j = 0; j < k; j++) {
          b.kids.push(
            gen(
              owner,
              d + 1,
              maxD,
              len * (0.7 + rnd(s + j) * 0.14),
              w * 0.68,
              (j / (k - 1) - 0.5) * spread + (rnd(s * 7 + j) - 0.5) * 0.3,
              spread * 0.92,
              col
            )
          );
        }
      }
      return b;
    };

    trees.push({ owner: layers[L - 1][0], root: gen(layers[L - 1][0], 0, 5, 0.13, 2.6, -0.42, 1.5, '205,245,60') });
    trees.push({ owner: layers[L - 1][1], root: gen(layers[L - 1][1], 0, 5, 0.13, 2.6, 0.38, 1.5, '49,214,180') });
    trees.push({
      owner: layers[0][0],
      root: gen(layers[0][0], 0, 3, 0.07, 2.2, Math.PI + 0.55, 1.4, '175,240,110'),
    });
    trees.push({
      owner: layers[0][1],
      root: gen(layers[0][1], 0, 3, 0.07, 2.2, Math.PI - 0.55, 1.4, '140,235,150'),
    });

    const resize = () => {
      DPR = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      S = Math.min(H, W * 1.15);
      SX = Math.min(W, H * 1.15);
      cv.width = W * DPR;
      cv.height = H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };

    const cam = { x: 0, y: 0, z: 1 };
    const tc = { x: 0, y: 0, z: 1 };
    const pts: Record<number, { x: number; y: number }> = {};
    let drag: { x: number; y: number; tx: number; ty: number; moved: number } | null = null;
    let pd = 0;

    const home = () => {
      const z = 1.05;
      tc.z = z;
      tc.x = W / 2 - (W / 2) * z;
      tc.y = H * 0.5 - H * 0.55 * z;
    };

    const zoomAt = (px: number, py: number, f: number) => {
      const z = Math.max(0.1, Math.min(8, tc.z * f));
      const wx = (px - tc.x) / tc.z;
      const wy = (py - tc.y) / tc.z;
      tc.z = z;
      tc.x = px - wx * z;
      tc.y = py - wy * z;
    };

    const np = () => Object.keys(pts).length;

    const onResize = () => {
      resize();
      home();
    };
    window.addEventListener('resize', onResize);
    resize();
    home();

    const pos = (n: NodeItem, t: number) => ({
      x: W / 2 + n.ox * SX * 1.6 + Math.sin(t * 0.7 + n.id * 1.3) * 4,
      y: H * n.ny + Math.cos(t * 0.6 + n.id) * 3,
    });
    const isLime = (e: EdgeItem) => (e.b.l === L - 1 ? e.b.i === 0 : e.w > 0);
    const col = (e: EdgeItem, a: number) => 'rgba(' + (isLime(e) ? '205,245,60' : '49,214,180') + ',' + a + ')';
    const bez = (e: EdgeItem, u: number, t: number, off: number) => {
      const A = e.a.p;
      const B = e.b.p;
      const m = (A.y + B.y) / 2;
      const s = Math.sin(t * 0.5 + e.k) * 10 + off;
      const v = 1 - u;
      const c1x = A.x + s;
      const c2x = B.x - s;
      return {
        x: v * v * v * A.x + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * B.x,
        y: v * v * v * A.y + 3 * v * v * u * m + 3 * v * u * u * m + u * u * u * B.y,
      };
    };

    let sel: NodeItem | null = null;
    let mx = -1;
    let my = -1;
    let HX = 0;
    let HY = 0;
    let HR = 20;

    const trace = (nd: NodeItem) => {
      const set: Record<number, number> = {};
      const vis: Record<number, number> = {};
      const seen: Record<string, number> = {};
      vis[nd.id] = 1;
      const sorted = (a: EdgeItem[]) =>
        a
          .slice()
          .sort((p, q) => Math.abs(q.w) - Math.abs(p.w))
          .slice(0, 2);
      const down = (n: NodeItem) =>
        sorted(n.out).forEach((e) => {
          set[e.k] = 2;
          vis[e.b.id] = 1;
          if (!seen['d' + e.b.id]) {
            seen['d' + e.b.id] = 1;
            down(e.b);
          }
        });
      const up = (n: NodeItem) =>
        sorted(n.inn).forEach((e) => {
          set[e.k] = 2;
          vis[e.a.id] = 1;
          if (!seen['u' + e.a.id]) {
            seen['u' + e.a.id] = 1;
            up(e.a);
          }
        });
      nd.out.concat(nd.inn).forEach((e) => {
        set[e.k] = 1.4;
      });
      down(nd);
      up(nd);
      return { set, vis };
    };

    const setSel = (n: NodeItem | null) => {
      sel = n;
      const r = n ? trace(n) : null;
      edges.forEach((e) => {
        e.tv = r ? r.set[e.k] || 0.05 : 0.5;
      });
      nodes.forEach((x) => {
        x.tv = r ? (r.vis[x.id] ? 1.3 : 0.1) : 1;
      });
      if (n) {
        n.glow = 1;
        const top = (n.out.length ? n.out : n.inn).slice().sort((a, b) => Math.abs(b.w) - Math.abs(a.w))[0];
        panel.innerHTML =
          '<b>' +
          label(n.l, n.i) +
          '</b>' +
          (n.inn.length ? 'Fed by ' + n.inn.length + ' branches. ' : 'It is a root. ') +
          (n.out.length ? 'Feeds ' + n.out.length + ' above. ' : 'It is a crown. ') +
          'Strongest link: ' +
          (top.w > 0 ? '+' : '') +
          top.w.toFixed(2) +
          '.';
      } else {
        panel.innerHTML =
          '<b>Touch a branch</b>Click the glowing heart, any node, or branch to enter the main project.';
      }
    };

    const distToSeg = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = dx * dx + dy * dy;
      if (!len) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    };

    const pick = (x: number, y: number): NodeItem | null => {
      let best: NodeItem | null = null;
      let bd = 1e9;
      nodes.forEach((n) => {
        const d = Math.hypot(n.p.x - x, n.p.y - y);
        if (d < bd) {
          bd = d;
          best = n;
        }
      });
      if (bd < 12 / cam.z) return best;

      let bb: BranchItem | null = null;
      bd = 1e9;
      branches.forEach((b) => {
        if (b.sx === undefined || b.sy === undefined || b.cx === undefined || b.cy === undefined) return;
        const d = Math.min(
          distToSeg(x, y, b.sx, b.sy, b.cx, b.cy),
          distToSeg(x, y, b.cx, b.cy, b.ex, b.ey)
        );
        if (d < bd) {
          bd = d;
          bb = b;
        }
      });
      if (bb && bd < Math.max(18 / cam.z, (bb as BranchItem).w * 2.2)) return (bb as BranchItem).owner;

      const t = performance.now() / 1000;
      let be: EdgeItem | null = null;
      bd = 1e9;
      edges.forEach((e) => {
        for (let u = 0.1; u < 1; u += 0.2) {
          const p = bez(e, u, t, 0);
          const d = Math.hypot(p.x - x, p.y - y);
          if (d < bd) {
            bd = d;
            be = e;
          }
        }
      });
      if (be && bd < 12 / cam.z) {
        const edge = be as EdgeItem;
        return Math.hypot(edge.a.p.x - x, edge.a.p.y - y) < Math.hypot(edge.b.p.x - x, edge.b.p.y - y)
          ? edge.a
          : edge.b;
      }
      return null;
    };

    const isHeartHit = (x: number, y: number) => HX > 0 && Math.hypot(x - HX, y - HY) < Math.max(HR * 1.45, 20 / cam.z);
    const isInteractive = (x: number, y: number) => isHeartHit(x, y) || !!pick(x, y);

    const worlds: {
      a: number;
      d: number;
      r: number;
      c: string;
      ring: number;
      moons: number;
      sp: number;
      seed: number;
      x: number;
      y: number;
      rr: number;
    }[] = [
      [0.4, 0.78, 0.055, '90,160,255', 1, 2],
      [1.3, 0.95, 0.075, '255,150,90', 0, 1],
      [2.1, 0.7, 0.04, '200,120,255', 0, 0],
      [2.9, 1.05, 0.09, '120,230,160', 1, 3],
      [3.8, 0.82, 0.05, '255,215,110', 0, 1],
      [4.5, 1.12, 0.065, '255,110,150', 1, 2],
      [5.2, 0.68, 0.045, '120,230,255', 0, 1],
      [5.9, 0.98, 0.06, '180,255,120', 0, 2],
      [0.9, 1.35, 0.05, '255,180,120', 0, 1],
      [1.8, 1.45, 0.08, '140,170,255', 1, 2],
      [2.6, 1.3, 0.045, '255,130,200', 0, 0],
      [3.4, 1.5, 0.07, '130,255,210', 0, 3],
      [4.2, 1.4, 0.055, '255,230,140', 1, 1],
      [5.0, 1.55, 0.05, '200,150,255', 0, 2],
      [5.6, 1.3, 0.04, '150,255,150', 0, 0],
    ].map((p, i) => ({
      a: p[0] as number,
      d: p[1] as number,
      r: p[2] as number,
      c: p[3] as string,
      ring: p[4] as number,
      moons: p[5] as number,
      sp: (0.006 + rnd(i + 80) * 0.012) * (i % 2 ? 1 : -1),
      seed: i + 60,
      x: 0,
      y: 0,
      rr: 0,
    }));

    const galaxies = [
      { ox: -1.45, oy: -0.6, s: 0.3, c: '185,205,255', sp: 0.03 },
      { ox: 1.5, oy: 0.7, s: 0.24, c: '255,205,150', sp: -0.025 },
      { ox: 0.2, oy: -1.15, s: 0.18, c: '210,170,255', sp: 0.02 },
      { ox: -0.2, oy: 1.5, s: 0.28, c: '150,255,220', sp: -0.02 },
      { ox: 2.1, oy: -0.5, s: 0.26, c: '255,170,190', sp: 0.025 },
      { ox: -2.2, oy: 0.8, s: 0.22, c: '255,235,160', sp: -0.03 },
      { ox: -0.9, oy: -1.45, s: 0.2, c: '160,200,255', sp: 0.018 },
      { ox: 1.0, oy: -1.5, s: 0.17, c: '190,255,170', sp: -0.022 },
      { ox: 1.7, oy: 1.45, s: 0.2, c: '230,170,255', sp: 0.02 },
      { ox: -1.6, oy: 1.5, s: 0.16, c: '255,190,140', sp: -0.026 },
    ].map((g, gi) => {
      const gpts: [number, number, number][] = [];
      for (let i = 0; i < 240; i++) {
        const rr = Math.sqrt(rnd(i + gi * 300 + 900));
        const th = rr * 5 + (i % 2) * Math.PI + (rnd(i + gi * 300 + 1500) - 0.5) * 0.7;
        gpts.push([Math.cos(th) * rr, Math.sin(th) * rr * 0.5, rr]);
      }
      return { ...g, pts: gpts };
    });

    const bubbles = [
      { ox: -0.95, oy: -0.95, s: 0.09, c: '140,200,255' },
      { ox: 1.0, oy: -0.9, s: 0.075, c: '255,180,200' },
      { ox: -1.25, oy: 0.55, s: 0.08, c: '180,255,190' },
      { ox: 1.25, oy: -0.2, s: 0.065, c: '255,220,140' },
      { ox: -0.5, oy: 1.15, s: 0.07, c: '200,170,255' },
      { ox: 0.7, oy: 1.2, s: 0.085, c: '140,255,240' },
      { ox: -1.8, oy: -0.1, s: 0.07, c: '255,160,120' },
    ].map((b, bi) => {
      const bpts: [number, number, number][] = [];
      for (let i = 0; i < 70; i++) {
        bpts.push([rnd(i + bi * 90 + 2000) * 6.3, Math.sqrt(rnd(i + bi * 90 + 2500)), (rnd(i + bi * 90 + 3000) - 0.5) * 0.5]);
      }
      return { ...b, x: 0, y: 0, rr: 0, seed: bi + 30, pts: bpts };
    });

    const stars = Array.from({ length: 320 }, (_, i) => ({
      x: rnd(i + 200),
      y: rnd(i + 700),
      z: 0.05 + rnd(i + 300) * 0.35,
      r: 0.4 + rnd(i + 400) * 1.2,
      tw: rnd(i + 500) * 6,
    }));

    const neb: [number, number, number, string][] = [
      [0.15, 0.2, 0.5, '110,70,200'],
      [0.85, 0.3, 0.45, '40,170,200'],
      [0.2, 0.8, 0.5, '200,140,60'],
      [0.8, 0.85, 0.4, '80,200,120'],
      [0.5, 0.1, 0.4, '160,60,170'],
    ];

    const PAL = [
      '140,200,255',
      '255,170,120',
      '200,140,255',
      '130,240,180',
      '255,220,120',
      '255,130,170',
      '130,240,255',
      '190,255,130',
    ];
    const tpl: [number, number, number][] = [];
    for (let i = 0; i < 130; i++) {
      const rr = Math.sqrt(rnd(i + 5000));
      const th = rr * 5 + (i % 2) * Math.PI + (rnd(i + 5600) - 0.5) * 0.7;
      tpl.push([Math.cos(th) * rr, Math.sin(th) * rr, rr]);
    }
    const spores = Array.from({ length: 80 }, (_, i) => ({
      x: rnd(i),
      y: rnd(i + 50),
      s: 0.01 + rnd(i + 9) * 0.03,
      r: 0.5 + rnd(i + 3) * 1.5,
    }));

    let beat = 0;
    let bph = 0;

    const onPointerDown = (ev: PointerEvent) => {
      pts[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      cv.setPointerCapture(ev.pointerId);
      if (np() === 1) {
        drag = { x: ev.clientX, y: ev.clientY, tx: tc.x, ty: tc.y, moved: 0 };
      } else {
        if (drag) drag.moved = 1;
        const k = Object.keys(pts).map(Number);
        const a = pts[k[0]];
        const b = pts[k[1]];
        pd = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      mx = (ev.clientX - cam.x) / cam.z;
      my = (ev.clientY - cam.y) / cam.z;
      cv.style.cursor = !drag && isInteractive(mx, my) ? 'pointer' : drag && drag.moved ? 'grabbing' : 'grab';
      if (!pts[ev.pointerId]) return;
      pts[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (np() === 2) {
        const k = Object.keys(pts).map(Number);
        const a = pts[k[0]];
        const b = pts[k[1]];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pd) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pd);
        pd = d;
        return;
      }
      if (drag && np() === 1) {
        const dx = ev.clientX - drag.x;
        const dy = ev.clientY - drag.y;
        if (Math.hypot(dx, dy) > 5) drag.moved = 1;
        if (drag.moved) {
          tc.x = cam.x = drag.tx + dx;
          tc.y = cam.y = drag.ty + dy;
        }
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const was = np() === 1 && drag && !drag.moved && !!pts[ev.pointerId];
      delete pts[ev.pointerId];
      if (was) {
        const wx = (ev.clientX - cam.x) / cam.z;
        const wy = (ev.clientY - cam.y) / cam.z;
        if (isHeartHit(wx, wy)) {
          onEnterRef.current();
          return;
        }
        const n = pick(wx, wy);
        if (n) {
          setSel(n);
          onEnterRef.current();
          return;
        }
        let hw: { x: number; y: number; rr: number } | null = null;
        [...worlds, ...bubbles].forEach((w) => {
          if (Math.hypot(w.x - wx, w.y - wy) < w.rr * 1.2 + 8 / cam.z) hw = w;
        });
        if (hw) {
          const target = hw as { x: number; y: number };
          tc.z = 3;
          tc.x = W / 2 - target.x * 3;
          tc.y = H / 2 - target.y * 3;
        } else {
          setSel(null);
        }
      }
      if (!np()) {
        drag = null;
        cv.style.cursor = isInteractive(mx, my) ? 'pointer' : 'grab';
      }
    };

    const onPointerCancel = (ev: PointerEvent) => {
      delete pts[ev.pointerId];
      if (!np()) drag = null;
    };

    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * 0.0015));
    };

    const onZin = () => zoomAt(W / 2, H / 2, 1.4);
    const onZout = () => zoomAt(W / 2, H / 2, 1 / 1.4);

    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerup', onPointerUp);
    cv.addEventListener('pointercancel', onPointerCancel);
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('dblclick', home);
    zinBtn.addEventListener('click', onZin);
    zoutBtn.addEventListener('click', onZout);

    const drawB = (b: BranchItem, x: number, y: number, pa: number, t: number) => {
      const a = pa + b.da + Math.sin(t * 0.5 + b.seed) * 0.05 * (1 + b.d * 0.25);
      const Ln = b.len * S;
      const dx = Math.sin(a);
      const dy = -Math.cos(a);
      const ex = x + dx * Ln;
      const ey = y + dy * Ln;
      const cx = x + dx * Ln * 0.5 - dy * b.bend * Ln;
      const cy = y + dy * Ln * 0.5 + dx * b.bend * Ln;
      const k = b.owner.v;
      const f = 1 - b.d / (b.maxD + 1);
      b.sx = x;
      b.sy = y;
      b.cx = cx;
      b.cy = cy;
      b.ex = ex;
      b.ey = ey;
      b.mx = (x + ex) / 2;
      b.my = (y + ey) / 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.lineWidth = b.w * 3.6;
      ctx.strokeStyle = 'rgba(' + b.col + ',' + 0.07 * k * (0.5 + f) + ')';
      ctx.stroke();
      ctx.lineWidth = Math.max(0.6, b.w);
      ctx.strokeStyle = 'rgba(' + b.col + ',' + Math.min(0.9, (0.2 + 0.5 * f) * k) + ')';
      ctx.stroke();
      if (b.d < 4) {
        const u = (t * b.sp + b.seed * 0.37) % 1;
        const v = 1 - u;
        const px = v * v * x + 2 * v * u * cx + u * u * ex;
        const py = v * v * y + 2 * v * u * cy + u * u * ey;
        ctx.fillStyle = 'rgba(255,255,220,' + 0.55 * k * f + ')';
        ctx.beginPath();
        ctx.arc(px, py, 1 + b.w * 0.4, 0, 6.3);
        ctx.fill();
      }
      const ta = Math.atan2(ex - cx, -(ey - cy));
      for (let i = 0; i < b.kids.length; i++) drawB(b.kids[i], ex, ey, ta, t);
    };

    const drawSky = (t: number) => {
      ctx.globalCompositeOperation = 'lighter';
      neb.forEach((n) => {
        const px = n[0] * W + cam.x * 0.12;
        const py = n[1] * H + cam.y * 0.12;
        const r = n[2] * Math.max(W, H);
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(' + n[3] + ',.1)');
        g.addColorStop(1, 'rgba(' + n[3] + ',0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
      });
      stars.forEach((s) => {
        const x = ((s.x * W + cam.x * s.z) % W + W) % W;
        const y = ((s.y * H + cam.y * s.z) % H + H) % H;
        const a = 0.35 + 0.4 * Math.sin(t * 1.5 + s.tw);
        ctx.fillStyle = 'rgba(225,255,235,' + a * (0.4 + s.z) + ')';
        ctx.fillRect(x, y, s.r + 0.4, s.r + 0.4);
      });
      ctx.globalCompositeOperation = 'source-over';
    };

    const drawWorlds = (t: number) => {
      const cx = W / 2;
      const cy = H * 0.52;
      const thread = (x: number, y: number, c: string, sd: number) => {
        const ang = Math.atan2(y - cy, x - cx);
        const an =
          Math.sin(ang) < -0.25
            ? layers[L - 1][Math.cos(ang) < 0 ? 0 : 1]
            : Math.sin(ang) > 0.25
              ? layers[0][Math.cos(ang) < 0 ? 0 : 1]
              : layers[3][Math.abs(Math.round(sd * 7)) % 20];
        if (!an || !an.p) return;
        const ax = an.p.x;
        const ay = an.p.y;
        const qx = (ax + x) / 2 + (y - ay) * 0.18;
        const qy = (ay + y) / 2 - (x - ax) * 0.18;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(qx, qy, x, y);
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = 'rgba(' + c + ',.13)';
        ctx.stroke();
        const u = (t * 0.08 + Math.abs(sd) * 0.37) % 1;
        const v = 1 - u;
        ctx.fillStyle = 'rgba(255,255,230,.6)';
        ctx.beginPath();
        ctx.arc(v * v * ax + 2 * v * u * qx + u * u * x, v * v * ay + 2 * v * u * qy + u * u * y, 1.6, 0, 6.3);
        ctx.fill();
      };

      ctx.globalCompositeOperation = 'lighter';
      galaxies.forEach((g) => {
        thread(cx + g.ox * S, cy + g.oy * S, g.c, g.ox * 10 + g.oy * 7);
        ctx.save();
        ctx.translate(cx + g.ox * S, cy + g.oy * S);
        ctx.rotate(t * g.sp);
        const R = g.s * S;
        const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.45);
        cg.addColorStop(0, 'rgba(' + g.c + ',.35)');
        cg.addColorStop(1, 'rgba(' + g.c + ',0)');
        ctx.fillStyle = cg;
        ctx.fillRect(-R, -R, R * 2, R * 2);
        g.pts.forEach((p) => {
          ctx.fillStyle = 'rgba(' + g.c + ',' + (0.7 - p[2] * 0.45) + ')';
          ctx.fillRect(p[0] * R, p[1] * R, 1.6, 1.6);
        });
        ctx.restore();
      });

      bubbles.forEach((b) => {
        const x = cx + b.ox * S;
        const y = cy + b.oy * S + Math.sin(t * 0.3 + b.seed) * 8;
        const R = b.s * S;
        b.x = x;
        b.y = y;
        b.rr = R;
        thread(x, y, b.c, b.seed);
        const g = ctx.createRadialGradient(x - R * 0.3, y - R * 0.3, R * 0.1, x, y, R);
        g.addColorStop(0, 'rgba(' + b.c + ',.22)');
        g.addColorStop(0.8, 'rgba(' + b.c + ',.07)');
        g.addColorStop(1, 'rgba(' + b.c + ',.3)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, R, 0, 6.3);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(' + b.c + ',.5)';
        ctx.stroke();
        b.pts.forEach((p) => {
          const a = p[0] + t * p[2];
          const rr = p[1] * R * 0.85;
          ctx.fillStyle = 'rgba(255,255,235,.75)';
          ctx.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 1.5, 1.5);
        });
        const cg = ctx.createRadialGradient(x, y, 0, x, y, R * 0.35);
        cg.addColorStop(0, 'rgba(255,255,235,.55)');
        cg.addColorStop(1, 'rgba(' + b.c + ',0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(x, y, R * 0.35, 0, 6.3);
        ctx.fill();
      });

      worlds.forEach((w) => {
        const a = w.a + t * w.sp;
        const x = cx + Math.cos(a) * w.d * S * 1.3;
        const y = cy + Math.sin(a) * w.d * S * 0.85 + Math.sin(t * 0.4 + w.seed) * 6;
        const r = w.r * S;
        w.x = x;
        w.y = y;
        w.rr = r;
        const an =
          Math.sin(a) < -0.25
            ? layers[L - 1][Math.cos(a) < 0 ? 0 : 1]
            : Math.sin(a) > 0.25
              ? layers[0][Math.cos(a) < 0 ? 0 : 1]
              : layers[3][(w.seed * 3) % 20];
        if (an && an.p) {
          const ax = an.p.x;
          const ay = an.p.y;
          const qx = (ax + x) / 2 + (y - ay) * 0.18;
          const qy = (ay + y) / 2 - (x - ax) * 0.18;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.quadraticCurveTo(qx, qy, x, y);
          ctx.lineWidth = 0.9;
          ctx.strokeStyle = 'rgba(' + w.c + ',.16)';
          ctx.stroke();
          const u = (t * 0.1 + w.seed * 0.31) % 1;
          const v = 1 - u;
          ctx.fillStyle = 'rgba(255,255,230,.7)';
          ctx.beginPath();
          ctx.arc(v * v * ax + 2 * v * u * qx + u * u * x, v * v * ay + 2 * v * u * qy + u * u * y, 1.8, 0, 6.3);
          ctx.fill();
        }
        const hg = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 3.4);
        hg.addColorStop(0, 'rgba(' + w.c + ',.28)');
        hg.addColorStop(1, 'rgba(' + w.c + ',0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(x, y, r * 3.4, 0, 6.3);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        const ring = (a0: number, a1: number) => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-0.4 + w.seed);
          ctx.scale(1, 0.28);
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.75, a0, a1);
          ctx.lineWidth = r * 0.2;
          ctx.strokeStyle = 'rgba(255,240,205,.38)';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r * 2.1, a0, a1);
          ctx.lineWidth = r * 0.07;
          ctx.strokeStyle = 'rgba(255,240,205,.25)';
          ctx.stroke();
          ctx.restore();
        };
        if (w.ring) ring(Math.PI, 2 * Math.PI);
        const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
        g.addColorStop(0, 'rgba(' + w.c + ',1)');
        g.addColorStop(0.55, 'rgba(' + w.c + ',.5)');
        g.addColorStop(1, 'rgba(2,10,8,1)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.3);
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.3);
        ctx.clip();
        for (let b = 0; b < 5; b++) {
          ctx.fillStyle = 'rgba(0,0,0,.16)';
          ctx.fillRect(
            x - r,
            y - r + (r * 2 * (b + 0.5)) / 5 + Math.sin(t * 0.3 + b + w.seed) * r * 0.04,
            r * 2,
            r * 0.11
          );
        }
        ctx.restore();
        if (w.ring) ring(0, Math.PI);
        for (let m = 0; m < w.moons; m++) {
          const ma = t * (0.4 + m * 0.25) + w.seed * (m + 1);
          const rd = r * (2.2 + m * 0.6);
          ctx.fillStyle = 'rgba(225,235,225,.85)';
          ctx.beginPath();
          ctx.arc(x + Math.cos(ma) * rd, y + Math.sin(ma) * rd * 0.5, r * 0.15, 0, 6.3);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 6.3);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(' + w.c + ',.45)';
        ctx.stroke();
      });
      ctx.globalCompositeOperation = 'source-over';
    };

    const drawInfinite = (t: number) => {
      if (!HX) return;
      const C = S * 1.1;
      const cx = W / 2;
      const cy = H * 0.52;
      const m = C * 0.6;
      const x0 = -cam.x / cam.z - m;
      const x1 = (W - cam.x) / cam.z + m;
      const y0 = -cam.y / cam.z - m;
      const y1 = (H - cam.y) / cam.z + m;
      const i0 = Math.floor((x0 - cx) / C);
      const i1 = Math.ceil((x1 - cx) / C);
      const j0 = Math.floor((y0 - cy) / C);
      const j1 = Math.ceil((y1 - cy) / C);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const sd = i * 374.7 + j * 691.3 + 7777;
          const h0 = rnd(sd);
          if (h0 < 0.22) continue;
          const x = cx + (i + 0.5 + (rnd(sd + 1) - 0.5) * 0.7) * C;
          const y = cy + (j + 0.5 + (rnd(sd + 2) - 0.5) * 0.7) * C;
          if (Math.abs(x - cx) < 2.5 * S && Math.abs(y - cy) < 1.8 * S) continue;
          const kind = h0 < 0.55 ? 0 : h0 < 0.82 ? 1 : 2;
          const c = PAL[Math.floor(rnd(sd + 3) * 8)];
          const h = rnd(sd + 4);
          const R = S * (kind === 0 ? 0.12 + h * 0.25 : kind === 1 ? 0.03 + h * 0.06 : 0.05 + h * 0.06);
          const sr = R * cam.z;
          if (sr < 0.7) continue;
          const d = Math.hypot(x - HX, y - HY);
          const qx = (HX + x) / 2 + (y - HY) * 0.15;
          const qy = (HY + y) / 2 - (x - HX) * 0.15;
          ctx.beginPath();
          ctx.moveTo(HX, HY);
          ctx.quadraticCurveTo(qx, qy, x, y);
          ctx.lineWidth = Math.max(0.8, 0.7 / cam.z);
          ctx.strokeStyle = 'rgba(' + c + ',' + Math.max(0.04, 0.14 - d / (S * 40)) + ')';
          ctx.stroke();
          const u = (t * 0.05 + rnd(sd + 5)) % 1;
          const v = 1 - u;
          ctx.fillStyle = 'rgba(255,240,180,.55)';
          ctx.beginPath();
          ctx.arc(
            v * v * HX + 2 * v * u * qx + u * u * x,
            v * v * HY + 2 * v * u * qy + u * u * y,
            Math.max(1.6, 1.6 / cam.z),
            0,
            6.3
          );
          ctx.fill();
          if (sr < 3) {
            ctx.fillStyle = 'rgba(' + c + ',.9)';
            ctx.beginPath();
            ctx.arc(x, y, Math.max(R, 2 / cam.z), 0, 6.3);
            ctx.fill();
            continue;
          }
          if (kind === 0) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rnd(sd + 6) * 6.3 + t * (rnd(sd + 7) - 0.5) * 0.06);
            ctx.scale(1, 0.35 + rnd(sd + 8) * 0.65);
            const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.5);
            cg.addColorStop(0, 'rgba(' + c + ',.4)');
            cg.addColorStop(1, 'rgba(' + c + ',0)');
            ctx.fillStyle = cg;
            ctx.fillRect(-R, -R, R * 2, R * 2);
            const ps = Math.max(1.6, 1.4 / cam.z);
            for (let q = 0; q < tpl.length; q++) {
              const p = tpl[q];
              ctx.fillStyle = 'rgba(' + c + ',' + (0.75 - p[2] * 0.45) + ')';
              ctx.fillRect(p[0] * R, p[1] * R, ps, ps);
            }
            ctx.restore();
          } else {
            const hg = ctx.createRadialGradient(x, y, R * 0.5, x, y, R * 3);
            hg.addColorStop(0, 'rgba(' + c + ',.26)');
            hg.addColorStop(1, 'rgba(' + c + ',0)');
            ctx.fillStyle = hg;
            ctx.beginPath();
            ctx.arc(x, y, R * 3, 0, 6.3);
            ctx.fill();
            if (kind === 1) {
              ctx.globalCompositeOperation = 'source-over';
              const g = ctx.createRadialGradient(x - R * 0.4, y - R * 0.4, R * 0.1, x, y, R);
              g.addColorStop(0, 'rgba(' + c + ',1)');
              g.addColorStop(0.55, 'rgba(' + c + ',.5)');
              g.addColorStop(1, 'rgba(2,10,8,1)');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(x, y, R, 0, 6.3);
              ctx.fill();
              if (rnd(sd + 9) < 0.4) {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(rnd(sd + 6) * 3);
                ctx.scale(1, 0.28);
                ctx.beginPath();
                ctx.arc(0, 0, R * 1.8, 0, 6.3);
                ctx.lineWidth = R * 0.18;
                ctx.strokeStyle = 'rgba(255,240,205,.3)';
                ctx.stroke();
                ctx.restore();
              }
              ctx.globalCompositeOperation = 'lighter';
            } else {
              ctx.beginPath();
              ctx.arc(x, y, R, 0, 6.3);
              ctx.lineWidth = 1.2;
              ctx.strokeStyle = 'rgba(' + c + ',.5)';
              ctx.stroke();
              for (let q = 0; q < 40; q++) {
                const a = tpl[q][0] * 6 + t * 0.1;
                const rr = tpl[q][2] * R * 0.85;
                ctx.fillStyle = 'rgba(255,255,235,.7)';
                ctx.fillRect(x + Math.cos(a + q) * rr, y + Math.sin(a + q) * rr, 1.4, 1.4);
              }
            }
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    const drawHeart = () => {
      let hx = 0;
      let hy = 0;
      layers[3].forEach((n) => {
        hx += n.p.x;
        hy += n.p.y;
      });
      hx /= layers[3].length;
      hy /= layers[3].length;
      HX = hx;
      HY = hy;
      const hov = Math.hypot(mx - hx, my - hy) < Math.max(HR * 1.45, 20 / cam.z);
      const h = S * 0.04 * (1 + 0.3 * beat + (hov ? 0.12 : 0));
      const b = beat;
      HR = h;
      layers[3].forEach((n) => {
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(n.p.x, n.p.y);
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = 'rgba(255,215,70,' + (0.07 + b * 0.2 + (hov ? 0.15 : 0)) + ')';
        ctx.stroke();
      });
      for (let k = 0; k < 2; k++) {
        const ph = (bph + k * 0.5) % 1;
        ctx.beginPath();
        ctx.arc(hx, hy, h * (1.2 + ph * 9), 0, 6.3);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(255,210,70,' + 0.32 * (1 - ph) * (1 - ph) + ')';
        ctx.stroke();
      }
      const R = h * (5 + b * 2.5 + (hov ? 1.5 : 0));
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, R);
      hg.addColorStop(0, 'rgba(255,225,90,' + (0.55 + b * 0.25 + (hov ? 0.18 : 0)) + ')');
      hg.addColorStop(0.35, 'rgba(255,190,40,.2)');
      hg.addColorStop(1, 'rgba(255,170,30,0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, hy, R, 0, 6.3);
      ctx.fill();
      ctx.save();
      ctx.translate(hx, hy);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.9);
      ctx.bezierCurveTo(-h * 1.3, h * 0.1, -h * 0.8, -h * 0.9, 0, -h * 0.35);
      ctx.bezierCurveTo(h * 0.8, -h * 0.9, h * 1.3, h * 0.1, 0, h * 0.9);
      ctx.closePath();
      const fg = ctx.createRadialGradient(-h * 0.25, -h * 0.25, 0, 0, 0, h * 1.2);
      fg.addColorStop(0, 'rgba(255,250,200,1)');
      fg.addColorStop(0.5, 'rgba(255,214,60,.95)');
      fg.addColorStop(1, 'rgba(255,160,20,.9)');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.lineWidth = hov ? 2.2 : 1.5;
      ctx.strokeStyle = 'rgba(255,240,150,' + (hov ? 1 : 0.9) + ')';
      ctx.stroke();
      ctx.restore();
    };

    let alive = true;
    const frame = (ms: number) => {
      if (!alive) return;
      const t = reduce ? 4 : ms / 1000;
      const kz = reduce ? 1 : 0.08;
      const bt = (t * 1.1) % 1;
      bph = bt;
      beat = Math.exp(-Math.pow(bt / 0.07, 2)) + 0.6 * Math.exp(-Math.pow((bt - 0.22) / 0.07, 2));
      cam.x += (tc.x - cam.x) * kz;
      cam.y += (tc.y - cam.y) * kz;
      cam.z += (tc.z - cam.z) * kz;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#020d07';
      ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, H * 0.6, 0, W / 2, H * 0.6, Math.max(W, H) * 0.65);
      g.addColorStop(0, 'rgba(36,110,44,.5)');
      g.addColorStop(0.45, 'rgba(10,52,30,.35)');
      g.addColorStop(1, 'rgba(2,13,7,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawSky(t);
      nodes.forEach((n) => {
        n.p = pos(n, t);
        n.glow *= 0.97;
        n.v += (n.tv - n.v) * 0.08;
      });
      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.z, cam.z);
      drawWorlds(t);
      drawInfinite(t);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const tg = ctx.createRadialGradient(W / 2, H * 0.62, 0, W / 2, H * 0.62, S * 0.2);
      tg.addColorStop(0, 'rgba(190,240,60,.2)');
      tg.addColorStop(1, 'rgba(190,240,60,0)');
      ctx.fillStyle = tg;
      ctx.fillRect(0, 0, W, H);
      spores.forEach((s) => {
        const y = ((s.y - t * s.s * 0.2) % 1 + 1) % 1;
        ctx.fillStyle = 'rgba(190,255,120,.2)';
        ctx.beginPath();
        ctx.arc(s.x * W + Math.sin(t + s.r * 5) * 8, y * H, s.r, 0, 6.3);
        ctx.fill();
      });
      trees.forEach((tr) => drawB(tr.root, tr.owner.p.x, tr.owner.p.y, 0, t));
      edges.forEach((e) => {
        e.v += (e.tv - e.v) * 0.08;
        const A = e.a.p;
        const B = e.b.p;
        const m = (A.y + B.y) / 2;
        const aw = Math.min(1, Math.abs(e.w) / 1.6);
        const base = (0.03 + aw * 0.09) * (e.v > 1 ? 1 : e.v * 2) * (1 + beat * 0.6);
        const hot = e.v > 1 ? Math.min(1, e.v - 0.4) : 0;
        const o = (rnd(e.k) - 0.5) * 16 * Math.sin(t * 0.4 + e.k);
        const sw = Math.sin(t * 0.5 + e.k) * 10 + o;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.bezierCurveTo(A.x + sw, m, B.x - sw, m, B.x, B.y);
        ctx.lineWidth = 0.45 + aw * 1.0 + hot * 1.6;
        ctx.strokeStyle = col(e, base + hot * 0.4);
        ctx.stroke();
        if (e.k % 3 && e.v < 1) return;
        const u = (t * e.sp + e.ph) % 1;
        const p = bez(e, u, t, o);
        const pa = (0.25 + aw * 0.5) * Math.min(1, e.v * 1.4);
        ctx.fillStyle = col(e, pa);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.1 + aw * 1.6 + hot * 1.5, 0, 6.3);
        ctx.fill();
      });
      nodes.forEach((n) => {
        if (n.l > 0 && n.l < L - 1 && n.glow < 0.05 && n !== sel && n.v <= 1.01 && Math.hypot(n.p.x - mx, n.p.y - my) > 20) {
          ctx.fillStyle = 'rgba(215,255,170,' + 0.4 * Math.min(1, n.v) + ')';
          ctx.fillRect(n.p.x - 0.8, n.p.y - 0.8, 1.6, 1.6);
          return;
        }
        const near = Math.hypot(n.p.x - mx, n.p.y - my) < 20;
        const on = n === sel;
        const r = 1.8 + (n.l === L - 1 ? 3 : 0) + n.glow * 5 + (near ? 2.5 : 0) + (on ? 4 : 0);
        const c = n.l === L - 1 ? (n.i ? '49,214,180' : '205,245,60') : '215,255,170';
        const al = Math.min(1, n.v);
        const gg = ctx.createRadialGradient(n.p.x, n.p.y, 0, n.p.x, n.p.y, r * 5);
        gg.addColorStop(0, 'rgba(' + c + ',' + (0.5 + n.glow * 0.4) * al + ')');
        gg.addColorStop(1, 'rgba(' + c + ',0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(n.p.x, n.p.y, r * 5, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,230,' + 0.9 * al + ')';
        ctx.beginPath();
        ctx.arc(n.p.x, n.p.y, r * 0.55, 0, 6.3);
        ctx.fill();
      });
      drawHeart();
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      if (!reduce) rafId = requestAnimationFrame(frame);
    };

    if (reduce) {
      frame(0);
      intervalId = window.setInterval(() => frame(0), 200);
    } else {
      rafId = requestAnimationFrame(frame);
    }

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      if (intervalId !== null) clearInterval(intervalId);
      window.removeEventListener('resize', onResize);
      cv.removeEventListener('pointerdown', onPointerDown);
      cv.removeEventListener('pointermove', onPointerMove);
      cv.removeEventListener('pointerup', onPointerUp);
      cv.removeEventListener('pointercancel', onPointerCancel);
      cv.removeEventListener('wheel', onWheel);
      cv.removeEventListener('dblclick', home);
      zinBtn.removeEventListener('click', onZin);
      zoutBtn.removeEventListener('click', onZout);
    };
  }, []);

  return (
    <div className="yggdrasil-home">
      <canvas ref={canvasRef} aria-label="Yggdrasil, a neural network drawn as a glowing tree" />
      <div className="yggdrasil-zoom">
        <button ref={zinRef} type="button" aria-label="Zoom in">
          +
        </button>
        <button ref={zoutRef} type="button" aria-label="Zoom out">
          &minus;
        </button>
      </div>
      <div className="yggdrasil-panel" ref={panelRef} aria-live="polite">
        <b>Touch a branch</b>
        Click the glowing heart, any node, or branch to enter the main project.
      </div>
      <div className="yggdrasil-title">
        <h1>Response Innovator</h1>
        <button
          type="button"
          className="yggdrasil-cta"
          onClick={onEnterProject}
        >
          Enter Dashboard &rarr;
        </button>
      </div>
    </div>
  );
}
