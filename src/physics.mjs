import { seatedLegs } from './legs.mjs';

const gravity = 9.80665;
export const poses = {
  sitUpright: { name: '直坐办公', mode: 'sit', tilt: 7, range: [0, 22], disc: 8, curve: 0.006, arms: [174, 83], head: 0.25 },
  sitSlouch: { name: '含胸前坐', mode: 'sit', tilt: 30, range: [14, 50], disc: -8, curve: -0.022, arms: [159, 98], head: 0.62 },
  sitDesk: { name: '前臂撑桌', mode: 'sit', contact: 'desk', support: 60, tilt: 22, range: [8, 40], disc: 4, curve: -0.007, arms: [155, 81], head: 0.28 },
  sitBack: { name: '椅背后靠', mode: 'sit', contact: 'back', support: 85, tilt: -23, range: [-36, -15], disc: 20, curve: 0.005, arms: [171, 83], head: 0.23 },
  standRest: { name: '自然站立', mode: 'stand', tilt: 2, range: [-8, 15], disc: 9, curve: 0.009, arms: [179, 170], head: 0.3 },
  standLean: { name: '站立前倾', mode: 'stand', tilt: 39, range: [13, 65], disc: 3, curve: -0.006, arms: [170, 158], head: 0.66 },
  lieUp: { name: '仰卧', mode: 'lie', contact: 'bed', support: 98, tilt: -90, disc: 7, curve: 0.007, arms: [179, 175], head: 1 },
  lieSide: { name: '侧卧屈膝', mode: 'lie', contact: 'bed', support: 98, tilt: -90, disc: 2, curve: 0.001, arms: [176, 171], head: 1, coronal: true },
  lieDown: { name: '俯卧', mode: 'lie', contact: 'bed', support: 98, tilt: 90, disc: -8, curve: -0.003, arms: [176, 170], head: 1 }
};

// de Leva whole trunk, head, one upper arm, one forearm, one hand.
const adults = {
  female: [0.4257, 0.0668, 0.0255, 0.0138, 0.0056],
  male: [0.4346, 0.0694, 0.0271, 0.0162, 0.0061]
};
// Chambers 2010 Table 3 (% mass). Columns: trunk, head, neck, upper arm, forearm.
// Rows per sex: age 65–75 BMI ≤30 / >30, age >75 BMI ≤30 / >30.
const older = {
  female: [[45.11, 6.89, 1.40, 2.32, 1.46], [46.56, 5.30, 1.43, 2.48, 1.28],
           [44.33, 6.67, 1.12, 2.41, 1.47], [49.58, 5.27, 1.27, 2.50, 1.26]],
  male: [[47.34, 6.39, 1.58, 2.57, 1.70], [48.15, 5.23, 1.66, 2.56, 1.56],
         [46.47, 6.25, 1.55, 2.52, 1.60], [50.65, 5.19, 1.56, 2.59, 1.47]]
};
// de Leva trunk subsegments (% body mass): upper, middle and lower trunk. L4/L5 is taken
// one quarter of the way down the lower trunk (omphalion to hip joint centres).
const trunkSubsegments = { female: [15.45, 14.65, 12.47], male: [15.96, 16.33, 11.17] };
export const trunkAbove = Object.fromEntries(Object.entries(trunkSubsegments)
  .map(([sex, [upper, middle, lower]]) => [sex, (upper + middle + 0.25 * lower) / (upper + middle + lower)]));
// de Leva relative centres of mass. The hand value is measured from the wrist joint
// centre to the third metacarpal head, about 0.047 of stature, not to the fingertip.
const armCenters = { female: [0.5754, 0.4559, 0.7474], male: [0.5772, 0.4574, 0.7900] };
const palmLength = 0.047;
// Jorgensen et al. (2001): female lumbar muscle moment arms are smaller in absolute terms.
// The slider gives the male reference arm; 0.90 is a model approximation of the ratio.
export const armScale = { female: 0.90, male: 1 };
// Adams, Hutton & Stott (1980): near full flexion the disc supplies about 29% of the passive
// resistance as an internal bending moment. Posterior ligaments carry the rest in tension
// about a weighted lever arm, and that tension is balanced by disc compression.
export const discPassiveShare = 0.29;
const ligamentArm = 0.045;
export const defaults = { sex: 'male', age: 35, height: 175, mass: 70, arm: 50, preload: 40 };
export const sexDefaults = { female: { height: 162, mass: 57 }, male: { height: 175, mass: 70 } };
// Jäger (2018) autopsy regressions for lumbar ultimate compressive strength, donors ≥ 20 years.
export function compressiveStrength(sex, age) {
  const decades = Math.max(age, 20) / 10;
  return 1000 * (sex === 'female' ? 7.65 - 0.685 * decades : 10.43 - 0.923 * decades);
}
export const deg = angle => angle * Math.PI / 180;
export const axis = angle => ({ x: Math.sin(deg(angle)), z: Math.cos(deg(angle)) });
export const transverse = angle => ({ x: Math.cos(deg(angle)), z: -Math.sin(deg(angle)) });
export const point = (x, z) => ({ x, z });
export const plus = (a, b) => point(a.x + b.x, a.z + b.z);
export const times = (a, k) => point(a.x * k, a.z * k);
export const delta = (a, b) => point(a.x - b.x, a.z - b.z);
export const between = (a, b, fraction) => plus(a, times(delta(b, a), fraction));
export const dot = (a, b) => a.x * b.x + a.z * b.z;
export const momentOf = (at, force) => at.z * force.x - at.x * force.z;
export const magnitude = vector => Math.hypot(vector.x, vector.z);
export const mattressLevel = pose => pose.tilt > 0 ? -0.085 : -0.064;
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

