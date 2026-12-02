type Viewport = { left: number; top: number; width: number; height: number };
type Anchor = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom' | 'width'>;

export function placeOverlay(anchor: Anchor, viewport: Viewport, options: {
  preferredWidth: number; maxHeight: number; align?: 'start' | 'end'; float?: boolean;
}) {
  const edge = 8, gap = 6;
  const leftEdge = viewport.left + edge;
  const rightEdge = viewport.left + viewport.width - edge;
  const topEdge = viewport.top + edge;
  const bottomEdge = viewport.top + viewport.height - edge;
  const width = Math.max(0, Math.min(options.preferredWidth, rightEdge - leftEdge));
  const topOfAnchor = Math.max(topEdge, Math.min(anchor.top, bottomEdge));
  const bottomOfAnchor = Math.max(topEdge, Math.min(anchor.bottom, bottomEdge));
  const below = Math.max(0, bottomEdge - bottomOfAnchor - gap);
  const above = Math.max(0, topOfAnchor - topEdge - gap);
  const upwards = below < Math.min(options.maxHeight, 200) && above > below;
  const float = options.float && Math.max(above, below) < Math.min(options.maxHeight, 260);
  const maxHeight = Math.max(0, Math.min(options.maxHeight, float ? bottomEdge - topEdge : upwards ? above : below));
  const preferredLeft = options.align === 'end' ? anchor.right - width : anchor.left;
  const left = Math.min(Math.max(preferredLeft, leftEdge), rightEdge - width);
  const top = float ? Math.max(topEdge, Math.min(bottomOfAnchor + gap, bottomEdge - maxHeight))
    : upwards ? topOfAnchor - gap - maxHeight : Math.min(bottomEdge, bottomOfAnchor + gap);
  return { left, top, width, maxHeight, aboveAnchor: !float && upwards };
}
