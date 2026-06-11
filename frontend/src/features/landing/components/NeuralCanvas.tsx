import { useEffect, useRef } from 'react';
import { secureRandom } from '../../../lib/crypto';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

interface NeuralNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

interface Palette {
  line: [number, number, number];
  lineHot: [number, number, number];
  core: [number, number, number];
  coreHot: [number, number, number];
  glow: [number, number, number];
  alpha: number; // global multiplier — lower on light theme
}

function readPalette(): Palette {
  const isLight =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'light';
  // Electric-blue network on dark; deeper, lower-alpha blue on light so it
  // stays legible against #f7f9fc instead of washing out.
  return isLight
    ? {
        line: [0, 51, 200],
        lineHot: [0, 110, 230],
        core: [0, 80, 220],
        coreHot: [40, 130, 255],
        glow: [0, 90, 230],
        alpha: 0.55,
      }
    : {
        line: [0, 51, 230],
        lineHot: [0, 180, 255],
        core: [80, 120, 255],
        coreHot: [120, 180, 255],
        glow: [0, 100, 255],
        alpha: 1,
      };
}

export function NeuralCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isTouch =
      typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

    let palette = readPalette();
    let cssW = 0;
    let cssH = 0;
    let nodes: NeuralNode[] = [];
    let frame = 0;
    let animId = 0;
    let running = false;
    let visible = false;
    const mouse = { x: -9999, y: -9999 };

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const initNodes = () => {
      const isMobile = cssW < 768;
      const density = Math.floor((cssW * cssH) / 16000);
      const count = Math.min(density, isMobile ? 36 : 72);
      nodes = Array.from({ length: Math.max(18, count) }, () => ({
        x: secureRandom() * cssW,
        y: secureRandom() * cssH,
        vx: (secureRandom() - 0.5) * 0.35,
        vy: (secureRandom() - 0.5) * 0.35,
        radius: secureRandom() * 2 + 1.2,
        phase: secureRandom() * Math.PI * 2,
      }));
    };

    const resize = () => {
      cssW = canvas.offsetWidth;
      cssH = canvas.offsetHeight;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      palette = readPalette();
      initNodes();
    };

    const maxDist = () => (cssW < 768 ? 130 : 170);

    const drawStatic = () => {
      ctx.clearRect(0, 0, cssW, cssH);
      drawConnections();
      drawNodes(0);
    };

    const drawConnections = () => {
      const MAX = maxDist();
      const [lr, lg, lb] = palette.line;
      const [hr, hg, hb] = palette.lineHot;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist >= MAX) continue;

          const ratio = 1 - dist / MAX;
          let mouseProx = 0;
          if (!isTouch) {
            const mda = Math.sqrt((a.x - mouse.x) ** 2 + (a.y - mouse.y) ** 2);
            const mdb = Math.sqrt((b.x - mouse.x) ** 2 + (b.y - mouse.y) ** 2);
            mouseProx = Math.max(0, 1 - Math.min(mda, mdb) / 220);
          }
          const alpha = ratio * (0.16 + mouseProx * 0.45) * palette.alpha;
          const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
          grad.addColorStop(0, `rgba(${lr}, ${lg}, ${lb}, ${alpha})`);
          grad.addColorStop(0.5, `rgba(${hr}, ${hg}, ${hb}, ${alpha * 1.4})`);
          grad.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, ${alpha})`);

          ctx.beginPath();
          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.7 + mouseProx * 0.6;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    };

    const drawNodes = (t: number) => {
      const [gr, gg, gb] = palette.glow;
      const [cr, cg, cb] = palette.core;
      const [xr, xg, xb] = palette.coreHot;
      nodes.forEach(n => {
        let mBoost = 0;
        if (!isTouch) {
          const md = Math.sqrt((n.x - mouse.x) ** 2 + (n.y - mouse.y) ** 2);
          mBoost = Math.max(0, 1 - md / 160);
        }
        const pulse = Math.sin(t * 1.8 + n.phase) * 0.25 + 0.75;
        const bright = (pulse + mBoost * 0.5) * palette.alpha;
        const r = n.radius * (1 + mBoost * 1.2);

        const grd = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 6);
        grd.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${bright * 0.25})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.beginPath();
        ctx.fillStyle = grd;
        ctx.arc(n.x, n.y, r * 6, 0, Math.PI * 2);
        ctx.fill();

        const coreR = Math.round(cr + mBoost * (xr - cr));
        const coreG = Math.round(cg + mBoost * (xg - cg));
        const coreB = Math.round(cb + mBoost * (xb - cb));
        ctx.beginPath();
        ctx.fillStyle = `rgba(${coreR}, ${coreG}, ${coreB}, ${bright * 0.9})`;
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    const draw = () => {
      frame++;
      const t = frame * 0.008;
      ctx.clearRect(0, 0, cssW, cssH);

      nodes.forEach(n => {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > cssW) { n.vx *= -1; n.x = Math.max(0, Math.min(cssW, n.x)); }
        if (n.y < 0 || n.y > cssH) { n.vy *= -1; n.y = Math.max(0, Math.min(cssH, n.y)); }
      });

      drawConnections();
      drawNodes(t);
      animId = requestAnimationFrame(draw);
    };

    const start = () => {
      if (running || reduced) return;
      running = true;
      animId = requestAnimationFrame(draw);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(animId);
    };

    resize();

    const ro = new ResizeObserver(() => {
      resize();
      if (reduced || !running) drawStatic();
    });
    ro.observe(canvas);

    // Pause when fully offscreen so two canvases never animate at once.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (reduced) { drawStatic(); return; }
      if (visible && !document.hidden) start();
      else stop();
    }, { threshold: 0 });
    io.observe(canvas);

    const onVisibility = () => {
      if (reduced) return;
      if (document.hidden) stop();
      else if (visible) start();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Theme can flip at runtime (ThemeToggle) — re-read palette colours.
    const themeObs = new MutationObserver(() => {
      palette = readPalette();
      if (reduced || !running) drawStatic();
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    let onMove: ((e: PointerEvent) => void) | undefined;
    if (!isTouch && !reduced) {
      onMove = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
      };
      window.addEventListener('pointermove', onMove, { passive: true });
    }

    if (reduced) drawStatic();

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      themeObs.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (onMove) window.removeEventListener('pointermove', onMove);
    };
  }, [reduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`absolute inset-0 w-full h-full ${className}`}
    />
  );
}
