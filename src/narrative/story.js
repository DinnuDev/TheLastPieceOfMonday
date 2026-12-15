// Story data for Chapter 1. Kept apart from gameplay so writers can edit it freely.
// Each scene is a list of lines: { who, text }. "who" must exist in CAST.

export const CAST = {
  narrator: { name: '', portrait: null },
  eli: { name: 'Eli', portrait: 'eli', voice: 330 },
  felix: { name: 'Felix', portrait: 'felix', voice: 392 },
  pruett: { name: 'Mrs. Pruett', portrait: 'pruett', voice: 262 },
  gus: { name: 'Gus Moreland', portrait: 'gus', voice: 196 },
  watch: { name: 'The watch', portrait: 'watch', voice: 523 },
  note: { name: "Mom's note", portrait: 'note', voice: 0, style: 'note' },
  tag: { name: 'A luggage tag', portrait: 'note', voice: 0, style: 'note' },
  lamplighter: { name: '???', portrait: 'lamplighter', voice: 110 },
};

export const SCENES = {
  'intro': {
    vignette: 'clock',
    lines: [
      { who: 'narrator', text: 'Monday. 7:41 in the morning.' },
      { who: 'narrator', text: 'In the town of Larkhollow, every clock agreed on one thing.' },
      { who: 'narrator', text: 'It was about to be 7:42. It had been about to be 7:42 for a very long time.' },
      { who: 'eli', text: 'Mm. Five more minutes.' },
      { who: 'eli', text: '…Why isn\'t the alarm ringing? Why is the second hand just… shivering?' },
      { who: 'eli', text: 'Okay. Up, Eli. Find shoes. Find Mom. Find out why the sun hasn\'t moved.' },
    ],
  },
  'c1-01:end': { lines: [
    { who: 'eli', text: 'The sun\'s still in the same place. Exactly the same place. It\'s not even trying.' },
  ] },
  'c1-02:start': { lines: [
    { who: 'eli', text: 'Door\'s stuck. It does that when it\'s— no. It never does that.' },
    { who: 'narrator', text: 'Under the floorboards, something clicks, as if it is waiting to be pressed.' },
  ] },
  'c1-02:end': { lines: [
    { who: 'eli', text: 'Weird hinge. Weirder house.' },
  ] },
  'c1-03:start': { lines: [
    { who: 'narrator', text: 'On the hall table sits a pocket watch Eli has never seen before. A luggage tag hangs from the chain.' },
    { who: 'tag', text: 'For when you\'re ready. — S.' },
    { who: 'eli', text: 'Dad left in the spring. He doesn\'t get to leave me riddles.' },
    { who: 'narrator', text: 'The watch is warm. When Eli winds it, the hallway shivers like a struck bell.' },
    { who: 'watch', text: 'Wind me (R) and the morning starts over. What you did stays behind, like footprints that keep walking.' },
  ] },
  'c1-03:end': { lines: [
    { who: 'eli', text: 'That was me. That was me five seconds ago.' },
    { who: 'eli', text: 'I\'m going to need a minute.' },
    { who: 'eli', text: '…I\'m going to need a lot of minutes.' },
  ] },
  'c1-04:start': { lines: [
    { who: 'narrator', text: 'The kitchen. A note on the fridge in night-shift handwriting.' },
    { who: 'note', text: 'Left at 6. Pancakes in the oven. If Dad calls, PLEASE pick up this time. Love you, stubborn. — Mom' },
    { who: 'eli', text: 'He won\'t call. Nobody calls on a Monday.' },
  ] },
  'c1-04:end': { lines: [
    { who: 'narrator', text: 'On the kitchen table: a thousand-piece jigsaw of Larkhollow, seen from above. Nine hundred and ninety-nine pieces done.' },
    { who: 'eli', text: 'Still missing. Of course it is.' },
  ] },
  'c1-05:start': { lines: [
    { who: 'eli', text: 'Two plates. One of me.' },
    { who: 'eli', text: '…Two of me?' },
    { who: 'watch', text: 'The watch ticks a little louder. It can carry two of you now.' },
  ] },
  'c1-05:end': { lines: [
    { who: 'eli', text: 'If anyone asks, I was raised by a very well-organised crowd.' },
  ] },
  'c1-06:start': { lines: [
    { who: 'narrator', text: 'Mom installed the garden lever "for security". It opens the far gate and shuts the near one. Nobody knows why.' },
    { who: 'eli', text: 'Nobody but me, apparently. At a very specific time.' },
  ] },
  'c1-06:end': { lines: [
    { who: 'felix', text: 'ELI. You\'re doing it again.' },
    { who: 'eli', text: 'Felix? Doing what?' },
    { who: 'felix', text: 'The thing where you walk out of the gate, and then it\'s 7:42 again, and you walk out of the gate. I\'ve counted. Fourteen times.' },
    { who: 'felix', text: 'I write it all down. The notebook is the only thing that doesn\'t reset.' },
    { who: 'eli', text: 'You remember? Nobody else remembers.' },
    { who: 'felix', text: 'I remember my handwriting. That\'s close enough. Come on, the lane\'s blocked.' },
  ] },
  'c1-07:start': { lines: [
    { who: 'felix', text: 'Moreland\'s crate rolls off his van at 7:42. Every 7:42.' },
    { who: 'felix', text: 'Shove it into the drainage cut and the road gate trips. Physics. Or municipal engineering. Same thing.' },
  ] },
  'c1-07:end': { lines: [
    { who: 'felix', text: 'See? The notebook said you\'d do it like that.' },
    { who: 'eli', text: 'Your notebook is creepy.' },
    { who: 'felix', text: 'My notebook is RIGHT.' },
  ] },
  'c1-08:start': { lines: [
    { who: 'narrator', text: 'Mrs. Odile Pruett waters the same geranium every morning. She is watering it now. She also seems to be expecting Eli.' },
    { who: 'pruett', text: 'There you are, dear. You were late tomorrow, too.' },
    { who: 'eli', text: '…Tomorrow?' },
    { who: 'pruett', text: 'I stand on my porch board at a quarter to. It opens the side gate. Always has. Don\'t dawdle.' },
  ] },
  'c1-08:end': { lines: [
    { who: 'pruett', text: 'You\'ll find it at the station, the thing you dropped. People always leave things at stations.' },
    { who: 'eli', text: 'I didn\'t drop anything.' },
    { who: 'pruett', text: 'Mm. That\'s what your father said.' },
  ] },
  'c1-09:start': { lines: [
    { who: 'felix', text: 'The old signal box. One lever, two doors. Whoever designed Larkhollow hated people.' },
    { who: 'eli', text: 'So I need two of me again.' },
    { who: 'felix', text: 'Three, if you count the one who\'s complaining.' },
  ] },
  'c1-10:start': { lines: [
    { who: 'narrator', text: 'The road to the station. Beyond it, the clock tower — the only clock in town that does not say 7:42.' },
    { who: 'narrator', text: 'It says 7:41.' },
    { who: 'felix', text: 'That\'s new. That\'s not in the notebook.' },
  ] },
  'c1-10:end': {
    vignette: 'station',
    lines: [
      { who: 'narrator', text: 'Larkhollow Station. Gus Moreland, the stationmaster, stands on the platform with a lantern, waiting for a train.' },
      { who: 'gus', text: 'The 7:42\'s late. Been late a long while.' },
      { who: 'eli', text: 'How long?' },
      { who: 'gus', text: 'Since it left.' },
      { who: 'narrator', text: 'Across the square, a tall figure in a long coat lifts a hooked pole to a streetlamp, and puts it out.' },
      { who: 'narrator', text: 'Where the lamplight had been, the Pruett house is gone. Not ruined. Not empty. Gone, as if nobody had ever drawn it.' },
      { who: 'felix', text: 'Eli. Page fourteen. Mrs. Pruett. The ink is… fading.' },
      { who: 'eli', text: 'Who is that?' },
      { who: 'gus', text: 'The Lamplighter. Tidies away what folks would rather not remember.' },
      { who: 'gus', text: 'Don\'t let him see that watch, son.' },
      { who: 'narrator', text: 'End of Chapter One — The Morning That Wouldn\'t End.' },
    ],
  },

  // ---------------- Chapter 2 — The House of Forgotten Hours
  'c2-01:start': { lines: [
    { who: 'narrator', text: 'Chapter Two — The House of Forgotten Hours.' },
    { who: 'narrator', text: 'Eli runs home. It is 7:42 again. The house is exactly as he left it, except for a hallway that was never there.' },
    { who: 'eli', text: 'We don\'t have an upstairs hall. We have a cupboard and a fuse box.' },
    { who: 'watch', text: 'Forgotten rooms keep their doors shut. Remember them, and they open.' },
    { who: 'eli', text: 'Remember them how? I don\'t remember them. That\'s the whole point of forgetting.' },
  ] },
  'c2-01:end': { lines: [
    { who: 'eli', text: 'It was a memory. I picked up a memory and the floor just… believed me.' },
  ] },
  'c2-02:start': { lines: [
    { who: 'narrator', text: 'Some things in this house are only here because nobody has looked at them properly.' },
    { who: 'watch', text: 'What you remember becomes solid. What was only pretend lets go.' },
  ] },
  'c2-02:end': { lines: [
    { who: 'eli', text: 'Note to self: remembering things can drop you through the floor. Very on brand.' },
  ] },
  'c2-03:start': { lines: [
    { who: 'narrator', text: 'A door at the end of the new hall. Brass plate, painted green. Dad\'s study used to have a green door. Dad\'s study used to be the box room.' },
    { who: 'eli', text: 'My echo walks where I walked. But the floor only exists if I remember, right now, in this morning.' },
    { who: 'eli', text: 'So the me from five seconds ago is relying on the me from now. Great. No pressure.' },
  ] },
  'c2-04:end': { lines: [
    { who: 'eli', text: 'Remember too early and I drop me. Remember too late and I drop me. I\'m starting to see why Mom writes everything down.' },
  ] },
  'c2-05:start': { lines: [
    { who: 'narrator', text: 'The study. Cardboard boxes stacked to the ceiling, each one labelled in Dad\'s handwriting: FAIRMOUTH. BOOKS. FAIRMOUTH. KITCHEN. ELI?' },
    { who: 'eli', text: '"Eli, question mark." Like he wasn\'t sure whether I was coming.' },
    { who: 'eli', text: '…I wasn\'t.' },
  ] },
  'c2-06:end': { lines: [
    { who: 'narrator', text: 'On the desk, a calendar. Every Monday has been crossed off since spring. One Monday is circled twice, in red.' },
    { who: 'eli', text: 'Seven forty-two. He wrote the train time on every page.' },
  ] },
  'c2-07:start': { lines: [
    { who: 'narrator', text: 'The attic hatch hangs open. The ladder is real. The walkway above it is drawn in pencil.' },
  ] },
  'c2-08:start': { lines: [
    { who: 'narrator', text: 'Under the study, a cellar Eli has never been down to. A crate, a plate, and a floor that comes and goes.' },
    { who: 'eli', text: 'Every room in this house is a puzzle. Did Dad build the house or did the house build Dad?' },
  ] },
  'c2-09:start': { lines: [
    { who: 'felix', text: 'Eli! Your front door was open. Your front door is never open. Also your house has an upstairs now?' },
    { who: 'eli', text: 'Felix, stop! Don\'t step on the landing. It isn\'t—' },
    { who: 'felix', text: 'Isn\'t what? I\'ve got the notebook. I\'m coming across. Page twenty says you\'re about to need me.' },
    { who: 'eli', text: 'Then I\'d better remember fast.' },
  ] },
  'c2-09:end': { lines: [
    { who: 'felix', text: 'Huh. The notebook says I fell here last time. Thanks for not letting me fall.' },
    { who: 'felix', text: 'Eli… page fourteen is blank now. Mrs. Pruett\'s page. I can\'t remember what I wrote.' },
    { who: 'eli', text: 'Then we\'ll remember it for you. Come on.' },
  ] },
  'c2-10:start': { lines: [
    { who: 'narrator', text: 'The last locked part of the study. Behind it, Dad\'s desk, and something on it that glows.' },
    { who: 'watch', text: 'Remember all at once, and everything changes at once. Choose the moment.' },
  ] },
  'c2-10:end': { lines: [
    { who: 'narrator', text: 'On the desk: a sealed envelope addressed to Eli in Dad\'s handwriting, and a single jigsaw piece, the colour of the station roof.' },
    { who: 'eli', text: 'The missing piece. He had it the whole time.' },
    { who: 'eli', text: 'No. It\'s not the right shape. It\'s close. It\'s not it.' },
    { who: 'narrator', text: 'Outside the study window, a streetlamp goes dark. Then the next one. Then the one at the end of Larkspur Lane.' },
    { who: 'felix', text: 'He\'s coming this way. The tall one. With the pole.' },
    { who: 'eli', text: 'Then we\'re leaving. Bring the notebook. I\'ll bring the letter.' },
    { who: 'narrator', text: 'End of Chapter Two — The House of Forgotten Hours.' },
  ] },
};

