/* ============================================================
   TUNING PARTS, DEFAULTS AND PERFORMANCE MATH
   Option fields understood by computeStats():
     price ($), kg (weight change), power (fraction, 0.1 = +10%),
     hpAdd, handling (points), downforce (points), drag (fraction),
     grip (multiplier), brake (stopping distance multiplier),
     accel (0-100 time multiplier)
   ============================================================ */

const ENGINES = [
  { id: 'stock', name: 'Stock engine' },
  { id: 'i4t', name: '2.0L Inline-4 Turbo', hp: 300, tq: 400, kg: -30, cyl: 4, forced: true, price: 8500 },
  { id: 'i5t', name: '2.5L Inline-5 Turbo', hp: 400, tq: 480, kg: -10, cyl: 5, forced: true, price: 14000 },
  { id: 'i6tt', name: '3.0L Inline-6 Twin-Turbo', hp: 450, tq: 600, kg: 20, cyl: 6, forced: true, price: 18000 },
  { id: 'rotary', name: '1.3L Twin-Rotor Turbo', hp: 300, tq: 330, kg: -55, cyl: 4, rotary: true, forced: true, price: 12000 },
  { id: 'v6tt', name: '3.5L V6 Twin-Turbo', hp: 520, tq: 650, kg: 15, cyl: 6, forced: true, price: 21000 },
  { id: 'v8', name: '5.0L V8', hp: 460, tq: 570, kg: 40, cyl: 8, price: 15000 },
  { id: 'v8bb', name: '7.0L V8 Big-Block', hp: 580, tq: 700, kg: 90, cyl: 8, price: 19000 },
  { id: 'v8sc', name: '6.2L V8 Supercharged', hp: 720, tq: 880, kg: 70, cyl: 8, forced: true, price: 26000 },
  { id: 'v10', name: '5.2L V10', hp: 640, tq: 600, kg: 60, cyl: 10, price: 45000 },
  { id: 'v12', name: '6.5L V12', hp: 800, tq: 720, kg: 110, cyl: 12, price: 90000 },
  { id: 'w16', name: '8.0L W16 Quad-Turbo', hp: 1500, tq: 1600, kg: 220, cyl: 16, forced: true, price: 350000 },
  { id: 'diesel', name: '3.0L Diesel I6 Twin-Turbo', hp: 340, tq: 750, kg: 70, cyl: 6, forced: true, diesel: true, price: 16000 },
  { id: 'hybrid', name: '4.0L V8 Twin-Turbo Hybrid', hp: 950, tq: 1000, kg: 170, cyl: 8, forced: true, price: 120000 },
  { id: 'ev2', name: 'Electric dual-motor', hp: 600, tq: 900, kg: 260, electric: true, price: 40000 },
  { id: 'ev3', name: 'Electric tri-motor', hp: 1000, tq: 1400, kg: 320, electric: true, price: 70000 }
];

