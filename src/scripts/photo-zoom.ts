// Hover zoom: the main product photo magnified inside its own frame, following the mouse. It is drawn over the
// photo, so nothing on the page moves. Uses the largest page rendition (at most 1800 px), never the 2400 one.

import { PAGE_MAX_SIDE } from '../lib/photo-sizes';
import type { ViewerPhoto } from '../lib/photos';
import { RESET, clampView, fitInside, hoverScale, zoomAround, type Point } from './zoom-math';

export function createHoverZoom(frame: HTMLElement) {
  let leave: (() => void) | null = null;

  /** Starts magnifying `photo`; the mouse is over the frame at `start`. */
  function enter(photo: ViewerPhoto, start: { clientX: number; clientY: number }) {
    leave?.();
    const file = [...photo.sizes].reverse().find((s) => Math.max(s.width, s.height) <= PAGE_MAX_SIDE) ?? photo.sizes[0];
    const box = { width: frame.clientWidth, height: frame.clientHeight };
    const fit = fitInside(file, box);
    const scale = hoverScale(file.width, fit.width);
    // The script may have loaded after the mouse had left again.
    if (!scale || !frame.matches(':hover')) return;

    const img = document.createElement('img');
    img.alt = '';
    img.className = 'photo__zoom';
    img.src = file.src;
    let point: Point = { x: 0, y: 0 };
    const place = (e: { clientX: number; clientY: number }) => {
      const r = frame.getBoundingClientRect();
      point = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
      const v = clampView(zoomAround(RESET, point, scale), fit, box);
      img.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`;
    };
    const stop = () => {
      frame.removeEventListener('pointermove', place);
      frame.removeEventListener('pointerleave', stop);
      frame.removeEventListener('click', stop);
      img.remove();
      if (leave === stop) leave = null;
    };
    leave = stop;
    place(start);
    frame.addEventListener('pointermove', place);
    frame.addEventListener('pointerleave', stop);
    frame.addEventListener('click', stop);
    // Shown once it can be drawn, so the frame never flashes empty.
    img.decode().then(() => leave === stop && frame.appendChild(img), stop);
  }

  return { enter };
}
