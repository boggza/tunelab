/* ============================================================
   DRIVE / MAPS: the environments, as data only
   A new map needs nothing but a new entry here; world.js builds it
   and every car, camera and mode works on it.
     kind     'land'  roads through a landscape
              'city'  street grid with buildings
              'deck'  parking building with an underground level
     best     body types it is recommended for (never a restriction)
     modes    free, race, trial, offroad, test, parking
     land     size (m), cell (terrain grid), amp / freq (hills), biome,
              water (level), mounds [x, z, radius, height]
     roads    pts [x, z, (y)], hw = half width (m), style, closed;
              tunnels and bridges as [from, to] parts of the length
              the first road is the one for laps and checkpoints
   All tracks and places are invented; none copies a real one.
   ============================================================ */

const DriveMaps = (() => {
  const oval = (a, r, n = 9) => { const p = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + Math.PI * i / n; p.push([a + Math.cos(t) * r, Math.sin(t) * r]); } for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + Math.PI * i / n; p.push([-a + Math.cos(t) * r, Math.sin(t) * r]); } return p; };

  const LIST = [
    /* ---------- racing ---------- */
    {
      id: 'ring', name: 'Falkenberg Grand Prix', cat: 'Racing', kind: 'land', best: ['supercar', 'coupe', 'roadster'], modes: ['free', 'race', 'trial', 'test'], seed: 11, hour: 14, weather: 'clear',
      text: 'Fast Grand Prix circuit with a long main straight, chicanes, pit lane and full grandstands.',
      land: { size: 1700, cell: 7, amp: 16, freq: 0.0022, biome: 'meadow', trees: 'mixed', density: 0.5 },
      roads: [{ style: 'track', hw: 7, closed: true, laps: 3, start: 0.045, pts: [[-420, 330], [-120, 335], [220, 335], [470, 330], [560, 285], [545, 215], [470, 190], [400, 205], [330, 170], [340, 95], [420, 40], [545, 10], [600, -70], [560, -160], [450, -190], [330, -150], [240, -60], [160, -40], [90, -90], [80, -190], [20, -290], [-90, -320], [-190, -280], [-200, -190], [-150, -110], [-180, -30], [-270, -10], [-360, -60], [-470, -50], [-560, 30], [-590, 150], [-550, 270]] }],
      circuit: { pit: 1, stands: 6 }
    },
    {
      id: 'glen', name: 'Hollow Glen Circuit', cat: 'Racing', kind: 'land', best: ['coupe', 'roadster', 'hatchback', 'sedan'], modes: ['free', 'race', 'trial'], seed: 23, hour: 10, weather: 'cloudy',
      text: 'Narrow, technical track in the woods: blind crests, big climbs and hardly any run-off.',
      land: { size: 1500, cell: 6, amp: 46, freq: 0.0027, biome: 'forest', trees: 'conifer', density: 1 },
      roads: [{ style: 'track', hw: 5.4, closed: true, laps: 3, start: 0.02, pts: [[-300, 240], [-80, 262], [120, 250], [250, 285], [380, 250], [420, 150], [340, 80], [230, 100], [150, 40], [200, -50], [330, -80], [420, -170], [370, -290], [240, -330], [130, -260], [60, -160], [-40, -130], [-110, -210], [-220, -300], [-350, -280], [-420, -170], [-350, -80], [-240, -60], [-210, 30], [-290, 90], [-410, 100], [-440, 190]] }],
      circuit: { pit: 1, stands: 2 }
    },
    {
      id: 'proving', name: 'Northfield Proving Ground', cat: 'Racing', kind: 'land', best: ['supercar', 'sedan', 'coupe'], modes: ['free', 'test', 'race', 'trial'], seed: 5, hour: 12, weather: 'clear', tech: true,
      text: 'Closed test facility: banked high-speed oval, a 3 km straight, skid pad and brake test area.',
      land: { size: 4300, cell: 17, amp: 7, freq: 0.0011, biome: 'dry', trees: 'mixed', density: 0.12 },
      roads: [
        { style: 'speed', hw: 9, closed: true, laps: 2, start: 0.03, bank: 0.33, pts: oval(1350, 330), y: 4 },
        { style: 'track', hw: 10, pts: [[-1560, 110, 4], [-600, 110, 4], [600, 110, 4], [1560, 110, 4]], name: 'Top speed straight', run: 'speed' }
      ],
      pads: [{ x: 0, z: -95, w: 460, d: 190, y: 4, rings: true }], circuit: { pit: 0, stands: 0 }
    },
    /* ---------- city ---------- */
    {
      id: 'metro', name: 'Metro City', cat: 'City', kind: 'city', best: ['sedan', 'suv', 'hatchback', 'wagon'], modes: ['free', 'race', 'trial', 'test'], seed: 7, hour: 20.4, weather: 'clear',
      text: 'Downtown avenues between glass towers, neon signs and traffic. Best after dark.',
      city: { nx: 9, nz: 8, block: 92, hw: 9, look: 'tower', traffic: 22 }, route: [[1, 1], [7, 1], [7, 4], [5, 4], [5, 7], [2, 7], [2, 5], [1, 5]]
    },
    {
      id: 'altstadt', name: 'Old Town Lindau', cat: 'City', kind: 'city', best: ['hatchback', 'sedan', 'roadster'], modes: ['free', 'race', 'trial'], seed: 31, hour: 17.2, weather: 'clear',
      text: 'European old town: cobbled streets, plaster houses with tiled roofs, shops and cafés.',
      city: { nx: 10, nz: 9, block: 58, hw: 5, look: 'old', traffic: 10, cobble: true }, route: [[1, 1], [5, 1], [5, 3], [8, 3], [8, 7], [4, 7], [4, 5], [1, 5]]
    },
    {
      id: 'suburb', name: 'Maple Hills', cat: 'City', kind: 'city', best: ['suv', 'wagon', 'sedan', 'hatchback', 'pickup'], modes: ['free', 'trial'], seed: 43, hour: 9, weather: 'clear',
      text: 'Quiet suburb: family houses with gardens, garages, driveways and tree-lined streets.',
      city: { nx: 8, nz: 7, block: 84, hw: 5.5, look: 'suburb', traffic: 8 }, route: [[1, 1], [6, 1], [6, 5], [3, 5], [3, 3], [1, 3]]
    },
    {
      id: 'docks', name: 'Harbour Works', cat: 'City', kind: 'city', best: ['pickup', 'suv', 'coupe'], modes: ['free', 'race', 'trial'], seed: 59, hour: 7, weather: 'fog',
      text: 'Industrial district with warehouses, container yards, tanks and chimneys in the morning fog.',
      city: { nx: 7, nz: 6, block: 104, hw: 7.5, look: 'industry', traffic: 7 }, route: [[1, 1], [5, 1], [5, 3], [3, 3], [3, 5], [1, 5]]
    },
    {
      id: 'garage', name: 'Central Parking', cat: 'City', kind: 'deck', best: ['hatchback', 'sedan', 'suv'], modes: ['parking', 'free'], seed: 71, hour: 21, weather: 'clear',
      text: 'Multi-storey car park with ramps, a roof deck and an underground garage. Home of the parking challenges.',
      deck: { w: 128, d: 66, floors: 5, h: 3.4 }
    },
    /* ---------- highway ---------- */
    {
      id: 'interstate', name: 'Interstate 9', cat: 'Highway', kind: 'land', best: ['supercar', 'sedan', 'suv', 'coupe', 'wagon'], modes: ['free', 'test', 'trial'], seed: 83, hour: 16, weather: 'clear',
      text: 'Three lanes each way with tunnels, a river bridge, overpasses, exits and moving traffic.',
      land: { size: 4200, cell: 14, amp: 58, freq: 0.00125, biome: 'meadow', trees: 'mixed', density: 0.45, water: -30 },
      roads: [
        { style: 'highway', hw: 14, closed: true, laps: 1, start: 0.01, traffic: 34, tunnels: [[0.29, 0.335], [0.72, 0.75]], bridges: [[0.545, 0.575], [0.88, 0.905]], pts: [[-1500, 900], [-900, 1010], [-250, 930], [450, 1020], [1100, 960], [1520, 640], [1600, 60], [1480, -520], [1000, -880], [380, -940], [-260, -820], [-860, -930], [-1420, -700], [-1660, -120], [-1640, 480]] },
        { style: 'road', hw: 4.6, over: true, pts: [[-120, 1290], [-60, 1100], [-40, 960], [-20, 800], [60, 560], [330, 330], [700, 260], [1180, 220], [1420, 230], [1600, 215], [1780, 230], [1900, 260]] },
        { style: 'ramp', hw: 3.4, pts: [[620, 1002], [500, 985], [390, 930], [300, 830], [230, 700], [140, 580], [76, 540]], ends: 1 }
      ]
    },
    /* ---------- mountain, coast and country ---------- */
    {
      id: 'alpine', name: 'Passo Aurelio', cat: 'Mountain & country', kind: 'land', best: ['supercar', 'coupe', 'roadster', 'hatchback'], modes: ['free', 'trial', 'race'], seed: 97, hour: 8.2, weather: 'clear',
      text: 'Alpine pass with hairpins, a tunnel, steep drops, rock walls and viewpoints.',
      land: { size: 2300, cell: 8, amp: 210, freq: 0.0011, ridge: true, biome: 'alpine', trees: 'conifer', density: 0.8, blend: 34 },
      roads: [{ style: 'road', hw: 4, rail: true, start: 0.01, tunnels: [[0.415, 0.45], [0.86, 0.9]], bridges: [[0.605, 0.635]], pts: [[-840, 780, 18], [-640, 740, 24], [-420, 760, 33], [-250, 700, 42], [-300, 620, 49], [-480, 590, 57], [-560, 520, 64], [-470, 455, 71], [-270, 450, 80], [-110, 400, 89], [-160, 320, 96], [-340, 290, 105], [-420, 215, 113], [-330, 150, 120], [-140, 140, 129], [30, 80, 139], [180, 90, 147], [260, 20, 154], [200, -60, 161], [30, -90, 168], [-20, -170, 175], [90, -230, 181], [280, -250, 188], [420, -340, 192], [560, -470, 190], [640, -640, 183], [780, -760, 172]] }]
    },
    {
      id: 'coast', name: 'Costa Serena', cat: 'Mountain & country', kind: 'land', best: ['roadster', 'supercar', 'sedan', 'coupe'], modes: ['free', 'trial', 'race'], seed: 103, hour: 17.5, weather: 'clear',
      text: 'Coastal road above the sea at sunset: palm trees, cliffs, bridges and villages.',
      land: { size: 2600, cell: 9, amp: 58, freq: 0.0016, biome: 'coast', trees: 'palm', density: 0.4, water: 0, shore: true, blend: 30 },
      roads: [{ style: 'road', hw: 4.4, rail: true, start: 0.01, bridges: [[0.4, 0.43], [0.7, 0.725]], tunnels: [[0.55, 0.58]], pts: [[-1130, 170, 14], [-930, 120, 17], [-780, 170, 21], [-620, 90, 25], [-470, 110, 28], [-350, 20, 31], [-180, 60, 32], [-40, -20, 30], [110, 50, 26], [240, 150, 22], [390, 130, 19], [500, 30, 18], [640, 40, 20], [760, 130, 24], [900, 80, 25], [1010, 130, 22], [1130, 110, 18]] }],
      village: true
    },
    {
      id: 'country', name: 'Green Valley', cat: 'Mountain & country', kind: 'land', best: ['hatchback', 'sedan', 'wagon', 'suv', 'coupe', 'roadster'], modes: ['free', 'trial', 'race'], seed: 113, hour: 11, weather: 'cloudy',
      text: 'Rolling country road past farms, fields, hedges and small woods. Made for classics.',
      land: { size: 2200, cell: 8, amp: 34, freq: 0.0019, biome: 'meadow', trees: 'broad', density: 0.6 },
      roads: [{ style: 'road', hw: 3.7, closed: true, laps: 1, start: 0.01, pts: [[-760, 420], [-540, 520], [-300, 470], [-120, 560], [120, 620], [330, 520], [420, 380], [620, 330], [790, 180], [740, -20], [560, -90], [470, -240], [560, -420], [430, -580], [200, -600], [40, -480], [-60, -320], [-230, -290], [-390, -410], [-590, -430], [-760, -290], [-700, -110], [-560, 0], [-640, 150], [-820, 240]] }],
      farms: true
    },
    /* ---------- off-road ---------- */
    {
      id: 'dunes', name: 'Sahra Dunes', cat: 'Off-road', kind: 'land', best: ['pickup', 'suv'], modes: ['free', 'offroad', 'trial'], seed: 127, hour: 15.5, weather: 'clear', loose: true,
      text: 'Open desert with high dunes, soft sand, rock formations and a rally trail.',
      land: { size: 1900, cell: 6, amp: 30, freq: 0.0042, dunes: true, biome: 'desert', trees: 'cactus', density: 0.12 },
      roads: [{ style: 'sand', hw: 4.2, closed: true, laps: 1, start: 0.01, pts: [[-560, 380], [-330, 470], [-90, 400], [130, 480], [390, 430], [560, 260], [480, 60], [620, -120], [500, -330], [260, -400], [110, -270], [-80, -340], [-300, -470], [-520, -340], [-440, -140], [-620, 30], [-660, 230]] }]
    },
    {
      id: 'mudforest', name: 'Black Pine Trail', cat: 'Off-road', kind: 'land', best: ['pickup', 'suv'], modes: ['free', 'offroad', 'trial'], seed: 139, hour: 13, weather: 'rain', loose: true,
      text: 'Muddy forest trail with deep ruts, puddles, river crossings and fallen trees.',
      land: { size: 1300, cell: 5, amp: 40, freq: 0.0036, biome: 'wet', trees: 'conifer', density: 1.5, water: -10 },
      roads: [{ style: 'mud', hw: 2.8, closed: true, laps: 1, start: 0.01, pts: [[-380, 260], [-220, 330], [-60, 280], [60, 330], [230, 300], [330, 190], [270, 80], [340, -40], [310, -190], [180, -260], [70, -180], [-40, -230], [-160, -320], [-310, -260], [-290, -120], [-390, -20], [-440, 130]] }],
      logs: 26
    },
    {
      id: 'quarry', name: 'Redrock Quarry', cat: 'Off-road', kind: 'land', best: ['pickup', 'suv'], modes: ['free', 'offroad'], seed: 151, hour: 16.6, weather: 'clear', loose: true,
      text: 'Extreme off-road park: rock gardens, steep climbs, hill descents and an obstacle course.',
      land: { size: 1000, cell: 4, amp: 34, freq: 0.0058, biome: 'canyon', trees: 'cactus', density: 0.15, terrace: 9,
        mounds: [[-60, 60, 46, 17], [120, 130, 34, 13], [210, -60, 52, 21], [-190, -120, 44, 18], [20, -190, 38, 14], [-230, 120, 40, 15]] },
      roads: [{ style: 'gravel', hw: 3.6, start: 0.01, closed: true, laps: 1, pts: [[-300, 190], [-160, 230], [-60, 62], [60, 200], [120, 128], [250, 170], [320, 40], [212, -62], [280, -190], [130, -250], [18, -188], [-90, -270], [-188, -118], [-310, -190], [-350, -20], [-232, 118]] }],
      rocks: 260
    }
  ];

  // [title, what the map is good for] for the picker
  const WHY = { supercar: 'supercars', coupe: 'coupés', roadster: 'roadsters', hatchback: 'hatchbacks', sedan: 'sedans', wagon: 'estates', suv: 'SUVs', pickup: 'pickups' };

  // how well a map suits a car: 0 (no) to 3 (ideal)
  function score(map, car) {
    const id = `${car.make} ${car.model}`, y = carStartYear(car), rough = /wrangler|bronco|defender|raptor|g 63|hummer|land cruiser|jimny|trx|patrol|gladiator|rubicon|4runner|tacoma|hilux|pajero|niva|unimog|rivian|raptor r/i.test(id);
    let s = map.best.includes(car.body) ? 2 - map.best.indexOf(car.body) * 0.2 : 0;
    if (rough && map.cat === 'Off-road') s += 1.2;
    if (!rough && car.body === 'suv' && map.cat === 'Off-road') s -= 1;
    if (y < 1975 && ['country', 'glen', 'coast', 'altstadt'].includes(map.id)) s += 1.4;
    if (car.hp > 700 && ['proving', 'ring', 'interstate'].includes(map.id)) s += 1;
    if (LUXURY_MAKES.includes(plain(car.make)) && ['metro', 'coast', 'interstate'].includes(map.id)) s += 0.5;
    return s;
  }

  return { LIST, WHY, score, find: id => LIST.find(m => m.id === id) };
})();
