// Making each room readable: an auto-generated rules card, and step-by-step coaching the first time
// a new idea appears. Coaching steps read the live simulation state, so they react to what the player does.

const GLYPH = {
  a: '<svg viewBox="0 0 20 20" class="g"><circle cx="10" cy="10" r="7" fill="#d9553a" stroke="#2a2119" stroke-width="2"/></svg>',
  b: '<svg viewBox="0 0 20 20" class="g"><path d="M10 3l7.5 13h-15z" fill="#2f7fc4" stroke="#2a2119" stroke-width="2" stroke-linejoin="round"/></svg>',
  c: '<svg viewBox="0 0 20 20" class="g"><rect x="3.5" y="3.5" width="13" height="13" fill="#5ea83f" stroke="#2a2119" stroke-width="2"/></svg>',
};
const NAME = { a: 'circle', b: 'triangle', c: 'square' };
const ICON = {
  echo: '<svg viewBox="0 0 24 24" class="g"><circle cx="12" cy="13" r="8" fill="none" stroke="#2c5fb0" stroke-width="2.4"/><path d="M12 9v4l-2.5 2" stroke="#2c5fb0" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
  box: '<svg viewBox="0 0 24 24" class="g"><rect x="4" y="6" width="16" height="13" rx="2" fill="#c79b68" stroke="#2a2119" stroke-width="2"/><path d="M12 6v13" stroke="#f0e2c0" stroke-width="3"/></svg>',
  person: '<svg viewBox="0 0 24 24" class="g"><circle cx="12" cy="7" r="4" fill="#7b4f8e"/><path d="M5 21c0-5 3-8 7-8s7 3 7 8z" fill="#7b4f8e"/></svg>',
  orb: '<svg viewBox="0 0 24 24" class="g"><circle cx="12" cy="12" r="7" fill="#bfe0ff" stroke="#2c5fb0" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="#fff"/></svg>',
  star: '<svg viewBox="0 0 24 24" class="g"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="#f2b33d" stroke="#2a2119" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  door: '<svg viewBox="0 0 24 24" class="g"><path d="M6 21V4h12v17" fill="#ffe7ad" stroke="#2a2119" stroke-width="2"/></svg>',
};

export function glyph(ch) { return GLYPH[ch] || ''; }
export const icon = k => ICON[k] || '';

/** Plain-language rules for this room, generated from its data. */
export function briefing(L, par) {
  const items = [];
  if (L.maxEchoes) items.push(`${ICON.echo}<span>The watch can carry <b>${L.maxEchoes} echo${L.maxEchoes > 1 ? 'es' : ''}</b>. Press <kbd>R</kbd> to send what you just did back to 7:42.</span>`);
  for (const ch of ['a', 'b', 'c']) {
    const plates = L.plates.filter(p => p.ch === ch).length, levers = L.levers.filter(l => l.ch === ch).length;
    const doors = L.doors.filter(d => d.ch === ch && !d.inv).length, inv = L.doors.filter(d => d.ch === ch && d.inv).length;
    if (!plates && !levers) continue;
    const src = [plates ? (plates > 1 ? `all ${plates} ${NAME[ch]} plates held` : `the ${NAME[ch]} plate held`) : '', levers ? `the ${NAME[ch]} lever on` : ''].filter(Boolean).join(' or ');
    if (doors) items.push(`${GLYPH[ch]}<span>With ${src}, the ${NAME[ch]} door${doors > 1 ? 's' : ''} open${doors > 1 ? '' : 's'}.</span>`);
    if (inv) items.push(`${GLYPH[ch]}<span>The crossed-out ${NAME[ch]} door is the opposite: open only while ${src.replace(' held', '').replace(' on', '')} is <b>off</b>.</span>`);
  }
  if (L.boxes.length) items.push(`${ICON.box}<span>Walk into a crate to push it. Crates fall into gaps and can hold plates down.</span>`);
  if (L.npcs.length) items.push(`${ICON.person}<span>Someone here keeps their own schedule. Watch the timeline to see when doors open.</span>`);
  if (L.orbs.length) items.push(`${ICON.orb}<span>Taking the memory makes <b>blue pencil floors</b> real and makes <b>faded floors</b> vanish. Only the present you can take it.</span>`);
  if (par) items.push(`${ICON.star}<span>Three stars: finish, finish within <b>${par} ticks</b> of your final timeline, and use no hints.</span>`);
  return items;
}

