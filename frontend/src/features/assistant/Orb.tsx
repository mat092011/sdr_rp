import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { AssistantStatus } from './store';

type Rgb = [number, number, number];

interface OrbProps {
  micStream?: MediaStream | null;
  remoteStream?: MediaStream | null;
  status: AssistantStatus;
  size?: number;
}

const FALLBACK_BRAND: Rgb = [77, 120, 255];
const FALLBACK_ACCENT: Rgb = [0, 120, 255];

function readRgb(value: string, fallback: Rgb): Rgb {
  const channels = value.trim().split(/[\s,]+/).map(Number);
  return channels.length >= 3 && channels.slice(0, 3).every(Number.isFinite)
    ? [channels[0], channels[1], channels[2]]
    : fallback;
}

function rgba([red, green, blue]: Rgb, alpha: number) {
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function adjustLightness([red, green, blue]: Rgb, amount: number): Rgb {
  return [red, green, blue].map((channel) => Math.max(0, Math.min(255, channel + amount))) as Rgb;
}

function drawStatic(context: CanvasRenderingContext2D, size: number, brand: Rgb, accent: Rgb, status: AssistantStatus) {
  const center = size / 2;
  const radius = size * 0.46;
  const muted = status === 'error';
  const base = muted ? ([105, 125, 155] as Rgb) : brand;
  const highlight = muted ? ([145, 165, 190] as Rgb) : accent;
  context.clearRect(0, 0, size, size);
  const glow = context.createRadialGradient(center, center, radius * 0.16, center, center, radius);
  glow.addColorStop(0, rgba(highlight, 0.94));
  glow.addColorStop(0.44, rgba(base, 0.78));
  glow.addColorStop(1, rgba(base, 0));
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
}

export function Orb({ micStream = null, remoteStream = null, status, size = 220 }: OrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteAnalyserRef = useRef<AnalyserNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const remoteSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micEnergyRef = useRef(0);
  const remoteEnergyRef = useRef(0);
  const statusRef = useRef(status);
  const colorsRef = useRef({ brand: FALLBACK_BRAND, accent: FALLBACK_ACCENT });
  const reducedMotion = usePrefersReducedMotion();
  statusRef.current = status;

  useEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    colorsRef.current = {
      brand: readRgb(styles.getPropertyValue('--brand-rgb'), FALLBACK_BRAND),
      accent: readRgb(styles.getPropertyValue('--accent-rgb'), FALLBACK_ACCENT),
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const audioContext = audioContextRef.current ?? (micStream || remoteStream ? new AudioContext() : null);
    if (!audioContext) return;
    audioContextRef.current = audioContext;
    const connect = (stream: MediaStream | null, analyserRef: typeof micAnalyserRef, sourceRef: typeof micSourceRef) => {
      sourceRef.current?.disconnect();
      analyserRef.current?.disconnect();
      sourceRef.current = null;
      analyserRef.current = null;
      if (!stream) return;
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      sourceRef.current = source;
      analyserRef.current = analyser;
    };
    connect(micStream, micAnalyserRef, micSourceRef);
    connect(remoteStream, remoteAnalyserRef, remoteSourceRef);
    void audioContext.resume().catch(() => {});
  }, [micStream, reducedMotion, remoteStream]);

  useEffect(() => () => {
    micSourceRef.current?.disconnect();
    remoteSourceRef.current?.disconnect();
    micAnalyserRef.current?.disconnect();
    remoteAnalyserRef.current?.disconnect();
    const audioContext = audioContextRef.current;
    audioContextRef.current = null;
    if (audioContext && audioContext.state !== 'closed') void audioContext.close().catch(() => {});
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * pixelRatio);
    canvas.height = Math.round(size * pixelRatio);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    if (reducedMotion) {
      drawStatic(context, size, colorsRef.current.brand, colorsRef.current.accent, status);
      return;
    }
    const frequencyData = new Uint8Array(64);
    const readEnergy = (analyser: AnalyserNode | null, current: number) => {
      if (!analyser) return current * 0.9;
      analyser.getByteFrequencyData(frequencyData);
      let total = 0;
      for (let index = 0; index < frequencyData.length; index += 1) total += frequencyData[index];
      return current * 0.84 + (total / frequencyData.length / 255) * 0.16;
    };
    let frame = 0;
    const drawBlob = (x: number, y: number, radius: number, color: Rgb, alpha: number) => {
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, rgba(color, alpha));
      gradient.addColorStop(0.58, rgba(color, alpha * 0.38));
      gradient.addColorStop(1, rgba(color, 0));
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    };
    const render = (now: number) => {
      const currentStatus = statusRef.current;
      const { brand, accent } = colorsRef.current;
      if (currentStatus === 'error') {
        drawStatic(context, size, brand, accent, currentStatus);
        return;
      }
      const center = size / 2;
      const phase = now / 1000;
      const small = size <= 48;
      micEnergyRef.current = readEnergy(micAnalyserRef.current, micEnergyRef.current);
      remoteEnergyRef.current = readEnergy(remoteAnalyserRef.current, remoteEnergyRef.current);
      const assistantEnergy = currentStatus === 'speaking' ? remoteEnergyRef.current : remoteEnergyRef.current * 0.35;
      const userEnergy = currentStatus === 'listening' ? micEnergyRef.current : micEnergyRef.current * 0.25;
      const breathing = 0.5 + Math.sin(phase * (Math.PI / 2)) * 0.5;
      const baseRadius = size * (small ? 0.42 : 0.31);
      const bloom = 1 + assistantEnergy * 0.5 + (currentStatus === 'speaking' ? 0.08 : 0);
      const core = 1 - userEnergy * 0.16 + breathing * 0.025;
      const shimmer = currentStatus === 'thinking' ? Math.sin(phase * 2.2) * 12 : 0;
      const orbBrand = currentStatus === 'thinking' ? adjustLightness(brand, shimmer) : brand;
      const orbAccent = currentStatus === 'thinking' ? adjustLightness(accent, shimmer) : accent;
      const connectingOpacity = currentStatus === 'connecting' ? 0.7 : 1;
      context.clearRect(0, 0, size, size);
      if (small) {
        drawBlob(center, center, baseRadius * bloom * 1.45, orbBrand, (0.62 + assistantEnergy * 0.22) * connectingOpacity);
        drawBlob(center, center, baseRadius * core, orbAccent, (0.86 + userEnergy * 0.12) * connectingOpacity);
      } else {
        const orbit = Math.sin(phase * (currentStatus === 'connecting' ? 0.35 : 0.65)) * size * 0.06;
        drawBlob(center + orbit, center - orbit * 0.4, baseRadius * bloom * 2.15, orbBrand, (0.18 + assistantEnergy * 0.25) * connectingOpacity);
        drawBlob(center + Math.cos(phase * 0.7) * size * 0.13, center + Math.sin(phase * 0.7) * size * 0.1, baseRadius * bloom * 1.48, orbAccent, (0.35 + assistantEnergy * 0.27) * connectingOpacity);
        drawBlob(center + Math.cos(phase * 1.15 + 2) * size * 0.08, center + Math.sin(phase * 1.15 + 2) * size * 0.12, baseRadius * 1.1, orbBrand, (0.46 + breathing * 0.1) * connectingOpacity);
        drawBlob(center, center, baseRadius * core, orbAccent, (0.82 + userEnergy * 0.18) * connectingOpacity);
      }
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion, size, status]);

  return <canvas ref={canvasRef} role="img" aria-label="" />;
}
