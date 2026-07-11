import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import { secureRandom } from '../../../lib/crypto';
export function NeuralCanvas({ className = '' }) {
    const canvasRef = useRef(null);
    const mouseRef = useRef({ x: -9999, y: -9999 });
    const nodesRef = useRef([]);
    const frameRef = useRef(0);
    const animRef = useRef(0);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const ctx = canvas.getContext('2d');
        if (!ctx)
            return;
        const initNodes = () => {
            const count = Math.max(40, Math.floor((canvas.width * canvas.height) / 14000));
            nodesRef.current = Array.from({ length: count }, () => ({
                x: secureRandom() * canvas.width,
                y: secureRandom() * canvas.height,
                vx: (secureRandom() - 0.5) * 0.35,
                vy: (secureRandom() - 0.5) * 0.35,
                radius: secureRandom() * 2 + 1.2,
                phase: secureRandom() * Math.PI * 2,
            }));
        };
        const resize = () => {
            canvas.width = canvas.offsetWidth;
            canvas.height = canvas.offsetHeight;
            initNodes();
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(canvas);
        const onMouseMove = (e) => {
            const rect = canvas.getBoundingClientRect();
            mouseRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        };
        window.addEventListener('mousemove', onMouseMove);
        const draw = () => {
            frameRef.current++;
            const t = frameRef.current * 0.008;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const nodes = nodesRef.current;
            const mouse = mouseRef.current;
            nodes.forEach(n => {
                n.x += n.vx;
                n.y += n.vy;
                if (n.x < 0 || n.x > canvas.width) {
                    n.vx *= -1;
                    n.x = Math.max(0, Math.min(canvas.width, n.x));
                }
                if (n.y < 0 || n.y > canvas.height) {
                    n.vy *= -1;
                    n.y = Math.max(0, Math.min(canvas.height, n.y));
                }
            });
            // Connections
            const MAX_DIST = 170;
            for (let i = 0; i < nodes.length; i++) {
                for (let j = i + 1; j < nodes.length; j++) {
                    const a = nodes[i], b = nodes[j];
                    const dx = a.x - b.x, dy = a.y - b.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist >= MAX_DIST)
                        continue;
                    const ratio = 1 - dist / MAX_DIST;
                    const mda = Math.sqrt((a.x - mouse.x) ** 2 + (a.y - mouse.y) ** 2);
                    const mdb = Math.sqrt((b.x - mouse.x) ** 2 + (b.y - mouse.y) ** 2);
                    const mouseProx = Math.max(0, 1 - Math.min(mda, mdb) / 220);
                    const alpha = ratio * (0.18 + mouseProx * 0.45);
                    const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
                    grad.addColorStop(0, `rgba(0, 51, 230, ${alpha})`);
                    grad.addColorStop(0.5, `rgba(0, 180, 255, ${alpha * 1.4})`);
                    grad.addColorStop(1, `rgba(0, 51, 230, ${alpha})`);
                    ctx.beginPath();
                    ctx.strokeStyle = grad;
                    ctx.lineWidth = 0.7 + mouseProx * 0.6;
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }
            // Nodes
            nodes.forEach(n => {
                const md = Math.sqrt((n.x - mouse.x) ** 2 + (n.y - mouse.y) ** 2);
                const mBoost = Math.max(0, 1 - md / 160);
                const pulse = Math.sin(t * 1.8 + n.phase) * 0.25 + 0.75;
                const bright = pulse + mBoost * 0.5;
                const r = n.radius * (1 + mBoost * 1.2);
                // Glow
                const grd = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 6);
                grd.addColorStop(0, `rgba(0, 100, 255, ${bright * 0.25})`);
                grd.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.beginPath();
                ctx.fillStyle = grd;
                ctx.arc(n.x, n.y, r * 6, 0, Math.PI * 2);
                ctx.fill();
                // Core
                const coreR = Math.round(80 + mBoost * 150);
                const coreG = Math.round(120 + mBoost * 80);
                ctx.beginPath();
                ctx.fillStyle = `rgba(${coreR}, ${coreG}, 255, ${bright * 0.9})`;
                ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
                ctx.fill();
            });
            animRef.current = requestAnimationFrame(draw);
        };
        draw();
        return () => {
            cancelAnimationFrame(animRef.current);
            ro.disconnect();
            window.removeEventListener('mousemove', onMouseMove);
        };
    }, []);
    return (_jsx("canvas", { ref: canvasRef, className: `absolute inset-0 w-full h-full ${className}` }));
}
