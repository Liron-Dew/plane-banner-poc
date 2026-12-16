export function playFlyby(context, pitch) {
  const start = context.currentTime;
  const duration = 2.1;
  const end = start + duration;
  const engine = context.createOscillator();
  const texture = context.createBufferSource();
  const engineFilter = context.createBiquadFilter();
  const airFilter = context.createBiquadFilter();
  const envelope = context.createGain();
  const stereo = context.createStereoPanner();

  engine.type = 'sawtooth';
  engine.frequency.setValueAtTime(pitch * 1.09, start);
  engine.frequency.setValueAtTime(pitch * 1.08, start + .77);
  engine.frequency.exponentialRampToValueAtTime(pitch * .82, start + 1.23);
  engine.frequency.exponentialRampToValueAtTime(pitch * .8, end);
  engineFilter.frequency.setValueAtTime(180, start);
  engineFilter.frequency.exponentialRampToValueAtTime(410, start + .9);
  engineFilter.frequency.exponentialRampToValueAtTime(130, end);
  engine.connect(engineFilter).connect(envelope);

  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * .44;
  texture.buffer = buffer;
  airFilter.type = 'bandpass';
  airFilter.frequency.value = 360;
  airFilter.Q.value = .45;
  texture.connect(airFilter).connect(envelope);

  envelope.gain.setValueAtTime(.001, start);
  envelope.gain.exponentialRampToValueAtTime(.18, start + .83);
  envelope.gain.exponentialRampToValueAtTime(.001, end);
  stereo.pan.setValueAtTime(.85, start);
  stereo.pan.linearRampToValueAtTime(0, start + .85);
  stereo.pan.linearRampToValueAtTime(-.9, end);
  envelope.connect(stereo).connect(context.destination);

  engine.start(start);
  texture.start(start);
  engine.stop(end);
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    engine.onended = null;
    engine.stop();
    texture.stop();
    for (const node of [engine, texture, engineFilter, airFilter, envelope, stereo]) node.disconnect();
  }
  engine.onended = stop;
  return stop;
}
