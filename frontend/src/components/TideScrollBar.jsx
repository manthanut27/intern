import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * TideScrollBar:
 * Fluid scroll-progress tide wave fixed to the top edge plus a glassmorphic
 * scroll-to-top pill once the user scrolls down.
 */
export default function TideScrollBar({ containerRef = null }) {
  const [scrollState, setScrollState] = useState({ progress: 0, showTop: false });

  useEffect(() => {
    const target = containerRef?.current || window;

    const handleScroll = () => {
      const scrollTop = containerRef?.current
        ? containerRef.current.scrollTop
        : window.scrollY || document.documentElement.scrollTop || 0;
      const scrollHeight = containerRef?.current
        ? containerRef.current.scrollHeight - containerRef.current.clientHeight
        : document.documentElement.scrollHeight - window.innerHeight;

      const pct = scrollHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / scrollHeight) * 100)) : 0;
      setScrollState({
        progress: Number(pct.toFixed(1)),
        showTop: scrollTop > 220,
      });
    };

    const rafId = requestAnimationFrame(handleScroll);
    target.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      target.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [containerRef]);

  const scrollToTop = () => {
    if (containerRef?.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <>
      <div className="tidescroll-track" aria-hidden="true">
        <div className="tidescroll-wave" style={{ width: `${scrollState.progress}%` }} />
      </div>

      {scrollState.showTop && (
        <button
          type="button"
          className="tidescroll-top-btn"
          onClick={scrollToTop}
          aria-label="Scroll back to top"
          title="Back to top"
        >
          <ArrowUp size={16} />
          <span className="mono">{Math.round(scrollState.progress)}%</span>
        </button>
      )}
    </>
  );
}
