// Chapter 1 — The Morning That Wouldn't End
// Map legend:
//  #  wall / floor         H  ladder            P  Eli's start     X  way out
//  o  box                  *  memory fragment   N  townsperson (see npcs)
//  a b c  pressure plates (channel a/b/c)
//  A B C  doors, open while their channel is powered
//  D E F  doors, open while channel a/b/c is NOT powered
//  1 2 3  levers that power channel a/b/c
// A channel is powered when all of its plates are pressed, or any of its levers is on.

export const CHAPTER_1 = {
  id: 'c1',
  number: 1,
  title: "The Morning That Wouldn't End",
  location: 'The Avery house and Larkspur Lane',
  levels: [
    {
      id: 'c1-01', title: '7:42', theme: 'bedroom', maxEchoes: 0,
      objective: 'Get out of the bedroom.',
      teaches: 'Walking, ladders, the way out',
      difficulty: 1,
      map: [
        '##############',
        '#............#',
        '#.*......H...#',
        '#########H...#',
        '#........H...#',
        '#P.......H..X#',
        '##############',
      ],
      hints: ['The bunk-bed ladder goes up as well as down.', 'Something glints on the top bunk. It is optional, but it is yours.'],
    },
    {
      id: 'c1-02', title: 'Under the Bed', theme: 'bedroom', maxEchoes: 0,
      objective: 'Open the bedroom door.',
      teaches: 'Pushing boxes, pressure plates, doors',
      difficulty: 1,
      map: [
        '################',
        '#..............#',
        '#..............#',
        '#P.o.......A..X#',
        '#####a##########',
        '################',
      ],
      hints: ['The plate is in a gap in the floorboards. Something heavy could sit there for you.', 'Walk into the box to push it. Fell in yourself? Undo (Z) takes a step back.'],
    },
    {
      id: 'c1-03', title: 'Someone Was Here', theme: 'hall', maxEchoes: 1,
      objective: 'Someone has to stand on the plate. It could be you, a little earlier.',
      teaches: 'Recording, rewinding, your first echo',
      difficulty: 2,
      map: [
        '################',
        '#..............#',
        '#..............#',
        '#P....a....A..X#',
        '################',
      ],
      hints: ['Walk onto the plate and stop. Then wind the watch (R).', 'Your echo repeats exactly what you did, then stays put when its recording ends.'],
    },
    {
      id: 'c1-04', title: 'Wait for Me', theme: 'kitchen', maxEchoes: 1,
      objective: 'Reach the back hall. The door only opens while the shelf plate is pressed.',
      teaches: 'Waiting as an action, timing with an echo',
      difficulty: 2,
      map: [
        '################',
        '#a...H#........#',
        '#####H#........#',
        '#....H#........#',
        '#*...HP.A....X.#',
        '################',
      ],
      hints: ['The plate is up the pantry ladder. It takes your echo a while to get there.', 'Waiting (Space) spends a tick without moving. Let your echo arrive first.'],
    },
    {
      id: 'c1-05', title: 'Two of Me', theme: 'kitchen', maxEchoes: 2,
      objective: 'Both plates at once. The watch can carry two of you now.',
      teaches: 'Two echoes at once',
      difficulty: 2,
      map: [
        '################',
        '#..............#',
        '#..............#',
        '#a....P....a.AX#',
        '################',
      ],
      hints: ['Every plate with the same mark must be pressed together.', 'One echo for each plate. You walk through last.'],
    },
    {
      id: 'c1-06', title: 'The Garden Gate', theme: 'garden', maxEchoes: 1,
      objective: 'The lever opens the far gate and shuts the near one.',
      teaches: 'Levers (E), delayed actions by an echo',
      difficulty: 3,
      map: [
        '################',
        '#..............#',
        '#..............#',
        '#P1...D....A..X#',
        '################',
      ],
      hints: ['Pull the lever too early and the near gate shuts in front of you.', 'Let a past self stand at the lever, wait a while, then pull it (E) after you are through.'],
    },
    {
      id: 'c1-07', title: 'Across Larkspur Lane', theme: 'street', maxEchoes: 1,
      objective: 'Get the crate into the drainage cut.',
      teaches: 'Combining an echo with a box',
      difficulty: 3,
      map: [
        '##################',
        '#................#',
        '#................#',
        '#Pa.o...A.....B.X#',
        '###########b######',
        '##################',
      ],
      hints: ['The gate needs the plate held while you push the crate through.', 'Fill the drainage cut with the crate, then walk across it.'],
    },
    {
      id: 'c1-08', title: 'Mrs. Pruett Remembers Tomorrow', theme: 'street', maxEchoes: 1,
      objective: 'Mrs. Pruett opens the side gate for a little while every morning. Be there.',
      teaches: 'Townspeople with their own schedules',
      difficulty: 3,
      npcs: [{ name: 'pruett', face: 1, actions: 'WWWWWRRWWWWWWWWLL' }],
      map: [
        '##################',
        '#b..H...#..N.a...#',
        '####H#############',
        '#...HP.B....A...X#',
        '##################',
      ],
      hints: ['Mrs. Pruett stands on her porch board from tick 7 to tick 15. The tick counter is in the corner.', 'Send an echo up to the left plate first, then walk through both gates without stopping.'],
    },
    {
      id: 'c1-09', title: 'The Signal Box', theme: 'street', maxEchoes: 2,
      objective: 'One lever, two doors, one plate. You will need company.',
      teaches: 'Two echoes doing different jobs',
      difficulty: 4,
      map: [
        '##################',
        '#1..H.....b......#',
        '####H#############',
        '#P..H..D..B...A.X#',
        '##################',
      ],
      hints: ['The lever closes the first door and opens the last one. Its timing matters.', 'One echo holds the plate. Another waits by the lever and pulls it once you are past the first door.'],
    },
    {
      id: 'c1-10', title: 'The 7:42 Is Late', theme: 'station', maxEchoes: 2,
      objective: 'Reach the station.',
      teaches: 'Chapter finale: echoes, timing and a box together',
      difficulty: 4,
      map: [
        '####################',
        '#a.H..*.a#.........#',
        '###H################',
        '#.PHo.....A.....B.X#',
        '#############b######',
        '####################',
      ],
      hints: ['Two plates upstairs hold the platform gate. The crate belongs in the cut beyond it.', 'Once both echoes are on their plates, the gate stays open, so you have time to look around upstairs.'],
    },
  ],
};

