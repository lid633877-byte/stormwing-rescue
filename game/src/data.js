// STORMWING data: 3 aircraft, 3 regions, 12 missions, 9 upgrade levels, 12 achievements.
// Everything is data-driven: one flight model + four objective evaluators serve all 12 missions.

export const AIRCRAFT = [
  {
    id: 'kestrel', name: 'KESTREL', role: 'Rescue trainer', unlockAfter: -1,
    maxSpeed: 82, accel: 9, turn: 1.0, climb: 1.0, stall: 26, hull: 100, gustResist: 0.7,
    body: '#f4ead2', accent: '#ff7a1a', wing: '#e8dcc0', canopy: '#123a52', props: 1, span: 1.0,
    blurb: 'Stable, forgiving, stalls late. The plane that teaches you the storm.',
  },
  {
    id: 'peregrine', name: 'PEREGRINE', role: 'Storm courier', unlockAfter: 3,
    maxSpeed: 104, accel: 13, turn: 1.35, climb: 1.25, stall: 34, hull: 85, gustResist: 0.85,
    body: '#dfe9f2', accent: '#0fb5c9', wing: '#c3d4e4', canopy: '#0b2c44', props: 1, span: 0.92,
    blurb: 'Fast and eager. Rewards a light hand, punishes a heavy one.',
  },
  {
    id: 'albatross', name: 'ALBATROSS', role: 'Heavy lifter', unlockAfter: 7,
    maxSpeed: 88, accel: 8, turn: 0.82, climb: 0.9, stall: 24, hull: 140, gustResist: 1.5,
    body: '#f2e3c8', accent: '#d63c2a', wing: '#e0cda6', canopy: '#17384a', props: 2, span: 1.18,
    blurb: 'Twin props, thick skin, shrugs off crosswinds. Built for relief runs.',
  },
];

export const REGIONS = {
  coast: {
    name: 'EMERALD COAST', headingBase: 260,
    sky: ['#7ec8e8', '#cfeef2', '#e6f2df'], sun: '#fff3c4', fog: 'rgba(207,238,242,',
    water: ['#12849c', '#158ca6', '#107b94'], sand: '#eed9a4',
    land: ['#49a35c', '#54ab63', '#439a56', '#5fb26a'], dark: '#1f6b46',
    landmark: 'lighthouse',
  },
  canyon: {
    name: 'REDSTONE CANYON', headingBase: 95,
    sky: ['#8fc7e8', '#f6ddae', '#ffe9c4'], sun: '#fff0b8', fog: 'rgba(246,221,174,',
    water: ['#1b8a8f', '#25a3a0', '#157a80'], sand: '#e8c188',
    land: ['#cb7742', '#d1824a', '#c26e3c', '#d68c52'], dark: '#8a4426',
    landmark: 'bridge',
  },
  frost: {
    name: 'FROSTLINE SOUND', headingBase: 330,
    sky: ['#33415e', '#7d94b8', '#c9d9ea'], sun: '#ffe9b0', fog: 'rgba(190,208,228,',
    water: ['#1c3a52', '#244a66', '#162f44'], sand: '#dfeaf4',
    land: ['#e9f1f8', '#e2ecf5', '#dbe7f2', '#eef5fa'], dark: '#9db8d2',
    landmark: 'station',
  },
};

