import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * TideRail:
 * Smooth horizontal snap-scroll strip with modern glass navigation controls.
 */
export default function TideRail({ title, subtitle, children, dark = false }) {
  const trackRef = useRef(null);

  const nudge = (delta) => {
    if (!trackRef.current) return;
    trackRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className={`tiderail-wrap ${dark ? 'tiderail-dark' : ''}`}>
      {(title || subtitle) && (
        <div className="tiderail-header">
          <div>
            {title && <div className="tiderail-title">{title}</div>}
            {subtitle && <div className="tiderail-sub">{subtitle}</div>}
          </div>
          <div className="tiderail-controls">
            <button
              type="button"
              className="tiderail-arrow"
              onClick={() => nudge(-300)}
              aria-label="Scroll left"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="tiderail-arrow"
              onClick={() => nudge(300)}
              aria-label="Scroll right"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      <div ref={trackRef} className="tiderail-track">
        {children}
      </div>
    </div>
  );
}
