// The product page's photos (src/components/ProductView.astro). Thumbnails swap the main photo; the main photo
// magnifies under the mouse (photo-zoom.ts) and opens the fullscreen view on click or tap (photo-viewer.ts).
// Both of those are loaded only when the photo is first hovered, focused or touched. Without this script the
// main photo and the thumbnails are plain links to the 1800 px file.

import type { ViewerPhoto } from '../lib/photos';

export function enhanceGallery(root: ParentNode = document) {
  const link = root.querySelector<HTMLAnchorElement>('[data-photo-open]');
  const main = root.querySelector<HTMLImageElement>('#pdp-main-photo');
  const dialog = root.querySelector<HTMLDialogElement>('[data-viewer]');
  const data = root.querySelector('#gallery');
  // Reloading the page while the fullscreen view was open leaves its history entry: step back over it.
  if (history.state?.photoViewer) history.back();
  if (!link || !main || !dialog || !data) return;
  const photos: ViewerPhoto[] = JSON.parse(data.textContent!);
  const thumbs = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-thumbs] a'));
  const plainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  let index = 0;

  const loadViewer = () => import('./photo-viewer').then((m) => m.createViewer(dialog, photos));
  let viewer: ReturnType<typeof loadViewer> | null = null;
  // A failed load is forgotten, so the next click tries again.
  const getViewer = () => (viewer ??= loadViewer().catch((e) => { viewer = null; throw e; }));

  const loadZoom = () => import('./photo-zoom').then((m) => m.createHoverZoom(link));
  let zoom: ReturnType<typeof loadZoom> | null = null;

  link.addEventListener('pointerenter', (e) => {
    void getViewer().catch(() => {});
    if (e.pointerType !== 'mouse') return;
    zoom ??= loadZoom();
    void zoom.then((z) => z.enter(photos[index], e), () => { zoom = null; });
  });
  link.addEventListener('focus', () => void getViewer().catch(() => {}));

  link.addEventListener('click', (e) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    getViewer().then(
      (v) => v.open(index, link),
      () => { location.href = link.href; },
    );
  });

  thumbs.forEach((thumb, i) =>
    thumb.addEventListener('click', (e) => {
      if (!plainClick(e)) return;
      e.preventDefault();
      const { src, srcset, width, height, alt } = thumb.dataset;
      main.srcset = srcset ?? '';
      main.src = src ?? '';
      main.width = Number(width);
      main.height = Number(height);
      main.alt = alt ?? '';
      link.href = thumb.href;
      index = i;
      for (const other of thumbs) other.removeAttribute('aria-current');
      thumb.setAttribute('aria-current', 'true');
    }),
  );
}
