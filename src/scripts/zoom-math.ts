// The arithmetic of the photo zoom (hover zoom and fullscreen view), without the DOM so it can be tested.
// A view is a photo of `fit` size centred in a `box`, drawn with translate(x, y) scale(scale) around its centre.
// Points are relative to the centre of the box.

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type View = { scale: number; x: number; y: number };

export const RESET: View = { scale: 1, x: 0, y: 0 };
/** Hover zoom: at most 2.5×, and not offered below 1.3× (too little to be worth it). */
export const HOVER_MAX = 2.5;
export const HOVER_MIN = 1.3;

/** `photo` scaled to fit inside `box`, keeping its proportions; never larger than `limit` times its own size. */
export function fitInside(photo: Size, box: Size, limit = Infinity): Size {
  const scale = Math.min(box.width / photo.width, box.height / photo.height, limit);
  return { width: photo.width * scale, height: photo.height * scale };
}

/** How much a file `fileWidth` px wide can be magnified when shown `shownWidth` px wide, or null if not worth it. */
export function hoverScale(fileWidth: number, shownWidth: number): number | null {
  const scale = Math.min(HOVER_MAX, fileWidth / shownWidth);
  return scale >= HOVER_MIN ? scale : null;
}

/** Most zoom in the fullscreen view: the file's full detail on this screen, but at least 2.5×. */
export const maxScale = (fileWidth: number, fitWidth: number, pixelRatio: number) => Math.max(2.5, fileWidth / (fitWidth * pixelRatio));

/** Keeps the photo's edges from coming inside the box: where it is smaller than the box it stays centred. */
export function clampView(view: View, fit: Size, box: Size): View {
  const limit = (full: number, room: number) => Math.max(0, (full * view.scale - room) / 2);
  const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v)) + 0;
  return { scale: view.scale, x: clamp(view.x, limit(fit.width, box.width)), y: clamp(view.y, limit(fit.height, box.height)) };
}

/** The view at `scale` in which the part of the photo under `point` stays under it. */
export function zoomAround(view: View, point: Point, scale: number): View {
  const k = scale / view.scale;
  return { scale, x: point.x - (point.x - view.x) * k, y: point.y - (point.y - view.y) * k };
}

/** The view after a two-finger move: scaled by how far the fingers spread, following their midpoint. */
export function pinch(start: View, from: [Point, Point], to: [Point, Point], max: number): View {
  const distance = ([a, b]: [Point, Point]) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
  const middle = ([a, b]: [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const scale = Math.min(max, Math.max(1, (start.scale * distance(to)) / distance(from)));
  const [m0, m1] = [middle(from), middle(to)];
  const zoomed = zoomAround(start, m0, scale);
  return { scale, x: zoomed.x + m1.x - m0.x, y: zoomed.y + m1.y - m0.y };
}

/**
 * What a one-finger swipe of `dx`, `dy` px in `ms` does in a view `width` px wide: 1 = next photo, -1 = previous,
 * 0 = stay. A fifth of the width is enough, or a short quick flick; mostly vertical moves don't count.
 */
export function swipe(dx: number, dy: number, ms: number, width: number): -1 | 0 | 1 {
  if (Math.abs(dy) > Math.abs(dx)) return 0;
  const far = Math.abs(dx) >= width / 5;
  const flick = Math.abs(dx) >= 30 && Math.abs(dx) / Math.max(1, ms) >= 0.4;
  return far || flick ? (dx < 0 ? 1 : -1) : 0;
}

/** The smallest file at least `needed` px wide, else the largest; `sizes` are smallest first. */
export const pickSize = <T extends Size>(sizes: T[], needed: number): T => sizes.find((s) => s.width >= needed) ?? sizes[sizes.length - 1];