const mix = (a, b, weight) => a.map((value, index) => value + (b[index] - value) * weight);
const ramp = (value, low, high) => clamp((value - low) / (high - low), 0, 1);

// Group means are anchored at the group centres and blended linearly, so sliding age or
// mass does not produce steps: de Leva up to 60, the 65–75 DXA group at 70, the 76–85
// group from 80, and the BMI ≤30 / >30 groups across BMI 27.5–32.5.
function population(body, height) {
  const young = adults[body.sex];
  const bmi = body.mass / (height * height);
  const obese = ramp(bmi, 27.5, 32.5);
  const dxa = (lean, heavy) => {
    const [trunk, head, neck, upper, fore] = mix(lean, heavy, obese);
    return [trunk / 100, (head + neck) / 100, upper / 100, fore / 100, young[4]];
  };
  const [early, earlyHeavy, late, lateHeavy] = older[body.sex];
  const aged = mix(dxa(early, earlyHeavy), dxa(late, lateHeavy), ramp(body.age, 70, 80));
  const toAged = ramp(body.age, 60, 70);
  if (toAged === 0) return { fractions: young, label: '18–59 岁 · de Leva 成人参数' };
  const span = body.age < 70 ? '60–69 岁 · de Leva 与 65–75 岁 DXA 线性过渡'
    : body.age < 80 ? '70–79 岁 · 65–75 与 76–85 岁 DXA 线性过渡' : '80–85 岁 · 76–85 岁 DXA 分组';
  const group = obese === 0 ? 'BMI ≤30 组' : obese === 1 ? 'BMI ＞30 组' : 'BMI 30 附近过渡';
  return { fractions: mix(young, aged, toAged),
           label: span + ' · ' + group + (bmi < 19.75 || bmi > 47.03 ? '（BMI 超出总体样本范围）' : '') };
}

