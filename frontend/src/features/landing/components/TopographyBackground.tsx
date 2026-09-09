import { useEffect, useRef } from 'react';
import { Renderer, Program, Mesh, Triangle } from 'ogl';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

/**
 * Drifting topographic contour lines, drawn as one full-screen fragment shader.
 *
 * Ported from ReactBits' `Topography` (MIT + Commons Clause, commercial use
 * granted). Four things are ours, and each is a requirement here rather than a
 * preference:
 *
 *   1. COLOURS COME FROM TOKENS, not from hex props. The original takes
 *      `lowColor="#5227FF"` and friends. A hex literal in a `.tsx` fails the build
 *      outright — `hex-baseline.json` gives the landing a budget of zero — and the
 *      deeper reason is the one that budget exists for: a colour written here was
 *      never measured against the surface it lands on. `readPalette` reads the same
 *      `--brand-*` triples the rest of the page is drawn from, and re-reads them
 *      when `data-theme` changes, the way `NeuralCanvas` did before it.
 *
 *   2. REDUCED MOTION DRAWS ONE FRAME. The `prefers-reduced-motion` kill switch in
 *      `index.css` sets `animation-duration: 0.001ms` on CSS animations, and this
 *      is a `requestAnimationFrame` loop — it is invisible to that rule and has to
 *      check for itself.
 *
 *   3. WEBGL2 IS CHECKED BEFORE ANYTHING IS BUILT. The shader is `#version 300 es`,
 *      which is GLSL ES 3.0 and does not exist on WebGL1. `ogl` will happily hand
 *      back a WebGL1 context and then fail to compile, which paints nothing and
 *      logs — so the failure would be silent to everyone except a console. Where
 *      the context is missing this renders no canvas at all and the section keeps
 *      the background it already had.
 *
 *   4. THE POINTER IS TRACKED ON `window`, not on the canvas. This layer sits
 *      behind content and takes no pointer events, so a listener bound to the
 *      canvas would never fire once anything was drawn on top of it.
 *
 * The output is transparent, not opaque white. The original's `lightMode` composites
 * the whole frame onto pure white, which is right when the canvas is the page's
 * ground and wrong here: this page's ground is `--color-mkt-canvas` (#fafafa), and
 * painting #ffffff over it would put a visibly lighter block behind the closing
 * sections. Premultiplied alpha lets the real canvas colour show between the lines.
 */

const vertex = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

/**
 * Elevation is a distance between two points, each traced by a truncated Fourier
 * series along one axis; animating the series coefficients is what makes the
 * landscape drift rather than scroll. `uBands` slices that height field into
 * contours and `uThickness` inks the ones near a slice boundary.
 */
const fragment = `#version 300 es
precision highp float;
uniform vec2 iResolution;
uniform float iTime;
uniform float uMorphAmount;
uniform float uBands;
uniform float uThickness;
uniform float uScale;
uniform float uGlow;
uniform float uContrast;
uniform float uOpacity;
uniform vec3 uLow;
uniform vec3 uMid;
uniform vec3 uHigh;
uniform vec2 uMouse;
uniform float uMouseRadius;
uniform float uMouseStrength;
uniform float uMouseActive;
uniform vec4 uCtrlA;
uniform vec4 uCtrlB;
uniform vec4 uCtrlC;
uniform vec4 uCtrlD;
out vec4 fragColor;

float bez(float t, vec4 c) {
  float w = 6.2831853 * t;
  return 0.5 * (c.x * sin(w) + c.y * cos(w) + c.z * sin(2.0 * w) + c.w * cos(2.0 * w));
}

float field(vec2 uv) {
  vec2 a = vec2(bez(uv.x, uCtrlA), bez(uv.x, uCtrlB));
  vec2 b = vec2(bez(uv.y, uCtrlC), bez(uv.y, uCtrlD));
  return distance(a, b);
}

vec3 elevationColor(float e) {
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.5, e));
  return mix(c, uHigh, smoothstep(0.5, 1.0, e));
}

void main() {
  vec2 res = iResolution.xy;
  vec2 uv = gl_FragCoord.xy / res;
  vec2 suv = (uv - 0.5) / max(uScale, 0.001) + 0.5;

  float fv = field(suv);

  // The pointer lifts the landscape under the cursor, so the contours crowd
  // towards it. A displacement of the height field, not of the pixels: the lines
  // stay lines and simply describe a steeper hill.
  vec2 d = uv - uMouse;
  d.x *= res.x / max(res.y, 1.0);
  float r = max(uMouseRadius, 0.001);
  fv += exp(-dot(d, d) / (r * r)) * uMouseStrength * uMouseActive;

  float f = fv * uBands;
  float frac = fract(f);
  float lineDist = min(frac, 1.0 - frac);

  // fwidth is the whole antialiasing story: the band spacing in screen space
  // varies with the gradient, so a fixed feather would alias where the terrain is
  // steep and blur where it is flat.
  float aa = fwidth(f) + 0.0001;
  float mask = 1.0 - smoothstep(uThickness - aa, uThickness + aa, lineDist);
  float glowR = uThickness + uGlow * 0.5 + aa;
  float glow = (1.0 - smoothstep(uThickness, glowR, lineDist)) * step(0.0001, uGlow);

  float elev = clamp(fv / (uMorphAmount * 2.5 + 0.001), 0.0, 1.0);
  float coverage = pow(clamp(mask + glow * 0.55, 0.0, 1.0), max(uContrast, 0.001));

  float a = coverage * uOpacity;
  fragColor = vec4(elevationColor(elev) * a, a);
}
`;

