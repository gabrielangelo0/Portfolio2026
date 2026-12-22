"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fromColumn } from "@/lib/analytics/position";

const HEIGHT = 812;

/** A própria página num iframe, com os cliques desenhados por cima. */
export function Heatmap({ points, width }: { points: { x: number; y: number }[]; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(1);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (box.current?.clientWidth ?? width) / width));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [width]);

  const draw = useCallback(() => {
    const context = canvas.current?.getContext("2d");
    const reader = frame.current?.contentDocument?.querySelector<HTMLElement>(".reader");
    const column = reader?.querySelector(".reader__inner")?.getBoundingClientRect();
    if (!context || !reader || !column) return;
    context.clearRect(0, 0, width, HEIGHT);
    for (const point of points) {
      const x = fromColumn(point.x, column.left, column.width);
      const y = point.y * reader.scrollHeight - reader.scrollTop;
      if (y < -30 || y > HEIGHT + 30) continue;
      const glow = context.createRadialGradient(x, y, 0, x, y, 30);
      glow.addColorStop(0, "rgba(255, 64, 32, 0.6)");
      glow.addColorStop(0.5, "rgba(255, 200, 40, 0.25)");
      glow.addColorStop(1, "rgba(255, 200, 40, 0)");
      context.fillStyle = glow;
      context.fillRect(x - 30, y - 30, 60, 60);
    }
  }, [points, width]);

  // a página do iframe monta depois do load: redesenha periodicamente
  useEffect(() => {
    if (!ready) return;
    const reader = frame.current?.contentDocument;
    reader?.addEventListener("scroll", draw, true);
    draw();
    const timer = window.setInterval(draw, 500);
    return () => {
      reader?.removeEventListener("scroll", draw, true);
      window.clearInterval(timer);
    };
  }, [ready, draw]);

  // se o iframe carregou antes de o React ligar o onLoad
  useEffect(() => {
    if (frame.current?.contentDocument?.querySelector(".reader")) setReady(true);
  }, []);

  return (
    <div ref={box} style={{ height: HEIGHT * scale }}>
      <div className="adm__preview" style={{ width, height: HEIGHT, transform: `scale(${scale})` }}>
        <iframe ref={frame} src="/?__heatmap=1" title="Prévia da página" onLoad={() => setReady(true)} />
        <canvas ref={canvas} width={width} height={HEIGHT} />
      </div>
    </div>
  );
}
