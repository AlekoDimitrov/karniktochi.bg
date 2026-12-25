// The fullscreen photo view of the product page: a native modal <dialog> rendered by ProductView.astro.
// Touch: swipe to change photo, pinch or double-tap to zoom, drag to look around. Mouse: click zooms, moving
// pans. Keyboard: arrow keys change photo (or pan while zoomed), + and - zoom, Escape closes. Back closes it too:
// opening adds one history entry (same URL), closing removes it. See docs/slice-4-plan.md, item 1.

import { PAGE_MAX_SIDE } from '../lib/photo-sizes';
import type { ViewerPhoto } from '../lib/photos';
import { RESET, clampView, fitInside, maxScale, pickSize, pinch, swipe, zoomAround, type Point, type Size, type View } from './zoom-math';

type Slide = { el: HTMLElement; img: HTMLImageElement; fit: Size; loaded: number };
const TAP_MOVE = 10;
const DOUBLE_TAP_MS = 300;
const PAN_STEP = 80;

export function createViewer(dialog: HTMLDialogElement, photos: ViewerPhoto[]) {
  const $ = <T extends HTMLElement>(name: string) => dialog.querySelector<T>(`[data-viewer-${name}]`)!;
  const stage = $('stage');
  const track = $('track');
  const counter = $('counter');
  const closeBtn = $<HTMLButtonElement>('close');
  const prevBtn = dialog.querySelector<HTMLButtonElement>('[data-viewer-prev]');
  const nextBtn = dialog.querySelector<HTMLButtonElement>('[data-viewer-next]');
  const inBtn = $<HTMLButtonElement>('in');
  const outBtn = $<HTMLButtonElement>('out');

  let index = 0;
  let view: View = RESET;
  let box: Size = { width: 1, height: 1 };
  let opener: HTMLElement | null = null;

  const slides: Slide[] = photos.map((p) => {
    const el = document.createElement('div');
    el.className = 'viewer__slide';
    const img = document.createElement('img');
    img.alt = p.alt;
    img.draggable = false;
    // A photo that didn't load is asked for again the next time it is shown.
    img.addEventListener('error', () => { const s = slides.find((x) => x.img === img); if (s) s.loaded = 0; });
    el.appendChild(img);
    track.appendChild(el);
    return { el, img, fit: { width: 0, height: 0 }, loaded: 0 };
  });

  const pageSizes = (i: number) => {
    const small = photos[i].sizes.filter((s) => Math.max(s.width, s.height) <= PAGE_MAX_SIDE);
    return small.length ? small : photos[i].sizes.slice(0, 1);
  };
  const largest = (i: number) => photos[i].sizes[photos[i].sizes.length - 1];
  const limit = () => maxScale(largest(index).width, slides[index].fit.width, devicePixelRatio);

  // Loads photo i sharp enough for `zoom`; never replaces a larger file with a smaller one. The 2400 px file
  // is loaded only for a zoomed photo.
  function load(i: number, zoom = 1) {
    const slide = slides[i];
    if (!slide) return;
    const size = pickSize(zoom > 1 ? photos[i].sizes : pageSizes(i), slide.fit.width * zoom * devicePixelRatio);
    if (size.width <= slide.loaded) return;
    const first = slide.loaded === 0;
    slide.loaded = size.width;
    if (first) {
      slide.img.src = size.src;
      return;
    }
    // The sharper file replaces the shown one only once it is ready.
    const next = new Image();
    next.src = size.src;
    next.decode().then(
      () => { if (slide.loaded === size.width) slide.img.src = size.src; },
      () => { if (slide.loaded === size.width) slide.loaded = 1; },
    );
  }

  function draw() {
    slides[index].img.style.transform = view.scale === 1 ? '' : `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    dialog.classList.toggle('viewer--zoomed', view.scale > 1);
    // aria-disabled, not disabled: a disabled button would lose the keyboard focus it has.
    outBtn.setAttribute('aria-disabled', String(view.scale <= 1));
    inBtn.setAttribute('aria-disabled', String(view.scale >= limit() - 0.01));
  }
  function setView(next: View) {
    view = next.scale <= 1.001 ? RESET : clampView(next, slides[index].fit, box);
    draw();
    if (view.scale > 1) load(index, view.scale);
  }
  const slideTrack = (dx = 0) => { track.style.transform = `translateX(${-index * box.width + dx}px)`; };

  function show(i: number) {
    slides[index].img.style.transform = '';
    index = Math.min(photos.length - 1, Math.max(0, i));
    view = RESET;
    slides.forEach((s, n) => { s.el.inert = n !== index; });
    counter.textContent = dialog.dataset.counter!.replace('{n}', String(index + 1)).replace('{total}', String(photos.length));
    prevBtn?.setAttribute('aria-disabled', String(index === 0));
    nextBtn?.setAttribute('aria-disabled', String(index === photos.length - 1));
    slideTrack();
    draw();
    load(index);
    load(index + 1);
    load(index - 1);
  }

  // Sizes every photo to the screen; also after rotating the phone. Zoom starts over.
  function layout() {
    box = { width: stage.clientWidth, height: stage.clientHeight };
    slides.forEach((s, i) => {
      s.el.style.left = `${i * box.width}px`;
      s.fit = fitInside(largest(i), box, 1);
      s.img.style.width = `${s.fit.width}px`;
      s.img.style.height = `${s.fit.height}px`;
    });
    track.classList.add('viewer__track--still');
    show(index);
    void track.offsetWidth;
    track.classList.remove('viewer__track--still');
  }

  // ---- Opening and closing ------------------------------------------------------------------------------

  function open(i: number, from: HTMLElement) {
    if (dialog.open) return;
    opener = from;
    index = i;
    const root = document.documentElement;
    // Keep the scrollbar's room, so the page behind doesn't jump sideways when it stops scrolling.
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    root.style.overflow = 'hidden';
    history.pushState({ photoViewer: true }, '');
    dialog.showModal();
    layout();
    closeBtn.focus();
  }
  function close() {
    if (!dialog.open) return;
    dialog.close();
    if (history.state?.photoViewer) history.back();
  }
  dialog.addEventListener('close', () => {
    document.documentElement.style.overflow = '';
    document.documentElement.style.scrollbarGutter = '';
    pointers.clear();
    opener?.focus({ preventScroll: true });
  });
  // Escape (and Android's back gesture, where the browser sends it here instead of through the history).
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  addEventListener('popstate', () => {
    if (dialog.open) dialog.close();
  });
  // Reloading the page while the view was open leaves its history entry: step back over it.
  if (history.state?.photoViewer) history.back();
  addEventListener('resize', () => dialog.open && layout());

  // ---- Buttons and keys ---------------------------------------------------------------------------------

  const zoomBy = (factor: number) => setView(zoomAround(view, { x: 0, y: 0 }, Math.min(limit(), Math.max(1, view.scale * factor))));
  closeBtn.addEventListener('click', close);
  prevBtn?.addEventListener('click', () => index > 0 && show(index - 1));
  nextBtn?.addEventListener('click', () => index < photos.length - 1 && show(index + 1));
  inBtn.addEventListener('click', () => zoomBy(1.6));
  outBtn.addEventListener('click', () => zoomBy(1 / 1.6));
  dialog.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (arrow) {
      e.preventDefault();
      if (view.scale > 1) setView({ ...view, x: view.x - arrow[0] * PAN_STEP, y: view.y - arrow[1] * PAN_STEP });
      else if (arrow[0]) show(index + arrow[0]);
    } else if (e.key === '+' || e.key === '=') zoomBy(1.6);
    else if (e.key === '-') zoomBy(1 / 1.6);
  });

  // ---- Mouse and touch ----------------------------------------------------------------------------------

  const pointers = new Map<number, Point>();
  /** Where the current gesture began: its fingers, the view then, and the time. */
  let start: { at: Point[]; view: View; time: number } | null = null;
  let moved = false;
  let pinched = false;
  let lastTap: { at: Point; time: number } | null = null;

  const pointOf = (e: PointerEvent): Point => {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };
  const begin = () => { start = { at: [...pointers.values()], view, time: performance.now() }; };
  const toggleZoom = (p: Point) => setView(view.scale > 1 ? RESET : zoomAround(RESET, p, Math.min(limit(), 2.5)));

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    if (pointers.size === 0) moved = pinched = false;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, pointOf(e));
    if (pointers.size === 2) {
      pinched = true;
      slideTrack();
    }
    if (e.pointerType !== 'mouse') dialog.classList.add('viewer--touching');
    begin();
  });

  stage.addEventListener('pointermove', (e) => {
    const p = pointOf(e);
    if (e.pointerType === 'mouse') {
      // A mouse pans by moving, with no button held.
      if (view.scale > 1) setView(zoomAround(RESET, p, view.scale));
      if (start && Math.hypot(p.x - start.at[0].x, p.y - start.at[0].y) > TAP_MOVE) moved = true;
      return;
    }
    if (!pointers.has(e.pointerId) || !start) return;
    pointers.set(e.pointerId, p);
    const now = [...pointers.values()];
    if (now.length === 2) {
      setView(pinch(start.view, [start.at[0], start.at[1]], [now[0], now[1]], limit()));
      return;
    }
    const dx = p.x - start.at[0].x;
    const dy = p.y - start.at[0].y;
    if (Math.hypot(dx, dy) > TAP_MOVE) moved = true;
    if (!moved) return;
    if (view.scale > 1) setView({ scale: view.scale, x: start.view.x + dx, y: start.view.y + dy });
    else if (!pinched && Math.abs(dx) > Math.abs(dy)) {
      // Past the first or last photo the track follows only a little.
      const edge = (dx > 0 && index === 0) || (dx < 0 && index === photos.length - 1);
      slideTrack(edge ? dx / 4 : dx);
    }
  });

  function release(e: PointerEvent, cancelled: boolean) {
    if (!pointers.has(e.pointerId) || !start) return;
    pointers.delete(e.pointerId);
    if (pointers.size > 0) {
      // One finger of two lifted: the other goes on panning from here.
      begin();
      return;
    }
    dialog.classList.remove('viewer--touching');
    const p = pointOf(e);
    const { at, time } = start;
    start = null;
    if (cancelled) return slideTrack();
    if (e.pointerType === 'mouse') {
      if (!moved) toggleZoom(p);
      return;
    }
    if (!moved && !pinched) {
      const now = performance.now();
      if (lastTap && now - lastTap.time < DOUBLE_TAP_MS && Math.hypot(p.x - lastTap.at.x, p.y - lastTap.at.y) < 40) {
        lastTap = null;
        toggleZoom(p);
      } else lastTap = { at: p, time: now };
      return slideTrack();
    }
    lastTap = null;
    if (view.scale > 1 || pinched) return slideTrack();
    const step = swipe(p.x - at[0].x, p.y - at[0].y, performance.now() - time, box.width);
    const to = index + step;
    if (step && to >= 0 && to < photos.length) show(to);
    else slideTrack();
  }
  stage.addEventListener('pointerup', (e) => release(e, false));
  stage.addEventListener('pointercancel', (e) => release(e, true));

  return { open };
}