const PARTS = {
  finish: [
    { id: 'gloss', name: 'Gloss' },
    { id: 'metallic', name: 'Metallic', price: 1500 },
    { id: 'pearl', name: 'Pearl', price: 3500 },
    { id: 'satin', name: 'Satin', price: 2200 },
    { id: 'matte', name: 'Matte', price: 2500 },
    { id: 'chrome', name: 'Chrome wrap', price: 6000 },
    { id: 'carbon', name: 'Carbon wrap', price: 4500 }
  ],
  livery: [
    { id: 'none', name: 'No livery' },
    { id: 'stripe', name: 'Side stripe', price: 400 },
    { id: 'dual', name: 'Double stripe', price: 600 },
    { id: 'roof', name: 'Two-tone roof', price: 1200 },
    { id: 'lower', name: 'Two-tone lower', price: 1200 },
    { id: 'checker', name: 'Checkered band', price: 900 },
    { id: 'flames', name: 'Hot-rod flames', price: 1500 }
  ],
  front: [
    { id: 'stock', name: 'Stock bumper' },
    { id: 'lip', name: 'Front lip', price: 450, kg: 2, downforce: 3, drag: 0.002 },
    { id: 'splitter', name: 'Carbon splitter + canards', price: 2200, kg: 3, downforce: 10, drag: 0.008, handling: 2 },
    { id: 'sport', name: 'Sport bumper', desc: 'Replaces the bumper', price: 1900, kg: 1, downforce: 4, drag: 0.003 },
    { id: 'race', name: 'Race bumper', desc: 'Big intake, splitter, canards', price: 3600, kg: -3, downforce: 14, drag: 0.012, handling: 2 }
  ],
  skirts: [
    { id: 'stock', name: 'Stock sills' },
    { id: 'sport', name: 'Sport side skirts', price: 600, kg: 3 },
    { id: 'carbon', name: 'Carbon side skirts', price: 1800, kg: -1, downforce: 3 }
  ],
  rear: [
    { id: 'stock', name: 'Stock rear bumper' },
    { id: 'diffuser', name: 'Rear diffuser', price: 900, downforce: 5, drag: 0.002 },
    { id: 'race', name: 'Race diffuser', price: 2600, kg: 2, downforce: 12, drag: 0.006 },
    { id: 'sport', name: 'Sport rear bumper', desc: 'Replaces the bumper', price: 1700, kg: 1, downforce: 6, drag: 0.003 },
    { id: 'gt', name: 'GT rear bumper', desc: 'With race diffuser', price: 3900, kg: -2, downforce: 14, drag: 0.007 }
  ],
  fenders: [
    { id: 'stock', name: 'Stock fenders' },
    { id: 'front', name: 'Wide front fenders', price: 2200, kg: 5, handling: 1, drag: 0.005 },
    { id: 'rear', name: 'Wide rear fenders', price: 2600, kg: 7, handling: 1, drag: 0.005 },
    { id: 'bolt', name: 'Bolt-on flares', price: 3400, kg: 9, handling: 3, drag: 0.01 },
    { id: 'wide', name: 'Full widebody', price: 8500, kg: 18, handling: 4, drag: 0.012 }
  ],
  hood: [
    { id: 'stock', name: 'Stock hood' },
    { id: 'vented', name: 'Vented hood', price: 1200, kg: -4 },
    { id: 'carbon', name: 'Carbon hood', price: 2400, kg: -10 },
    { id: 'carbonvent', name: 'Vented carbon hood', price: 3000, kg: -9 }
  ],
  spoiler: [
    { id: 'none', name: 'No spoiler' },
    { id: 'lip', name: 'Lip spoiler', price: 350, downforce: 3, drag: 0.002 },
    { id: 'ducktail', name: 'Ducktail', price: 900, downforce: 6, drag: 0.005 },
    { id: 'roof', name: 'Roof spoiler', price: 600, kg: 2, downforce: 4, drag: 0.003 },
    { id: 'gt', name: 'GT wing', price: 3200, kg: 6, downforce: 22, drag: 0.02, handling: 3 },
    { id: 'swan', name: 'Swan-neck wing', price: 4200, kg: 5, downforce: 26, drag: 0.018, handling: 4 }
  ],
  roofAcc: [
    { id: 'none', name: 'Nothing' },
    { id: 'rack', name: 'Roof rails', price: 500, kg: 6, drag: 0.01 },
    { id: 'box', name: 'Cargo box', price: 700, kg: 14, drag: 0.03 },
    { id: 'lightbar', name: 'LED light bar', price: 650, kg: 5, drag: 0.012 },
    { id: 'scoop', name: 'Roof scoop', price: 800, kg: 2, drag: 0.004 }
  ],
  mirrors: [
    { id: 'stock', name: 'Stock mirrors' },
    { id: 'sport', name: 'Twin-arm sport', price: 650 },
    { id: 'carbon', name: 'Carbon twin-arm', price: 1200, kg: -1 },
    { id: 'race', name: 'Small race mirrors', price: 480, kg: -2, drag: -0.004 }
  ],
  wheelRear: [
    { id: 'same', name: 'Same as front' },
    { id: '5spoke', name: '5-spoke', price: 800 },
    { id: 'multi', name: 'Multi-spoke', price: 1100 },
    { id: 'mesh', name: 'Mesh', price: 1700 },
    { id: 'ysplit', name: 'Forged Y-spoke', price: 2100, kg: -4 },
    { id: 'dish', name: 'Deep dish', price: 1400 },
    { id: 'turbine', name: 'Turbine', price: 1300 },
    { id: 'steel', name: 'Steelies', price: 200, kg: 3 }
  ],
  stagger: [
    { id: 'none', name: 'Same size' },
    { id: 'one', name: 'Rear +1"', price: 350, kg: 1 },
    { id: 'two', name: 'Rear +2"', price: 700, kg: 2 }
  ],
  rimFinish: [
    { id: 'gloss', name: 'Gloss' },
    { id: 'matte', name: 'Matte', price: 300 },
    { id: 'brushed', name: 'Brushed metal', price: 600 },
    { id: 'chrome', name: 'Chrome', price: 900 }
  ],
  wheelStyle: [
    { id: 'stock', name: 'Factory wheels' },
    { id: '5spoke', name: '5-spoke', price: 1600 },
    { id: 'multi', name: 'Multi-spoke', price: 2200 },
    { id: 'mesh', name: 'Mesh', price: 3400 },
    { id: 'ysplit', name: 'Forged Y-spoke', price: 4200, kg: -8, handling: 1 },
    { id: 'dish', name: 'Deep dish', price: 2800 },
    { id: 'turbine', name: 'Turbine', price: 2600 },
    { id: 'steel', name: 'Steelies', price: 400, kg: 6 }
  ],
  tires: [
    { id: 'street', name: 'Street', desc: 'Comfortable all-rounder', price: 600 },
    { id: 'sport', name: 'Sport', price: 1300, grip: 1.06, handling: 5 },
    { id: 'semislick', name: 'Semi-slick', price: 2400, grip: 1.14, handling: 10, brake: 0.92 },
    { id: 'drift', name: 'Drift', price: 900, grip: 0.94, handling: -3 },
    { id: 'offroad', name: 'Off-road A/T', price: 1600, grip: 0.9, handling: -8, kg: 24, drag: 0.02 },
    { id: 'whitewall', name: 'Classic whitewall', price: 1000, grip: 0.96 }
  ],
  intake: [
    { id: 'stock', name: 'Stock airbox' },
    { id: 'cai', name: 'Cold-air intake', price: 450, power: 0.03 },
    { id: 'carbon', name: 'Carbon intake', price: 1400, power: 0.05, kg: -2 }
  ],
  exhaust: [
    { id: 'stock', name: 'Stock exhaust' },
    { id: 'catback', name: 'Cat-back', price: 1600, power: 0.04, kg: -6 },
    { id: 'valved', name: 'Valved titanium', price: 4800, power: 0.06, kg: -11 },
    { id: 'straight', name: 'Straight pipe', price: 900, power: 0.08, kg: -12, desc: 'Very loud, pops & bangs' }
  ],
  ecu: [
    { id: 'stock', name: 'Stock map' },
    { id: 's1', name: 'Stage 1 tune', price: 650, power: 0.1 },
    { id: 's2', name: 'Stage 2 tune', price: 1800, power: 0.2 },
    { id: 's3', name: 'Stage 3 tune', price: 5200, power: 0.35 }
  ],
  induction: [
    { id: 'stock', name: 'Stock' },
    { id: 'turbo', name: 'Big single turbo', price: 7500, power: 0.35, kg: 12 },
    { id: 'twin', name: 'Twin-turbo kit', price: 12500, power: 0.5, kg: 22 },
    { id: 'sc', name: 'Supercharger', price: 8000, power: 0.4, kg: 18 }
  ],
  intercooler: [
    { id: 'stock', name: 'Stock' },
    { id: 'fmic', name: 'Front-mount intercooler', price: 1300, power: 0.04, kg: 6 }
  ],
  nitrous: [
    { id: 'none', name: 'No nitrous' },
    { id: 'n50', name: '50-shot', price: 700, hpAdd: 50, kg: 8 },
    { id: 'n100', name: '100-shot', price: 900, hpAdd: 100, kg: 9 },
    { id: 'n150', name: '150-shot', price: 1100, hpAdd: 150, kg: 10 }
  ],
  fuel: [
    { id: 'pump', name: 'Pump gas' },
    { id: 'race', name: 'Race fuel', price: 300, power: 0.04 },
    { id: 'e85', name: 'E85 flex fuel', price: 1200, power: 0.08 }
  ],
  tips: [
    { id: 'single', name: 'Single tip' },
    { id: 'dual', name: 'Dual tips' },
    { id: 'quad', name: 'Quad tips', price: 400 },
    { id: 'side', name: 'Side exit', price: 2200 },
    { id: 'hidden', name: 'Hidden' }
  ],
  tipFinish: [
    { id: 'chrome', name: 'Chrome' },
    { id: 'black', name: 'Black', price: 150 },
    { id: 'titanium', name: 'Burnt titanium', price: 450 },
    { id: 'carbon', name: 'Carbon', price: 500 }
  ],
  trans: [
    { id: 'stock', name: 'Stock gearbox' },
    { id: 'manual', name: 'Short-shift 6-speed manual', price: 3500, accel: 1.02, handling: 2 },
    { id: 'dct', name: '8-speed dual-clutch', price: 7500, accel: 0.94, kg: 10 },
    { id: 'seq', name: 'Sequential race gearbox', price: 18000, accel: 0.91, kg: -5 }
  ],
  drive: [
    { id: 'stock', name: 'Stock' },
    { id: 'FWD', name: 'Front-wheel drive', price: 4000 },
    { id: 'RWD', name: 'Rear-wheel drive', price: 4000 },
    { id: 'AWD', name: 'All-wheel drive', price: 9000, kg: 45 }
  ],
  diff: [
    { id: 'stock', name: 'Stock differential' },
    { id: 'lsd', name: 'Mechanical LSD', price: 1800, accel: 0.98, handling: 5 },
    { id: 'elsd', name: 'Electronic LSD', price: 4200, accel: 0.97, handling: 7 }
  ],
  suspension: [
    { id: 'stock', name: 'Stock suspension' },
    { id: 'springs', name: 'Lowering springs', price: 450, handling: 6 },
    { id: 'coilovers', name: 'Coilovers', price: 2200, handling: 12 },
    { id: 'air', name: 'Air suspension', price: 4500, kg: 15, handling: 5 },
    { id: 'rally', name: 'Rally suspension', price: 3800, handling: 4 },
    { id: 'lift', name: 'Lift kit', price: 2500, kg: 20, handling: -6, drag: 0.03 }
  ],
  swaybars: [
    { id: 'stock', name: 'Stock' },
    { id: 'sport', name: 'Sport anti-roll bars', price: 600, handling: 4 },
    { id: 'adjustable', name: 'Adjustable race bars', price: 1400, handling: 7 }
  ],
  brakes: [
    { id: 'stock', name: 'Stock brakes' },
    { id: 'sport', name: 'Sport pads & slotted discs', price: 800, brake: 0.95 },
    { id: 'street', name: 'Street kit (4-piston)', price: 2400, kg: 3, brake: 0.9 },
    { id: 'bbk', name: 'Big brake kit (6-piston)', price: 4500, kg: 6, brake: 0.86 },
    { id: 'race', name: 'Race kit (8-piston)', price: 7800, kg: 4, brake: 0.83 },
    { id: 'ceramic', name: 'Carbon-ceramic', price: 12000, kg: -12, brake: 0.8 }
  ],
  rotor: [
    { id: 'stock', name: 'As the brakes come' },
    { id: 'plain', name: 'Smooth' },
    { id: 'drilled', name: 'Cross-drilled', price: 350, brake: 0.99 },
    { id: 'slotted', name: 'Slotted', price: 380, brake: 0.985 },
    { id: 'both', name: 'Drilled & slotted', price: 520, brake: 0.98 },
    { id: 'wave', name: 'Wave', price: 690, kg: -3, brake: 0.985 }
  ],
  // ---------- interior ----------
  seatType: [
    { id: 'stock', name: 'Stock seats' },
    { id: 'comfort', name: 'Heated & cooled comfort seats', price: 2500, kg: 12, comfort: 10 },
    { id: 'sport', name: 'Sport seats', price: 1800, kg: -8, handling: 1, comfort: -2 },
    { id: 'bucket', name: 'Fixed-back buckets', price: 2600, kg: -22, handling: 2, comfort: -10 },
    { id: 'carbonshell', name: 'Carbon race shells', price: 6500, kg: -32, handling: 3, comfort: -18 }
  ],
  seatMaterial: [
    { id: 'stock', name: 'Stock material' },
    { id: 'leather', name: 'Leather', price: 1800, comfort: 4 },
    { id: 'alcantara', name: 'Alcantara', price: 2200, comfort: 2 },
    { id: 'quilted', name: 'Diamond-stitched leather', price: 3500, comfort: 6 },
    { id: 'fabric', name: 'Sport fabric', price: 600, comfort: 1 },
    { id: 'vinyl', name: 'Retro vinyl', price: 400, comfort: -2 }
  ],
  steering: [
    { id: 'stock', name: 'Stock wheel' },
    { id: 'sport', name: 'Flat-bottom sport wheel', price: 900, handling: 1 },
    { id: 'deepdish', name: 'Deep dish + quick release', price: 650, kg: -1 },
    { id: 'race', name: 'Race wheel with buttons', price: 2400, kg: -1, handling: 1 },
    { id: 'yoke', name: 'Yoke', price: 1500, comfort: -3 }
  ],
  steeringMaterial: [
    { id: 'stock', name: 'Stock grip' },
    { id: 'leather', name: 'Leather', price: 350 },
    { id: 'alcantara', name: 'Alcantara', price: 450 },
    { id: 'carbon', name: 'Carbon', price: 1100 },
    { id: 'wood', name: 'Wood', price: 500 }
  ],
  dashMaterial: [
    { id: 'stock', name: 'Stock dash' },
    { id: 'leather', name: 'Leather wrapped', price: 2500, comfort: 3 },
    { id: 'alcantara', name: 'Alcantara wrapped', price: 2800, comfort: 2 },
    { id: 'carbon', name: 'Carbon fiber', price: 4200, kg: -3 }
  ],
  trim: [
    { id: 'stock', name: 'Stock trim' },
    { id: 'piano', name: 'Piano black', price: 600 },
    { id: 'carbon', name: 'Carbon fiber', price: 1500, kg: -2 },
    { id: 'aluminum', name: 'Brushed aluminum', price: 900 },
    { id: 'wood', name: 'Wood', price: 1200, comfort: 1 },
    { id: 'matte', name: 'Matte black', price: 300 },
    { id: 'paint', name: 'Body color', price: 700 }
  ],
  gauges: [
    { id: 'analog', name: 'Analog dials', price: 600 },
    { id: 'digital', name: 'Digital cockpit', price: 1500 },
    { id: 'race', name: 'Race display', price: 2800, kg: -1 },
    { id: 'retro', name: 'Retro chrome dials', price: 900 }
  ],
  screen: [
    { id: 'none', name: 'No screen', kg: -3, comfort: -4 },
    { id: 'radio', name: 'Classic radio', price: 300 },
    { id: 'touch', name: 'Touchscreen', price: 1200, comfort: 2 },
    { id: 'big', name: 'Big tablet screen', price: 2500, comfort: 4 }
  ],
  knob: [
    { id: 'stock', name: 'Stock shift knob' },
    { id: 'aluminum', name: 'Aluminum ball', price: 80 },
    { id: 'titanium', name: 'Burnt titanium', price: 150 },
    { id: 'leather', name: 'Leather', price: 90 },
    { id: 'wood', name: 'Wood', price: 120 },
    { id: 'crystal', name: 'Crystal', price: 200 }
  ],
  pedals: [
    { id: 'stock', name: 'Stock pedals' },
    { id: 'aluminum', name: 'Aluminum pedals', price: 250 }
  ],
  cage: [
    { id: 'none', name: 'No cage' },
    { id: 'half', name: 'Bolt-in half cage', price: 1800, kg: 18, handling: 3, comfort: -6 },
    { id: 'full', name: 'Welded full cage', price: 4500, kg: 35, handling: 6, comfort: -12 }
  ],
  harness: [
    { id: 'none', name: 'Normal seatbelts' },
    { id: '4pt', name: '4-point harness', price: 350, comfort: -3 },
    { id: '6pt', name: '6-point harness', price: 650, comfort: -5 }
  ],
  rearSeats: [
    { id: 'stock', name: 'Rear seats' },
    { id: 'delete', name: 'Rear seat delete', price: 300, kg: -25, comfort: -6 }
  ],
  weight: [
    { id: 'stock', name: 'Full interior' },
    { id: 'light', name: 'No sound deadening', price: 400, kg: -35, comfort: -6 },
    { id: 'stripped', name: 'Fully stripped cabin', price: 600, kg: -90, handling: 2, comfort: -20 }
  ],
  sound: [
    { id: 'stock', name: 'Stock audio' },
    { id: 'premium', name: 'Premium sound', price: 1800, kg: 8, comfort: 3 },
    { id: 'competition', name: 'Competition subwoofers', price: 3500, kg: 30, comfort: 2 }
  ],
  drivingSide: [
    { id: 'auto', name: 'Like the real car' },
    { id: 'lhd', name: 'Left-hand drive' },
    { id: 'rhd', name: 'Right-hand drive' }
  ],
  headlights: [
    { id: 'halogen', name: 'Halogen', color: '#ffe2a0' },
    { id: 'xenon', name: 'Xenon HID', color: '#dce8ff', price: 700 },
    { id: 'led', name: 'LED', color: '#f4f9ff', price: 1100 },
    { id: 'ice', name: 'Ice blue', color: '#9fd0ff', price: 400 },
    { id: 'yellow', name: 'Selective yellow', color: '#ffc93c', price: 350 },
    { id: 'custom', name: 'Custom color', price: 900 }
  ],
  housing: [
    { id: 'chrome', name: 'Chrome housing' },
    { id: 'black', name: 'Blacked-out', price: 450 }
  ],
  drl: [
    { id: 'none', name: 'No DRL' },
    { id: 'strip', name: 'LED strip DRL', price: 400 }
  ],
  taillights: [
    { id: 'stock', name: 'Red', color: '#d4111b' },
    { id: 'smoked', name: 'Smoked', color: '#5a0b10', price: 450 },
    { id: 'led', name: 'LED light bar', color: '#ff2340', price: 800 },
    { id: 'clear', name: 'Clear lens', color: '#e9e9ee', price: 300 }
  ]
};

