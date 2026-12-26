import { useEffect, useState, type CSSProperties } from 'react';

/**
 * Keeps a fullscreen editing workspace anchored to the actual visible viewport
 * (even when mobile virtual keyboards open on iOS Safari or Android Chrome)
 * so pinned top toolbars and docked bottom editing bars remain visible at all times.
 */
export function useVisualViewportLock(): CSSProperties | undefined {
  const [viewportStyle, setViewportStyle] = useState<CSSProperties | undefined>(undefined);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    const vv = window.visualViewport;
    if (!vv) {
      return () => {
        html.style.overflow = prevHtmlOverflow;
        body.style.overflow = prevBodyOverflow;
      };
    }

    let rafId = 0;
    const syncViewport = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const heightDiff = Math.abs(window.innerHeight - vv.height);
        const isShiftedOrKeyboardOpen = heightDiff > 24 || Math.abs(vv.offsetTop) > 1;
        if (isShiftedOrKeyboardOpen) {
          setViewportStyle({
            top: `${Math.max(0, Math.round(vv.offsetTop))}px`,
            height: `${Math.round(vv.height)}px`,
            bottom: 'auto',
          });
        } else {
          setViewportStyle(undefined);
        }
      });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('orientationchange', syncViewport);

    return () => {
      cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, []);

  return viewportStyle;
}
