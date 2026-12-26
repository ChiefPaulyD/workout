// Touch gestures for the exercise cards: slide left to show the bin, hold the title and drag to reorder.
const HOLD = 380, SLOP = 8, REVEAL = 88, GAP = 12, EDGE = 70;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function cardGestures(view, { onReorder, onUsed }) {
  let g = null, shown = null, swallow = false, timer;

  const face = (sec) => sec.querySelector('.face');
  const slide = (sec, x, animate = true) => { const f = face(sec); f.style.transition = animate ? '' : 'none'; f.style.transform = x ? `translateX(${x}px)` : ''; };
  const hide = () => { if (shown?.isConnected) { slide(shown, 0); shown.classList.remove('shown'); } shown = null; };
  const eatClick = () => { swallow = true; setTimeout(() => { swallow = false; }, 350); };

  view.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || g) return;
    swallow = false;
    const sec = e.target.closest('.ex');
    if (shown && shown !== sec) { hide(); eatClick(); return; }
    if (!sec || e.target.closest('.trash, .box, .vh')) return;
    g = { sec, id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, base: shown === sec ? -REVEAL : 0, mode: null };
    if (!shown && e.target.closest('.ex-head') && view.querySelectorAll('.ex').length > 1) timer = setTimeout(lift, HOLD);
  });

  view.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.mode === 'drag') { g.now = e.clientY; if (Math.abs(dy) > 6) g.moved = true; return; }
    if (!g.mode) {
      if (Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy)) {
        clearTimeout(timer); g.mode = 'swipe'; g.sec.classList.add('shown'); g.sec.setPointerCapture(e.pointerId);
      } else if (Math.abs(dy) > SLOP) { clearTimeout(timer); g = null; return; } else return;
    }
    if (g.mode === 'swipe') { g.pos = clamp(g.base + dx, -REVEAL - 24, 0); slide(g.sec, g.pos, false); }
  });

  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    clearTimeout(timer);
    const cancelled = e.type === 'pointercancel';
    if (g.mode === 'drag') { drop(cancelled); return; }
    if (g.mode === 'swipe') {
      const speed = (e.clientX - g.x) / Math.max(1, e.timeStamp - g.at);
      const open = cancelled ? g.base < 0 : speed < -0.4 || (speed < 0.4 && g.pos < -REVEAL / 2);
      eatClick();
      if (open) { shown = g.sec; slide(shown, -REVEAL); onUsed(); } else { shown = g.sec; hide(); }
    } else if (g.base && !cancelled) { hide(); eatClick(); }
    g = null;
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
  document.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
  view.addEventListener('contextmenu', (e) => { if (e.target.closest('.ex-head')) e.preventDefault(); });

  function lift() {
    const { sec } = g;
    document.activeElement?.blur?.();
    const was = sec.getBoundingClientRect().top;
    view.classList.add('sorting'); // folds open cards
    view.scrollTop += sec.getBoundingClientRect().top - was;
    const secs = [...view.querySelectorAll('.ex')], top0 = view.getBoundingClientRect().top;
    const box = secs.map((s) => ({ top: s.getBoundingClientRect().top - top0 + view.scrollTop, h: s.offsetHeight }));
    const from = secs.indexOf(sec);
    Object.assign(g, { mode: 'drag', header: parseFloat(getComputedStyle(view).scrollPaddingTop) || 0, secs, box, from, to: from, now: g.y, grab: clamp(g.y - sec.getBoundingClientRect().top, 0, box[from].h) });
    try { sec.setPointerCapture(g.id); } catch { /* finger already gone */ }
    sec.classList.add('lifted');
    onUsed();
    requestAnimationFrame(frame);
  }

  function frame() {
    if (g?.mode !== 'drag') return;
    if (!g.moved) { g.sec.style.transform = 'scale(1.03)'; requestAnimationFrame(frame); return; }
    const { sec, secs, box, from, grab, now } = g, v = view.getBoundingClientRect(), h = box[from].h, edge = v.top + g.header + EDGE;
    if (now < edge) view.scrollTop -= Math.ceil((edge - now) / 7);
    else if (now > v.bottom - EDGE) view.scrollTop += Math.ceil((now - v.bottom + EDGE) / 7);
    const last = box.at(-1), y = clamp(now - grab - v.top + view.scrollTop, box[0].top - 10, last.top + last.h - h + 10);
    sec.style.transform = `translateY(${y - box[from].top}px) scale(1.03)`;
    const mid = y + h / 2;
    g.to = box.filter((b, j) => j !== from && b.top + b.h / 2 + (j > from ? -1 : 1) * (h + GAP) / 2 < mid).length;
    secs.forEach((s, j) => {
      if (j === from) return;
      const move = j > from && j <= g.to ? -(h + GAP) : j < from && j >= g.to ? h + GAP : 0;
      s.style.transform = move ? `translateY(${move}px)` : '';
    });
    requestAnimationFrame(frame);
  }

  function drop(cancelled) {
    const { sec, box, from } = g, to = cancelled ? from : g.to;
    g.mode = 'settle';
    eatClick();
    const target = to > from ? box[to].top + box[to].h - box[from].h : box[to].top;
    sec.classList.add('landing');
    sec.style.transform = `translateY(${target - box[from].top}px)`;
    setTimeout(() => { view.classList.remove('sorting'); g = null; onReorder(from, to); }, 210);
  }

  return {
    /** Call after the cards were drawn again. */
    refresh() {
      clearTimeout(timer); g = null; shown = null; view.classList.remove('sorting');
      // Stops the page from scrolling while a card is held. Only on the titles, so normal scrolling stays fast.
      for (const h of view.querySelectorAll('.ex-head')) h.addEventListener('touchmove', (e) => { if (g?.mode === 'drag') e.preventDefault(); }, { passive: false });
    },
  };
}