// Keys whose options are read generically by computeStats (engine is handled separately)
// size: disc in the rim, span: half the caliper's angle, deep: caliper width, rotor: the discs that come with it
const BRAKE_KIT = {
  stock: { size: 0.7, span: 0.42, deep: 0.06, pistons: 1, rotor: 'plain' }, sport: { size: 0.72, span: 0.44, deep: 0.06, pistons: 1, rotor: 'slotted' }, street: { size: 0.78, span: 0.5, deep: 0.066, pistons: 2, rotor: 'plain' },
  bbk: { size: 0.84, span: 0.6, deep: 0.075, pistons: 3, rotor: 'drilled' }, race: { size: 0.88, span: 0.72, deep: 0.08, pistons: 4, rotor: 'slotted' }, ceramic: { size: 0.86, span: 0.62, deep: 0.075, pistons: 3, rotor: 'drilled' }
};

const STAT_KEYS = ['finish', 'livery', 'front', 'skirts', 'rear', 'fenders', 'hood', 'spoiler', 'roofAcc', 'mirrors',
  'wheelStyle', 'wheelRear', 'stagger', 'rimFinish', 'tires', 'intake', 'exhaust', 'ecu', 'induction', 'intercooler', 'nitrous', 'fuel',
  'tips', 'tipFinish', 'trans', 'diff', 'suspension', 'swaybars', 'brakes', 'rotor',
  'headlights', 'housing', 'drl', 'taillights',
  'seatType', 'seatMaterial', 'steering', 'steeringMaterial', 'dashMaterial', 'trim', 'gauges', 'screen',
  'knob', 'pedals', 'cage', 'harness', 'rearSeats', 'weight', 'sound'];

