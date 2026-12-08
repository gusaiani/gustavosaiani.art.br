import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";

// Touch-device painting viewer. The current painting sits in the middle and a
// narrow strip of the previous and next paintings shows at the screen edges.
// Swiping left or right anywhere on the page drags the whole strip with the
// finger; releasing past
// the threshold slides the neighbor to the center and then navigates to it.
//
// Layout is rigid (constant GAP between paintings), so the position of every
// painting at the end of the slide animation is exactly where the next page
// renders it. That makes the route change invisible.

const PEEK = 20; // visible width of a neighbor when the current painting fills the width
const GAP = 12; // space between paintings
const DURATION = 280; // ms, release animation
const DISTANCE_THRESHOLD = 0.2; // fraction of viewport width
const VELOCITY_THRESHOLD = 0.35; // px/ms
const AXIS_LOCK = 8; // px of movement before deciding horizontal vs vertical
const VERTICAL_CHROME = 200; // header, caption and nav below the image
const SLOT_MARGIN = 16; // breathing room above and below when filling a slot

function useViewport() {
  const read = () => ({
    w: document.documentElement.clientWidth || window.innerWidth,
    h: window.innerHeight,
  });
  const [vp, setVp] = useState(read);

  useEffect(() => {
    // Mobile browsers resize the viewport height when the URL bar shows or
    // hides. Only take a new height when the width changes (rotation), so
    // the painting does not jump while the page scrolls.
    const onResize = () => {
      setVp(prev => {
        const next = read();
        return next.w === prev.w ? prev : next;
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return vp;
}

// Height of the element the stage sits in. Used when the page locks the
// caption to the bottom and the painting fills the space left between it and
// the header (fillParent). That slot is sized by flexbox, not by the stage,
// so measuring it cannot feed back into the stage's own height.
function useParentHeight(ref, enabled) {
  const [height, setHeight] = useState(null);
  useLayoutEffect(() => {
    const parent = enabled && ref.current && ref.current.parentElement;
    if (!parent) {
      setHeight(null);
      return;
    }
    const measure = () => setHeight(parent.clientHeight);
    measure();
    if (!window.ResizeObserver) {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [ref, enabled]);
  return height;
}

function SwipeStage({ prev, current, next, srcFor, onNavigate, fillParent = false }) {
  const vp = useViewport();
  const stageRef = useRef(null);
  const slotH = useParentHeight(stageRef, fillParent);
  const [ratios, setRatios] = useState({});
  const [offset, setOffset] = useState({ dx: 0, animating: false });
  const gesture = useRef(null);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const hasNeighbors = Boolean(prev && next);

  // Aspect ratio from the loaded file; the catalogued size in cm until then.
  const ratioOf = img => ratios[img.slug] || img.width / img.height;

  const maxW = Math.max(vp.w - 2 * (PEEK + GAP), 100);
  const maxH = slotH ? Math.max(slotH - SLOT_MARGIN, 100) : Math.max(vp.h - VERTICAL_CHROME, 200);
  const sizeOf = img => {
    const r = ratioOf(img);
    const w = Math.min(maxW, maxH * r);
    return { w, h: w / r };
  };

  const cur = sizeOf(current);
  const curLeft = (vp.w - cur.w) / 2;
  const prevSize = hasNeighbors ? sizeOf(prev) : null;
  const nextSize = hasNeighbors ? sizeOf(next) : null;

  // Translation that brings each neighbor to the center.
  const toPrev = hasNeighbors ? cur.w / 2 + GAP + prevSize.w / 2 : 0;
  const toNext = hasNeighbors ? -(cur.w / 2 + GAP + nextSize.w / 2) : 0;

  // Stage height follows the swipe, from the current painting's height to
  // the incoming one's, so there is no jump when the route changes.
  const { dx } = offset;
  let stageH = cur.h;
  if (dx > 0 && toPrev) stageH += (prevSize.h - cur.h) * Math.min(dx / toPrev, 1);
  if (dx < 0 && toNext) stageH += (nextSize.h - cur.h) * Math.min(dx / toNext, 1);

  const slides = [{ img: current, size: cur, left: curLeft, role: "current" }];
  if (hasNeighbors) {
    slides.unshift({ img: prev, size: prevSize, left: curLeft - GAP - prevSize.w, role: "prev" });
    slides.push({ img: next, size: nextSize, left: curLeft + cur.w + GAP, role: "next" });
  }

  const settle = useCallback(
    (target, slug) => {
      setOffset({ dx: target, animating: true });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        // Both updates land in the same render: the new page centers the
        // incoming painting exactly where the animation left it.
        if (slug) onNavigate(slug);
        setOffset({ dx: 0, animating: false });
      }, DURATION);
    },
    [onNavigate]
  );

  const onTouchStart = e => {
    if (!hasNeighbors || offset.animating || e.touches.length > 1) {
      gesture.current = null;
      return;
    }
    const t = e.touches[0];
    gesture.current = { x0: t.clientX, y0: t.clientY, axis: null, lastX: t.clientX, lastT: e.timeStamp, v: 0 };
  };

  const onTouchMove = e => {
    const g = gesture.current;
    if (!g) return;
    if (e.touches.length > 1) {
      // Pinch: give the gesture back to the browser.
      gesture.current = null;
      setOffset({ dx: 0, animating: false });
      return;
    }
    const t = e.touches[0];
    const mx = t.clientX - g.x0;
    const my = t.clientY - g.y0;
    if (!g.axis) {
      if (Math.abs(mx) < AXIS_LOCK && Math.abs(my) < AXIS_LOCK) return;
      g.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
    }
    if (g.axis !== "x") return;
    const dt = e.timeStamp - g.lastT;
    if (dt > 0) g.v = (t.clientX - g.lastX) / dt;
    g.lastX = t.clientX;
    g.lastT = e.timeStamp;
    setOffset({ dx: mx, animating: false });
  };

  const onTouchEnd = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.axis !== "x") return;
    const pastDistance = Math.abs(dx) > vp.w * DISTANCE_THRESHOLD;
    const flick = Math.abs(g.v) > VELOCITY_THRESHOLD && Math.sign(g.v) === Math.sign(dx);
    if (dx > 0 && (pastDistance || flick)) settle(toPrev, prev.slug);
    else if (dx < 0 && (pastDistance || flick)) settle(toNext, next.slug);
    else settle(0, null);
  };

  // Listen on the document so a swipe works anywhere on the page, not only
  // on the painting. The ref keeps the listeners on the latest render.
  const handlers = useRef();
  handlers.current = { onTouchStart, onTouchMove, onTouchEnd };
  useEffect(() => {
    const opts = { passive: true };
    const start = e => handlers.current.onTouchStart(e);
    const move = e => handlers.current.onTouchMove(e);
    const end = e => handlers.current.onTouchEnd(e);
    document.addEventListener("touchstart", start, opts);
    document.addEventListener("touchmove", move, opts);
    document.addEventListener("touchend", end, opts);
    document.addEventListener("touchcancel", end, opts);
    return () => {
      document.removeEventListener("touchstart", start, opts);
      document.removeEventListener("touchmove", move, opts);
      document.removeEventListener("touchend", end, opts);
      document.removeEventListener("touchcancel", end, opts);
    };
  }, []);

  const transition = offset.animating
    ? `transform ${DURATION}ms cubic-bezier(0.22, 0.61, 0.36, 1)`
    : "none";

  return (
    <div
      ref={stageRef}
      className="swipe-stage"
      style={{
        height: stageH,
        transition: offset.animating ? `height ${DURATION}ms cubic-bezier(0.22, 0.61, 0.36, 1)` : "none",
      }}
    >
      <div className="swipe-track" style={{ transform: `translate3d(${dx}px, 0, 0)`, transition }}>
        {slides.map(({ img, size, left, role }) => (
          <img
            // Keyed by slug so the incoming painting keeps its DOM node (and
            // decoded image) across the route change. With two paintings
            // prev and next are the same work, hence the suffix.
            key={role === "next" && prev && prev.slug === next.slug ? `${img.slug}#next` : img.slug}
            alt={role === "current" ? img.name : ""}
            aria-hidden={role === "current" ? undefined : true}
            src={srcFor(img)}
            className="swipe-slide"
            draggable={false}
            onLoad={e => {
              const { naturalWidth: nw, naturalHeight: nh } = e.target;
              if (nw && nh) setRatios(r => (r[img.slug] ? r : { ...r, [img.slug]: nw / nh }));
            }}
            style={{
              left,
              top: `calc(50% - ${size.h / 2}px)`,
              width: size.w,
              height: size.h,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export default SwipeStage;
