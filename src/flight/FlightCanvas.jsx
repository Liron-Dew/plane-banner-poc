import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { FlightScene } from './FlightScene.jsx';

export default function FlightCanvas({ input, compact, visible, onReady, onUnavailable, onFlightProgress }) {
  return (
    <Canvas
      camera={{ fov: 37, near: .1, far: 140, position: [0, 1.55, 17] }}
      dpr={compact ? 1 : [1, 1.35]}
      gl={{ antialias: !compact, alpha: true, powerPreference: 'high-performance' }}
      frameloop={visible ? 'always' : 'demand'}
    >
      <Suspense fallback={null}>
        <FlightScene input={input} compact={compact} onReady={onReady} onUnavailable={onUnavailable} onFlightProgress={onFlightProgress} />
      </Suspense>
    </Canvas>
  );
}