// interior colors that can stay "factory": the real 3D model's own color
const FACTORY_COLOR_KEYS = ['paint', 'seatColor', 'stitchColor', 'dashColor', 'steeringColor', 'carpetColor', 'headlinerColor', 'beltColor'];

// Parts that make no sense on an electric motor
const COMBUSTION_ONLY = ['intake', 'exhaust', 'induction', 'intercooler', 'nitrous', 'fuel', 'tips', 'tipFinish'];

// complete exterior packages; every part in them can still be swapped on its own afterwards
const BODY_KITS = [
  { id: 'factory', name: 'Factory body', desc: 'Every panel back to stock', set: { front: 'stock', skirts: 'stock', rear: 'stock', fenders: 'stock', hood: 'stock', spoiler: 'none', canards: false } },
  { id: 'oem', name: 'OEM+', desc: 'Front lip, sport skirts, diffuser, lip spoiler', set: { front: 'lip', skirts: 'sport', rear: 'diffuser', fenders: 'stock', hood: 'stock', spoiler: 'lip', canards: false } },
  { id: 'sport', name: 'Sport bumper kit', desc: 'Both bumpers replaced, skirts, vented hood, ducktail', set: { front: 'sport', skirts: 'sport', rear: 'sport', fenders: 'stock', hood: 'vented', spoiler: 'ducktail', canards: false } },
  { id: 'aero', name: 'Time-attack aero', desc: 'Splitter, canards, race diffuser, carbon hood, GT wing', set: { front: 'splitter', skirts: 'carbon', rear: 'race', fenders: 'stock', hood: 'carbonvent', spoiler: 'gt', canards: false } },
  { id: 'bolt', name: 'Bolt-on widebody', desc: 'Riveted flares, splitter with rods, vented hood, ducktail', set: { front: 'splitter', skirts: 'carbon', rear: 'race', fenders: 'bolt', hood: 'vented', spoiler: 'ducktail', canards: false } },
  { id: 'smooth', name: 'Smooth widebody', desc: 'Molded wide fenders, both bumpers, carbon hood', set: { front: 'sport', skirts: 'sport', rear: 'gt', fenders: 'wide', hood: 'carbon', spoiler: 'ducktail', canards: true } },
  { id: 'race', name: 'GT race kit', desc: 'Race bumpers, wide fenders, swan-neck wing', set: { front: 'race', skirts: 'carbon', rear: 'gt', fenders: 'wide', hood: 'carbonvent', spoiler: 'swan', canards: false } }
];

