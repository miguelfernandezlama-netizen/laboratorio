'use client';

// React wrapper for Next.js. Copy this file together with cuevas-del-pino.js
// and analizar-imagen.js.
//
//   <CuevasDelPino options={{ seed: 7, stepsPerSecond: 30 }} />
//   <CuevasDelPino src="/photo.jpg" />        // composes another picture
//
// src is a file in public/, or a URL whose server allows CORS.

import { useEffect, useRef, useState } from 'react';
import { createCuevasDelPino, ASPECT_RATIO } from './cuevas-del-pino';

export default function CuevasDelPino({
  src = null,
  colors = 8,
  options = {},
  label = src ? 'Composición generativa a partir de una fotografía' : 'Cuevas del Pino, vista cenital generativa',
  className,
  style
}) {
  const canvasRef = useRef(null);
  const [ratio, setRatio] = useState(ASPECT_RATIO);
  // Restart only when a value changes, not on every render of the parent.
  // Callbacks are not part of the key: pass serialisable options here.
  const key = JSON.stringify(options);

  useEffect(() => {
    const canvas = canvasRef.current;
    let piece = null, observer = null, cancelled = false;

    async function run() {
      let scene = null;
      if (src) {
        const { createScene } = await import('./analizar-imagen');
        scene = await createScene(src, { colors });
        if (cancelled) return;
      }
      setRatio(scene ? scene.width / scene.height : ASPECT_RATIO);
      piece = createCuevasDelPino(canvas, { ...JSON.parse(key), scene });

      // Visitors who prefer reduced motion get the finished picture.
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        piece.finish();
        return;
      }
      // Draw only while the piece is on screen.
      observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) piece.start(); else piece.pause();
      });
      observer.observe(canvas);
    }
    run().catch(error => console.error('CuevasDelPino:', error));

    return () => {
      cancelled = true;
      observer?.disconnect();
      piece?.destroy();
    };
  }, [src, colors, key]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className={className}
      style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: ratio, ...style }}
    />
  );
}
