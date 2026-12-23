// Track definitions for Mango Monsoon Kart Cup.
// Each track is a closed loop of control points; game.js splines them into
// a smooth centreline. Themes drive every colour the renderer uses, so a
// new circuit is data, not code.

export const TRACKS = [
  {
    id: 'monsoon',
    name: 'Dhaka Monsoon Loop',
    blurb: 'Rain-slick hairpins past rickshaw stands and tea stalls.',
    laps: 3,
    width: 150,
    theme: {
      sky: ['#123a5e', '#2e7ea6'], ground: '#1d6b4f', groundAlt: '#185c43',
      road: '#3a4152', roadEdge: '#f4f1de', kerbA: '#e63946', kerbB: '#f8f9fa',
      water: '#2a9d8f', tree: '#0f5132', treeTop: '#2f9e44', stand: '#e9c46a',
      accent: '#ffd166', rain: true, night: false,
    },
    points: [
      [0, -620], [420, -560], [640, -300], [520, -60], [700, 180], [560, 470],
      [220, 560], [-40, 400], [-300, 560], [-620, 430], [-700, 120], [-520, -120],
      [-660, -380], [-380, -580],
    ],
    shortcut: { from: 4, to: 6, name: 'Tea-stall cut' },
  },
  {
    id: 'sunset',
    name: "Cox's Bazar Sunset Run",
    blurb: 'Beach straights, a lighthouse bend and salt in the air.',
    laps: 3,
    width: 160,
    theme: {
      sky: ['#3d348b', '#f18701'], ground: '#e9c46a', groundAlt: '#ddb45c',
      road: '#5b4a68', roadEdge: '#fff3e2', kerbA: '#d62828', kerbB: '#ffffff',
      water: '#118ab2', tree: '#386641', treeTop: '#6a994e', stand: '#f28482',
      accent: '#ffe66d', rain: false, night: false,
    },
    points: [
      [0, -700], [520, -620], [780, -260], [600, 40], [820, 340], [480, 620],
      [60, 500], [-260, 700], [-640, 520], [-560, 160], [-800, -140], [-560, -520],
      [-240, -640],
    ],
    shortcut: { from: 8, to: 10, name: 'Dune gap' },
  },
  {
    id: 'sundarbans',
    name: 'Sundarbans Night Rally',
    blurb: 'Fireflies, mangroves and one very dark chicane.',
    laps: 3,
    width: 140,
    theme: {
      sky: ['#050914', '#14213d'], ground: '#0b3d2e', groundAlt: '#093326',
      road: '#2b2d42', roadEdge: '#edf2f4', kerbA: '#ef233c', kerbB: '#edf2f4',
      water: '#073b4c', tree: '#052e22', treeTop: '#147d64', stand: '#ffd166',
      accent: '#80ffdb', rain: false, night: true,
    },
    points: [
      [0, -640], [380, -700], [700, -420], [480, -140], [720, 120], [520, 420],
      [760, 640], [300, 700], [-80, 480], [-420, 680], [-720, 420], [-520, 80],
      [-740, -260], [-420, -560],
    ],
    shortcut: { from: 5, to: 7, name: 'Mangrove channel' },
  },
];

export const RACERS = [
  { name: 'You', color: '#ffd60a', trim: '#212529', skill: 1 },
  { name: 'Rina', color: '#ef476f', trim: '#ffffff', skill: 0.97 },
  { name: 'Arif', color: '#118ab2', trim: '#ffffff', skill: 0.95 },
  { name: 'Mitu', color: '#06d6a0', trim: '#073b4c', skill: 0.93 },
  { name: 'Babul', color: '#f77f00', trim: '#ffffff', skill: 0.91 },
  { name: 'Sadia', color: '#9d4edd', trim: '#ffffff', skill: 0.9 },
  { name: 'Tanvir', color: '#43aa8b', trim: '#ffffff', skill: 0.88 },
  { name: 'Nusrat', color: '#e63946', trim: '#ffe66d', skill: 0.86 },
];

export const ITEMS = [
  { id: 'chili', icon: '🌶️', name: 'Chili Boost', hint: 'Fire in the engine' },
  { id: 'peel', icon: '🥭', name: 'Mango Peel', hint: 'Drop it behind you' },
  { id: 'horn', icon: '📯', name: 'Rickshaw Horn', hint: 'Stuns karts nearby' },
  { id: 'umbrella', icon: '☂️', name: 'Umbrella Shield', hint: 'Blocks one hit' },
  { id: 'cloud', icon: '🌧️', name: 'Monsoon Cloud', hint: 'Slows the leader' },
];