const PRESETS = [
  { id: 'stock', name: 'Stock look', set: { front: 'stock', skirts: 'stock', rear: 'stock', fenders: 'stock', hood: 'stock', spoiler: 'none', roofAcc: 'none', mirrors: 'stock', canards: false, mudflaps: false, towhook: false, rideHeight: 0, suspension: 'stock' } },
  { id: 'street', name: 'Street', set: { front: 'lip', skirts: 'sport', rear: 'diffuser', fenders: 'stock', spoiler: 'lip', rideHeight: -30, suspension: 'springs', wheelStyle: 'multi', tires: 'sport', roofAcc: 'none', mudflaps: false } },
  { id: 'track', name: 'Time Attack', set: { front: 'splitter', skirts: 'carbon', rear: 'race', hood: 'carbonvent', spoiler: 'gt', towhook: true, rideHeight: -40, suspension: 'coilovers', tires: 'semislick', seatType: 'carbonshell', harness: '6pt', cage: 'full', weight: 'stripped', brakes: 'bbk', wheelStyle: 'ysplit', roofAcc: 'none', mudflaps: false } },
  { id: 'wide', name: 'Widebody', set: { front: 'splitter', skirts: 'carbon', rear: 'race', fenders: 'wide', hood: 'vented', spoiler: 'ducktail', rideHeight: -55, suspension: 'air', wheelStyle: 'dish', roofAcc: 'none', mudflaps: false } },
  { id: 'drift', name: 'Drift', set: { front: 'lip', skirts: 'sport', fenders: 'wide', spoiler: 'swan', tires: 'drift', diff: 'lsd', rideHeight: -35, suspension: 'coilovers', exhaust: 'straight', towhook: true, seatType: 'bucket', harness: '4pt', cage: 'full', mudflaps: false } },
  { id: 'rally', name: 'Rally', set: { front: 'stock', skirts: 'stock', rear: 'stock', fenders: 'stock', hood: 'vented', spoiler: 'lip', roofAcc: 'scoop', mudflaps: true, rideHeight: 30, suspension: 'rally', tires: 'offroad', towhook: true } },
  { id: 'offroad', name: 'Off-road', set: { front: 'stock', skirts: 'stock', fenders: 'stock', spoiler: 'none', roofAcc: 'lightbar', mudflaps: true, rideHeight: 90, suspension: 'lift', tires: 'offroad', wheelStyle: 'steel', rimSize: 17, rimColor: '#141414' } },
  { id: 'stance', name: 'Stance', set: { front: 'lip', skirts: 'sport', fenders: 'stock', spoiler: 'ducktail', rideHeight: -80, suspension: 'air', wheelStyle: 'mesh', tint: 60, roofAcc: 'none', mudflaps: false } }
];

