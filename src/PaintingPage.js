import React, { useState, useRef, useCallback, useEffect } from "react";
import { Link, useParams, useHistory } from "react-router-dom";
import images from "./data/images";
import SwipeStage from "./SwipeStage";

const S3_BASE = "https://s3-sa-east-1.amazonaws.com/gustavosaiani.com";
const ZOOM = 2.5;
const LENS_SIZE = 320;
const TOUCH_QUERY = "(hover: none) and (pointer: coarse)";
const PORTRAIT_QUERY = `${TOUCH_QUERY} and (orientation: portrait)`;

const visible = images.data
  .filter(img => img.visible)
  .sort((a, b) => a.position - b.position);

const largeSrcFor = img => `${S3_BASE}/large/${img.filename}`;

function useMediaQuery(query) {
  const get = () => (window.matchMedia ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    // addListener: Safari < 14 has no addEventListener on MediaQueryList.
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, [query]);
  return matches;
}

function PaintingPage() {
  const { slug } = useParams();
  const history = useHistory();
  const isTouch = useMediaQuery(TOUCH_QUERY);
  // Phones held upright: caption and prev/next links are locked to the
  // bottom and the painting is centered in the space above them.
  const isLocked = useMediaQuery(PORTRAIT_QUERY);
  const image = images.data.find(img => img.slug === slug);
  const imgRef = useRef(null);
  const [lens, setLens] = useState({ active: false, x: 0, y: 0, bgX: 0, bgY: 0 });

  const handleMouseMove = useCallback(e => {
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Position lens centered on cursor
    const lensLeft = e.clientX - LENS_SIZE / 2;
    const lensTop = e.clientY - LENS_SIZE / 2;

    // Background position for zoomed image
    const bgX = -(x * ZOOM - LENS_SIZE / 2);
    const bgY = -(y * ZOOM - LENS_SIZE / 2);

    setLens({
      active: true,
      left: lensLeft,
      top: lensTop,
      bgX,
      bgY,
      imgWidth: rect.width * ZOOM,
      imgHeight: rect.height * ZOOM,
    });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setLens(prev => ({ ...prev, active: false }));
  }, []);

  useEffect(() => {
    document.title = image ? `${image.name} · Gustavo Saiani` : "Gustavo Saiani";
  }, [image]);

  // Prev/next wrap around: the first work's previous is the last one.
  const n = visible.length;
  const currentIndex = visible.findIndex(img => img.slug === slug);
  const hasNeighbors = currentIndex !== -1 && n > 1;
  const prev = hasNeighbors ? visible[(currentIndex - 1 + n) % n] : null;
  const next = hasNeighbors ? visible[(currentIndex + 1) % n] : null;

  // Warm the cache two steps out so the strip that appears after a swipe
  // is already loaded.
  useEffect(() => {
    if (!isTouch || !hasNeighbors) return;
    [visible[(currentIndex + 2) % n], visible[(currentIndex - 2 + n) % n]].forEach(img => {
      new Image().src = largeSrcFor(img);
    });
  }, [isTouch, hasNeighbors, currentIndex, n]);

  const navigateTo = useCallback(target => history.push(`/work/${target}`), [history]);

  if (!image) {
    return (
      <div className="painting-page">
        <header className="painting-header">
          <Link to="/" className="back-link">Gustavo Saiani</Link>
        </header>
        <p>Work not found.</p>
      </div>
    );
  }

  const largeSrc = largeSrcFor(image);

  return (
    <div
      className={[
        "painting-page",
        isTouch && "painting-page--touch",
        isLocked && "painting-page--locked",
      ].filter(Boolean).join(" ")}
    >
      <header className="painting-header">
        <Link to="/" className="back-link">Gustavo Saiani</Link>
      </header>

      <div className="painting-container">
        {isTouch ? (
          <div className="swipe-slot">
            <SwipeStage
              prev={prev}
              current={image}
              next={next}
              srcFor={largeSrcFor}
              onNavigate={navigateTo}
              fillParent={isLocked}
            />
          </div>
        ) : (
          <div
            className="painting-img-wrapper"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
          >
            <img
              ref={imgRef}
              alt={image.name}
              src={largeSrc}
              className="painting-img"
            />
            {lens.active && (
              <div
                className="magnifier-lens"
                style={{
                  left: lens.left,
                  top: lens.top,
                  width: LENS_SIZE,
                  height: LENS_SIZE,
                  backgroundImage: `url(${largeSrc})`,
                  backgroundPosition: `${lens.bgX}px ${lens.bgY}px`,
                  backgroundSize: `${lens.imgWidth}px ${lens.imgHeight}px`,
                  backgroundRepeat: "no-repeat",
                }}
              />
            )}
          </div>
        )}

        <div className="painting-info">
          <p className="painting-title">
            <b>{image.name}</b>, {image.date}
          </p>
          <p>{image.material}</p>
          <p>{image.height} × {image.width}cm</p>
        </div>

        <nav className="painting-nav">
          {prev ? (
            <Link to={`/work/${prev.slug}`} className="nav-link nav-link--prev" title={prev.name}>
              <span className="nav-arrow">←</span>
              <span className="nav-name">{prev.name}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link to={`/work/${next.slug}`} className="nav-link nav-link--next" title={next.name}>
              <span className="nav-name">{next.name}</span>
              <span className="nav-arrow">→</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </div>
    </div>
  );
}

export default PaintingPage;
