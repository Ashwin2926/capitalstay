import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Grid2x2, X } from "lucide-react";
import type { StayImage } from "../../lib/stays/api";

interface Props {
  images: StayImage[];
  name: string;
}

export default function Gallery({ images, name }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const [railIndex, setRailIndex] = useState(0);
  const alt = (i: number) => images[i]?.caption || `${name}, photo ${i + 1} of ${images.length}`;

  if (images.length === 0) {
    return <div className="aspect-[16/9] rounded-3xl bg-slate-200" aria-hidden="true" />;
  }

  return (
    <>
      {/* Phones: swipe rail with counter */}
      <div className="relative -mx-4 md:hidden">
        <div
          ref={railRef}
          onScroll={() => {
            const el = railRef.current;
            if (el) setRailIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="no-scrollbar flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto"
          aria-label={`${name} photos`}
          role="region"
        >
          {images.map((img, i) => (
            <button key={`${i}-${img.url}`} type="button" onClick={() => setOpen(i)} className="h-full w-full shrink-0 snap-center" aria-label={`Open photo ${i + 1} full screen`}>
              <img src={img.url} alt={alt(i)} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} decoding="async" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <span className="pointer-events-none absolute bottom-3 right-4 rounded-full bg-slate-900/75 px-3 py-1 text-xs font-semibold text-white">
          {railIndex + 1} / {images.length}
        </span>
      </div>

      {/* Desktop: mosaic of 5 */}
      <div className="relative hidden h-[min(62vh,560px)] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-3xl md:grid">
        {images.slice(0, 5).map((img, i) => (
          <button
            key={`${i}-${img.url}`}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`Open photo ${i + 1} full screen`}
            className={`group relative overflow-hidden bg-slate-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-600 ${
              i === 0 ? "col-span-2 row-span-2" : ""
            } ${images.length < 5 && i === images.length - 1 ? "col-span-2" : ""}`}
          >
            <img
              src={img.url}
              alt={alt(i)}
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : "auto"}
              decoding="async"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] group-hover:brightness-95 motion-reduce:transition-none"
            />
          </button>
        ))}
        {images.length > 5 && (
          <button
            type="button"
            onClick={() => setOpen(0)}
            className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-lg ring-1 ring-slate-900/10 transition hover:bg-slate-50"
          >
            <Grid2x2 className="h-4 w-4" aria-hidden="true" /> Show all {images.length} photos
          </button>
        )}
      </div>

      {open !== null && <Lightbox images={images} start={open} alt={alt} onClose={() => setOpen(null)} />}
    </>
  );
}

function Lightbox({ images, start, alt, onClose }: { images: StayImage[]; start: number; alt: (i: number) => string; onClose: () => void }) {
  const [i, setI] = useState(start);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const prev = useCallback(() => setI((n) => (n - 1 + images.length) % images.length), [images.length]);
  const next = useCallback(() => setI((n) => (n + 1) % images.length), [images.length]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [onClose, prev, next]);

  // Preload neighbours so swiping feels instant.
  useEffect(() => {
    [i + 1, i - 1].forEach((n) => {
      const img = images[(n + images.length) % images.length];
      if (img) new Image().src = img.url;
    });
  }, [i, images]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-[10050] flex flex-col bg-slate-950/97 text-white">
      <div className="flex items-center justify-between px-4 py-3 md:px-6">
        <span className="text-sm font-medium text-white/80" aria-live="polite">{i + 1} / {images.length}</span>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close photo viewer" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-6 md:px-20"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 40) (dx > 0 ? prev : next)();
          touchX.current = null;
        }}
      >
        <img key={images[i].url} src={images[i].url} alt={alt(i)} className="max-h-full max-w-full rounded-lg object-contain" />
        <button type="button" onClick={prev} aria-label="Previous photo" className="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button type="button" onClick={next} aria-label="Next photo" className="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex">
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
