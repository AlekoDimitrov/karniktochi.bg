import { describe, expect, it } from 'vitest';
import { RESET, clampView, fitInside, hoverScale, maxScale, pickSize, pinch, swipe, zoomAround } from '../src/scripts/zoom-math';

describe('fitting and magnification', () => {
  it('fits a photo inside the box, keeping its proportions, and can refuse to enlarge it', () => {
    expect(fitInside({ width: 1440, height: 1800 }, { width: 390, height: 844 })).toEqual({ width: 390, height: expect.closeTo(487.5, 6) });
    expect(fitInside({ width: 1800, height: 1200 }, { width: 1200, height: 600 })).toEqual({ width: 900, height: 600 });
    expect(fitInside({ width: 400, height: 300 }, { width: 1200, height: 900 }, 1)).toEqual({ width: 400, height: 300 });
  });

  it('magnifies on hover as far as the file allows, at most 2.5×, and not at all below 1.3×', () => {
    expect(hoverScale(1800, 560)).toBe(2.5);
    expect(hoverScale(1120, 560)).toBe(2);
    expect(hoverScale(728, 560)).toBeCloseTo(1.3);
    expect(hoverScale(700, 560)).toBeNull();
  });

  it('zooms in fullscreen to the file’s full detail, at least 2.5×', () => {
    expect(maxScale(1920, 390, 3)).toBe(2.5);
    expect(maxScale(2400, 600, 1)).toBe(4);
  });

  it('picks the smallest file that is sharp enough', () => {
    const sizes = [400, 900, 1800, 2400].map((width) => ({ width, height: width }));
    expect(pickSize(sizes, 390).width).toBe(400);
    expect(pickSize(sizes, 1170).width).toBe(1800);
    expect(pickSize(sizes, 5000).width).toBe(2400);
  });
});

describe('zooming and panning', () => {
  const fit = { width: 400, height: 500 };
  const box = { width: 400, height: 800 };

  it('keeps the point under the finger in place', () => {
    const p = { x: 100, y: -50 };
    const v = zoomAround(RESET, p, 2);
    // The photo point that was at p (at scale 1) is drawn at p again.
    expect({ x: p.x * v.scale + v.x, y: p.y * v.scale + v.y }).toEqual(p);
    const w = zoomAround(v, { x: 20, y: 30 }, 4);
    const before = { x: (20 - v.x) / v.scale, y: (30 - v.y) / v.scale };
    expect({ x: before.x * w.scale + w.x, y: before.y * w.scale + w.y }).toEqual({ x: 20, y: 30 });
  });

  it('stops panning at the photo’s edges and keeps a smaller photo centred', () => {
    // At 2×: 800 × 1000 in a 400 × 800 box, so 200 and 100 px each way.
    expect(clampView({ scale: 2, x: 999, y: -999 }, fit, box)).toEqual({ scale: 2, x: 200, y: -100 });
    expect(clampView({ scale: 1, x: 50, y: 50 }, fit, box)).toEqual({ scale: 1, x: 0, y: 0 });
    // At 1.5× the photo is 750 px high in an 800 px box: no vertical panning yet.
    expect(clampView({ scale: 1.5, x: 10, y: 40 }, fit, box)).toEqual({ scale: 1.5, x: 10, y: 0 });
  });

  it('pinches between 1× and the maximum, following the fingers', () => {
    const from: [{ x: number; y: number }, { x: number; y: number }] = [{ x: -50, y: 0 }, { x: 50, y: 0 }];
    expect(pinch(RESET, from, [{ x: -100, y: 0 }, { x: 100, y: 0 }], 4)).toEqual({ scale: 2, x: 0, y: 0 });
    expect(pinch(RESET, from, [{ x: -500, y: 0 }, { x: 500, y: 0 }], 4).scale).toBe(4);
    expect(pinch(RESET, from, [{ x: -5, y: 0 }, { x: 5, y: 0 }], 4).scale).toBe(1);
    expect(pinch({ scale: 2, x: 0, y: 0 }, from, [{ x: -40, y: 20 }, { x: 60, y: 20 }], 4)).toEqual({ scale: 2, x: 10, y: 20 });
  });
});

describe('swiping', () => {
  it('changes photo on a long or quick horizontal swipe only', () => {
    expect(swipe(-100, 5, 800, 390)).toBe(1);
    expect(swipe(100, 5, 800, 390)).toBe(-1);
    expect(swipe(-40, 5, 80, 390)).toBe(1);
    expect(swipe(-40, 5, 800, 390)).toBe(0);
    expect(swipe(-10, 0, 5, 390)).toBe(0);
    expect(swipe(-100, 150, 200, 390)).toBe(0);
  });
});
