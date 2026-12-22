// A "look" is every colour and light in the game, in one place.
//
// Models never carry a final colour. Each piece of a model names a material role (body, tyre,
// wood...), and a look gives each role its colour. Add a look by adding an entry here; nothing
// else in the game needs to change.
//
// ground / haze: the yard itself and the colour it fades to in the distance.
// grid: how much darker (or, below zero, lighter) the one-metre ground lines are than the ground.
// sun: the one light that casts shadows. `from` is where it sits relative to what it lights
//      (x east, y up, z south), so it also sets which way shadows fall.
// sky: soft light from above (top) and bounced from the ground (bottom). It sets how dark and
//      what colour the shadows are.

export const LOOKS = {
  workshop: {
    name: 'Workshop',
    ground: '#E5DAC3', haze: '#EEE7D8', grid: 0.07,
    sun: { colour: '#FFF1DC', strength: 3.3, from: [-4.4, 7.4, 3.2] },
    sky: { top: '#DCE6F5', bottom: '#C7B596', strength: 0.95 },
    track: '#CDBD9B', line: '#FBF6EA', kerb: ['#D9372A', '#F6F1E6'],
    roles: {
      body: '#FF6A13', trim: '#2B2723', glass: '#34424E', tyre: '#211F1D', rim: '#EFE7D6', metal: '#9AA1A8',
      light: '#FFF6D6', tail: '#D9372A', wood: '#C08D55', card: '#CFA872', tape: '#9A774A', cone: '#FF6A13',
      white: '#F6F1E6', rock: '#A39C90', leaf: '#6F8F4E', leaf2: '#86A35C', bark: '#7A5536', red: '#D9372A',
      ball: '#F6F1E6', ball2: '#2B2723', canvas: '#A9966C', can: '#C8402F', accent: '#FF6A13', spring: '#E0A829',
    },
  },
  night: {
    name: 'Dusk',
    ground: '#646E98', haze: '#464F73', grid: -0.07,
    sun: { colour: '#FFD0A0', strength: 3.5, from: [-6.4, 4.8, 2.8] },
    sky: { top: '#93A6EC', bottom: '#3B4260', strength: 1.05 },
    track: '#535D82', line: '#F3E9D6', kerb: ['#EE5236', '#F3E9D6'],
    roles: {
      body: '#FF6A13', trim: '#23263A', glass: '#6C7FA8', tyre: '#1B1D2B', rim: '#F3E9D6', metal: '#AEB6C6',
      light: '#FFF0B0', tail: '#F5492F', wood: '#CFA066', card: '#D9B37C', tape: '#9E7B4D', cone: '#FF6A13',
      white: '#F3EEE2', rock: '#8089A6', leaf: '#4F9468', leaf2: '#69AD7B', bark: '#6E5142', red: '#EE5236',
      ball: '#F3EEE2', ball2: '#23263A', canvas: '#B9A67C', can: '#E0452F', accent: '#FFB02E', spring: '#F2B632',
    },
  },
  fresh: {
    name: 'Fresh',
    ground: '#DCE4E7', haze: '#EBF0F2', grid: 0.06,
    sun: { colour: '#FFFFFF', strength: 3.2, from: [-3.6, 7.8, 3.6] },
    sky: { top: '#CFE2FF', bottom: '#B4C0C6', strength: 1.0 },
    track: '#C2CDD2', line: '#FFFFFF', kerb: ['#E5443A', '#FFFFFF'],
    roles: {
      body: '#FF6A13', trim: '#263238', glass: '#3B4C55', tyre: '#1D2225', rim: '#F5F7F8', metal: '#A9B2B7',
      light: '#FFFBE8', tail: '#E5443A', wood: '#CDA36C', card: '#D7B787', tape: '#A9875A', cone: '#FF6A13',
      white: '#FFFFFF', rock: '#98A4A9', leaf: '#5DA574', leaf2: '#7ABD8B', bark: '#7B5B43', red: '#E5443A',
      ball: '#FFFFFF', ball2: '#263238', canvas: '#B8AB84', can: '#E5443A', accent: '#16A39C', spring: '#F2C230',
    },
  },
};

export const LOOK_ORDER = ['workshop', 'fresh', 'night'];

// How each role's surface behaves in light, whatever its colour. Same for every look.
export const SURFACES = {
  default: { roughness: 0.78, metalness: 0 },
  body: { roughness: 0.5 }, glass: { roughness: 0.22 }, tyre: { roughness: 0.96 }, rim: { roughness: 0.6 },
  metal: { roughness: 0.48, metalness: 0.35 }, light: { roughness: 0.4, glow: 0.55 }, tail: { roughness: 0.4, glow: 0.35 },
  cone: { roughness: 0.6 }, red: { roughness: 0.6 }, white: { roughness: 0.6 }, ball: { roughness: 0.55 }, ball2: { roughness: 0.55 },
  rock: { roughness: 0.95 }, leaf: { roughness: 0.9 }, leaf2: { roughness: 0.9 }, bark: { roughness: 0.95 },
  card: { roughness: 0.92 }, wood: { roughness: 0.85 }, canvas: { roughness: 0.95 }, spring: { roughness: 0.45, metalness: 0.2 },
};