// type: rings | courier | drop | landing. weather 0..1 drives fog, cloud darkness and gusts.
export const MISSIONS = [
  { name: 'Lighthouse Dash', region: 'coast', type: 'rings', gates: 6, length: 5200, weather: 0.15, wind: 2, par: 78, time: 150, brief: 'Thread 6 amber rings past the lighthouse.' },
  { name: 'Harbor Express', region: 'coast', type: 'courier', gates: 3, length: 5600, weather: 0.25, wind: 3, par: 92, time: 170, brief: '3 checkpoints, then land the mail at the harbor strip.' },
  { name: 'Island Lifeline', region: 'coast', type: 'drop', gates: 1, length: 5400, weather: 0.35, wind: 4, par: 88, time: 170, brief: 'Drop supplies on the island zone, exit through the ring.' },
  { name: 'Home Before Rain', region: 'coast', type: 'landing', gates: 2, length: 4200, weather: 0.5, wind: 6, par: 70, time: 140, brief: 'Two alignment gates, then put her down on the lit runway.' },
  { name: 'Needle Thread', region: 'canyon', type: 'rings', gates: 7, length: 6000, weather: 0.3, wind: 5, par: 92, time: 170, brief: '7 rings through the redstone needles.' },
  { name: 'Mesa Mail', region: 'canyon', type: 'courier', gates: 3, length: 6200, weather: 0.4, wind: 6, par: 98, time: 180, brief: 'Courier run to the mesa strip. Mind the thermals.' },
  { name: 'Canyon Relief', region: 'canyon', type: 'drop', gates: 1, length: 5800, weather: 0.45, wind: 6, par: 94, time: 180, brief: 'Relief drop for the canyon outpost, then climb out.' },
  { name: 'Duststrip Arrival', region: 'canyon', type: 'landing', gates: 2, length: 4600, weather: 0.55, wind: 8, par: 76, time: 150, brief: 'Dust, gusts and a short strip. Land it gentle.' },
  { name: 'Glacier Run', region: 'frost', type: 'rings', gates: 7, length: 6200, weather: 0.55, wind: 7, par: 96, time: 180, brief: '7 rings over the glacier in falling snow.' },
  { name: 'Research Relay', region: 'frost', type: 'courier', gates: 3, length: 6400, weather: 0.65, wind: 8, par: 102, time: 190, brief: 'Relay the research crew home through the murk.' },
  { name: 'Whiteout Supplies', region: 'frost', type: 'drop', gates: 1, length: 6000, weather: 0.75, wind: 9, par: 100, time: 190, brief: 'Whiteout drop. Trust the instruments, not the window.' },
  { name: 'Eye of the Storm', region: 'frost', type: 'landing', gates: 2, length: 4800, weather: 0.95, wind: 12, par: 82, time: 160, brief: 'The storm front is on the runway. Bring her home.' },
];

export const UPGRADES = [
  { id: 'engine', name: 'ENGINE TUNING', icon: '⚙', desc: '+8% thrust & top speed per rank', costs: [120, 220, 360] },
  { id: 'airframe', name: 'REINFORCED AIRFRAME', icon: '🛡', desc: '+20 hull per rank', costs: [120, 220, 360] },
  { id: 'stabilizer', name: 'GUST STABILIZER', icon: '🧭', desc: 'Crosswinds push 25% less per rank', costs: [120, 220, 360] },
];

export const ACHIEVEMENTS = [
  { id: 'first', name: 'First Flight', desc: 'Complete any mission' },
  { id: 'rings', name: 'Ring Runner', desc: 'Clear a ring mission with no misses' },
  { id: 'delivery', name: 'Special Delivery', desc: 'Land a supply drop in the zone' },
  { id: 'soft', name: 'Soft Touch', desc: 'Touch down under 3 m/s descent' },
  { id: 'coast', name: 'Coast Complete', desc: 'Finish all 4 Emerald Coast missions' },
  { id: 'canyon', name: 'Canyon Complete', desc: 'Finish all 4 Redstone Canyon missions' },
  { id: 'frost', name: 'Frostline Complete', desc: 'Finish all 4 Frostline Sound missions' },
  { id: 'clean', name: 'Clean Airframe', desc: 'Finish a mission at 100% hull' },
  { id: 'ahead', name: 'Ahead of Schedule', desc: 'Beat par time on any mission' },
  { id: 'hangar', name: 'Hangar Full', desc: 'Unlock all 3 aircraft' },
  { id: 'tuned', name: 'Fully Tuned', desc: 'Buy all 9 upgrade levels' },
  { id: 'champion', name: 'Stormwing Champion', desc: 'Complete all 12 missions' },
];
