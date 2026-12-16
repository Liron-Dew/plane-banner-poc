import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { asset } from './SiteShell.jsx';
import { HeroBannerCopy } from './HeroBannerCopy.jsx';
import { playFlyby } from './flybySound.js';

gsap.registerPlugin(useGSAP);

const fleet = [
  { file: 'hero_plane-2.webp', name: 'White high-wing trainer', width: 1089, height: 428, pitch: 48 },
  { file: 'hero_plane-1.webp', name: 'Black twin-engine aircraft', width: 1098, height: 366, pitch: 39 },
  { file: 'hero_plane-3.webp', name: 'White and blue twin-engine aircraft', width: 948, height: 497, pitch: 43 },
  { file: 'hero_plane-4.webp', name: 'Blue aircraft', width: 1084, height: 482, pitch: 59 },
  { file: 'hero_plane-5.webp', name: 'White twin-engine aircraft', width: 1085, height: 363, pitch: 37 },
];

const approachScale = .18;
const exitScale = .17;
const edgeClearance = 36;

function flightPath(stage, position) {
  const stageBounds = stage.getBoundingClientRect();
  const aircraftBounds = position.getBoundingClientRect();
  const halfWidth = aircraftBounds.width / 2;
  const center = aircraftBounds.left + halfWidth - stageBounds.left;
  return {
    approachX: stageBounds.width - center + halfWidth * approachScale + edgeClearance,
    exitX: -(center + halfWidth * exitScale + edgeClearance),
    approachY: -stageBounds.height * .085,
    exitY: -stageBounds.height * .11,
  };
}

function CloudBand({ className }) {
  return (
    <div className={className} aria-hidden="true">
      <div className="flight-cloud-track">
        <div className="flight-cloud-tile" />
        <div className="flight-cloud-tile flight-cloud-tile--mirrored" />
        <div className="flight-cloud-tile" />
      </div>
    </div>
  );
}

