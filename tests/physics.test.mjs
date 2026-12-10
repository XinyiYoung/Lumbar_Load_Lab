import test from 'node:test';
import assert from 'node:assert/strict';
import { armScale, compressiveStrength, defaults, discPassiveShare, dot, makePose, momentOf, plus, poses, solve, times,
         trunkAbove } from '../src/physics.mjs';
import { legEndpoints, legPresets } from '../src/legs.mjs';

const evaluate = (key, change = {}, profile = {}) => solve({ ...defaults, ...profile }, { ...makePose(key), ...change });
const near = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
const norm3 = point => Math.hypot(point.x, point.y, point.z);
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

function verifyEquilibrium(r, body) {
  const tension = r.muscleForce + r.ligamentForce;
  const forces = plus(plus(r.weightForce, r.supportForce), plus(r.reaction, times(r.axial, -tension)));
  near(forces.x, 0);
  near(forces.z, 0);
  near(momentOf(r.center, r.weightForce) + r.contacts.reduce((sum, q) => sum + momentOf(q.at, q.force), 0), r.moment);
  near(r.activeMoment + r.passiveMoment, r.moment);
  near(r.muscleArm, body.arm / 1000 * armScale[body.sex]);
  near((r.muscleForce - body.preload) * r.muscleArm, Math.abs(r.activeMoment));
  assert.ok(r.passiveMoment >= 0 && r.passiveMoment <= Math.max(r.moment, 0) + 1e-9);
  assert.ok(r.ligamentForce >= 0);
  near(r.strengthRatio * r.strength, r.compression);
  near(dot(r.reaction, r.axial), r.compression);
  near(-dot(r.reaction, r.shearAxis), r.shear);
  assert.ok(r.compression >= r.sensitivity[0] - 1e-8 && r.compression <= r.sensitivity[1] + 1e-8);
}

test('force and moment balance across profiles, posture endpoints, and support levels', () => {
  for (const [key, preset] of Object.entries(poses)) {
    for (const sex of ['female', 'male'])
      for (const age of [18, 64, 65, 75, 76, 85])
        for (const height of [145, 175, 200])
          for (const mass of [40, 70, 135])
            for (const tilt of preset.range ?? [preset.tilt])
              for (const disc of [-25, preset.disc, 25])
                for (const support of preset.contact ? [0, 50, 100] : [0])
                  for (const load of preset.mode === 'lie' ? [0] : [0, 20])
                    for (const bias of preset.contact === 'bed' ? [-8, 0, 8] : [0]) {
                      const body = { ...defaults, sex, age, height, mass, arm: age % 2 ? 50 : 75, preload: mass === 70 ? 40 : 0 };
                      verifyEquilibrium(evaluate(key, { tilt, disc, support, load, bias }, body), body);
                    }
  }
});

test('the default feet-on-floor model matches the prior static examples', () => {
  near(evaluate('sitSlouch').compression, 1719.38, 0.01);
  near(evaluate('sitDesk').compression, 784.34, 0.01);
  near(evaluate('standRest').compression, 878.97, 0.01);
  near(evaluate('lieUp').compression, 75.07, 0.01);
});

test('seated presets produce feasible unit-length femur and tibia directions', () => {
  for (const legPreset of Object.keys(legPresets))
    for (const followPelvis of [false, true])
      for (const angles of [{}, { leftRise: 63, leftKnee: 25, rightRise: -25, rightKnee: 149 }]) {
        const r = evaluate('sitUpright', { legPreset, followPelvis, ...angles });
        assert.ok(r.legs.pelvis >= 0 && r.legs.pelvis <= 35);
        for (const [leg, sign] of [[r.legs.left, 1], [r.legs.right, -1]]) {
          near(norm3(leg.thigh), 1);
          near(norm3(leg.shin), 1);
          near(dot3(leg.thigh, leg.shin), Math.cos(leg.knee * Math.PI / 180));
          const endpoints = legEndpoints(leg, r.geometry.hip, r.height, sign, legPreset === 'crossLegs');
          assert.ok(Object.values(endpoints.toe).every(Number.isFinite));
        }
        verifyEquilibrium(r, defaults);
      }
});

test('passive flexion resistance is carried by posterior ligaments and still compresses the disc', () => {
  const feet = evaluate('sitSlouch', { legPreset: 'feet' });
  const both = evaluate('sitSlouch', { legPreset: 'twoTucked' });
  assert.ok(both.passiveMoment > 10);
  assert.ok(both.muscleForce < feet.muscleForce && both.ligamentForce > 0);
  near(both.ligamentForce * 0.045, (1 - discPassiveShare) * both.passiveMoment);
  // Moving moment from muscle to ligament changes compression by a few percent, not by a sixth.
  assert.ok(Math.abs(both.compression / feet.compression - 1) < 0.05);
});

test('passive tissue never forces abdominal recruitment when the external moment is extending', () => {
  for (const legPreset of Object.keys(legPresets))
    for (const followPelvis of [false, true]) {
      const feet = evaluate('sitBack', { legPreset: 'feet', followPelvis });
      const r = evaluate('sitBack', { legPreset, followPelvis });
      assert.ok(r.moment < 0);
      near(r.passiveMoment, 0);
      near(r.activeMoment, r.moment);
      // With the torso held fixed, leg placement only re-orients the section.
      if (!followPelvis) assert.ok(r.compression < feet.compression * 1.02, `${legPreset}: ${r.compression} vs ${feet.compression}`);
    }
  const upright = evaluate('sitUpright', { legPreset: 'twoTucked', tilt: 0 });
  assert.ok(upright.passiveMoment <= upright.moment && upright.activeMoment >= 0);
});