// one click sets a whole interior look
const INTERIOR_PRESETS = [
  { id: 'istock', name: 'Stock', stock: true },
  { id: 'luxury', name: 'Luxury', set: { seatType: 'comfort', seatMaterial: 'quilted', seatColor: '#d8c3a5', stitchColor: '#8c6a3f', steeringMaterial: 'leather', steeringColor: '#3b2a20', dashMaterial: 'leather', dashColor: '#3b2a20', trim: 'wood', ambient: true, ambientColor: '#ffb26b', sound: 'premium', screen: 'big', cage: 'none', harness: 'none', weight: 'stock' } },
  { id: 'sport', name: 'Sport', set: { seatType: 'sport', seatMaterial: 'alcantara', seatColor: '#1f2023', stitchColor: '#c1121f', steering: 'sport', steeringMaterial: 'alcantara', trim: 'carbon', pedals: 'aluminum', gauges: 'digital', beltColor: '#c1121f' } },
  { id: 'track', name: 'Track', set: { seatType: 'carbonshell', seatMaterial: 'alcantara', harness: '6pt', harnessColor: '#c1121f', cage: 'full', rearSeats: 'delete', weight: 'stripped', steering: 'race', steeringMaterial: 'alcantara', gauges: 'race', screen: 'none', trim: 'carbon', dashMaterial: 'alcantara', extinguisher: true, sound: 'stock', ambient: false } },
  { id: 'jdm', name: 'JDM', set: { seatType: 'bucket', seatMaterial: 'fabric', seatColor: '#c1121f', stitchColor: '#111111', steering: 'deepdish', steeringMaterial: 'leather', harness: '4pt', harnessColor: '#c1121f', gaugePod: true, knob: 'titanium', pedals: 'aluminum', cage: 'half' } },
  { id: 'retro', name: 'Retro', set: { seatType: 'stock', seatMaterial: 'vinyl', seatColor: '#6b3f22', stitchColor: '#d8c3a5', steering: 'stock', steeringMaterial: 'wood', gauges: 'retro', trim: 'wood', screen: 'radio', knob: 'wood', carpetColor: '#5a3825' } },
  { id: 'show', name: 'Show car', set: { seatMaterial: 'quilted', seatColor: '#f8f9fa', stitchColor: '#00b4d8', dashColor: '#f1f3f5', ambient: true, ambientColor: '#00e5ff', sound: 'competition', screen: 'big', trim: 'piano', beltColor: '#00b4d8' } }
];

const INTERIOR_SWATCHES = ['#111111', '#2b2d31', '#5a5d63', '#9ca3af', '#f1f3f5', '#d8c3a5', '#8c6a3f', '#6b3f22',
  '#3b2a20', '#c1121f', '#7f1d1d', '#ff6b00', '#ffb703', '#14532d', '#1d4ed8', '#1e3a5f', '#7b2cbf', '#00b4d8'];

const PAINT_SWATCHES = ['#c1121f', '#e63946', '#ff6b00', '#ffb703', '#ffd60a', '#9ef01a', '#2a9d8f', '#14532d',
  '#0ea5e9', '#1d4ed8', '#3a0ca3', '#7b2cbf', '#ff4d9d', '#f8f9fa', '#adb5bd', '#495057', '#111111', '#6b4f3a'];
const RIM_SWATCHES = ['#c9ced3', '#4a4f55', '#141414', '#f1f3f5', '#c9a227', '#8c6a3f', '#eef2f6', '#c1121f', '#1d4ed8'];
const CALIPER_SWATCHES = ['#55595f', '#c1121f', '#ffb703', '#1d4ed8', '#16a34a', '#111111', '#f1f3f5', '#ff6b00'];
const LIGHT_SWATCHES = ['#ffffff', '#ffe2a0', '#9fd0ff', '#ffc93c', '#00e5ff', '#7c3aed', '#ff2d95', '#22c55e', '#ff3b30'];

/* ---------- Engine info ---------- */

function parseEngine(text) {
  const t = String(text || '');
  const electric = /electric/i.test(t);
  const m = t.match(/\b(?:V|W|I|Flat-|Inline-)(\d{1,2})\b/i);
  return {
    electric,
    rotary: /rotor|rotary/i.test(t),
    diesel: /diesel/i.test(t),
    forced: /turbo|supercharg/i.test(t),
    cyl: electric ? 0 : (m ? parseInt(m[1], 10) : 4)
  };
}

function engineInfo(car, cfg) {
  const stock = parseEngine(car.engine);
  const swap = ENGINES.find(e => e.id === cfg.engine);
  if (!swap || swap.id === 'stock') {
    return { ...stock, name: car.engine || 'Stock engine', hp: car.hp, tq: car.tq, kg: 0, price: 0, stockElectric: stock.electric };
  }
  return {
    electric: !!swap.electric, rotary: !!swap.rotary, diesel: !!swap.diesel, forced: !!swap.forced,
    cyl: swap.cyl || 0, name: swap.name, hp: swap.hp, tq: swap.tq,
    // swapping an EV for a combustion engine removes the battery weight (and vice versa)
    kg: swap.kg - (stock.electric ? 260 : 0),
    price: swap.price, stockElectric: stock.electric
  };
}

