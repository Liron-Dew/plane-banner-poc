import { useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useLoader, useThree } from '@react-three/fiber';
import { AnimationMixer, Box3, Color, DoubleSide, MathUtils, TextureLoader, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { sampleFlight } from './flightPlan.js';

const file = (name) => import.meta.env.BASE_URL + 'assets/flight/' + name;
const cloudFiles = ['cloud-distant-bank.webp', 'cloud-mid-wisps.webp', 'cloud-foreground-mask.webp'].map(file);
const vertex = /* glsl */ 'varying vec2 cloudUv; void main() { cloudUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const clouds = /* glsl */ 
  'varying vec2 cloudUv; uniform sampler2D plate; uniform float coverage; uniform vec3 shade;' +
  'void main() { vec4 sampleColor = texture2D(plate, cloudUv); float density = sampleColor.a * coverage;' +
  'if (density < .012) discard; gl_FragColor = vec4(mix(shade, vec3(1., .989, .967), .57 + sampleColor.r * .29), density); }';

const terrain = /* glsl */ 
  'varying vec2 cloudUv; uniform float coverage;' +
  'float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }' +
  'void main() {' +
  'vec2 p=cloudUv; float coast=p.x-(.43+sin(p.y*5.4)*.064+sin(p.y*12.1)*.018);' +
  'float bands=sin(p.x*112.+p.y*41.)*.014; float texture=grain(floor(p*370.))*.045;' +
  'vec3 sea=mix(vec3(.22,.48,.56),vec3(.58,.75,.75),smoothstep(-.23,.015,coast));' +
  'vec3 land=mix(vec3(.75,.78,.65),vec3(.41,.57,.46),smoothstep(.009,.075,coast));' +
  'vec3 ground=mix(sea,land,smoothstep(-.002,.007,coast))+bands+texture;' +
  'float strip=step(abs(p.x-.62),.012)*step(.2,p.y)*step(p.y,.83);' +
  'ground=mix(ground,vec3(.38,.43,.43),strip);' +
  'float stripe=strip*step(abs(p.x-.62),.0014)*step(.56,fract(p.y*34.));' +
  'ground=mix(ground,vec3(.95,.95,.89),stripe);' +
  'float mist=1.-smoothstep(.48,.98,p.y); float sides=smoothstep(0.,.13,p.x)*(1.-smoothstep(.85,1.,p.x));' +
  'gl_FragColor=vec4(mix(ground,vec3(.85,.93,.96),smoothstep(.48,.98,p.y)),coverage*mist*sides); }';

function cloudUniforms(plate, shade) {
  return { plate: { value: plate }, coverage: { value: 0 }, shade: { value: new Color(shade) } };
}

export function FlightScene({ input, compact, onReady, onUnavailable, onFlightProgress }) {
  const { gl, camera } = useThree();
  const { scene, animations } = useLoader(GLTFLoader, file('vestta-banner-high-wing.glb'));
  const [distant, wisps, foreground] = useLoader(TextureLoader, cloudFiles);
  const aircraft = useRef(null);
  const nearCloud = useRef(null);
  const midCloud = useRef(null);
  const farCloud = useRef(null);
  const sun = useRef(null);
  const ground = useRef(null);
  const readyFrame = useRef(null);
  const pointer = useRef({ x: 0, y: 0, inspect: 0, progress: 0, time: 0 });
  const shot = useRef({});
  const cloudLayers = useMemo(() => [
    cloudUniforms(distant, '#8cadc7'),
    cloudUniforms(wisps, '#a8bed6'),
    cloudUniforms(foreground, '#bed0e2'),
  ], [distant, wisps, foreground]);
  const coastSurface = useMemo(() => ({ coverage: { value: 0 } }), []);

  const model = useMemo(() => {
    const body = scene.clone(true);
    const center = new Box3().setFromObject(body).getCenter(new Vector3());
    body.position.sub(center);

    return {
      body,
      mixer: new AnimationMixer(body),
      propeller: body.getObjectByName('Propeller'),
    };
  }, [scene]);

  useEffect(() => {
    const canvas = gl.domElement;
    const lostContext = (event) => {
      event.preventDefault();
      onUnavailable();
    };
    canvas.addEventListener('webglcontextlost', lostContext);
    return () => {
      cancelAnimationFrame(readyFrame.current);
      readyFrame.current = null;
      canvas.removeEventListener('webglcontextlost', lostContext);
    };
  }, [gl, onUnavailable]);

  useEffect(() => {
    model.mixer.clipAction(animations[0]).play();
    return () => {
      model.mixer.stopAllAction();
      model.mixer.uncacheRoot(model.body);
    };
  }, [animations, model]);

  useFrame(({ size }, delta) => {
    const { progress: requestedProgress, pointerX, pointerY, inspect } = input.current;
    const dt = Math.min(delta, .05);
    const view = pointer.current;
    view.progress = Math.abs(view.progress - requestedProgress) < .0002
      ? requestedProgress
      : MathUtils.damp(view.progress, requestedProgress, 10, Math.min(delta, .1));
    view.time += dt;
    const { progress, time: elapsed } = view;
    sampleFlight(progress, shot.current);
    onFlightProgress(progress);
    const { x, y, heading, pitch, bank, coast, cloud } = shot.current;
    view.x = MathUtils.damp(view.x, pointerX, 4.5, dt);
    view.y = MathUtils.damp(view.y, pointerY, 4.5, dt);
    view.inspect = MathUtils.damp(view.inspect, inspect, 5, dt);

    const aspect = size.width / Math.max(size.height, 1);
    const distance = shot.current.distance * Math.max(1, .8 / aspect);
    const viewHeight = 2 * distance * Math.tan(MathUtils.degToRad(camera.fov / 2));
    const calm = 1 - MathUtils.smoothstep(progress, .3, .39) * (1 - MathUtils.smoothstep(progress, .4, .5)) * .63;
    camera.position.set(view.x * .88 * calm, 1.55 + view.y * .48, distance);
    camera.lookAt(view.x * .14, .18 + view.y * .1 - coast * 1.3, 0);

    const drift = Math.sin(elapsed * .75) * .07;
    aircraft.current.position.set(x * viewHeight * aspect * (compact ? .38 : 1), (y - coast * .038) * viewHeight + drift + (compact ? viewHeight * .047 : 0), 0);
    aircraft.current.rotation.set(pitch + view.y * .024, heading + view.inspect + view.x * .07, bank + Math.sin(elapsed * .55) * .018);
    model.mixer.update(dt);

    farCloud.current.position.x = -6 + progress * 3 - view.x * .16;
    midCloud.current.position.x = 5 - progress * 9 - view.x * .55;
    const cloudPass = MathUtils.lerp(11, -10, MathUtils.smoothstep(progress, 0, .27)) + 10.4 * MathUtils.smoothstep(progress, .84, 1);
    nearCloud.current.position.set(cloudPass - view.x, -3.4 + Math.sin(progress * 9) * 1.95 + view.y * .36, Math.min(distance * .39, 7.4));

    farCloud.current.material.uniforms.coverage.value = .79 - progress * .31;
    midCloud.current.material.uniforms.coverage.value = .56 + cloud * .28;
    nearCloud.current.material.uniforms.coverage.value = .12 + cloud * .78;
    ground.current.material.uniforms.coverage.value = coast;
    ground.current.visible = coast > .003;
    sun.current.intensity = 2.45 + coast * .48;

    if (readyFrame.current === null) readyFrame.current = requestAnimationFrame(onReady);
  });

  return (
    <>
      <hemisphereLight args={['#e9f5ff', '#8b9bab', 2.15]} />
      <directionalLight ref={sun} color="#fff0dc" position={[-6, 8, 6]} intensity={2.45} />
      <directionalLight color="#e3f7ff" position={[5, 2, -8]} intensity={1.05} />
      <group ref={aircraft} scale={.74}>
        <primitive object={model.body} />
        {createPortal(
          <mesh position-z={.018}>
            <ringGeometry args={[.29, .995, 40]} />
            <meshBasicMaterial color="#63788c" transparent opacity={.12} depthWrite={false} side={DoubleSide} />
          </mesh>,
          model.propeller,
        )}
      </group>
      <mesh ref={ground} visible={false} rotation-x={-Math.PI / 2} position={[0, -6.4, -16]} renderOrder={1}>
        <planeGeometry args={[95, 105]} />
        <shaderMaterial transparent depthWrite={false} side={DoubleSide} uniforms={coastSurface} vertexShader={vertex} fragmentShader={terrain} />
      </mesh>
      <mesh ref={farCloud} position={[-6, -2.6, -9]} renderOrder={2}>
        <planeGeometry args={[32, 13]} />
        <shaderMaterial transparent depthWrite={false} uniforms={cloudLayers[0]} vertexShader={vertex} fragmentShader={clouds} />
      </mesh>
      <mesh ref={midCloud} position={[5, -2.2, -2]} renderOrder={3}>
        <planeGeometry args={[24, 9]} />
        <shaderMaterial transparent depthWrite={false} uniforms={cloudLayers[1]} vertexShader={vertex} fragmentShader={clouds} />
      </mesh>
      <mesh ref={nearCloud} position={[11, -3.4, 5]} renderOrder={4}>
        <planeGeometry args={[compact ? 16 : 22, 8]} />
        <shaderMaterial transparent depthWrite={false} uniforms={cloudLayers[2]} vertexShader={vertex} fragmentShader={clouds} />
      </mesh>
    </>
  );
}
