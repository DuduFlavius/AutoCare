'use client';
import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import { placeOverlay } from '@/lib/overlay-placement';

export function useVisibleOverlay(anchor: RefObject<HTMLElement | null>, open: boolean, {
  width = 240, height = 320, matchAnchor = true, align = 'start', float = false,
}: { width?: number; height?: number; matchAnchor?: boolean; align?: 'start' | 'end'; float?: boolean } = {}) {
  const [position, setPosition] = useState<CSSProperties & {maxHeight:number}>();
  useLayoutEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    let frame = 0;
    function place() {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const bounds = placeOverlay(rect, {
        left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? window.innerWidth, height: viewport?.height ?? window.innerHeight,
      }, { preferredWidth: matchAnchor ? Math.max(width, rect.width) : width, maxHeight: height, align, float });
      const { left, width: placedWidth, maxHeight } = bounds;
      const next = bounds.aboveAnchor
        ? { left, width:placedWidth, maxHeight, bottom: window.innerHeight - bounds.top - maxHeight, top: undefined }
        : { left, width:placedWidth, maxHeight, top: bounds.top, bottom: undefined };
      setPosition(previous => previous?.left === next.left && previous?.top === next.top && previous?.bottom === next.bottom &&
        previous?.width === next.width && previous?.maxHeight === next.maxHeight ? previous : next);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; place(); });
    }
    place();
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [anchor, open, width, height, matchAnchor, align, float]);
  return position;
}