/* ---------- Defaults ---------- */

const DEFAULT_COLORS = ['#c1121f', '#1d4ed8', '#f8f9fa', '#111111', '#9ca3af', '#ffb703', '#14532d', '#7b2cbf', '#0ea5e9', '#e63946', '#ff6b00'];

// "factory" paint keeps the real 3D model's own colors; the parts view needs a color for it
function factoryPaint(car) {
  let hash = 0;
  for (const ch of car.id || car.model || '') hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return DEFAULT_COLORS[hash % DEFAULT_COLORS.length];
}

function paintColor(car, cfg) {
  return cfg.paint === 'factory' ? factoryPaint(car) : cfg.paint;
}

function defaultConfig(car) {
  const y = carStartYear(car);
  const ev = parseEngine(car.engine).electric;
  const modernRim = { hatchback: 17, sedan: 18, wagon: 18, coupe: 19, roadster: 17, suv: 20, pickup: 20, supercar: 20 }[car.body] || 18;
  return {
    paint: 'factory', finish: 'gloss',
    livery: 'none', liveryColor: '#ffffff', raceNumber: '',
    front: 'stock', skirts: 'stock', rear: 'stock', fenders: 'stock', hood: 'stock', spoiler: 'none',
    roofAcc: 'none', mirrors: 'stock', canards: false, mudflaps: false, towhook: false,
    wheelStyle: 'stock', wheelRear: 'same', stagger: 'none', rimFinish: 'gloss',
    rimSize: y < 1975 ? 15 : y < 1995 ? 16 : modernRim,
    rimColor: y < 1975 ? '#eef2f6' : '#c9ced3',
    tires: y < 1966 ? 'whitewall' : 'street',
    caliper: car.hp > 450 ? '#c1121f' : '#55595f',
    engine: 'stock', intake: 'stock', exhaust: 'stock', ecu: 'stock', induction: 'stock',
    intercooler: 'stock', nitrous: 'none', fuel: 'pump',
    tips: ev ? 'hidden' : 'dual', tipFinish: 'chrome',
    trans: 'stock', drive: 'stock', diff: 'stock',
    suspension: 'stock', rideHeight: 0, swaybars: 'stock', brakes: 'stock', rotor: 'stock',
    headlights: y >= 2014 ? 'led' : y >= 2002 ? 'xenon' : 'halogen', headColor: '#ffffff', housing: 'chrome',
    drl: y >= 2010 ? 'strip' : 'none', drlColor: '#ffffff',
    taillights: 'stock', underglow: false, underglowColor: '#00e5ff', tint: 15,
    plate: 'TUNELAB',
    // interior
    seatType: 'stock', seatMaterial: 'stock', seatColor: 'factory', stitchColor: 'factory',
    steering: 'stock', steeringMaterial: 'stock', steeringColor: 'factory',
    dashMaterial: 'stock', dashColor: 'factory', trim: 'stock',
    gauges: y < 1970 ? 'retro' : y < 2012 ? 'analog' : 'digital',
    screen: y >= 2012 ? 'touch' : y >= 1980 ? 'radio' : 'none',
    knob: 'stock', pedals: 'stock', cage: 'none', cageColor: '#d1d5db', harness: 'none', harnessColor: '#c1121f',
    rearSeats: 'stock', weight: 'stock', sound: 'stock', carpetColor: 'factory', headlinerColor: 'factory', beltColor: 'factory',
    ambient: false, ambientColor: '#7c3aed', gaugePod: false, extinguisher: false, drivingSide: 'auto'
  };
}

function findOpt(key, id) {
  return (PARTS[key] || []).find(o => o.id === id) || null;
}

/* ---------- Performance math ---------- */

const BODY_HANDLING = { supercar: 72, coupe: 62, roadster: 64, hatchback: 56, sedan: 52, wagon: 48, suv: 36, pickup: 28 };
const BODY_AERO = { supercar: 1.06, coupe: 1.0, roadster: 0.96, sedan: 0.97, hatchback: 0.93, wagon: 0.95, suv: 0.8, pickup: 0.72 };

