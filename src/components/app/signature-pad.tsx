"use client";
import * as React from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";

export const SIG_W = 600;
export const SIG_H = 220;

/**
 * Finger / stylus signature capture. Produces compact SVG path data in a fixed
 * 600×220 coordinate space so it renders identically on screen and on PDFs.
 */
export function SignaturePad({ onChange, disabled }: { onChange: (strokes: string | null) => void; disabled?: boolean }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const paths = React.useRef<string[]>([]);
  const drawing = React.useRef(false);
  const last = React.useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = React.useState(true);

  React.useEffect(() => {
    const c = canvasRef.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = SIG_W * ratio;
    c.height = SIG_H * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1b1f23";
  }, []);

  const point = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * SIG_W * 10) / 10,
      y: Math.round(((e.clientY - rect.top) / rect.height) * SIG_H * 10) / 10,
    };
  };

  const down = (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    const p = point(e);
    last.current = p;
    paths.current.push(`M${p.x} ${p.y}`);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    e.preventDefault();
    const p = point(e);
    if (Math.abs(p.x - last.current.x) + Math.abs(p.y - last.current.y) < 1.5) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    paths.current[paths.current.length - 1] += ` L${p.x} ${p.y}`;
    last.current = p;
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    // Single taps become a dot
    const lastPath = paths.current[paths.current.length - 1];
    if (lastPath && !lastPath.includes("L") && last.current) {
      paths.current[paths.current.length - 1] += ` L${last.current.x + 0.5} ${last.current.y + 0.5}`;
    }
    const d = paths.current.join(" ");
    const hasInk = paths.current.some((p) => p.includes("L"));
    setEmpty(!hasInk);
    onChange(hasInk && d.length >= 10 ? d : null);
  };
  const clear = () => {
    const c = canvasRef.current!;
    c.getContext("2d")!.clearRect(0, 0, SIG_W, SIG_H);
    paths.current = [];
    setEmpty(true);
    onChange(null);
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-md border-2 border-dashed border-line-strong bg-white">
        <canvas
          ref={canvasRef}
          className="block aspect-[600/220] w-full touch-none select-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
          onPointerCancel={up}
          aria-label="Signature pad — sign with your finger"
        />
        <div className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-line-strong" />
        {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted">Sign here with your finger</span>}
      </div>
      <div className="mt-1 flex justify-end">
        <Button variant="ghost" size="sm" onClick={clear} disabled={empty}><Eraser /> Clear</Button>
      </div>
    </div>
  );
}
