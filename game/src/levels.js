// levels.js — the three challenges beyond free play. Each entry names the
// scene, the goal in plain words, and how the progress bar is read, so the
// toolbar and the HUD can share one source of truth.

export const CHALLENGES = [
  {
    id: 'free',
    name: 'Free Build',
    blurb: 'An open yard: build anything, break anything.',
    goal: 'No goal — just play. Spawn parts, link them with ropes and springs, and see what holds.',
    tip: 'Drag the wrecking ball, let go, and watch the plank house come down.',
  },
  {
    id: 'tower',
    name: 'Topple the Tower',
    blurb: 'A crate tower stands at the right. Bring it down.',
    goal: 'Knock at least 70% of the crates off their starting spots. The hanging wrecking ball is your best friend — drag it back and release.',
    tip: 'A bomb at the base works too. Two, if the first only leans it.',
  },
  {
    id: 'goal',
    name: 'Sink the Shot',
    blurb: 'A basket hangs on the right wall. Land a ball in it.',
    goal: 'Get any ball to rest inside the red basket for one full second. Ramps, seesaws and springs all count.',
    tip: 'Spawn a ball above the seesaw, then drop a box on the other end.',
  },
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    blurb: 'The floor is split by a pit. Span it with planks.',
    goal: 'Build a bridge the test ball can roll across: get a ball to the far ledge and keep it there for one second.',
    tip: 'Overlap plank ends on both ledges and pin them with a rope. Short spans hold; long ones sag and snap.',
  },
];

export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];
}
