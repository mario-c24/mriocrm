import { useEffect, useRef } from 'react';
import type { BgMode } from './prefs';

/** Fondo: imagen con deriva lenta, rayos de luz que "respiran" y motas de polvo flotando. Solo usa transform/opacity (ligero). */
export function Backdrop({ mode }: { mode: BgMode }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (mode !== 'anim') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = cv.current; if (!c) return; const g = c.getContext('2d'); if (!g) return;
    let w = 0, h = 0, raf = 0, last = 0; const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const N = 36; const P = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 1.8, v: .004 + Math.random() * .012, s: Math.random() * 6.28, a: .15 + Math.random() * .5 }));
    const size = () => { w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (t - last < 33) return; const dt = Math.min((t - last) / 1000, .1); last = t; // ~30 fps
      g.clearRect(0, 0, w, h);
      for (const p of P) {
        p.y -= p.v * dt * 6; p.s += dt * .6; if (p.y < -.02) { p.y = 1.02; p.x = Math.random(); }
        const x = (p.x + Math.sin(p.s) * .012) * w, y = p.y * h, al = p.a * (.55 + .45 * Math.sin(p.s * 1.7));
        const gr = g.createRadialGradient(x, y, 0, x, y, p.r * 4); gr.addColorStop(0, `rgba(200,235,245,${al})`); gr.addColorStop(1, 'rgba(200,235,245,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, p.r * 4, 0, 6.2832); g.fill();
      }
    };
    const start = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const vis = () => (document.hidden ? stop() : start()); // sin gasto cuando la ventana no se ve
    size(); start(); window.addEventListener('resize', size); document.addEventListener('visibilitychange', vis);
    return () => { stop(); window.removeEventListener('resize', size); document.removeEventListener('visibilitychange', vis); };
  }, [mode]);
  return (
    <div className="backdrop" aria-hidden="true">
      {mode !== 'solid' && <div className="bg-img" />}
      {mode === 'anim' && <><div className="bg-rays"><i /><i /><i /></div><canvas ref={cv} className="bg-dust" /></>}
      <div className="bg-tint" />
    </div>
  );
}
