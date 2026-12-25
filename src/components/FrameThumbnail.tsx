import React, { useEffect, useRef } from 'react';
import { getAspectDimensions, renderFrameToCanvas } from '../lib/sketchRenderer';
import type { AspectRatio, SketchStroke } from '../types/storyboard';

interface FrameThumbnailProps {
  strokes: SketchStroke[];
  backgroundColor: string;
  aspectRatio: AspectRatio;
  className?: string;
}

export const FrameThumbnail: React.FC<FrameThumbnailProps> = ({
  strokes,
  backgroundColor,
  aspectRatio,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dims = getAspectDimensions(aspectRatio);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderFrameToCanvas(canvas, strokes, {
      backgroundColor: backgroundColor || '#FFFFFF',
      guide: 'none',
    });
  }, [strokes, backgroundColor, aspectRatio]);

  return (
    <div
      className={`relative overflow-hidden bg-slate-100 dark:bg-[#0C0F14] flex items-center justify-center ${className}`}
      style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
    >
      <canvas
        ref={canvasRef}
        width={Math.round(dims.width / 2)}
        height={Math.round(dims.height / 2)}
        className="w-full h-full block object-contain"
      />
    </div>
  );
};
