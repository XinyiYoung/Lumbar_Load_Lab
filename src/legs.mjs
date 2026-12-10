const toRad = degrees => degrees * Math.PI / 180;
const toDeg = radians => radians * 180 / Math.PI;
const spatial = (x, y, z) => ({ x, y, z });
const add = (a, b) => spatial(a.x + b.x, a.y + b.y, a.z + b.z);
const mult = (v, factor) => spatial(v.x * factor, v.y * factor, v.z * factor);
const cross = (a, b) => spatial(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

const grounded = { rise: -3, knee: 88, yaw: 5, twist: 0 };
const tucked = { rise: 52, knee: 137, yaw: 4, twist: 0 };
const folded = { rise: 13, knee: 112, yaw: 58, twist: 68 };
const pair = (name, leg, contact) => ({ name, left: leg, right: leg, contact });

export const legPresets = {
  feet: pair('双脚落地', grounded, 'floor'),
  footrest: pair('双脚踩脚踏', { rise: 11, knee: 106, yaw: 7, twist: 0 }, 'step'),
  extended: pair('双腿前伸', { rise: -15, knee: 49, yaw: 5, twist: 0 }, 'floor'),
  oneTucked: { name: '单脚踩椅面', left: tucked, right: grounded, contact: 'oneSeat' },
  twoTucked: pair('双脚踩椅面', tucked, 'seat'),
  crossLegs: pair('盘腿坐', folded, 'cross')
};

export const legLimits = {
  leftRise: [-25, 63], rightRise: [-25, 63],
  leftKnee: [25, 149], rightKnee: [25, 149]
};

function legAngles(pose, preset, side) {
  return {
    ...preset[side],
    rise: pose[side + 'Rise'] ?? preset[side].rise,
    knee: pose[side + 'Knee'] ?? preset[side].knee
  };
}

function legDirection(angles, side) {
  const rise = toRad(angles.rise);
  const yaw = toRad(angles.yaw) * side;
  const thigh = spatial(Math.cos(rise) * Math.cos(yaw), Math.cos(rise) * Math.sin(yaw), Math.sin(rise));
  const down = spatial(Math.sin(rise) * Math.cos(yaw), Math.sin(rise) * Math.sin(yaw), -Math.cos(rise));
  const abduction = toRad(angles.twist) * side;
  const bend = add(mult(down, Math.cos(abduction)), mult(cross(down, thigh), Math.sin(abduction)));
  const shin = add(mult(thigh, Math.cos(toRad(angles.knee))), mult(bend, Math.sin(toRad(angles.knee))));
  return { thigh, shin, hipFlexion: Math.PI / 2 + Math.atan2(thigh.z, thigh.x) };
}

// Minimize a convex spring energy in posterior rotation p. Spring weights and
// slack angles are educational scenario settings rather than fitted coefficients.
function posteriorTilt(left, right) {
  const hipWeight = 0.48;
  const hamstringWeight = 0.34;
  const sideDrive = (leg, p) => {
    const hip = Math.max(0, leg.hipFlexion - p - toRad(95));
    const hamstring = Math.max(0, leg.hipFlexion - p - 0.62 * toRad(leg.knee) - toRad(43));
    return hipWeight * hip + hamstringWeight * hamstring;
  };
  const derivative = p => p - sideDrive(left, p) - sideDrive(right, p);
  if (derivative(0) >= 0) return 0;
  let lo = 0;
  let hi = toRad(35);
  if (derivative(hi) < 0) return toDeg(hi);
  for (let step = 0; step < 28; step++) {
    const midpoint = (lo + hi) / 2;
    if (derivative(midpoint) < 0) lo = midpoint;
    else hi = midpoint;
  }
  return toDeg((lo + hi) / 2);
}

export function seatedLegs(pose) {
  if (pose.mode !== 'sit') return null;
  const preset = legPresets[pose.legPreset] ?? legPresets.feet;
  const leftAngles = legAngles(pose, preset, 'left');
  const rightAngles = legAngles(pose, preset, 'right');
  const left = { ...leftAngles, ...legDirection(leftAngles, 1) };
  const right = { ...rightAngles, ...legDirection(rightAngles, -1) };
  const pelvis = posteriorTilt(left, right);
  const torsoShift = pose.followPelvis ? -0.55 * pelvis : 0;
  const lumbarFlexion = pelvis + torsoShift;
  const passiveMoment = 0.8 * Math.max(0, lumbarFlexion - 4);
  return { left, right, pelvis, torsoShift, lumbarFlexion, passiveMoment, contact: preset.contact };
}

export function legEndpoints(leg, hip, height, side, folded) {
  const start = spatial(hip.x, side * 0.047 * height, hip.z);
  const knee = add(start, mult(leg.thigh, 0.235 * height));
  const ankle = add(knee, mult(leg.shin, 0.225 * height));
  const front = folded ? spatial(0.035, -side * 0.092, -0.013) : spatial(0.100, 0, -0.032);
  return { hip: start, knee, ankle, toe: add(ankle, mult(front, height)) };
}
