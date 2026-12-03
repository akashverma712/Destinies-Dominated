
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import novel from "./novel.json";
import { site } from "./config.js";

const THEMES = [
  { id: "paper", label: "Paper" },
  { id: "sepia", label: "Sepia" },
  { id: "night", label: "Night" },
];

const SIZES = [15, 16, 17, 18, 20];

const load = (k, fb) => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? fb : JSON.parse(v);
  } catch {
    return fb;
  }
};

const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

export default function App() {
  const [theme, setTheme] = useState(() => load("dd-theme", "paper"));
  const [size, setSize] = useState(() => load("dd-size", 2));
  const [col, setCol] = useState(0);

  const [m, setM] = useState({
    cols: 2,
    gap: 96,
    w: 0,
    total: 2,
    chapters: [],
  });

  const [showQR, setShowQR] = useState(true);
  const [flipping, setFlipping] = useState(false);
  const [flipDirection, setFlipDirection] = useState("next");

  const viewRef = useRef(null);
  const pagesRef = useRef(null);
  const colRef = useRef(0);
  const totalRef = useRef(0);
  const restored = useRef(false);
  const flipTimer = useRef(null);
  const wheelLocked = useRef(false);
  const touch = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    save("dd-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--fs",
      SIZES[size] + "px"
    );
    save("dd-size", size);
  }, [size]);

  const measure = useCallback(() => {
    const el = pagesRef.current;
    const vp = viewRef.current;

    if (!el || !vp) return;

    const cols = window.innerWidth < 820 ? 1 : 2;
    const gap = cols === 2 ? 96 : 0;
    const w = el.clientWidth;

    el.style.setProperty("--ph", el.clientHeight + "px");

    const colW = (w - gap * (cols - 1)) / cols;

    const total = Math.max(
      cols,
      Math.round((el.scrollWidth + gap) / (colW + gap))
    );

    const chapters = [
      ...el.querySelectorAll("[data-ch]"),
    ].map((c) => ({
      id: c.dataset.ch,
      label: c.dataset.label,
      col: Math.round(c.offsetLeft / (colW + gap)),
    }));

    setM({ cols, gap, w, total, chapters });

    const snap = (c) =>
      Math.max(
        0,
        Math.min(total - 1, Math.floor(c / cols) * cols)
      );

    let next;

    if (!restored.current) {
      next = snap(load("dd-col", 0));
      restored.current = true;
    } else if (
      totalRef.current &&
      totalRef.current !== total
    ) {
      next = snap(
        Math.round(
          (colRef.current / totalRef.current) * total
        )
      );
    } else {
      next = snap(colRef.current);
    }

    totalRef.current = total;
    colRef.current = next;
    setCol(next);
  }, []);

  useLayoutEffect(() => {
    measure();

    const ro = new ResizeObserver(measure);

    if (viewRef.current) {
      ro.observe(viewRef.current);
    }

    document.fonts?.ready.then(measure);

    return () => ro.disconnect();
  }, [measure, size]);

  const goTo = useCallback(
    (c, direction) => {
      const next = Math.max(
        0,
        Math.min(
          m.total - 1,
          Math.floor(c / m.cols) * m.cols
        )
      );

      if (next === colRef.current || flipping) return;

      setFlipDirection(
        direction || (next > colRef.current ? "next" : "prev")
      );

      setFlipping(true);

      flipTimer.current = setTimeout(() => {
        colRef.current = next;
        setCol(next);
        save("dd-col", next);

        requestAnimationFrame(() => {
          setFlipping(false);
        });
      }, 320);
    },
    [m.total, m.cols, flipping]
  );

  const next = useCallback(() => {
    goTo(col + m.cols, "next");
  }, [goTo, col, m.cols]);

  const prev = useCallback(() => {
    goTo(col - m.cols, "prev");
  }, [goTo, col, m.cols]);

  useEffect(() => {
    return () => clearTimeout(flipTimer.current);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (
        ["SELECT", "INPUT", "TEXTAREA"].includes(
          e.target.tagName
        )
      ) return;

      if (
        e.key === "ArrowRight" ||
        e.key === "PageDown" ||
        e.key === " "
      ) {
        e.preventDefault();
        next();
      }

      if (
        e.key === "ArrowLeft" ||
        e.key === "PageUp"
      ) {
        e.preventDefault();
        prev();
      }
    };

    window.addEventListener("keydown", onKey);

    return () =>
      window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  useEffect(() => {
    const vp = viewRef.current;
    if (!vp) return;

    const onWheel = (e) => {
      e.preventDefault();

      if (
        wheelLocked.current ||
        Math.abs(e.deltaY) + Math.abs(e.deltaX) < 20
      ) return;

      wheelLocked.current = true;

      setTimeout(() => {
        wheelLocked.current = false;
      }, 500);

      (e.deltaY + e.deltaX > 0 ? next : prev)();
    };

    vp.addEventListener("wheel", onWheel, {
      passive: false,
    });

    return () =>
      vp.removeEventListener("wheel", onWheel);
  }, [next, prev]);

  const onTouchStart = (e) => {
    touch.current = e.touches[0].clientX;
  };

  const onTouchEnd = (e) => {
    if (touch.current === null) return;

    const dx =
      e.changedTouches[0].clientX - touch.current;

    touch.current = null;

    if (Math.abs(dx) > 50) {
      (dx < 0 ? next : prev)();
    }
  };

  const shift = m.w
    ? (col / m.cols) * (m.w + m.gap)
    : 0;

  const last = Math.min(col + m.cols, m.total);

  const pageLabel =
    m.cols === 2 && last > col + 1
      ? `${col + 1}–${last}`
      : `${col + 1}`;

  const currentChapter = [...m.chapters]
    .reverse()
    .find((c) => c.col <= col + m.cols - 1);

  return (
    <div className="app">

      <header className="top">
        <div className="top__brand" />

        <div className="top__tools">

          <button
            className="qr-toggle"
            onClick={() => setShowQR((v) => !v)}
            aria-label={showQR ? "Hide support QR code" : "Show support QR code"}
            aria-pressed={showQR}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z" />
              <path d="M5 5h3v3H5zM16 5h3v3h-3zM5 16h3v3H5zM14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z" />
            </svg>
          </button>

          <select
            aria-label="Jump to chapter"
            value={currentChapter?.id ?? ""}
            onChange={(e) => {
              const c = m.chapters.find(
                (x) => x.id === e.target.value
              );
              if (c) goTo(c.col);
            }}
          >
            <option value="" disabled>Contents</option>
            {m.chapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => setSize((s) => Math.max(0, s - 1))}
            disabled={size === 0}
            aria-label="Smaller text"
          >
            A−
          </button>

          <button
            onClick={() => setSize((s) => Math.min(SIZES.length - 1, s + 1))}
            disabled={size === SIZES.length - 1}
            aria-label="Larger text"
          >
            A+
          </button>

          <select
            aria-label="Page colour"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          >
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

        </div>
      </header>

      <main className="stage">
        <div
          className={
            "book" +
            (m.cols === 2 ? " book--spread" : "") +
            (flipping ? ` book--flipping book--${flipDirection}` : "")
          }
          ref={viewRef}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >

          <div className="book__inner">

            <div
              className="pages"
              ref={pagesRef}
              style={{
                columnCount: m.cols,
                columnGap: m.gap + "px",
                transform: `translateX(${-shift}px)`,
              }}
            >

              {/* PAGE 1: TITLE PAGE */}
              <section className="titlepage">

                <p className="titlepage__edition">
                  A NOVEL
                </p>

                <h1>Destinies Dominated</h1>

                <p className="titlepage__part">
                  PART I
                </p>

                <p className="titlepage__name">
                  KARTIK
                </p>

                <p className="titlepage__byline">
                  A NOVEL BY AKASH VERMA
                </p>

              </section>

              {/* PAGE 2: OPENING QUOTE */}
              <section className="epigraph">

                <div className="epigraph__ornament">
                  ❦
                </div>

                <div className="epigraph__content">
                  {novel.epigraph.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>

              </section>

              {/* PAGE 3 ONWARDS: CHAPTERS */}
              {novel.chapters.map((c, i) => (
                <section
                  key={i}
                  className="chapter"
                  data-ch={`ch-${i}`}
                  data-label={c.label}
                >

                  <h2>{c.label}</h2>

                  {c.subtitle && (
                    <p className="chapter__sub">
                      {c.subtitle}
                    </p>
                  )}

                  <div className="chapter__divider">
                    ❧
                  </div>

                  {c.paragraphs.map((p, j) => (
                    <p
                      key={j}
                      className={j === 0 ? "first" : ""}
                    >
                      {p}
                    </p>
                  ))}

                </section>
              ))}

            </div>
          </div>

          <div className="book__page-shadow" />

        </div>
      </main>

      <footer className="bottom">

        <div className="bottom__left">

          {showQR && (
            <div className="qr-widget">

              <div className="qr-widget__header">
                <button
                  onClick={() => setShowQR(false)}
                  aria-label="Hide QR code"
                >
                  ×
                </button>
              </div>

              <img
                src={import.meta.env.BASE_URL + site.qrFile}
                alt={`Payment QR code for ${site.author}`}
              />

              <p>{site.supportText}</p>

              {site.upiId && (
                <div className="qr-widget__upi">
                  UPI: {site.upiId}
                </div>
              )}

            </div>
          )}

        </div>

        <div className="bottom__nav">

          <button
            onClick={prev}
            disabled={col === 0 || flipping}
            aria-label="Previous pages"
          >
            ‹
          </button>

          <span className="bottom__count">
            {pageLabel} / {m.total}
          </span>

          <button
            onClick={next}
            disabled={col + m.cols >= m.total || flipping}
            aria-label="Next pages"
          >
            ›
          </button>

        </div>

      </footer>

    </div>
  );
}
