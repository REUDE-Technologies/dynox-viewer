// RTS Standard 10 — 10 kgf thrust and torque stand.
// Dimensions and quantities are measured from the 3D model (SolidWorks export, flattened to p<i> nodes).
// Coordinates: millimetres, Y up, thrust axis +Z (the propeller faces +Z), motor axis 718 mm above the floor.
import G from './standard-10.nodes.js';

const COVERS = new Set(G.covers);
const HW = new Set(Object.values(G.hw).flat());
const P = G.pieces;
const own = (...ids) => ids.flatMap((id) => P[id]).filter((i) => !COVERS.has(i) && !HW.has(i));
const HEAD = 130; // the sensing head lifts off the tower in the exploded view
const BASE = -110; // the base frame drops below the pillars
const CLAMP = -170; // floor clamps drop below the base

// Exploded view: straight moves parallel to the side view (Y up, Z along thrust).
const EX = {
  rail_L: [0, BASE, 0], rail_R: [0, BASE, 0], cross_F: [0, BASE, 0], cross_R: [0, BASE, 0],
  out_L: [0, BASE, 0], out_R: [0, BASE, 0], brace_SL: [0, BASE, 0], brace_SR: [0, BASE, 0],
  uclamp_F: [0, CLAMP, 0], uclamp_R: [0, CLAMP, 0], fclamp_L: [0, CLAMP, 0], fclamp_R: [0, CLAMP, 0],
  brace_FL: [0, 0, 130], brace_FR: [0, 0, 130], brace_RL: [0, 0, -130], brace_RR: [0, 0, -130],
  daq: [0, 0, -150], daqcase: [0, 0, -150],
  vsupport: [0, HEAD, 0], vcell: [0, HEAD, 50], holder: [0, HEAD, 110], hcells: [0, HEAD, 200],
  plate: [0, HEAD, 290], vib: [0, HEAD - 70, 290], motor: [0, HEAD, 360], prop: [0, HEAD, 440],
  rpm: [0, -20, 130], encl: [0, HEAD, 0],
};
// Table layout: braces are rotated about their own axis to lie flat.
const FLAT = {
  brace_FL: [['x', -45]], brace_FR: [['x', -45]], brace_RL: [['x', 45]], brace_RR: [['x', 45]],
  brace_SL: [['z', -45]], brace_SR: [['z', 45]],
};
const ORDER = [
  'rail_L', 'rail_R', 'pillar_L', 'pillar_R', 'prop', 'out_L', 'out_R',
  'brace_FL', 'brace_FR', 'brace_RL', 'brace_RR', 'brace_SL', 'brace_SR',
  'cross_F', 'cross_R', 'bridge_low', 'bridge_top', 'uclamp_F', 'uclamp_R', 'fclamp_L', 'fclamp_R',
  'encl', 'plate', 'holder', 'hcells', 'vcell', 'vsupport', 'motor', 'vib', 'rpm',
  'daqcase', 'daq', 'handle_L', 'handle_R',
];
const pieces = ORDER.map((id) => ({ id, nodes: P[id], ex: EX[id] || [0, 0, 0], flat: FLAT[id] }));

