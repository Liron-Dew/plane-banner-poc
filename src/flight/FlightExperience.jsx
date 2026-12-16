import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { chapters } from './flightPlan.js';
import { asset } from '../SiteShell.jsx';
import { HeroBannerCopy } from '../HeroBannerCopy.jsx';
import { DepartureLoader } from '../departure/DepartureLoader.jsx';
import sky from '../media/images/hero-bg.webp';
import './flight.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const details = [
  { name: 'Cockpit', description: 'Glazing wraps around the cockpit for a view across the nose.', angle: -.75 },
  { name: 'Wing', description: 'The high wing is braced by a diagonal strut on each side.', angle: .62 },
  { name: 'Propeller', description: 'A two-blade propeller spins ahead of the rounded nose.', angle: -.92 },
];

function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const FlightCanvas = lazy(() => import('./FlightCanvas.jsx'));

class CanvasBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const bounded = (angle) => Math.max(-1.4, Math.min(.75, angle));

export default function FlightExperience() {
  const sequence = useRef(null);
  const stage = useRef(null);
  const openInspection = useRef(null);
  const closeInspectionButton = useRef(null);
  const progressBar = useRef(null);
  const currentChapter = useRef(0);
  const drag = useRef(null);
  const input = useRef({ progress: 0, pointerX: 0, pointerY: 0, inspect: 0 });

  const compact = useMedia('(max-width: 719px)');
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)');
  const [chapter, setChapter] = useState(0);
  const [visible, setVisible] = useState(true);
  const [status, setStatus] = useState('loading');
  const [skyReady, setSkyReady] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [detail, setDetail] = useState(null);

  const running = !reducedMotion && status !== 'unavailable';
  const ready = running && status === 'ready' && skyReady;
  const loading = running && !ready;
  const opening = !running || chapter === 0;
  const shot = chapters[opening ? 0 : chapter];
  const onReady = useCallback(() => setStatus('ready'), []);
  const onUnavailable = useCallback(() => setStatus('unavailable'), []);
  const onFlightProgress = useCallback((progress) => {
    const next = Math.max(0, chapters.findLastIndex(({ at }) => progress >= at));
    if (currentChapter.current === next) return;
    currentChapter.current = next;
    setChapter(next);
    setInspecting(false);
    setDetail(null);
    input.current.inspect = 0;
    drag.current = null;
  }, []);

  useEffect(() => {
    if (!running || skyReady) return;
    let active = true;
    const image = new Image();
    image.src = sky;
    image.decode().catch(() => {}).then(() => { if (active) setSkyReady(true); });
    return () => { active = false; };
  }, [running, skyReady]);

  useEffect(() => {
    if (!reducedMotion) return;
    setStatus((previous) => previous === 'ready' ? 'loading' : previous);
    setChapter(0);
    setInspecting(false);
    setDetail(null);
    input.current.inspect = 0;
  }, [reducedMotion]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useGSAP(() => {
    if (!ready) return;
    const viewport = stage.current;
    const indicator = progressBar.current;
    const syncFlight = ({ progress }) => {
      if (progress > .93 || input.current.progress > .93) {
        viewport.style.setProperty('--flight-clearing', Math.max(0, (progress - .93) / .07).toFixed(3));
      }
      input.current.progress = progress;
      indicator.value = progress;
    };
    ScrollTrigger.create({
      trigger: sequence.current,
      start: 'top top',
      end: () => '+=' + (sequence.current.offsetHeight - viewport.offsetHeight),
      onRefresh: syncFlight,
      onUpdate: syncFlight,
    });
    return () => {
      currentChapter.current = 0;
      input.current.progress = 0;
      viewport.style.removeProperty('--flight-clearing');
    };
  }, { scope: sequence, dependencies: [ready], revertOnUpdate: true });

  useEffect(() => {
    if (inspecting) closeInspectionButton.current?.focus({ preventScroll: true });
  }, [inspecting]);

  function moveCamera(event) {
    if (!ready || event.pointerType === 'touch' || inspecting) return;
    const rect = event.currentTarget.getBoundingClientRect();
    input.current.pointerX = (event.clientX - rect.left) * 2 / rect.width - 1;
    input.current.pointerY = 1 - (event.clientY - rect.top) * 2 / rect.height;
  }

  function startInspection() {
    setInspecting(true);
    input.current.pointerX = 0;
    input.current.pointerY = 0;
  }

  function closeInspection() {
    setInspecting(false);
    setDetail(null);
    input.current.inspect = 0;
    drag.current = null;
    requestAnimationFrame(() => openInspection.current?.focus({ preventScroll: true }));
  }

  function turnAircraft(angle) {
    input.current.inspect = bounded(angle);
  }

  return (
    <section
      className={'flight2' + (running ? '' : ' flight2--static')}
      ref={sequence}
      id="fleet"
      aria-labelledby="vestta-flight-title"
      data-chapter={running ? chapter + 1 : 1}
    >
      {(loading || !opening) && <h1 className="flight2-visually-hidden" id="vestta-flight-title">Flight training at Vestta Aerospace</h1>}
      <div
        className={'flight2-stage' + (ready ? ' flight2-stage--ready' : '')}
        data-copy-side={shot.side || 'left'}
        ref={stage}
        onPointerMove={moveCamera}
        onPointerLeave={() => { input.current.pointerX = 0; input.current.pointerY = 0; }}
        onKeyDown={(event) => {
          if (!inspecting) return;
          if (event.key === 'Escape') closeInspection();
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            turnAircraft(input.current.inspect + (event.key === 'ArrowLeft' ? -.2 : .2));
          }
        }}
      >
        <div className="flight2-sky" aria-hidden="true" />
        {!running && <img className="flight2-poster" src={asset('hero_plane-2.webp')} alt="" width="1089" height="428" />}

        {running && (
          <div className="flight2-canvas" aria-hidden="true">
            <CanvasBoundary onUnavailable={onUnavailable}>
              <Suspense fallback={null}>
                <FlightCanvas input={input} compact={compact} visible={visible} onReady={onReady} onUnavailable={onUnavailable} onFlightProgress={onFlightProgress} />
              </Suspense>
            </CanvasBoundary>
          </div>
        )}

        <div className="flight2-cloud-wipe" aria-hidden="true" />

        {inspecting && ready && chapter === 3 && (
          <div
            className="flight2-drag-area"
            aria-hidden="true"
            onPointerDown={(event) => {
              if (event.button !== 0 || drag.current) return;
              drag.current = { id: event.pointerId, x: event.clientX, angle: input.current.inspect };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (!start || start.id !== event.pointerId) return;
              turnAircraft(start.angle + (event.clientX - start.x) * .011);
            }}
            onLostPointerCapture={() => { drag.current = null; }}
          />
        )}

        <div className="flight2-content" hidden={loading}>
          {opening ? (
            <div className="flight2-copy flight2-copy--banner" key={shot.label}>
              {!loading && <HeroBannerCopy titleId="vestta-flight-title" playing={visible} />}
              {!running && <p className="flight2-static-details">Single engine · High wing · Fixed landing gear</p>}
            </div>
          ) : (
            <div className="flight2-copy" key={shot.label}>
              <p className="hero-banner-title-kicker flight2-kicker">{shot.label}</p>
              <h2 className="hero-banner-title flight2-chapter-title">{shot.title}</h2>
              <div className="hero-banner-details flight2-chapter-details"><p>{shot.copy}</p></div>
              {chapter === 5 && <a className="pill pill-wide flight2-register" href="#contact">Register</a>}
              {chapter === 3 && ready && (
                inspecting ? (
                  <div className="flight2-inspection" aria-label="Aircraft inspection">
                    <div className="flight2-detail-tabs">
                      {details.map((part) => (
                        <button type="button" key={part.name} aria-pressed={detail === part.name} onClick={() => {
                          setDetail(part.name);
                          turnAircraft(part.angle);
                        }}>{part.name}</button>
                      ))}
                    </div>
                    <p aria-live="polite">{details.find((part) => part.name === detail)?.description || 'Drag the aircraft or use the arrow keys to rotate it.'}</p>
                    <button type="button" className="flight2-text-button" ref={closeInspectionButton} onClick={closeInspection}>Close inspection</button>
                  </div>
                ) : <button type="button" className="pill flight2-register" ref={openInspection} onClick={startInspection}>Inspect aircraft</button>
              )}
            </div>
          )}
        </div>

        {ready && <progress className="flight2-progress" ref={progressBar} max={1} value={0} aria-label="Flight progress" />}
        {loading && <div className="flight2-loading"><DepartureLoader /></div>}
      </div>
    </section>
  );
}
