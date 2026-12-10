import { legEndpoints } from './legs.mjs';
import { axis, between, clamp, deg, delta, magnitude, mattressLevel, plus, point, times, transverse } from './physics.mjs';

export function drawScene(ctx, { width, height, palette, pose, result: current, sex }) {
  const { neutral: ink, muted, bg, teal, gold: warm, bone: blue, violet: purple } = palette;
  const mix = (a, pa, b = bg) => 'color-mix(in srgb, ' + a + ' ' + pa + '%, ' + b + ')';
  ctx.clearRect(0, 0, width, height);
  const h = current.height;
  const p = current.geometry;
  const flat = pose.mode === 'lie';
  const seated = pose.mode === 'sit';
  const female = sex === 'female';
  const t = axis(current.torsoTilt);
  const q = transverse(current.torsoTilt);
  const headAxis = axis(p.headAngle);
  const headFront = transverse(p.headAngle);
  const hip = p.hip;
  const dir = Math.sign(pose.tilt) || 1;
  const footShift = clamp(current.center.x - 0.008 * h, -0.025 * h, 0.132 * h);
  const baseKnee = flat ? plus(hip, point(-dir * 0.226 * h, pose.coronal ? 0.055 * h : 0.01 * h))
    : plus(hip, point(footShift * 0.47, -0.229 * h));
  const baseAnkle = flat ? plus(baseKnee, point(-dir * (pose.coronal ? 0.188 : 0.210) * h, pose.coronal ? -0.062 * h : 0.003 * h))
    : plus(baseKnee, point(footShift * 0.53, -0.225 * h));
  const baseToe = flat ? plus(baseAnkle, point(-dir * 0.069 * h, (pose.tilt < 0 ? 0.034 : -0.022) * h))
    : plus(baseAnkle, point(0.101 * h, -0.032 * h));
  const project = ({ x, y, z }) => point(x + 0.22 * y, z + 0.09 * y);
  const projectLeg = (side, index) => Object.fromEntries(Object.entries(
    legEndpoints(current.legs[side], hip, h, index, current.legs.contact === 'cross')
  ).map(([joint, xyz]) => [joint, project(xyz)]));
  const rearLeg = current.legs ? projectLeg('right', -1) : null;
  const nearLeg = current.legs ? projectLeg('left', 1) : { hip, knee: baseKnee, ankle: baseAnkle, toe: baseToe };
  const { knee, ankle, toe } = nearLeg;
  const legContact = current.legs?.contact;
  const onChair = ['seat', 'oneSeat', 'cross'].includes(legContact);
  const seat = onChair ? (legContact === 'seat' || legContact === 'cross'
    ? Math.min(nearLeg.toe.z, rearLeg.toe.z) - 0.006 * h : nearLeg.toe.z - 0.006 * h) : hip.z - 0.054 * h;
  const footLevel = Math.min(toe.z, rearLeg?.toe.z ?? toe.z) - 0.008 * h;
  const floorZ = flat ? mattressLevel(pose) * h : seated
    ? (legContact === 'floor' || legContact === 'oneSeat' ? footLevel : Math.min(footLevel, hip.z - 0.285 * h))
    : baseAnkle.z - 0.048 * h;
  const deskX = current.supportPoint.x - 0.058 * h;
  const right = Math.max(p.fingers.x + (pose.contact === 'desk' ? 0.14 : 0.07) * h,
                         p.head.x + 0.09 * h, toe.x + 0.08 * h, (rearLeg?.toe.x ?? toe.x) + 0.08 * h, 0.19 * h);
  const left = Math.min(p.head.x - (female ? 0.121 : 0.10) * h, p.hip.x - 0.14 * h, toe.x - 0.08 * h, -0.165 * h);
  const top = flat ? 0.275 * h : Math.max(p.head.z + (female ? 0.13 : 0.115) * h, p.fingers.z + 0.06 * h);
  const bottom = floorZ - (flat ? 0.06 : 0.035) * h;
  const wide = width >= 415;
  const spaceForDetail = wide && !flat ? Math.min(145, width * 0.19) : 25;
  const scale = Math.min((width - spaceForDetail - 28) / (right - left),
                         (height - 36) / (top - bottom), flat ? 410 : 475);
  const ox = (width - spaceForDetail) / 2 - (left + right) / 2 * scale + 7;
  const oy = height / 2 + (top + bottom) / 2 * scale + (flat ? 19 : 6);
  const X = v => ox + v.x * scale;
  const Y = v => oy - v.z * scale;
  const use = (a, x, z, direction = q, long = t) => plus(a, plus(times(direction, x * h), times(long, z * h)));

  function line(a, b, shade, weight = 1, dash = []) {
    ctx.beginPath();
    ctx.moveTo(X(a), Y(a));
    ctx.lineTo(X(b), Y(b));
    ctx.setLineDash(dash);
    ctx.lineCap = 'round';
    ctx.strokeStyle = shade;
    ctx.lineWidth = weight;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function path(segments, fill, stroke, weight = 1) {
    ctx.beginPath();
    ctx.moveTo(X(segments[0]), Y(segments[0]));
    for (const item of segments.slice(1)) {
      if (Array.isArray(item)) {
        const [a, b, c] = item;
        ctx.bezierCurveTo(X(a), Y(a), X(b), Y(b), X(c), Y(c));
      } else {
        ctx.lineTo(X(item), Y(item));
      }
    }
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }
  function ellipse(center, wide, high, angle, fill, stroke, weight = 1) {
    ctx.beginPath();
    ctx.ellipse(X(center), Y(center), wide * h * scale, high * h * scale, deg(angle), 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = weight; ctx.stroke(); }
  }
  function gradient(from, to, stops) {
    const paint = ctx.createLinearGradient(X(from), Y(from), X(to), Y(to));
    stops.forEach(([position, shade]) => paint.addColorStop(position, shade));
    return paint;
  }

  // The dot field and soft ground shadow follow the world coordinate view.
  const atmosphere = ctx.createRadialGradient(ox, oy, 15, ox, oy, Math.max(width, height) * 0.70);
  atmosphere.addColorStop(0, palette.spotlight ?? mix(blue, 17));
  atmosphere.addColorStop(0.54, palette.spotlight ? mix(palette.spotlight, 48) : mix(blue, 7));
  atmosphere.addColorStop(1, bg);
  ctx.fillStyle = atmosphere;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = mix(muted, 13);
  for (let y = 18; y < height - 10; y += 22) {
    for (let x = 14; x < width - 9; x += 22) {
      ctx.beginPath();
      ctx.arc(x, y, 0.56, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const floorLeft = point(left, floorZ), floorRight = point(right, floorZ);
  const floorMid = (left + right) / 2;
  const shadowWidth = (right - left) / (2.1 * h);
  for (const [size, strength] of [[1, 4], [0.84, 5], [0.64, 7]]) {
    ellipse(point(floorMid, floorZ - 0.004 * h), shadowWidth * size, 0.021 * size, 0, mix(ink, strength));
  }
  line(floorLeft, floorRight, mix(muted, 39), 1);
  if (!flat) {
    for (const fraction of [0.12, 0.36, 0.64, 0.88]) {
      const tick = between(floorLeft, floorRight, fraction);
      line(tick, plus(tick, point(0, -0.009 * h)), mix(muted, 45), 1);
    }
  }

  if (flat) {
    const corners = [point(left, floorZ), point(right, floorZ),
                     point(right, floorZ - 0.042 * h), point(left, floorZ - 0.042 * h)];
    const mattress = gradient(corners[0], corners[3], [[0, mix(teal, 18)], [1, mix(teal, 5)]]);
    path(corners, mattress, mix(teal, 43));
    const pillowTop = current.contacts[1].at;
    const pillowDepth = Math.max(0.006, pillowTop.z - floorZ);
    const pillow = point(pillowTop.x, floorZ + pillowDepth / 2);
    ellipse(pillow, 0.080, pillowDepth / (2 * h), 0, mix(teal, 19), mix(teal, 53));
    line(point(left, floorZ - 0.028 * h), point(right, floorZ - 0.028 * h), mix(teal, 35), 1);
  } else if (seated) {
    const seatEdge = onChair ? Math.max(hip.x + 0.17 * h, toe.x + 0.021 * h) : hip.x + 0.17 * h;
    const a = point(hip.x - 0.091 * h, seat), b = point(seatEdge, seat);
    line(a, b, mix(muted, 60), Math.max(4, 0.018 * h * scale));
    line(point(hip.x + 0.036 * h, seat), point(hip.x + 0.036 * h, floorZ), mix(muted, 48), 2);
    line(point(hip.x - 0.055 * h, floorZ), point(hip.x + 0.13 * h, floorZ), mix(muted, 48), 2);
    if (legContact === 'step') {
      const start = Math.min(nearLeg.ankle.x, rearLeg.ankle.x) - 0.045 * h;
      const end = Math.max(nearLeg.toe.x, rearLeg.toe.x) + 0.015 * h;
      path([point(start, floorZ), point(start, footLevel), point(end, footLevel), point(end, floorZ)],
        mix(teal, 16), mix(teal, 51));
    }
    if (pose.contact === 'back') {
      line(use(p.hip, -0.061, -0.012), use(p.shoulder, -0.093, 0.025), mix(teal, 53), 6);
    }
    if (pose.contact === 'desk') {
      const deskZ = current.supportPoint.z - 0.017 * h;
      line(point(deskX, deskZ), point(right, deskZ), mix(teal, 60), 5);
      line(point(right - 0.022 * h, deskZ), point(right - 0.022 * h, floorZ), mix(teal, 40), 2);
    }
  }

  function limb(a, b, r1, r2, opacity) {
    const v = delta(b, a);
    const length = Math.hypot(v.x, v.z);
    const cross = point(-v.z / length * h, v.x / length * h);
    const x1 = plus(a, times(cross, r1)), x2 = plus(b, times(cross, r2));
    const x3 = plus(b, times(cross, -r2)), x4 = plus(a, times(cross, -r1));
    const end = plus(b, times(v, 0.055)), start = plus(a, times(v, -0.055));
    const fill = gradient(x1, x4, [[0, mix(blue, opacity * 0.64)], [0.53, mix(blue, opacity * 0.24)], [1, mix(blue, opacity)]]);
    path([x1, x2, [plus(end, times(cross, r2)), plus(end, times(cross, -r2)), x3], x4,
      [plus(start, times(cross, -r1)), plus(start, times(cross, r1)), x1]], fill, mix(blue, opacity + 9), 0.9);
    const shaftStart = between(a, b, 0.14);
    const shaftEnd = between(a, b, 0.85);
    line(shaftStart, shaftEnd, mix(blue, opacity * 0.94), Math.max(1.5, r2 * h * scale * 0.64));
    line(plus(shaftStart, times(cross, r2 * 0.20)), plus(shaftEnd, times(cross, r2 * 0.20)),
      mix(ink, opacity * 0.36), 0.75);
  }

  const far = point(-0.022 * h, flat ? 0.024 * h : 0.004 * h);
  const behind = rearLeg ?? { hip: plus(hip, far), knee: plus(knee, far), ankle: plus(ankle, far), toe: plus(toe, far) };
  limb(behind.hip, behind.knee, 0.045, 0.025, 25);
  limb(behind.knee, behind.ankle, 0.025, 0.017, 25);
  limb(behind.ankle, behind.toe, 0.016, 0.012, 25);
  limb(plus(p.shoulder, far), plus(p.elbow, far), 0.031, 0.018, 20);
  limb(plus(p.elbow, far), plus(p.wrist, far), 0.020, 0.012, 20);
  limb(nearLeg.hip, knee, 0.050, 0.027, 42);
  limb(knee, ankle, 0.027, 0.017, 36);
  limb(ankle, toe, 0.019, 0.012, 36);
  ellipse(knee, 0.018, 0.022, 0, mix(blue, 17), mix(blue, 51), 0.8);

  const torsoFill = gradient(p.segmentPoint(0.10, -0.064), p.segmentPoint(0.10, 0.087),
    [[0, mix(blue, 35)], [0.46, mix(blue, 12)], [0.73, mix(blue, 16)], [1, mix(blue, 31)]]);
  const f = p.segmentPoint;
  // Silhouette offsets change the illustration only. Joint locations are supplied by the solver.
  const shell = female
    ? [f(-0.102, -0.046), [f(-0.036, -0.082), f(0.037, -0.044), f(0.092, -0.049)],
       [f(0.154, -0.064), f(0.213, -0.055), f(0.254, -0.023)],
       [f(0.277, -0.013), f(0.286, 0.005), f(0.290, 0.024)],
       [f(0.259, 0.031), f(0.246, 0.070), f(0.203, 0.080)],
       [f(0.165, 0.088), f(0.125, 0.051), f(0.086, 0.052)],
       [f(0.028, 0.063), f(-0.018, 0.081), f(-0.078, 0.073)],
       [f(-0.108, 0.049), f(-0.118, -0.016), f(-0.102, -0.046)]]
    : [f(-0.100, -0.041), [f(-0.032, -0.075), f(0.036, -0.053), f(0.091, -0.055)],
       [f(0.153, -0.069), f(0.217, -0.060), f(0.256, -0.029)],
       [f(0.277, -0.015), f(0.288, 0.003), f(0.291, 0.029)],
       [f(0.262, 0.035), f(0.246, 0.073), f(0.200, 0.082)],
       [f(0.153, 0.083), f(0.114, 0.057), f(0.082, 0.060)],
       [f(0.023, 0.082), f(-0.027, 0.065), f(-0.077, 0.065)],
       [f(-0.105, 0.045), f(-0.115, -0.012), f(-0.100, -0.041)]];
  path(shell, torsoFill, mix(blue, 62), 1.2);

  const iliac = gradient(f(-0.02, -0.048), f(-0.095, 0.052),
    [[0, mix(blue, 54)], [0.56, mix(blue, 19)], [1, mix(blue, 38)]]);
  path([f(-0.023, -0.041), [f(-0.009, -0.027), f(-0.008, 0.030), f(-0.024, 0.048)],
    [f(-0.044, 0.066), f(-0.065, 0.043), f(-0.082, 0.034)],
    [f(-0.104, 0.015), f(-0.082, -0.027), f(-0.065, -0.032)],
    [f(-0.049, -0.047), f(-0.032, -0.048), f(-0.023, -0.041)]], iliac, mix(blue, 66), 0.95);
  ellipse(hip, 0.025, 0.020, pose.tilt, mix(blue, 23), mix(blue, 64), 0.85);
  path([f(0.220, -0.029), [f(0.239, -0.005), f(0.239, 0.022), f(0.230, 0.049)]],
    null, mix(ink, 37), 1.3);
  for (let rib = 0; rib < 8; rib++) {
    const s = 0.138 + rib * 0.014;
    const widthRatio = 0.057 - 0.0022 * Math.abs(rib - 4);
    const ribPath = [f(s, -0.018), [f(s - 0.012, 0.008), f(s - 0.025, widthRatio), f(s - 0.008, widthRatio + 0.008)]];
    path(ribPath, null, mix(blue, 45), Math.max(1.2, h * scale * 0.004));
    path(ribPath, null, mix(ink, 28), 0.68);
  }

  const headContour = (x, z) => use(p.head, x * (female ? 0.94 : 1), z, headFront, headAxis);
  const skullFill = gradient(headContour(-0.052, 0), headContour(0.056, 0),
    [[0, mix(blue, 42)], [0.58, mix(blue, 12)], [1, mix(blue, 29)]]);
  const hairEdge = mix(blue, 58, ink);
  const hairFill = gradient(headContour(-0.082, -0.043), headContour(0.019, 0.076),
    [[0, hairEdge], [0.67, mix(blue, 84)], [1, mix(blue, 52)]]);
  if (female && pose.mode === 'stand') {
    const tie = headContour(-0.049, 0.034);
    const tail = (x, z) => use(tie, x, z, headFront, point(0, 1));
    path([tie, [tail(-0.047, 0.006), tail(-0.055, -0.056), tail(-0.032, -0.096)],
      [tail(-0.022, -0.120), tail(-0.032, -0.133), tail(-0.043, -0.141)],
      [tail(-0.003, -0.137), tail(0.002, -0.098), tail(-0.011, -0.064)],
      [tail(-0.019, -0.035), tail(-0.014, -0.007), tie]],
      hairFill, hairEdge, 1);
    line(tail(-0.012, -0.005), tail(-0.005, -0.013), warm, 1.5);
  } else if (female) {
    const bun = pose.coronal ? headContour(-0.002, 0.074) : headContour(-0.047, 0.057);
    ellipse(bun, 0.022, 0.022, p.headAngle, hairFill, hairEdge, 1);
    ellipse(bun, 0.013, 0.015, p.headAngle, null, mix(blue, 53), 0.7);
  }
  if (pose.coronal) {
    ellipse(p.head, female ? 0.052 : 0.057, 0.060, p.headAngle, skullFill, mix(blue, 63));
    path([headContour(-0.050, 0.023), [headContour(-0.046, 0.071), headContour(0.041, 0.079), headContour(0.052, 0.022)],
      [headContour(0.018, 0.032), headContour(0.005, 0.047), headContour(-0.003, 0.042)],
      [headContour(-0.013, 0.029), headContour(-0.036, 0.032), headContour(-0.050, 0.023)]],
      hairFill, hairEdge, 0.9);
    line(headContour(-0.030, 0.016), headContour(-0.013, 0.018), mix(ink, 54));
    line(headContour(0.013, 0.018), headContour(0.030, 0.016), mix(ink, 54));
  } else {
    const jaw = headContour(0.035, female ? -0.042 : -0.045);
    path([headContour(-0.030, -0.053), [headContour(-0.062, -0.036), headContour(-0.069, 0.021), headContour(-0.039, 0.049)],
      [headContour(-0.010, 0.073), headContour(0.042, 0.063), headContour(0.050, 0.031)],
      headContour(0.052, 0.017), headContour(0.062, 0.002), headContour(0.054, -0.004),
      [headContour(0.048, -0.015), headContour(0.056, -0.037), jaw],
      headContour(0.016, -0.048), headContour(0.006, -0.060), headContour(-0.030, -0.053)], skullFill, mix(blue, 68), 1.1);
    path([headContour(0.047, 0.035), [headContour(0.035, 0.071), headContour(-0.020, 0.073), headContour(-0.048, 0.047)],
      [headContour(-0.066, 0.031), headContour(-0.068, -0.006), headContour(-0.051, -0.023)],
      [headContour(-0.041, -0.017), headContour(-0.024, 0.011), headContour(-0.018, 0.023)],
      [headContour(0.006, 0.020), headContour(0.032, 0.037), headContour(0.047, 0.035)]], hairFill, hairEdge, 0.9);
    ellipse(headContour(-0.011, -0.004), 0.010, 0.013, p.headAngle, mix(blue, 14), mix(blue, 57), 0.9);
    line(headContour(0.029, 0.019), headContour(0.043, 0.021), mix(ink, 58), 0.9);
  }

  limb(p.shoulder, p.elbow, 0.033, 0.021, 42);
  limb(p.elbow, p.wrist, 0.022, 0.012, 38);
  ellipse(p.shoulder, 0.018, 0.016, pose.tilt, mix(blue, 32), mix(blue, 63), 0.85);
  ellipse(p.elbow, 0.009, 0.010, pose.tilt, mix(blue, 25), mix(blue, 65), 0.76);
  const handTip = between(p.wrist, p.fingers, 0.86);
  limb(p.wrist, handTip, 0.014, 0.009, 32);
  if (pose.load > 0 && !flat) {
    const loadCorner = (x, z) => plus(p.hand, point(x * h, z * h));
    path([loadCorner(-0.032, -0.014), loadCorner(0.032, -0.014), loadCorner(0.032, -0.058), loadCorner(-0.032, -0.058)],
      mix(muted, 28), mix(muted, 65));
    path([loadCorner(-0.015, -0.014), loadCorner(-0.015, 0.003), loadCorner(0.015, 0.003), loadCorner(0.015, -0.014)],
      null, mix(ink, 60), 1.2);
  }

  path([p.spine(-0.073), [p.spine(0.032), p.spine(0.156), p.spine(0.262)]],
    null, mix(blue, 48), Math.max(2, 0.008 * h * scale));
  for (let index = 0; index < 19; index++) {
    const along = -0.061 + index * 0.0174;
    const center = p.spine(along);
    const size = along < 0.089 ? 0.021 : 0.016 - Math.max(0, (along - 0.18) * 0.07);
    const localVector = delta(p.spine(along + 0.004), p.spine(along - 0.004));
    const angle = Math.atan2(localVector.x, localVector.z) * 180 / Math.PI;
    const vertebraQ = transverse(angle);
    const vertebraT = axis(angle);
    const v = (x, z) => use(center, x * size, z * size, vertebraQ, vertebraT);
    const highlighted = index === 3 || index === 4;
    path([v(-0.98, 0.03), v(-0.51, 0.37), v(-0.26, 0.36), v(0.50, 0.41),
      [v(0.85, 0.40), v(0.95, 0.28), v(0.89, 0.03)], [v(0.94, -0.29), v(0.66, -0.37), v(0.29, -0.34)],
      v(-0.47, -0.27), v(-0.78, -0.13)],
      highlighted ? mix(warm, 65) : mix(blue, 11), highlighted ? warm : mix(blue, 80), highlighted ? 1.13 : 0.85);
  }

  const zero = point(0, 0);
  const discHalf = 0.029 * h;
  line(times(current.shearAxis, -discHalf), times(current.shearAxis, discHalf), warm, 2);
  ellipse(zero, 0.046, 0.046, 0, mix(warm, 10, 'transparent'), mix(warm, 26), 0.8);
  ellipse(zero, 0.034, 0.034, 0, mix(warm, 16, 'transparent'), mix(warm, 76), 0.9);

  function arrow(origin, force, shade, minPixels) {
    const size = magnitude(force);
    if (size < 0.5) return;
    const pixels = Math.min(72, minPixels + 25 * Math.log10(1 + size / 75));
    const direction = times(force, 1 / size);
    const tip = plus(origin, times(direction, pixels / scale));
    const barb = times(point(-direction.z, direction.x), 4.2 / scale);
    const stub = delta(tip, times(direction, 8 / scale));
    line(origin, tip, shade, 1.8);
    path([tip, plus(stub, barb), delta(stub, barb)], shade, null);
  }
  function disk(at, radius, fill, stroke) {
    ctx.beginPath();
    ctx.arc(X(at), Y(at), radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  line(point(current.center.x, current.center.z + 0.043 * h), point(current.center.x, floorZ),
    mix(muted, 48), 1, [3, 5]);
  disk(current.center, 3.6, bg, muted);
  arrow(current.center, current.weightForce, muted, 14);
  for (const contact of current.contacts) {
    if (magnitude(contact.force) < 0.5) continue;
    disk(contact.at, 3, bg, teal);
    arrow(contact.at, contact.force, teal, 14);
  }
  arrow(zero, current.reaction, purple, 12);
  disk(zero, 3.2, mix(warm, 55), warm);

  const detailY = flat ? 70 : 75;
  const radius = wide ? Math.min(44, width * 0.073) : 25;
  const detailX = width - (wide ? Math.max(18 + spaceForDetail / 2, radius + 12) : 43);
  if (width >= 470 && (legContact === 'cross' || legContact === 'oneSeat')) {
    const insetX = width - 68;
    const insetY = height - 79;
    const insetScale = 120 / h;
    for (const [side, sign] of [['right', -1], ['left', 1]]) {
      const leg = legEndpoints(current.legs[side], hip, h, sign, legContact === 'cross');
      const x = joint => insetX + joint.y * insetScale;
      const y = joint => insetY + (joint.x - hip.x) * insetScale;
      ctx.beginPath();
      ctx.moveTo(x(leg.hip), y(leg.hip));
      ctx.lineTo(x(leg.knee), y(leg.knee));
      ctx.lineTo(x(leg.ankle), y(leg.ankle));
      ctx.lineTo(x(leg.toe), y(leg.toe));
      ctx.strokeStyle = sign > 0 ? mix(blue, 91) : mix(blue, 47);
      ctx.lineWidth = 3;
      ctx.stroke();
      for (const joint of [leg.hip, leg.knee]) {
        ctx.beginPath();
        ctx.arc(x(joint), y(joint), 3, 0, 2 * Math.PI);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.font = '400 12px system-ui, sans-serif';
    ctx.fillStyle = muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('双腿俯视', insetX, insetY - 13);
  }

  const tagX = ox <= width / 2 ? detailX - 16 : 27;
  const tagY = width < 415 && !flat ? oy + 26 : detailY + radius + 15;
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  if (width >= 415 || flat) {
    const wash = ctx.createRadialGradient(detailX, detailY, 1, detailX, detailY, radius);
    wash.addColorStop(0, mix(warm, 22));
    wash.addColorStop(1, mix(warm, 4));
    path([zero, point((detailX - radius - ox) / scale, (oy - detailY) / scale)],
      null, mix(warm, 68), 0.8);
    ctx.beginPath();
    ctx.arc(detailX, detailY, radius, 0, Math.PI * 2);
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.strokeStyle = mix(warm, 50);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(detailX, detailY, radius + 4, 0, Math.PI * 2);
    ctx.strokeStyle = mix(warm, 27);
    ctx.stroke();
    ctx.save();
    ctx.translate(detailX, detailY);
    ctx.scale(radius / 31, radius / 31);
    ctx.rotate(-0.10);
    for (const offset of [-13, 10]) {
      ctx.beginPath();
      ctx.moveTo(-22, offset - 2);
      ctx.lineTo(-14, offset - 7);
      ctx.bezierCurveTo(-2, offset - 7, 20, offset - 9, 20, offset - 1);
      ctx.bezierCurveTo(22, offset + 11, 8, offset + 9, -3, offset + 8);
      ctx.lineTo(-14, offset + 5);
      ctx.closePath();
      ctx.fillStyle = mix(blue, 10);
      ctx.fill();
      ctx.strokeStyle = mix(blue, 66);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(4, 2, 15, 3.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = mix(warm, 70);
    ctx.fill();
    ctx.strokeStyle = warm;
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = ink;
    ctx.fillText('L4 / L5', detailX, detailY + radius + 15);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText('L4/L5', tagX, tagY);
    path([zero, point((tagX - 4 - ox) / scale, (oy - tagY) / scale)], null, mix(warm, 70), 0.8);
  }
}
