# Vestta Aerospace React 19 proof of concept

Run the standalone homepage with Node.js 22.12 or later.

```powershell
npm ci
npm run dev
```

Open [the development preview](http://127.0.0.1:5178/). Run `npm run build` to create the static site in `dist/`. Run `npm run preview` to serve that build on port 4178.

## Option 1

The five original Vestta banner aircraft rotate through the hero above two moving cloud layers. Each arrival starts beyond the right edge while the lead aircraft recedes off the left edge. Choose any aircraft using the thumbnails. The stereo flyby plays automatically when the browser permits audio. Browsers that require a gesture enable it on the first click, tap, or keypress. The cloud layers and automatic rotation pause offscreen. With reduced motion enabled, aircraft selection switches the image immediately.

The header and footer use the supplied HTML project's light stylesheets, markup structure, brand assets, and animated footer wordmark. The standalone demo uses local anchors and an email enquiry link. The menu entries for unavailable pages open a preview notice.

The animation follows GreenSock's [Timeline](https://www.skills.sh/greensock/gsap-skills/gsap-timeline), [ScrollTrigger](https://www.skills.sh/greensock/gsap-skills/gsap-scrolltrigger), and [React](https://www.skills.sh/greensock/gsap-skills/gsap-react) skills.

## Option 2

Choose **Option 2** in the header and wait for the 3D scene to load. Scroll to advance the six-chapter flight and fill the progress bar before continuing into About. The aircraft crosses the frame between chapters, with the copy on the opposite side on wider screens. Move the pointer over the scene for a small camera offset. At **Meet the trainer**, open **Inspect aircraft** and drag, use the arrow keys, or select a part to change the angle.

The flight uses Three.js, React Three Fiber 9, and the existing GSAP ScrollTrigger dependency. The renderer and scene assets load on demand. The three cloud textures are WebP, the aircraft GLB is local, and mobile uses capped pixel density and no multisample antialiasing. The render loop sleeps outside the scene. Reduced-motion and renderer failures show a static hero with registration.

Option 2 uses the smooth white high-wing trainer reconstructed from the second Vestta banner aircraft, including its animated nose propeller. [Source assets and licenses](public/assets/flight/CREDITS.txt).

## Option 3

Choose **Option 3** for a short automatic runway departure into a continuous sky scene. The raster cloud layers drift at different speeds. Move the pointer to shift the view or drag the aircraft to bank it. The runway intro has a skip control, and the sky scene has a pause control.

Option 3 loads the detailed Cessna supplied for the POC. Its GLB was reduced from 24.3 MB to 3.9 MB by resizing and compressing its embedded textures. Reduced-motion mode and WebGL failures use a static view. [Asset credits](public/assets/departure/CREDITS.txt).

## Original banner aircraft asset

[The smooth high-wing trainer](public/assets/flight/vestta-banner-high-wing.glb) reconstructs the white aircraft in Vestta's second homepage banner image. It includes an animated propeller node and uses the glTF +Z forward and +Y up axes. Rebuild the GLB with the standard-library Python generator in [tools/build-banner-aircraft.py](tools/build-banner-aircraft.py).
