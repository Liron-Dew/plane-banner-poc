import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './hero-banner.css';

const words = ['WINGS', 'AMBITION', 'FUTURE'];
const timings = { type: 110, erase: 65, hold: 1800, between: 300 };

function nextFrame(frame) {
  const word = words[frame.index];
  if (frame.erasing) {
    if (frame.length > 1) return { ...frame, length: frame.length - 1, delay: timings.erase };
    return { index: (frame.index + 1) % words.length, length: 0, erasing: false, delay: timings.between };
  }

  const length = frame.length + 1;
  const erasing = length === word.length;
  return { ...frame, length, erasing, delay: erasing ? timings.hold : timings.type };
}

export function HeroBannerCopy({ playing = true, titleId }) {
  const line = useRef(null);
  const caret = useRef(null);
  const [frame, setFrame] = useState({ index: 0, length: 0, erasing: false, delay: timings.type });
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [scales, setScales] = useState(() => words.map(() => 1));

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setReduced(preference.matches);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(line.current);
    preference.addEventListener('change', syncPreference);
    syncPreference();
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', syncPreference);
    };
  }, []);

  useEffect(() => {
    const trackVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', trackVisibility);
    return () => document.removeEventListener('visibilitychange', trackVisibility);
  }, []);

  useEffect(() => {
    if (!playing || reduced || !pageVisible || !inView) return;
    const timer = window.setTimeout(() => setFrame(nextFrame), frame.delay);
    return () => window.clearTimeout(timer);
  }, [frame, inView, pageVisible, playing, reduced]);

  useLayoutEffect(() => {
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return;
    const wordLine = line.current;
    const cursor = caret.current;

    function fitWords() {
      const style = getComputedStyle(wordLine);
      const fontSize = parseFloat(style.fontSize);
      const letterSpacing = parseFloat(style.letterSpacing) || 0;
      const gap = parseFloat(style.columnGap) || 0;
      const available = wordLine.clientWidth - cursor.offsetWidth - gap;
      if (available <= 0 || fontSize <= 0) return;

      context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      const fits = words.map((word) => {
        const width = context.measureText(word).width;
        return Math.min(1, (available - word.length * letterSpacing) / width);
      });
      setScales(fits);
    }

    fitWords();
    const observer = new ResizeObserver(fitWords);
    observer.observe(wordLine);
    document.fonts.addEventListener('loadingdone', fitWords);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', fitWords);
    };
  }, []);

  const index = reduced ? 0 : frame.index;
  const text = reduced ? words[0] : words[index].slice(0, frame.length);

  return (
    <div className="hero-banner-copy">
      <h1 className="hero-banner-title" id={titleId} aria-label="Your Wings">
        <span className="hero-banner-title-kicker" aria-hidden="true">YOUR</span>
        <strong className="hero-banner-title-line" ref={line} aria-hidden="true">
          <span className="hero-banner-title-word" style={{ '--hero-banner-word-scale': scales[index] }}>{text}</span>
          <i className="hero-banner-title-caret" ref={caret} />
        </strong>
      </h1>
      <div className="hero-banner-details">
        <p>Build your future in aviation with quality pilot training, expert guidance and a student focused learning experience at Vestta Aerospace.</p>
        <a className="pill pill-wide" href="#contact">Register</a>
      </div>
    </div>
  );
}
