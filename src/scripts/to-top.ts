// The arrow back to the top of the page: shown once the visitor is more than a screen down.
const button = document.querySelector<HTMLButtonElement>('.to-top');
if (button) {
  const root = document.documentElement;
  const update = () => { button.hidden = scrollY < innerHeight; };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();

  let stop = () => {};
  button.addEventListener('click', (e) => {
    stop();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // With the keyboard, go on from the start of the page too, not from the button that disappears.
    if (e.detail === 0) document.querySelector<HTMLElement>('.skip')?.focus({ preventScroll: true });
    // Near the top the menu bar changes back to its full size, which can stop a smooth scroll or make the browser move
    // the page to keep its place. So no keeping of the place meanwhile, and once the scroll has ended, make sure it is
    // at the very top. A visitor who scrolls meanwhile is left alone.
    root.style.overflowAnchor = 'none';
    const done = new AbortController();
    const { signal } = done;
    const finish = () => { if (scrollY > 0) scrollTo({ top: 0, behavior: 'instant' }); };
    let timer = 0;
    stop = () => {
      done.abort();
      clearTimeout(timer);
      root.style.overflowAnchor = '';
    };
    for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, stop, { signal, passive: true });
    const settle = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => { finish(); stop(); }, 250);
    };
    addEventListener('scrollend', () => { finish(); settle(); }, { signal });
    if (calm) settle();
    scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' });
  });
}
