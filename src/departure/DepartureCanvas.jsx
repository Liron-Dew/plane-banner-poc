import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Box3, MathUtils, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const cessna = import.meta.env.BASE_URL + 'assets/departure/cessna.glb';
const vertex = /* glsl */ 
  'varying vec3 groundPosition; varying vec2 surfaceUv; void main() {' +
  'groundPosition = (modelMatrix * vec4(position, 1.)).xyz; surfaceUv = uv;' +
  'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';

const runwayFragment = /* glsl */ 
  'varying vec3 groundPosition; uniform float visibility;' +
  'float noise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}' +
  'void main(){' +
  'vec2 ground=groundPosition.xz; float edge=abs(ground.x);' +
  'float grain=noise(floor(ground*21.)); float largeGrain=noise(floor(ground*.75));' +
  'float asphalt=1.-smoothstep(10.95,11.12,edge);' +
  'vec3 grass=vec3(.29,.36,.28)+.033*largeGrain+.022*grain;' +
  'vec3 pavement=vec3(.269,.301,.33)+.026*grain+.016*largeGrain;' +
  'pavement-=vec3(.033)*exp(-pow(edge*.65,2.));' +
  'float mid=(1.-smoothstep(.12,.16,edge)) * (1.-smoothstep(4.2,4.26,mod(ground.y,12.)));' +
  'float border=1.-smoothstep(.075,.13,abs(edge-10.25));' +
  'float line=max(mid,border); pavement=mix(pavement,vec3(.82,.835,.83),line*.83);' +
  'vec3 color=mix(grass,pavement,asphalt);' +
  'float distanceFog=smoothstep(10.,117.,distance(cameraPosition,groundPosition));' +
  'gl_FragColor=vec4(mix(color,vec3(.684,.756,.81),distanceFog),visibility*(1.-smoothstep(126.,185.,distance(cameraPosition,groundPosition)))); }';

const shadowFragment = /* glsl */ 
  'varying vec2 surfaceUv; uniform float visibility; void main(){' +
  'vec2 point=2.*surfaceUv-1.; float shadow=exp(-3.4*dot(point,point));' +
  'gl_FragColor=vec4(.075,.10,.125,shadow*visibility); }';

