export const chapters = [
  { at: 0, label: 'First light' },
  { at: .13, label: 'Cloud break', title: 'Above the clouds.', copy: 'The first steps toward a life in aviation.' },
  { at: .31, side: 'right', label: 'Wing pass', title: 'A closer pass.', copy: 'See the high-wing trainer from wing level.' },
  { at: .49, label: 'Aircraft inspection', title: 'Meet the trainer.', copy: 'Take a closer look at the high-wing trainer from the Vestta banner.' },
  { at: .71, side: 'right', label: 'Return to the coast', title: 'Back to the coast.', copy: 'Vestta Aerospace plans to train future pilots in Puducherry.' },
  { at: .89, label: 'Vestta Aerospace', title: 'Your next move.', copy: 'Explore pilot training at Vestta Aerospace.' },
];

// Screen position, distance, and model orientation for the camera edit.
const shots = [
  { at: 0,    x: .22, y: .08, distance: 15.8, heading: -.73, bank: -.12, pitch: -.04, cloud: .3,  coast: 0 },
  { at: .13,  x: .27, y: .07, distance: 14.5, heading: -.94, bank: .16, pitch: -.12, cloud: .92, coast: 0 },
  { at: .25,  x: .22, y: .14, distance: 13.2, heading: -.66, bank: .23, pitch: -.11, cloud: .14, coast: 0 },
  { at: .31,  x: 0,   y: .25, distance: 13,   heading: -.2,  bank: -.26, pitch: -.11, cloud: .1,  coast: 0 },
  { at: .38,  x: -.21, y: .13, distance: 14,   heading: .38,  bank: -.34, pitch: -.04, cloud: .07, coast: 0 },
  { at: .44,  x: -.23, y: .12, distance: 14.5, heading: .56,  bank: -.16, pitch: -.04, cloud: .06, coast: 0 },
  { at: .49,  x: 0,   y: .24, distance: 15.2, heading: .75,  bank: .27, pitch: .02,  cloud: .06, coast: 0 },
  { at: .54,  x: .23, y: .09, distance: 15.2, heading: .84,  bank: .02, pitch: .01,  cloud: .03, coast: 0 },
  { at: .66,  x: .23, y: .09, distance: 15.2, heading: .84,  bank: .02, pitch: .01,  cloud: .04, coast: 0 },
  { at: .71,  x: 0,   y: .24, distance: 16,   heading: 1.14, bank: -.24, pitch: .03,  cloud: .11, coast: .12 },
  { at: .83,  x: -.27, y: .20, distance: 21,   heading: 2.14, bank: .28, pitch: .08,  cloud: .18, coast: .88 },
  { at: .89,  x: 0,   y: .26, distance: 25,   heading: 2.56, bank: .22, pitch: .09,  cloud: .27, coast: 1 },
  { at: .95,  x: .21, y: .25, distance: 31,   heading: 2.83, bank: .09, pitch: .11,  cloud: .45, coast: .8 },
  { at: 1,    x: .13, y: .36, distance: 41,   heading: 2.95, bank: .02, pitch: .05,  cloud: .85, coast: 0 },
];

const fields = Object.keys(shots[0]).filter((field) => field !== 'at');
const slopes = shots.map((shot, index) => {
  const previous = shots[index - 1];
  const next = shots[index + 1];
  return Object.fromEntries(fields.map((field) => {
    if (!previous || !next) return [field, 0];
    const before = (shot[field] - previous[field]) / (shot.at - previous.at);
    const after = (next[field] - shot[field]) / (next.at - shot.at);
    // Keep velocity through a keyframe unless the path stops or changes direction there.
    return [field, before * after > 0 ? 2 / (1 / before + 1 / after) : 0];
  }));
});

export function sampleFlight(progress, target) {
  const next = shots.findIndex(({ at }) => at > progress);
  const index = next < 0 ? shots.length - 1 : Math.max(1, next);
  const from = shots[index - 1];
  const to = shots[index];
  const span = to.at - from.at;
  const t = (progress - from.at) / span;
  const t2 = t * t;
  const t3 = t2 * t;

  for (const field of fields) {
    target[field] = (2 * t3 - 3 * t2 + 1) * from[field]
      + (t3 - 2 * t2 + t) * span * slopes[index - 1][field]
      + (-2 * t3 + 3 * t2) * to[field]
      + (t3 - t2) * span * slopes[index][field];
  }
}