// Known solutions ('|' = rewind). Used by the automated tests and the level validator,
// never shown to the player. "full" also collects the memory fragment.
export const SOLUTIONS = {
  'c1-01': { min: 'RRRRRRRRRRR', full: 'RRRRRRRRUUULLLLLLLRRRRRRRDDDRRR' },
  'c1-02': { min: 'RRRRRRRRRRRRR' },
  'c1-03': { min: 'RRRRR|RRRRRRRRRRRRR' },
  'c1-04': { min: 'LUUULLLL|WWWWWWWWRRRRRRR', full: 'LUUULLLL|LLLLLRRRRRRRRRRRR' },
  'c1-05': { min: 'LLLLL|RRRRR|RRRRRRRR' },
  'c1-06': { min: 'RWWWWWI|RRRRRRRRRRRRR' },
  'c1-07': { min: 'R|RRRRRRRRRRRRRRR' },
  'c1-08': { min: 'LUULLL|WWWWWRRRRRRRRRRR' },
  'c1-09': { min: 'RRRUURRRRRR|RRRUULLLWI|RRRRRRRRWWWRRRRRRR' },
  'c1-10': { min: 'RUULL|RUURRRRR|RRRRRRWWRRRRRRRRRR', full: 'RUULL|RUURRRRR|RUURRRLLLDDRRRRRRRRRRRRRRR' },
};

// Campaign plan for chapters still in production. Shown honestly as locked on the map.
export const CHAPTER_PLAN = [
  { number: 2, title: 'The House of Forgotten Hours', levels: 20 },
  { number: 3, title: 'The Streets That Remember', levels: 20 },
  { number: 4, title: "The Clockmaker's Secret", levels: 22 },
  { number: 5, title: 'The People We Left Behind', levels: 20 },
  { number: 6, title: 'The Broken Timeline', levels: 22 },
  { number: 7, title: 'Beneath the Quiet Town', levels: 22 },
  { number: 8, title: 'The Memory Paradox', levels: 22 },
  { number: 9, title: 'Before Monday Began', levels: 22 },
  { number: 10, title: 'The Last Piece', levels: 20 },
];