export default {
  id: 'standard-10',
  title: 'RTS Standard 10',
  subtitle: '10 kgf thrust and torque stand',
  url: 'model/rts-standard-10.glb',
  views: {
    iso: [-1, 0.55, 1.15],
    side: [-1, 0.05, 0.0001],
    front: [0.0001, 0.05, 1],
    top: [0.0005, 1, 0.001],
    wiring: [0.55, 0.42, -1],
    table: [-0.85, 1.25, 1.05],
  },
  explodeView: 'side',
  // Enclosures are taken off in the exploded view so the parts inside can be seen.
  hideExploded: ['encl', 'daqcase'],
  matOverrides: G.mats,
  sections: [
    { id: 'base', name: 'Base frame' },
    { id: 'tower', name: 'Pillar tower and bracing' },
    { id: 'head', name: 'Sensing head and propulsion' },
    { id: 'elec', name: 'Electronics' },
    { id: 'hw', name: 'Brackets and fixings' },
  ],
  pieces,
  // Cable runs for the wiring view (model coordinates, mm). Every run ends at the ROTRIX DAQ unit.
  wireRadius: 2.4,
  wires: [
    { key: 'thrust', label: 'Thrust load cell', color: '#e8630a', pts: [[122, 612, 44], [120, 590, 25], [118, 540, 14], [118, 480, 10], [118, 462, -30], [118, 446, -58]] },
    { key: 'torque', label: 'Torque load cells', color: '#1f5c99', pts: [[40, 708, 14], [60, 680, 10], [86, 640, 14], [96, 540, 14], [100, 480, 10], [102, 462, -30], [102, 446, -58]] },
    { key: 'torque2', label: 'Torque load cells', color: '#1f5c99', pts: [[205, 708, 14], [185, 680, 10], [158, 640, 14], [148, 540, 14], [144, 480, 10], [136, 462, -30], [136, 446, -58]] },
    { key: 'rpm', label: 'RPM sensor', color: '#2a9d8f', pts: [[122, 648, 190], [112, 606, 160], [110, 592, 80], [110, 588, 20], [110, 540, 16], [110, 480, 10], [110, 462, -30], [110, 446, -58]] },
    { key: 'vib', label: 'Vibration sensor', color: '#8e5bd6', pts: [[122, 628, 146], [132, 600, 110], [132, 592, 60], [130, 588, 20], [128, 540, 16], [128, 480, 10], [127, 462, -30], [127, 446, -58]] },
    { key: 'usb', label: 'USB to PC', color: '#4a5560', pts: [[120, 300, -60], [120, 220, -75], [120, 80, -130], [122, 52, -295], [122, 8, -400], [122, 8, -560]] },
  ],
  items: [
    {
      s: 'base', name: 'Base rails', code: '40 × 80 aluminium extrusion',
      qty: 2, mat: 'alu', nodes: own('rail_L', 'rail_R'),
      summary: 'Two long rails that sit flat on the floor and carry the whole stand.',
      size: '40 × 80 mm section, 750 mm long',
      material: 'Aluminium extrusion',
      level: 'Critical',
      why: 'They set the footprint along the thrust line. Thrust acts 718 mm above the floor, and the rails are what stop it tipping the stand.',
      steps: [
        'Lay both rails parallel on a flat floor, 85 mm apart.',
        'Slide T-nuts into the top slots for the pillar and brace brackets before anything closes the slot ends.',
        'Fit the two cross members between the rails.',
        'Check the frame sits flat with no rocking before going further.',
      ],
    },
    {
      s: 'base', name: 'Base cross members', code: '40 × 40 profile',
      qty: 2, mat: 'alu', nodes: own('cross_F', 'cross_R'),
      summary: 'Short ties between the two rails, one at the front and one at the rear.',
      size: '40 × 40 × 85 mm, two 90° brackets each',
      material: 'Aluminium extrusion',
      level: 'Important',
      why: 'They keep the rails parallel and square so the tower stands true and the thrust line stays straight.',
      steps: [
        'Fit a 90° bracket to each end of the cross member.',
        'Place it between the rails and bolt the brackets into the rail T-nuts.',
        'Check the rails are parallel, then tighten evenly.',
      ],
    },
    {
      s: 'base', name: 'Side outriggers', code: '40 × 40 profile',
      qty: 2, mat: 'alu', nodes: own('out_L', 'out_R'),
      summary: 'Arms on each side of the base, in line with the pillars, that widen the stance to 700 mm.',
      size: '40 × 40 × 227.5 mm',
      material: 'Aluminium extrusion',
      level: 'Important',
      why: 'Motor torque tries to roll the stand sideways. The outriggers give it a wide footprint so it stays planted.',
      steps: [
        'Slide T-nuts into the outrigger slots.',
        'Butt each outrigger against the outer face of a rail, level with the pillar feet.',
        'Fix it with its brackets and tighten.',
      ],
    },
    {
      s: 'base', name: 'Floor clamps', code: 'U-clamps and clamp bars',
      qty: '4 U-clamps, 2 bars', mat: 'steel', nodes: own('uclamp_F', 'uclamp_R', 'fclamp_L', 'fclamp_R'),
      summary: 'Clamps that hold the rail ends and the outriggers down.',
      size: 'U-clamps 165 × 40 × 43 mm, clamp bars 125 × 30 × 43 mm',
      level: 'Critical',
      why: 'Thrust tries to lift and slide the stand. Anchoring it keeps the readings clean and the test area safe.',
      steps: [
        'Set the base where it will run, on a level surface.',
        'Place a U-clamp over each rail end and a clamp bar over each outrigger.',
        'Anchor every clamp and tighten evenly.',
      ],
    },
    {
      s: 'tower', name: 'Pillars', code: '40 × 80 aluminium extrusion',
      qty: 2, mat: 'alu', nodes: own('pillar_L', 'pillar_R'),
      summary: 'Twin upright columns that lift the motor clear of the floor.',
      size: '40 × 80 × 710 mm',
      material: 'Aluminium extrusion',
      level: 'Critical',
      why: 'They carry all the thrust down into the base. Pillars out of square tilt the thrust line.',
      steps: [
        'Stand each pillar on its rail, 85 mm apart, with the wide face towards the propeller.',
        'Fix each foot with its 90° corner brackets.',
        'Check both pillars are vertical and parallel, then tighten fully.',
      ],
    },
    {
      s: 'tower', name: 'Diagonal braces', code: '40 × 40 profile at 45°',
      qty: 6, mat: 'alu', nodes: own('brace_FL', 'brace_FR', 'brace_RL', 'brace_RR', 'brace_SL', 'brace_SR'),
      summary: 'Angled struts at the front, rear and both sides that lock the pillars into rigid triangles.',
      size: '40 × 40 mm profile, about 400 mm long at the front and 320 mm at the sides and rear',
      material: 'Aluminium extrusion',
      level: 'Critical',
      why: 'The braces stop sway and damp vibration so the load cells read thrust, not wobble.',
      steps: [
        'Fit a 45° bracket at each end of the brace.',
        'Slide T-nuts into the slots where the brackets will land.',
        'Offer the brace in at 45° and bolt both ends.',
        'Fit all six, tighten evenly, then recheck that the pillars are vertical.',
      ],
    },
    {
      s: 'tower', name: 'Pillar bridges', code: '40 × 40 profile',
      qty: 2, mat: 'alu', nodes: own('bridge_low', 'bridge_top'),
      summary: 'Short cross pieces that tie the twin pillars into one stiff tower. The upper one carries the sensing head.',
      size: '40 × 40 × 85 mm',
      material: 'Aluminium extrusion',
      level: 'Important',
      why: 'They stop the pillars spreading or twisting under load.',
      steps: [
        'Fit the upper bridge with its centre 580 mm above the floor.',
        'Fit the lower bridge with its centre 330 mm above the floor, using four 90° brackets.',
        'Recheck that the pillars are parallel before the final tightening.',
      ],
    },
    {
      s: 'tower', name: 'Slot cover strips', code: 'Orange T-slot covers · REUDE standard',
      qty: '1 set', mat: 'slotcover', nodes: G.covers,
      summary: 'Orange strips pressed into the open T-slots of the aluminium frame. A standard feature of every DynoX stand.',
      size: '9 mm wide, cut to length for each slot',
      material: 'Flexible PVC, REUDE orange',
      level: 'Standard',
      why: 'They keep dust and small parts out of the slots, cover sharp edges, hold cables in place and give the stand its orange accent.',
      steps: [
        'Fit them after the frame is tightened and the cables are routed.',
        'Press each strip in by hand from one end to the other.',
        'Trim flush at brackets and profile ends.',
      ],
    },
    {
      s: 'tower', name: 'Carry handles', code: 'Polyamide grips',
      qty: 2, mat: 'black', nodes: own('handle_L', 'handle_R'),
      summary: 'A grip on the outside of each pillar for lifting and positioning the stand.',
      size: '145 mm long',
      material: 'Polyamide',
      level: 'Standard',
      why: 'They make the stand safer to move. Handles sit outside the load path and do not affect measurement.',
      steps: ['Screw each handle to the outer pillar slot, with its centre about 415 mm above the floor.'],
    },
    {
      s: 'head', name: 'Head mounting bracket', code: 'Four-plate bracket',
      qty: '1 set of 4', mat: 'sheet', nodes: own('vsupport'),
      summary: 'A gusseted bracket on the upper bridge that carries the whole sensing head.',
      size: '84 × 60 × 50 mm, 5 mm plate',
      level: 'Critical',
      why: 'It is the link between the sensors and the frame. Any play here shows up as noise in thrust and torque.',
      steps: [
        'Bolt the bracket to the upper bridge.',
        'Check it sits square to the pillars before fitting the load cell.',
      ],
    },
    {
      s: 'head', name: 'Thrust load cell', code: 'Vertical beam cell with clamp',
      qty: 1, mat: 'cell', nodes: own('vcell'),
      summary: 'A beam load cell standing upright on the head bracket. It bends forward and back with the thrust.',
      size: '32 × 32 × 130 mm',
      level: 'Critical',
      why: 'This is the cell that measures thrust, so every thrust figure depends on it.',
      steps: [
        'Bolt the lower end of the cell to the front face of the head bracket.',
        'Fit the clamp at its top end.',
        'Lead the cable down the pillar without tension.',
      ],
    },
    {
      s: 'head', name: 'Load-cell support bracket', code: 'Coupling bracket',
      qty: 1, mat: 'sheet', nodes: own('holder'),
      summary: 'A bracket that joins the top of the thrust cell to the two torque cells.',
      size: '200 × 90 × 70 mm',
      level: 'Critical',
      why: 'It carries thrust into the thrust cell and splits motor torque between the two torque cells.',
      steps: [
        'Bolt it to the top of the thrust cell.',
        'Check it is level and square to the thrust axis.',
      ],
    },
    {
      s: 'head', name: 'Torque load cells', code: 'Horizontal beam cell pair',
      qty: 2, mat: 'cell', nodes: own('hcells'),
      summary: 'Two beam cells on either side of the head that read the motor’s twisting reaction.',
      size: '32 × 32 × 130 mm each, 165 mm apart',
      level: 'Critical',
      why: 'Torque, with speed, gives shaft power and efficiency.',
      steps: [
        'Bolt each cell to the support bracket, pointing forward.',
        'Fit the motor mount across their front ends.',
        'Route both cables back along the bracket to the pillars.',
      ],
    },
    {
      s: 'head', name: 'Head enclosure', code: 'Back, upper and lower covers',
      qty: '1 set of 3', mat: 'cover', nodes: own('encl'),
      summary: 'A box around the head bracket and load cells. It is taken off in the exploded view; select it here to see it.',
      size: '251 × 227 × 197 mm',
      level: 'Standard',
      why: 'It shields the load cells and their wiring from dust, knocks and propeller wash.',
      steps: [
        'Fit the back cover, then the lower and upper covers.',
        'Screw the covers together and to the pillars.',
        'Check no cable is trapped and that the enclosure does not touch the load cells.',
      ],
    },
    {
      s: 'head', name: 'Motor mount', code: 'Two plates on 25 mm spacers',
      qty: '1 set of 2', mat: 'steel', nodes: own('plate'),
      summary: 'The rear plate spans the two torque cells and the front plate takes your test motor.',
      size: '200 × 207 mm, 5 mm front plate',
      level: 'Critical',
      why: 'A stiff mount keeps the motor square to the thrust axis, so all of the force reaches the cells.',
      steps: [
        'Bolt the rear plate across the front ends of the torque cells.',
        'Fit the front plate on its four spacers.',
        'Bolt the motor to the front plate and check the shaft is centred and square.',
      ],
    },
    {
      s: 'head', name: 'Vibration sensor board', code: 'ADXL345 accelerometer',
      qty: 1, mat: 'pcb', nodes: own('vib'),
      summary: 'A small accelerometer board on the motor mount that measures vibration close to the motor.',
      level: 'Important',
      why: 'It catches imbalance and loose parts early, before they damage the motor or the stand.',
      steps: [
        'Fit the board to the motor mount on its four spacers.',
        'Run its lead back to the DAQ unit, clear of the propeller.',
      ],
    },
    {
      s: 'head', name: 'RPM sensor', code: 'Sensor on an adjustable arm',
      qty: 1, mat: 'printed', nodes: own('rpm'),
      summary: 'A sensor on an arm from the upper bridge that reads motor speed from just below the motor.',
      size: 'Arm reaches 190 mm forward of the bridge',
      level: 'Important',
      why: 'Speed is needed for efficiency figures and thrust-versus-RPM curves.',
      steps: [
        'Fix the arm to the upper bridge through its T-nuts.',
        'Set the sensor close to the motor but clear of every moving part.',
        'Plug its lead into the RPM input on the DAQ unit.',
      ],
    },
    {
      s: 'head', name: 'Test motor', code: 'Brushless outrunner (reference)',
      qty: 1, mat: 'motor', nodes: own('motor'),
      summary: 'A brushless outrunner shown as a typical test unit. Your own motor fits in its place.',
      size: 'Ø89 mm',
      material: 'Brushless DC motor',
      level: 'Important',
      why: 'This is the unit under test.',
      steps: [
        'Bolt it to the front plate of the motor mount.',
        'Connect the phases to your ESC.',
        'Turn it by hand to check it spins freely.',
      ],
    },
    {
      s: 'head', name: 'Propeller', code: 'Two-blade propeller (reference)',
      qty: 1, mat: 'carbon', nodes: own('prop'),
      summary: 'A two-blade propeller, about 585 mm (23 inch) across, shown as the reference load.',
      size: 'About 585 mm diameter',
      level: 'Critical',
      why: 'The tips move very fast at full power. Good balance, tight hub bolts and a clear zone are essential for safety and clean data.',
      steps: [
        'Fit the propeller to the motor and tighten the hub bolts evenly.',
        'Check balance and tip clearance before every run.',
        'Keep everyone out of the propeller plane while testing.',
      ],
    },
    {
      s: 'elec', name: 'ROTRIX DAQ board', code: 'STM32-based acquisition',
      qty: 1, mat: 'pcb', nodes: own('daq'),
      summary: 'The board that reads every sensor and streams live data to the ROTRIX software.',
      size: '140 × 85 mm board',
      level: 'Critical',
      why: 'Every measurement passes through it on the way to your PC.',
      steps: [
        'Plug in the load-cell, RPM and vibration sensor leads.',
        'Connect it to the PC and confirm every sensor in ROTRIX.',
      ],
    },
    {
      s: 'elec', name: 'DAQ enclosure', code: 'Housing for the DAQ board',
      qty: 1, mat: 'case', nodes: own('daqcase'),
      summary: 'The box behind the pillars that protects the DAQ board. It is taken off in the exploded view; select it here to see it.',
      size: '144 × 89 × 40 mm',
      level: 'Standard',
      why: 'It keeps dust, knocks and propeller wash off the electronics.',
      steps: ['Fix the base to the rear of the tower, fit the board on its spacers, then close the cover with its four screws.'],
    },
    {
      s: 'hw', kind: 'hw', name: '90° corner brackets', code: '40 series',
      qty: G.hw.cb90.length, mat: 'bracket', nodes: G.hw.cb90,
      summary: 'Right-angle brackets at the pillar feet, the cross members and the lower bridge.',
      size: '40 × 40 × 35 mm',
      level: 'Important',
      why: 'They set the squareness of every right-angle joint.',
      steps: ['Load the T-nuts first, seat the bracket flush on both profiles, then tighten its screws.'],
    },
    {
      s: 'hw', kind: 'hw', name: '45° brace brackets', code: 'Diagonal end brackets',
      qty: G.hw.ab45.length, mat: 'bracket', nodes: G.hw.ab45,
      summary: 'Angled brackets that fix both ends of each diagonal brace.',
      size: '35 × 58 × 80 mm',
      level: 'Important',
      why: 'They hold each brace at exactly 45°, which is what makes the bracing work.',
      steps: ['Fit them to the brace ends first, then bolt into the rail and pillar slots.'],
    },
    {
      s: 'hw', kind: 'hw', name: 'Screws, nuts and spacers', code: 'Sensing head and enclosure fixings',
      qty: '1 set', mat: 'fastener', nodes: [...G.hw.screw, ...G.hw.tnut, ...G.hw.rivet, ...G.hw.spacer],
      summary: 'The cap screws, T-slot nuts, rivet nuts and spacers of the sensing head, RPM arm and enclosure.',
      level: 'Important',
      why: 'Even, correct tightness keeps the head square and the readings repeatable.',
      steps: ['Start each screw by hand, then tighten evenly around the joint.'],
    },
  ],
};