// Memory fragments: optional pieces of the past, found in the world.
export const FRAGMENTS = {
  'c1-01': { title: 'A burnt-edged photograph', text: 'Dad and me on the station bench. He\'s laughing at something. I\'m looking at my shoes. I don\'t remember what was funny. I don\'t remember being there.' },
  'c1-04': { title: 'A pencil mark on the door frame', text: '"Eli, age 9." "Eli, age 12." "Eli, age 15 — taller than the cat." The last line is in Dad\'s writing. The one below it, in Mom\'s, is rubbed out.' },
  'c1-10': { title: 'A train ticket, unused', text: 'Larkhollow → Fairmouth. Monday, 7:42. Two passengers. One seat was never sat in.' },
  'c2-02': { title: 'A drawing on the hall wall', text: 'Two stick figures and a train, in crayon, at knee height. Under it, in my handwriting from about age six: "ME AND DAD GOING EVERYWHERE."' },
  'c2-07': { title: 'A shoebox in the attic', text: 'Every postcard Dad sent from Fairmouth, unopened, rubber-banded together. Mom must have kept them up here. Or I put them here. I don\'t remember which, and that\'s the problem.' },
};

export const CHAPTER_END_TEXT = 'Chapter Three — The Streets That Remember — is still being written.';
export const CHAPTER_TRANSITION = { 1: 'Chapter Two — The House of Forgotten Hours — begins.' };