test('the hand centre of mass lies within the palm rather than near the fingertips', () => {
  for (const sex of ['female', 'male']) {
    const { geometry: p, height } = evaluate('standLean', {}, { sex });
    const fromWrist = Math.hypot(p.hand.x - p.wrist.x, p.hand.z - p.wrist.z);
    const handLength = Math.hypot(p.fingers.x - p.wrist.x, p.fingers.z - p.wrist.z);
    assert.ok(fromWrist < 0.047 * height + 1e-9 && fromWrist / handLength < 0.4);
  }
});

test('segment parameters change continuously with age and body mass', () => {
  for (const sex of ['female', 'male']) {
    let previous = evaluate('standLean', {}, { sex, age: 18 }).compression;
    for (let age = 19; age <= 85; age++) {
      const next = evaluate('standLean', {}, { sex, age }).compression;
      assert.ok(Math.abs(next / previous - 1) < 0.01, `${sex} ${age}: ${previous} -> ${next}`);
      previous = next;
    }
    for (const age of [35, 66, 70, 76, 85]) {
      let lighter = evaluate('standLean', {}, { sex, age, mass: 40 }).compression;
      for (let mass = 41; mass <= 135; mass++) {
        const heavier = evaluate('standLean', {}, { sex, age, mass }).compression;
        assert.ok(heavier > lighter, `${sex} ${age} y ${mass} kg: ${lighter} -> ${heavier}`);
        lighter = heavier;
      }
    }
  }
});

test('leg placement changes compression and shear with the upper torso held fixed', () => {
  const feet = evaluate('sitSlouch', { legPreset: 'feet' });
  const one = evaluate('sitSlouch', { legPreset: 'oneTucked' });
  const both = evaluate('sitSlouch', { legPreset: 'twoTucked' });
  const cross = evaluate('sitSlouch', { legPreset: 'crossLegs' });
  assert.ok(feet.legs.pelvis < one.legs.pelvis && one.legs.pelvis < both.legs.pelvis);
  for (const result of [one, both, cross]) {
    near(result.torsoTilt, feet.torsoTilt);
    near(result.moment, feet.moment);
    assert.notEqual(result.compression, feet.compression);
    assert.notEqual(result.shear, feet.shear);
  }
  const following = evaluate('sitSlouch', { legPreset: 'twoTucked', followPelvis: true });
  assert.ok(following.torsoTilt < both.torsoTilt);
  assert.notEqual(following.moment, both.moment);
});

test('head support is separate and mattress forces sum to the stated support', () => {
  for (const key of ['lieUp', 'lieSide', 'lieDown']) {
    const base = evaluate(key);
    assert.equal(base.contacts.length, 2);
    near(base.contacts[0].force.z + base.contacts[1].force.z, base.supportForce.z);
    near(base.supportForce.z, -0.98 * base.weightForce.z);
    const raised = evaluate(key, { pillow: 6 });
    assert.ok(raised.geometry.head.z > base.geometry.head.z);
    assert.notEqual(raised.moment, base.moment);
    near(raised.supportForce.z, base.supportForce.z);
    const balanced = evaluate(key, { support: 100 }, { preload: 0 });
    near(balanced.moment, 0);
    near(balanced.compression, 0);
    verifyEquilibrium(raised, defaults);
  }
});

test('an active desk or backrest support reduces compression in the corresponding examples', () => {
  for (const key of ['sitDesk', 'sitBack']) {
    assert.ok(evaluate(key).compression < evaluate(key, { support: 0 }).compression);
  }
  assert.ok(evaluate('standLean', { load: 10 }).compression > evaluate('standLean').compression);
});

test('sex changes mass distribution, moment arms and tolerance while skeletal geometry is shared', () => {
  assert.ok(trunkAbove.female < trunkAbove.male);
  near(trunkAbove.female, 0.7803, 1e-4);
  near(trunkAbove.male, 0.8072, 1e-4);
  assert.ok(armScale.female < armScale.male);
  for (const age of [20, 35, 70, 85]) {
    assert.ok(compressiveStrength('female', age) < compressiveStrength('male', age));
    assert.ok(compressiveStrength('male', age + 10) < compressiveStrength('male', age));
  }
  near(compressiveStrength('male', 40), 6738, 1e-6);
  near(compressiveStrength('female', 40), 4910, 1e-6);
  for (const age of [35, 70, 80]) {
    const female = evaluate('standLean', {}, { sex: 'female', age });
    const male = evaluate('standLean', {}, { sex: 'male', age });
    assert.ok(Math.abs(female.weightForce.z) < Math.abs(male.weightForce.z));
    assert.ok(female.muscleArm < male.muscleArm);
    assert.ok(female.strengthRatio > male.strengthRatio);
    assert.deepEqual(female.geometry.shoulder, male.geometry.shoulder);
    assert.deepEqual(female.geometry.hip, male.geometry.hip);
  }
});