function Flight({ motion, compact, onReady, onUnavailable }) {
  const { camera, gl } = useThree();
  const { scene } = useLoader(GLTFLoader, cessna);
  const readyFrame = useRef(null);
  const rig = useRef(null);
  const ground = useRef(null);
  const shadow = useRef(null);
  const view = useRef({ x: 0, y: 0, turn: 0, time: 0 });
  const groundUniforms = useMemo(() => ({ visibility: { value: 1 } }), []);
  const shadowUniforms = useMemo(() => ({ visibility: { value: .42 } }), []);

  const aircraft = useMemo(() => {
    const model = clone(scene);
    model.rotation.y -= Math.PI / 2;
    model.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(model, true);
    const center = bounds.getCenter(new Vector3());
    const scale = 10.6 / (bounds.max.x - bounds.min.x);
    model.scale.multiplyScalar(scale);
    model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    model.updateMatrixWorld(true);
    const prop = model.getObjectByName('prop');
    return {
      model,
      prop,
      hubRest: prop.quaternion.clone(),
      shaft: new Vector3(0, 0, 1).applyQuaternion(prop.getWorldQuaternion(new Quaternion()).invert()),
      spin: new Quaternion(),
      height: (bounds.max.y - bounds.min.y) * scale,
    };
  }, [scene]);

  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event) => {
      event.preventDefault();
      onUnavailable();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      cancelAnimationFrame(readyFrame.current);
      readyFrame.current = null;
      canvas.removeEventListener('webglcontextlost', lost);
    };
  }, [gl, onReady, onUnavailable]);

  useFrame(({ size }, delta) => {
    const { progress, x, y, turn, paused } = motion.current;
    const dt = Math.min(delta, .065);
    const values = view.current;
    values.x = MathUtils.damp(values.x, paused ? 0 : x, 4, dt);
    values.y = MathUtils.damp(values.y, paused ? 0 : y, 4, dt);
    values.turn = MathUtils.damp(values.turn, paused ? 0 : turn, 4.8, dt);
    if (!paused) values.time += dt;

    const climb = MathUtils.smoothstep(progress, .35, .82);
    const orbit = MathUtils.smoothstep(progress, .54, .92);
    const airborne = MathUtils.smoothstep(progress, .83, 1);
    const travel = 26 * progress ** 1.65;
    const altitude = climb * 7.6 + airborne * Math.sin(values.time * .82) * .13;
    const angle = MathUtils.lerp(2.66, .73, orbit) + values.x * .22 * airborne;
    const aspect = size.width / Math.max(size.height, 1);
    const distance = MathUtils.lerp(22, 16.2, orbit) * Math.max(1, 1.02 / aspect);
    const frameHeight = 2 * distance * Math.tan(MathUtils.degToRad(camera.fov / 2));
    const composeRight = frameHeight * aspect * orbit * (compact ? .025 : .135);
    const cameraLift = MathUtils.lerp(3.4, 2.4, orbit) + values.y * .58 * airborne;

    camera.position.set(Math.sin(angle) * distance, altitude + cameraLift, travel + Math.cos(angle) * distance);
    camera.lookAt(-Math.cos(angle) * composeRight, altitude + aircraft.height * .39 - orbit * frameHeight * (compact ? .15 : .085), travel + Math.sin(angle) * composeRight);

    rig.current.position.set(0, altitude, travel);
    rig.current.rotation.set(
      -Math.sin(climb * Math.PI) * .17 + values.y * -.09 * airborne,
      values.turn + values.x * -.17 * airborne,
      Math.sin(orbit * Math.PI) * -.21 + airborne * (-.055 + values.x * .095),
    );

    if (!paused) aircraft.prop.quaternion.copy(aircraft.hubRest).multiply(
      aircraft.spin.setFromAxisAngle(aircraft.shaft, values.time * 25),
    );

    const runwayOpacity = 1 - MathUtils.smoothstep(progress, .50, .74);
    ground.current.visible = runwayOpacity > .001;
    ground.current.material.uniforms.visibility.value = runwayOpacity;
    shadow.current.position.z = travel;
    shadow.current.visible = climb < .53;
    shadow.current.material.uniforms.visibility.value = .58 * (1 - MathUtils.smoothstep(climb, 0, .53));

    // Notify on the next animation frame, after Fiber draws this initialized pose.
    if (readyFrame.current === null) readyFrame.current = requestAnimationFrame(onReady);
  });

  return (
    <>
      <hemisphereLight args={['#eaf5ff', '#9caebd', 2.18]} />
      <directionalLight position={[-6, 7, 4]} color="#fff3e4" intensity={2.35} />
      <directionalLight position={[7, 3, -9]} color="#dbefff" intensity={1.1} />
      <group ref={rig}><primitive object={aircraft.model} /></group>
      <mesh ref={ground} rotation-x={-Math.PI / 2} position={[0, -.025, 130]} renderOrder={1}>
        <planeGeometry args={[225, 400]} />
        <shaderMaterial transparent depthWrite={false} uniforms={groundUniforms} vertexShader={vertex} fragmentShader={runwayFragment} />
      </mesh>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position-y={.006} renderOrder={2}>
        <planeGeometry args={[13, 8]} />
        <shaderMaterial transparent depthWrite={false} uniforms={shadowUniforms} vertexShader={vertex} fragmentShader={shadowFragment} />
      </mesh>
    </>
  );
}

export default function DepartureCanvas({ motion, compact, visible, paused, onReady, onUnavailable }) {
  return (
    <Canvas
      camera={{ fov: 35, near: .1, far: 255, position: [0, 3, -20] }}
      dpr={compact ? 1 : [1, 1.5]}
      gl={{ antialias: !compact, alpha: true, powerPreference: 'high-performance' }}
      frameloop={visible && !paused ? 'always' : 'demand'}
    >
      <Suspense fallback={null}>
        <Flight motion={motion} compact={compact} onReady={onReady} onUnavailable={onUnavailable} />
      </Suspense>
    </Canvas>
  );
}