const at = (S, x, y) => { const p = S.actors.at(-1); return p.x === x && p.y === y; };
const P = S => S.actors.at(-1);

/**
 * Coaching scripts for the first room that uses each idea.
 * Each step: text, optional key to highlight, target tile (or a function of the layout), and done(S, tl).
 */
export const COACH = {
  'c1-01': [
    { text: 'Walk right to the bunk-bed ladder.', key: 'R', target: { x: 9, y: 5 }, done: S => P(S).x >= 9 },
    { text: 'The glowing doorway is the way out. (The glint on the top bunk is an optional memory.)', key: 'R', target: L => L.exit, done: () => false },
  ],
  'c1-02': [
    { text: 'Walk into the box to push it toward the gap in the floor.', key: 'R', target: L => L.boxes[0], done: S => S.boxes[0].y > 3 },
    { text: 'The box is holding the circle plate down, so the circle door is open. Walk over the box to the doorway.', key: 'R', target: L => L.exit, done: () => false },
  ],
  'c1-03': [
    { text: 'Walk onto the circle plate and stop there.', key: 'R', target: L => L.plates[0], done: (S, tl) => tl.echoes.length > 0 || at(S, 6, 3) },
    { text: 'Now wind the watch: Rewind. This walk becomes an echo that repeats it.', key: 'rewind', done: (S, tl) => tl.echoes.length > 0 },
    { text: 'Your echo will walk to the plate and stay. Head for the door.', key: 'R', target: L => L.exit, done: () => false },
  ],
  'c1-04': [
    { text: 'Climb to the shelf plate (left, up, left). This trip will be your echo.', key: 'U', target: L => L.plates[0], done: (S, tl) => tl.echoes.length > 0 || at(S, 1, 1) },
    { text: 'Rewind, so your past self makes that climb for you.', key: 'rewind', done: (S, tl) => tl.echoes.length > 0 },
    { text: 'The door opens only when your echo arrives. Wait, or press Play on the timeline and watch.', key: 'W', done: S => S.doorsOpen[0] },
    { text: 'Open. Go!', key: 'R', target: L => L.exit, done: () => false },
  ],
  'c1-06': [
    { text: 'Step onto the lever. Watch the wires: it opens the far gate but shuts the near one.', key: 'R', target: L => L.levers[0], done: (S, tl) => tl.echoes.length > 0 || P(S).x === 2 },
    { text: 'Wait a few ticks, then pull it (Use). Record that, then Rewind.', key: 'I', done: (S, tl) => tl.echoes.length > 0 },
    { text: 'Run through the near gate before your echo pulls the lever behind you.', key: 'R', target: L => L.exit, done: () => false },
  ],
  'c1-08': [
    { text: 'Mrs. Pruett opens the side gate for a while. The timeline shows exactly which ticks.', key: 'W', done: (S, tl) => tl.echoes.length > 0 || S.tick > 3 },
    { text: 'Send an echo up to the left plate first, then time your run.', key: 'rewind', done: () => false },
  ],
  'c2-01': [
    { text: 'The blue orb is a memory. Walk into it.', key: 'R', target: L => L.orbs[0], done: S => S.memory },
    { text: 'You remembered: the pencil-drawn floor is real now. Cross it.', key: 'R', target: L => L.exit, done: () => false },
  ],
  'c2-02': [
    { text: 'The faded bridge only exists until you remember. Take the memory while standing on it.', key: 'R', target: L => L.orbs[0], done: S => S.memory },
    { text: 'Down you go. The doorway is on the lower floor.', key: 'L', target: L => L.exit, done: () => false },
  ],
  'c2-03': [
    { text: 'Your echo only crosses the gap if the present you has remembered by then. Record the walk to the plate first.', key: 'R', target: L => L.plates[0], done: (S, tl) => tl.echoes.length > 0 },
    { text: 'Take the memory straight away, then go down the ladder.', key: 'D', target: L => L.orbs[0], done: S => S.memory },
  ],
};