/**
 * Four groups of four coefficients. The values are arbitrary and only their spread
 * matters: reusing one set across groups makes the two traced points move together
 * and the contours collapse into concentric rings.
 */
const CTRL_INDICES = [
  [1, -2, 3, -4],
  [9, -8, 7, -6],
  [5, 2, 5, -5],
  [-1, -3, 8, 9],
];

/** `"77 120 255"` → `[0.30, 0.47, 1.0]`. */
function triple(styles: CSSStyleDeclaration, name: string, fallback: [number, number, number]) {
  const raw = styles.getPropertyValue(name).trim();
  const parts = raw.split(/[\s,]+/).map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return fallback;
  return parts.map((n) => n / 255) as [number, number, number];
}

function readPalette() {
  const styles = getComputedStyle(document.documentElement);
  return {
    // Low ground is the light brand blue and high ground the deep one, so the
    // densest contours are also the darkest — the same direction a printed
    // topographic map reads in.
    low: triple(styles, '--brand-rgb', [0.3, 0.47, 1]),
    mid: triple(styles, '--accent-rgb', [0, 0.47, 1]),
    high: triple(styles, '--brand-600-rgb', [0, 0.2, 0.9]),
  };
}

export function TopographyBackground({
  className = '',
  opacity = 0.22,
  scale = 1.1,
  bands = 2.2,
  thickness = 0.012,
  speed = 0.3,
}: {
  className?: string;
  /**
   * Peak ink of a contour line, and the only value here that was set by
   * measurement. At the ported default of 0.4 the footer's links measured
   * 4.42:1 where they measure 7.18:1 on bare canvas — the field was eating forty
   * per cent of their headroom and pushing AA-passing text under the floor. The
   * rule this leaves behind: a background texture is allowed to cost a little
   * contrast, never most of it.
   */
  opacity?: number;
  scale?: number;
  bands?: number;
  thickness?: number;
  speed?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  // Held in a ref so the tuning effect below can push new values into a live
  // program without tearing the GL context down and rebuilding it.
  const programRef = useRef<Program | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // GLSL ES 3.0 needs WebGL2. Probe before building anything: ogl would fall
    // back to WebGL1 and then fail to compile, which draws nothing and says so
    // only in the console.
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return;
    probe.getExtension('WEBGL_lose_context')?.loseContext();

    const renderer = new Renderer({
      canvas: document.createElement('canvas'),
      webgl: 2,
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      dpr: Math.min(window.devicePixelRatio || 1, 1.5),
    });
    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    const canvas = gl.canvas as HTMLCanvasElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const palette = readPalette();
    const program = new Program(gl, {
      vertex,
      fragment,
      transparent: true,
      uniforms: {
        iTime: { value: 0 },
        iResolution: { value: new Float32Array([1, 1]) },
        uMorphAmount: { value: 3 },
        uBands: { value: bands },
        uThickness: { value: thickness },
        uScale: { value: scale },
        uGlow: { value: 0.4 },
        uContrast: { value: 2.4 },
        uOpacity: { value: opacity },
        uLow: { value: new Float32Array(palette.low) },
        uMid: { value: new Float32Array(palette.mid) },
        uHigh: { value: new Float32Array(palette.high) },
        uMouse: { value: new Float32Array([0.5, 0.5]) },
        uMouseRadius: { value: 0.32 },
        uMouseStrength: { value: 0.35 },
        uMouseActive: { value: 0 },
        uCtrlA: { value: new Float32Array(4) },
        uCtrlB: { value: new Float32Array(4) },
        uCtrlC: { value: new Float32Array(4) },
        uCtrlD: { value: new Float32Array(4) },
      },
    });
    programRef.current = program;
    const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });

    const setSize = () => {
      const rect = container.getBoundingClientRect();
      renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height));
      const res = program.uniforms.iResolution.value as Float32Array;
      res[0] = gl.drawingBufferWidth;
      res[1] = gl.drawingBufferHeight;
      renderer.render({ scene: mesh });
    };
    const ro = new ResizeObserver(setSize);
    ro.observe(container);
    setSize();

    const ctrls = [
      program.uniforms.uCtrlA.value as Float32Array,
      program.uniforms.uCtrlB.value as Float32Array,
      program.uniforms.uCtrlC.value as Float32Array,
      program.uniforms.uCtrlD.value as Float32Array,
    ];
    const advance = (time: number) => {
      for (let g = 0; g < 4; g++) {
        for (let j = 0; j < 4; j++) {
          const i = CTRL_INDICES[g][j];
          ctrls[g][j] = 3 * Math.sin(time * speed * Math.sin(i * 0.05) + i);
        }
      }
    };

    // Reduced motion still gets the drawing, at a fixed point on the same
    // timeline — the picture is the content, the drift is the decoration.
    if (reduced) {
      advance(0);
      renderer.render({ scene: mesh });
      return () => {
        ro.disconnect();
        programRef.current = null;
        canvas.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      };
    }

    const current: [number, number] = [0.5, 0.5];
    const target: [number, number] = [0.5, 0.5];
    let active = 0;
    let activeTarget = 0;
    // This layer is behind the page's content and takes no pointer events, so the
    // listener has to live on window and project into the canvas' own box.
    const coarse = window.matchMedia('(hover: none)').matches;
    const onPointerMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom) { activeTarget = 0; return; }
      target[0] = (e.clientX - r.left) / r.width;
      target[1] = 1 - (e.clientY - r.top) / r.height;
      activeTarget = 1;
    };
    if (!coarse) window.addEventListener('pointermove', onPointerMove, { passive: true });

    let raf = 0;
    let onScreen = true;
    let pageVisible = !document.hidden;
    const t0 = performance.now();

    const loop = (t: number) => {
      const time = (t - t0) * 0.001;
      program.uniforms.iTime.value = time;
      advance(time);
      current[0] += 0.05 * (target[0] - current[0]);
      current[1] += 0.05 * (target[1] - current[1]);
      const m = program.uniforms.uMouse.value as Float32Array;
      m[0] = current[0];
      m[1] = current[1];
      active += 0.05 * (activeTarget - active);
      program.uniforms.uMouseActive.value = active;
      renderer.render({ scene: mesh });
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (onScreen && pageVisible && raf === 0) raf = requestAnimationFrame(loop); };
    const stop = () => { if (raf !== 0) { cancelAnimationFrame(raf); raf = 0; } };

    // A shader that runs while it is scrolled past is a battery bug, not a feature.
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) start(); else stop();
    }, { threshold: 0 });
    io.observe(container);

    const onVisibility = () => {
      pageVisible = !document.hidden;
      if (pageVisible) start(); else stop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      programRef.current = null;
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [reduced, speed, bands, thickness, scale, opacity]);

  // The theme can change under a live context. Re-read rather than rebuild.
  useEffect(() => {
    const apply = () => {
      const program = programRef.current;
      if (!program) return;
      const p = readPalette();
      (program.uniforms.uLow.value as Float32Array).set(p.low);
      (program.uniforms.uMid.value as Float32Array).set(p.mid);
      (program.uniforms.uHigh.value as Float32Array).set(p.high);
    };
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return <div ref={containerRef} aria-hidden="true" className={className} />;
}