export function solve(body, pose) {
  const height = body.height / 100;
  const legs = seatedLegs(pose);
  const torsoTilt = pose.tilt + (legs?.torsoShift ?? 0);
  const orientation = axis(torsoTilt);
  const normal = transverse(torsoTilt);
  const sample = population(body, height);
  const [trunkMass, headMass, upperMass, foreMass, handMass] = sample.fractions;
  const [upperCM, foreCM, handCM] = armCenters[body.sex];
  const flat = pose.mode === 'lie';
  const segmentPoint = (along, front) => plus(times(orientation, along * height),
    times(normal, (front + pose.curve * Math.sin(Math.PI * along / 0.275)) * height));
  const spine = along => segmentPoint(along, 0);
  const joint = point(0, 0);
  const neck = segmentPoint(0.274, 0.011);
  const pillowShift = flat ? (pose.pillow ?? 0) / 100 : 0;
  const headReach = 0.061 * height;
  const headLevel = flat ? Math.asin(clamp(pillowShift / headReach, -0.65, 0.65)) * 180 / Math.PI : 0;
  const headAngle = flat ? torsoTilt - Math.sign(torsoTilt) * headLevel : pose.head * torsoTilt;
  const head = plus(neck, times(axis(headAngle), headReach));
  const neutralHead = plus(neck, times(orientation, headReach));
  const shoulder = segmentPoint(0.231, 0.023);
  const upperAngle = pose.arms[0] + (flat ? pose.tilt : 0);
  const foreAngle = pose.arms[1] + (flat ? pose.tilt : 0);
  const elbow = plus(shoulder, times(axis(upperAngle), 0.171 * height));
  const wrist = plus(elbow, times(axis(foreAngle), 0.146 * height));
  const fingers = plus(wrist, times(axis(foreAngle), 0.106 * height));
  const hand = plus(wrist, times(axis(foreAngle), handCM * palmLength * height));
  const neutralHip = segmentPoint(-0.079, 0.017);
  const pelvisRotation = deg(-(legs?.pelvis ?? 0));
  const hip = point(neutralHip.x * Math.cos(pelvisRotation) + neutralHip.z * Math.sin(pelvisRotation),
                    neutralHip.z * Math.cos(pelvisRotation) - neutralHip.x * Math.sin(pelvisRotation));

  const loads = [
    [segmentPoint(0.121, 0.028), trunkAbove[body.sex] * trunkMass * body.mass],
    [head, headMass * body.mass],
    [between(shoulder, elbow, upperCM), 2 * upperMass * body.mass],
    [between(elbow, wrist, foreCM), 2 * foreMass * body.mass],
    [hand, 2 * handMass * body.mass],
    [hand, flat ? 0 : (pose.load ?? 0)]
  ];
  const totalMass = loads.reduce((sum, [, mass]) => sum + mass, 0);
  const center = times(loads.reduce((sum, [at, mass]) => plus(sum, times(at, mass)), joint), 1 / totalMass);
  const weight = totalMass * gravity;
  const weightForce = point(0, -weight);
  const gravityMoment = momentOf(center, weightForce);

  let supportPoint = joint;
  let supportForce = joint;
  let contacts = [];
  const fraction = (pose.support ?? 0) / 100;
  if (pose.contact === 'desk') {
    supportPoint = between(elbow, wrist, 0.70);
    const force = supportPoint.x > 1e-6 ? fraction * Math.max(gravityMoment, 0) / supportPoint.x : 0;
    supportForce = point(0, Math.min(force, weight));
  } else if (pose.contact === 'back') {
    const lever = 0.178 * height;
    supportPoint = plus(times(orientation, lever), times(normal, -0.059 * height));
    supportForce = times(normal, fraction * Math.max(-gravityMoment, 0) / lever);
  } else if (pose.contact === 'bed') {
    const headWeight = headMass * body.mass * gravity;
    const bodyWeight = weight - headWeight;
    const bedCenterX = (gravityMoment - head.x * headWeight) / bodyWeight;
    const bedSurface = mattressLevel(pose) * height;
    const mattress = { at: point(bedCenterX + (pose.bias ?? 0) / 100, bedSurface),
                       force: point(0, bodyWeight * fraction) };
    const pillow = { at: point(neutralHead.x, bedSurface + Math.max(0.006, 0.038 + pillowShift * 0.55)),
                     force: point(0, headWeight * fraction) };
    contacts = [mattress, pillow];
    supportForce = plus(mattress.force, pillow.force);
    supportPoint = point((mattress.at.x * bodyWeight + pillow.at.x * headWeight) / weight, bedSurface);
  }
  if (!contacts.length && magnitude(supportForce) > 0) contacts = [{ at: supportPoint, force: supportForce }];

  const netMoment = gravityMoment + contacts.reduce((sum, contact) => sum + momentOf(contact.at, contact.force), 0);
  // Passive tissues resist flexion only, and at most carry the whole flexion moment. Beyond
  // that the lumbar spine would extend rather than recruit abdominal muscles against them.
  const passiveMoment = clamp(legs?.passiveMoment ?? 0, 0, Math.max(netMoment, 0));
  const activeMoment = netMoment - passiveMoment;
  const scale = armScale[body.sex];
  const muscleArm = body.arm / 1000 * scale;
  const ligamentForce = (1 - discPassiveShare) * passiveMoment / (ligamentArm * scale);
  const discAngle = torsoTilt + pose.disc - 0.65 * (legs?.pelvis ?? 0);
  const axial = axis(discAngle);
  const shearAxis = transverse(discAngle);
  const external = plus(weightForce, supportForce);
  const axialBaseline = -dot(external, axial) + body.preload + ligamentForce;
  const muscleForce = Math.abs(activeMoment) / muscleArm + body.preload;
  const reaction = delta(times(axial, muscleForce + ligamentForce), external);
  const compression = dot(reaction, axial);
  const strength = compressiveStrength(body.sex, body.age);
  return {
    height, sample, center, weightForce, gravityMoment, supportPoint, supportForce, reaction, axial, shearAxis,
    legs, torsoTilt, discAngle, activeMoment, passiveMoment, contacts, pillowShift,
    compression, shear: -dot(reaction, shearAxis), moment: netMoment, muscleForce, muscleArm, ligamentForce,
    strength, strengthRatio: compression / strength,
    sensitivity: [axialBaseline + Math.abs(activeMoment) / (0.075 * scale),
                  axialBaseline + Math.abs(activeMoment) / (0.050 * scale)],
    geometry: { spine, segmentPoint, neck, head, headAngle, shoulder, elbow, wrist, fingers, hand, hip }
  };
}

export const makePose = key => ({ ...poses[key], load: 0, bias: 0 });