function computeStats(car, cfg) {
  const def = defaultConfig(car);
  const eng = engineInfo(car, cfg);
  let price = eng.price || 0;
  let kg = car.kg + (eng.kg || 0);
  let handling = 0, downforce = 0, drag = 0, grip = 1, brake = 1, accel = 1, power = 0, hpAdd = 0, comfort = 0;
  const forced = eng.forced || (cfg.induction && cfg.induction !== 'stock');

  for (const key of STAT_KEYS) {
    if (cfg[key] === def[key]) continue;          // what the car came with is free
    if (eng.electric && COMBUSTION_ONLY.includes(key)) continue;
    const o = findOpt(key, cfg[key]);
    if (!o) continue;
    price += o.price || 0;
    kg += o.kg || 0;
    handling += o.handling || 0;
    downforce += o.downforce || 0;
    drag += o.drag || 0;
    grip *= o.grip || 1;
    brake *= o.brake || 1;
    accel *= o.accel || 1;
    hpAdd += o.hpAdd || 0;
    comfort += o.comfort || 0;
    let p = o.power || 0;
    if (key === 'ecu') p *= eng.electric ? 0.6 : forced ? 1 : 0.45;
    if (key === 'intercooler' && !forced) p = 0;
    if (key === 'fuel' && eng.diesel) p = 0;
    power += p;
  }

  // drivetrain conversion
  const drive = cfg.drive && cfg.drive !== 'stock' ? cfg.drive : car.drive;
  if (drive !== car.drive) {
    const o = findOpt('drive', drive);
    price += o.price; kg += o.kg || 0;
    if (car.drive === 'AWD') kg -= 45;
  }

  // wheels, paint and small extras
  const rimDelta = cfg.rimSize - def.rimSize;
  kg += rimDelta * 2;
  handling += Math.max(-4, Math.min(4, rimDelta * 0.8));
  if (rimDelta > 0) price += rimDelta * 350;
  if (cfg.paint !== def.paint) price += 3000;
  if (cfg.liveryColor !== def.liveryColor && cfg.livery !== 'none') price += 200;
  if (cfg.caliper !== def.caliper) price += 250;
  if (cfg.rimColor !== def.rimColor) price += 300;
  if (cfg.underglow) price += 500;
  if (cfg.tint !== def.tint) price += 250;
  if (cfg.mudflaps) { price += 250; kg += 3; }
  if (cfg.towhook) price += 60;
  if (cfg.canards && !['splitter', 'race'].includes(cfg.front)) { price += 450; downforce += 3; }

  // interior colors and extras
  for (const key of ['seatColor', 'stitchColor', 'dashColor', 'steeringColor', 'carpetColor', 'headlinerColor', 'beltColor']) {
    if (cfg[key] !== def[key]) price += key === 'seatColor' || key === 'dashColor' ? 900 : 150;
  }
  if (cfg.ambient) { price += 600; comfort += 2; }
  if (cfg.gaugePod) { price += 450; kg += 1; }
  if (cfg.extinguisher) { price += 150; kg += 2; }
  if (cfg.cage !== 'none' && cfg.cageColor !== def.cageColor) price += 300;

  // ride height
  const rh = cfg.rideHeight || 0;
  const goodSusp = ['coilovers', 'air', 'springs'].includes(cfg.suspension);
  if (rh < 0) handling += Math.min(6, -rh / 10) * (goodSusp ? 1 : 0.6) - (rh < -60 && !goodSusp ? 5 : 0);
  else handling -= rh / 14;
  drag += Math.max(0, rh) / 3000;

  // power
  const hp = Math.round(eng.hp * (1 + power) + hpAdd);
  const tq = Math.round(eng.tq * (1 + power * 0.9) + hpAdd * 1.3);
  kg = Math.max(400, Math.round(kg));

  // 0-100 km/h: power-to-weight time, blended with a traction limit
  const x = kg / hp;
  let t0 = (0.95 * x + 0.1) * accel;
  if (drive === 'AWD') t0 *= 0.95;
  if (eng.electric) t0 *= 0.88;
  if (eng.diesel) t0 *= 1.04;
  let floor = { AWD: 2.2, RWD: 2.9, FWD: 3.8 }[drive] || 2.9;
  if (eng.electric) floor *= 0.86;
  if (cfg.diff !== 'stock' && drive !== 'AWD') floor *= 0.95;
  floor /= grip;
  const zero100 = Math.max(1.6, Math.pow(Math.pow(t0, 4) + Math.pow(floor, 4), 0.25));

  // top speed
  let top = 37.4 * Math.cbrt(hp) * (BODY_AERO[car.body] || 0.97) * (1 - drag);
  if (eng.electric) top = Math.min(top, 240 + Math.max(0, hp - 400) * 0.13);
  if (cfg.trans === 'seq') top *= 1.02;
  top = Math.min(top, 500);

  // handling and braking
  const weightBonus = Math.max(-15, Math.min(8, (1450 - kg) / 45));
  handling += (BODY_HANDLING[car.body] || 50) + weightBonus + (grip - 1) * 90 + downforce * 0.3 + (drive === 'AWD' ? 2 : 0);
  handling = Math.max(5, Math.min(100, handling));
  let braking = 36 * brake / Math.pow(grip, 0.9) + Math.max(-2, (kg - 1500) / 150) - downforce * 0.04 + (['suv', 'pickup'].includes(car.body) ? 2 : 0);
  braking = Math.max(27, Math.min(60, braking));

  // comfort: luxury cars start high, race cars and old cars low
  const BODY_COMFORT = { suv: 70, sedan: 68, wagon: 66, hatchback: 56, coupe: 56, pickup: 56, roadster: 46, supercar: 42 };
  comfort += (BODY_COMFORT[car.body] || 55) + (LUXURY_MAKES.includes(plain(car.make)) ? 12 : 0) - (carStartYear(car) < 1980 ? 10 : 0);
  comfort = Math.max(0, Math.min(100, comfort));

  const clamp01 = v => Math.max(0, Math.min(1, v));
  const rating = Math.round(999 * (
    0.42 * clamp01((11 - zero100) / 9.3) +
    0.18 * clamp01((top - 140) / 320) +
    0.30 * (handling / 100) +
    0.10 * clamp01((48 - braking) / 20)));

  return {
    hp, tq, kg, drive,
    hpt: Math.round(hp / kg * 1000),
    zero100: Math.round(zero100 * 10) / 10,
    top: Math.round(top),
    handling: Math.round(handling),
    braking: Math.round(braking * 10) / 10,
    comfort: Math.round(comfort),
    downforce,
    nitrous: eng.electric ? 0 : hpAdd,
    cost: Math.round(price),
    rating,
    tier: ratingTier(rating),
    engineName: eng.name,
    electric: eng.electric
  };
}

function ratingTier(r) {
  if (r < 250) return 'Daily';
  if (r < 450) return 'Street';
  if (r < 620) return 'Sport';
  if (r < 780) return 'Super';
  if (r < 900) return 'Hyper';
  return 'Legend';
}

function formatMoney(n) {
  return '$' + Math.round(n).toLocaleString('en-US');
}