export function AircraftHero() {
  const frame = useRef(null);
  const aircraft = useRef(null);
  const plates = useRef([]);
  const displayed = useRef(0);
  const handoff = useRef(null);
  const pending = useRef(false);
  const queued = useRef(null);
  const mounted = useRef(false);
  const audio = useRef(null);
  const stopSound = useRef(null);
  const soundCue = useRef(null);
  const [selected, setSelected] = useState(0);
  const [changing, setChanging] = useState(false);
  const [visible, setVisible] = useState(true);
  const [assetFailed, setAssetFailed] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  const playPendingSound = useCallback(() => {
    const cue = soundCue.current;
    if (!cue || audio.current?.state !== 'running' || document.hidden ||
      frame.current?.classList.contains('flight-frame--offscreen')) return;
    soundCue.current = null;
    if (performance.now() - cue.started > 900) return;
    stopSound.current?.();
    stopSound.current = playFlyby(audio.current, cue.pitch);
  }, []);

  const cueSound = useCallback((pitch) => {
    soundCue.current = { pitch, started: performance.now() };
    playPendingSound();
  }, [playPendingSound]);

  useEffect(() => {
    mounted.current = true;
    const viewport = frame.current;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const resumeAudio = () => {
      if (motion.matches || !window.AudioContext?.prototype.createStereoPanner) return;
      try {
        const context = audio.current ??= new AudioContext();
        if (context.state === 'running') {
          playPendingSound();
          return;
        }
        context.resume().then(() => {
          if (mounted.current && audio.current === context) playPendingSound();
        }).catch(() => {});
      } catch {
        // The hero can still animate when audio output is unavailable.
      }
    };
    const syncMotion = () => {
      setReduced(motion.matches);
      if (!motion.matches) resumeAudio();
    };
    let inView = true;
    const syncVisibility = () => {
      const showing = inView && !document.hidden;
      setVisible(showing);
      viewport.classList.toggle('flight-frame--offscreen', !showing);
      if (!showing) {
        soundCue.current = null;
        stopSound.current?.();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncVisibility();
    }, { threshold: .25 });
    observer.observe(viewport);
    motion.addEventListener('change', syncMotion);
    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('click', resumeAudio, true);
    window.addEventListener('keydown', resumeAudio, true);
    resumeAudio();
    return () => {
      mounted.current = false;
      observer.disconnect();
      motion.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', syncVisibility);
      window.removeEventListener('click', resumeAudio, true);
      window.removeEventListener('keydown', resumeAudio, true);
      viewport.classList.remove('flight-frame--offscreen');
      handoff.current?.kill();
      stopSound.current?.();
      audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, [playPendingSound]);

  const choose = useCallback(async function chooseAircraft(index) {
    if (pending.current || handoff.current) {
      queued.current = index;
      return;
    }
    const previous = displayed.current;
    if (index === previous) return;

    function finish() {
      handoff.current = null;
      setChanging(false);
      const next = queued.current;
      queued.current = null;
      if (next !== null) chooseAircraft(next);
    }

    const outgoing = plates.current[previous];
    const incoming = plates.current[index];
    const image = incoming.querySelector('img');
    pending.current = true;
    setChanging(true);
    image.loading = 'eager';
    try {
      await image.decode();
    } catch {
      pending.current = false;
      if (mounted.current) {
        setAssetFailed(true);
        finish();
      }
      return;
    }
    pending.current = false;
    if (!mounted.current) return;

    setAssetFailed(false);
    displayed.current = index;
    setSelected(index);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }

    gsap.killTweensOf([outgoing, incoming]);
    const { approachX, approachY, exitX, exitY } = flightPath(frame.current, aircraft.current.parentElement);
    gsap.set(outgoing, { visibility: 'visible', opacity: gsap.getProperty(outgoing, 'opacity'), zIndex: 1 });
    gsap.set(incoming, {
      x: approachX, y: approachY, xPercent: 0, yPercent: 0,
      scale: approachScale, rotation: -4, autoAlpha: 0,
    });
    const transition = gsap.timeline({
      onComplete: () => {
        gsap.set([outgoing, incoming], { clearProps: 'transform,visibility,opacity,zIndex' });
        finish();
      },
    });
    transition
      .to(outgoing, {
        x: exitX, y: exitY, xPercent: 0, yPercent: 0,
        scale: exitScale, rotation: 6, opacity: .62, duration: 2.4, ease: 'power1.inOut',
      }, 0)
      .to(incoming, { x: 0, y: 0, scale: 1, rotation: 0, duration: 2.75, ease: 'power1.inOut' }, 0)
      .to(incoming, { autoAlpha: .68, duration: .4, ease: 'power1.out' }, 0)
      .to(incoming, { opacity: 1, duration: 1.8, ease: 'sine.inOut' }, .4);
    handoff.current = transition;

    cueSound(fleet[index].pitch);
  }, [cueSound]);

  useEffect(() => {
    if (reduced) {
      handoff.current?.progress(1);
      soundCue.current = null;
      stopSound.current?.();
    }
    if (assetFailed || reduced || !visible) return;
    const timer = window.setTimeout(() => choose((selected + 1) % fleet.length), 8200);
    return () => window.clearTimeout(timer);
  }, [assetFailed, choose, reduced, selected, visible]);

  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add('(prefers-reduced-motion: no-preference)', () => {
      const index = displayed.current;
      const { approachX, approachY } = flightPath(frame.current, aircraft.current.parentElement);
      gsap.fromTo(plates.current[index], {
        x: approachX, y: approachY, rotation: -4, scale: approachScale, opacity: .72,
      }, {
        x: 0, y: 0, rotation: 0, scale: 1, opacity: 1,
        duration: 2.5, ease: 'power1.inOut', clearProps: 'transform,opacity',
        onStart: () => cueSound(fleet[index].pitch),
      });
    });

    media.add('(pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
      const viewport = frame.current;
      const ease = { duration: 1.1, ease: 'power3.out' };
      const x = gsap.quickTo(aircraft.current, 'x', ease);
      const y = gsap.quickTo(aircraft.current, 'y', ease);
      const rotation = gsap.quickTo(aircraft.current, 'rotation', ease);
      const move = (event) => {
        if (event.pointerType !== 'mouse') return;
        const bounds = viewport.getBoundingClientRect();
        const horizontal = 2 * (event.clientX - bounds.left) / bounds.width - 1;
        const vertical = 2 * (event.clientY - bounds.top) / bounds.height - 1;
        x(horizontal * 22);
        y(vertical * 14);
        rotation(horizontal * 1.75);
      };
      const reset = () => { x(0); y(0); rotation(0); };
      viewport.addEventListener('pointermove', move);
      viewport.addEventListener('pointerleave', reset);
      return () => {
        viewport.removeEventListener('pointermove', move);
        viewport.removeEventListener('pointerleave', reset);
      };
    });

    return () => media.revert();
  }, { scope: frame });

  return (
    <section className="flight-sequence" id="fleet" aria-labelledby="hero-title">
      <div className="flight-frame" ref={frame}>
        <CloudBand className="flight-backdrop" />
        <div className="flight-position">
          <div ref={aircraft}>
            {fleet.map(({ file, name, width, height }, index) => (
              <div
                className="flight-approach"
                data-active={index === selected}
                aria-hidden={index !== selected}
                key={file}
                ref={(element) => { plates.current[index] = element; }}
              >
                <img src={asset(file)} alt={name} width={width} height={height} fetchPriority={index === 0 ? 'high' : 'low'} />
              </div>
            ))}
          </div>
        </div>
        <CloudBand className="flight-near" />
        <div className="flight-copy">
          <HeroBannerCopy titleId="hero-title" playing={visible} />
        </div>
        <div className="flight-fleet">
          <div className="flight-fleet-picker" role="group" aria-label="Select aircraft" aria-busy={changing}>
            {fleet.map(({ file, name }, index) => (
              <button type="button" key={file} aria-label={'Show ' + name.toLowerCase()} aria-pressed={selected === index} onClick={() => choose(index)}>
                <img src={asset(file)} alt="" width="54" height="28" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
