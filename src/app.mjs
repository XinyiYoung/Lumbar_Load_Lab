import { legLimits, legPresets } from './legs.mjs';
import { clamp, defaults, magnitude, makePose, poses, sexDefaults, solve } from './physics.mjs';
import { drawScene } from './renderer.mjs';

export function mountLab(root) {
  const storageKey = 'lumbar-load-lab.v1';
  const units = { age: ' 岁', height: ' cm', mass: ' kg', arm: ' mm', preload: ' N',
                  tilt: '°', disc: '°', support: '%', load: ' kg', bias: ' cm', pillow: ' cm',
                  leftRise: '°', rightRise: '°', leftKnee: '°', rightKnee: '°' };
  const measures = { compression: 'N', shear: 'N', moment: 'N·m' };
  const modeTags = { sit: '坐', stand: '站', lie: '躺' };
  const signed = new Set(['tilt', 'disc', 'bias', 'pillow', 'leftRise', 'rightRise']);
  const by = selector => root.querySelector(selector);
  const all = selector => [...root.querySelectorAll(selector)];
  const setRead = (key, value) => { by('[data-read="' + key + '"]').textContent = value; };
  const canvas = by('canvas');
  const ctx = canvas.getContext('2d');
  const poseSelect = by('#ll-pose');
  const legChoice = by('[data-leg-choice]');
  const followPelvis = by('[data-follow-pelvis]');
  legChoice.replaceChildren(...Object.entries(legPresets).map(([key, entry]) => new Option(entry.name, key)));
  const measureSelect = by('#ll-measure');
  const barList = by('.ll-bar-list');
  const rows = new Map();
  const bodyInputs = all('[data-body]');
  const sexButtons = all('[data-sex]');
  const poseInputs = all('[data-posture]');
  const modeButtons = all('[data-mode]');
  const toleranceBox = by('.ll-tolerance');
  const toleranceBar = by('[data-read="toleranceBar"]');

  let state = { key: 'sitSlouch', measure: 'compression', body: { ...defaults }, overrides: {} };
  let current;
  let pose;
  let drawScheduled = false;
  const valueOf = (key, value) => (signed.has(key) && value > 0 ? '+' : '') + value + units[key];
  function syncRange(input) {
    if (input.type !== 'range') return;
    const min = Number(input.min);
    const max = Number(input.max);
    const val = Number(input.value);
    const pct = max > min ? clamp((val - min) / (max - min) * 100, 0, 100) : 0;
    input.style.setProperty('--pct', pct.toFixed(2) + '%');
  }
  function formatNumber(value, key) {
    const divisor = key === 'moment' ? 10 : 1;
    const rounded = Math.round(value * divisor) / divisor || 0;
    return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: key === 'moment' ? 1 : 0,
      signDisplay: key === 'compression' ? 'auto' : 'exceptZero' }).format(rounded);
  }
  function format(value, key) {
    return formatNumber(value, key) + ' ' + measures[key];
  }
  function setMetric(key, value) {
    const target = by('[data-read="' + key + '"]');
    const num = document.createElement('span');
    num.className = 'll-num';
    num.textContent = formatNumber(value, key);
    const unit = document.createElement('span');
    unit.className = 'll-unit';
    unit.textContent = measures[key];
    target.replaceChildren(num, unit);
  }

  function parameters(key) {
    return { ...makePose(key), ...state.overrides[key] };
  }

  for (const [key, entry] of Object.entries(poses)) {
    const row = document.createElement('button');
    row.className = 'll-bar-row';
    row.type = 'button';
    row.addEventListener('click', () => choose(key));
    const head = document.createElement('span');
    head.className = 'll-bar-head';
    const tag = document.createElement('span');
    tag.className = 'll-mode-tag';
    tag.dataset.modeTag = entry.mode;
    tag.textContent = modeTags[entry.mode];
    const name = document.createElement('span');
    name.className = 'll-bar-name';
    name.textContent = entry.name;
    head.append(tag, name);
    const track = document.createElement('span');
    track.className = 'll-track';
    track.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('span');
    bar.className = 'll-bar';
    track.append(bar);
    const value = document.createElement('span');
    value.className = 'll-bar-value tabular-nums';
    row.append(head, track, value);
    barList.append(row);
    rows.set(key, { row, bar, value });
  }

  function render() {
    pose = parameters(state.key);
    current = solve(state.body, pose);
    if (poseSelect.dataset.mode !== pose.mode) {
      poseSelect.replaceChildren(...Object.entries(poses).filter(([, value]) => value.mode === pose.mode)
        .map(([key, value]) => new Option(value.name, key)));
      poseSelect.dataset.mode = pose.mode;
    }
    poseSelect.value = state.key;
    measureSelect.value = state.measure;
    modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === pose.mode)));
    sexButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.sex === state.body.sex)));
    for (const input of bodyInputs) {
      const key = input.dataset.body;
      input.value = state.body[key];
      if (input.type === 'range') {
        const label = valueOf(key, state.body[key]);
        by('[data-value="' + key + '"]').textContent = label;
        input.setAttribute('aria-valuetext', label);
        syncRange(input);
      }
    }
    for (const input of poseInputs) {
      const key = input.dataset.posture;
      if (key === 'tilt') [input.min, input.max] = pose.range ?? [-90, 90];
      const match = /^(left|right)(Rise|Knee)$/.exec(key);
      const legValue = match && current.legs?.[match[1]][match[2].toLowerCase()];
      const value = pose[key] ?? (match ? legValue ?? +input.min : 0);
      input.value = value;
      const label = valueOf(key, value);
      by('[data-value="' + key + '"]').textContent = label;
      input.setAttribute('aria-valuetext', label);
      syncRange(input);
    }
    by('[data-field="tilt"]').hidden = pose.mode === 'lie';
    by('[data-field="load"]').hidden = pose.mode === 'lie';
    by('[data-field="support"]').hidden = !pose.contact;
    by('[data-field="bias"]').hidden = pose.contact !== 'bed';
    by('[data-field="pillow"]').hidden = pose.contact !== 'bed';
    by('[data-field="legs"]').hidden = !current.legs;
    legChoice.value = pose.legPreset ?? 'feet';
    followPelvis.checked = Boolean(pose.followPelvis);
    if (current.legs) {
      const baseline = { ...pose, legPreset: 'feet' };
      for (const key of Object.keys(legLimits)) delete baseline[key];
      const change = Math.round(current.compression - solve(state.body, baseline).compression);
      const pelvis = current.legs.pelvis.toFixed(1);
      const passive = current.passiveMoment > 0.05
        ? ' · 被动组织分担 ' + current.passiveMoment.toFixed(1) + ' N·m，韧带拉力约 ' + Math.round(current.ligamentForce) + ' N'
        : current.legs.passiveMoment > 0.05 ? ' · 外力矩不朝屈曲方向，被动组织不分担' : '';
      setRead('legEffect', '骨盆后倾 ' + pelvis + '°' + passive + ' · 相比双脚落地，压缩力 ' +
        (change > 0 ? '+' : '') + change + ' N');
    }

    setRead('supportLabel', { desk: '桌面分担力矩', back: '靠背分担力矩', bed: '床面承重比例' }[pose.contact] ?? '');
    const profileSex = state.body.sex === 'female' ? '女性' : '男性';
    setRead('profile', profileSex + '参数 · ' + current.sample.label + ' · 等效肌肉力臂 ' +
      Math.round(current.muscleArm * 1000) + ' mm');

    const strengthKN = (current.strength / 1000).toFixed(1);
    setRead('strengthRef', '· 同龄均值 ' + strengthKN + ' kN');
    if (current.compression > 0) {
      const pct = Math.round(current.strengthRatio * 100);
      const zone = current.strengthRatio >= 0.60 ? 'high' : current.strengthRatio >= 0.35 ? 'mid' : 'low';
      toleranceBox.dataset.zone = zone;
      setRead('tolerancePct', pct + '%');
      toleranceBar.style.width = clamp(current.strengthRatio * 100, 0, 100).toFixed(1) + '%';
      setRead('tolerance', '压缩力占同性别同龄腰椎平均极限抗压强度的比例（Jäger 2018 尸检回归）。个体差异很大，仅用于情景比较。');
    } else {
      toleranceBox.dataset.zone = 'none';
      setRead('tolerancePct', '受拉');
      toleranceBar.style.width = '0%';
      setRead('tolerance', '当前截面受拉，不与极限抗压强度比较。');
    }

    setRead('weight', format(magnitude(current.weightForce), 'compression'));
    setRead('contactForce', format(magnitude(current.supportForce), 'compression'));
    setRead('reactionForce', format(magnitude(current.reaction), 'compression'));
    setRead('axialLabel', current.compression < -0.5 ? '腰椎拉伸力' : '腰椎压缩力');
    for (const key of Object.keys(measures)) setMetric(key, current[key]);
    const plane = pose.coronal ? '冠状面投影' : '矢状面投影';
    by('.ll-plane').textContent = plane + ' · 方向示意';
    canvas.setAttribute('aria-label', profileSex + '示意，' + pose.name + (current.legs ? '，' + legPresets[legChoice.value].name : '') + '，' + plane + '，标出 L4/L5、重力、接触反力及截面反力方向');
    const shearDirection = pose.coronal ? '朝身体上侧为正' : '朝体前为正';
    const momentDirection = pose.coronal ? '随图中坐标取正负' : pose.mode === 'lie' ? '对图中转轴取正负' : '前屈为正';
    setRead('detail', '滑动力' + shearDirection + ' · 弯转力矩' + momentDirection);
    setRead('sensitivity', '仅变化肌肉力臂（男性基准 50–75 mm' + (state.body.sex === 'female' ? '，女性按 0.9 倍计' : '') +
      '）时，沿截面轴向的受力为 ' + Math.round(current.sensitivity[0]) + '～' + Math.round(current.sensitivity[1]) + ' N。');

    const comparison = Object.keys(poses).map(key => [key, solve(state.body, parameters(key))[state.measure]]);
    const hasSign = state.measure !== 'compression' || comparison.some(([, value]) => value < 0);
    const max = Math.max(1, ...comparison.map(([, value]) => Math.abs(value)));
    barList.classList.toggle('ll-barsigned', hasSign);
    for (const [key, value] of comparison) {
      const row = rows.get(key);
      const selected = state.key === key;
      row.row.classList.toggle('is-current', selected);
      row.row.setAttribute('aria-pressed', String(selected));
      row.value.textContent = format(value, state.measure);
      const fraction = Math.abs(value) / max * (hasSign ? 50 : 100);
      row.bar.style.width = fraction + '%';
      row.bar.style.left = (hasSign ? 50 - (value < 0 ? fraction : 0) : 0) + '%';
    }
    const chartNote = state.measure === 'shear'
      ? '中线为零。坐、站、仰卧和俯卧沿前后轴分解，侧卧沿左右轴分解。'
      : state.measure === 'moment'
        ? '中线为零。侧卧的弯转力矩位于冠状面。'
        : hasSign ? '中线为零，正值表示压缩，负值表示拉伸。'
          : '各姿势保留各自的角度、支撑和手持质量设置。';
    setRead('chartNote', chartNote);
    scheduleDraw();
  }

  function savedState(saved) {
    if (!saved || typeof saved !== 'object' || !Object.hasOwn(poses, saved.key)) return;
    const body = { ...defaults };
    if (['female', 'male'].includes(saved.body?.sex)) body.sex = saved.body.sex;
    for (const input of bodyInputs) {
      const name = input.dataset.body;
      const value = saved.body?.[name];
      if (input.type === 'range' && Number.isFinite(value)) body[name] = clamp(value, +input.min, +input.max);
    }
    const overrides = {};
    for (const [key, entry] of Object.entries(poses)) {
      const preset = saved.overrides?.[key];
      if (!preset || typeof preset !== 'object') continue;
      overrides[key] = {};
      const limits = { tilt: entry.range ?? [entry.tilt, entry.tilt], disc: [-25, 25],
                       support: [0, 100], load: [0, 20], bias: [-8, 8], pillow: [-5, 6], ...legLimits };
      for (const [name, [low, high]] of Object.entries(limits)) {
        if (Number.isFinite(preset[name])) overrides[key][name] = clamp(preset[name], low, high);
      }
      if (Object.hasOwn(legPresets, preset.legPreset)) overrides[key].legPreset = preset.legPreset;
      if (typeof preset.followPelvis === 'boolean') overrides[key].followPelvis = preset.followPelvis;
    }
    state = { key: saved.key, measure: Object.hasOwn(measures, saved.measure) ? saved.measure : 'compression', body, overrides };
  }
  function persist() {
    const modelContent = { ...state };
    if (window.openai?.setWidgetState) {
      window.openai.setWidgetState({ modelContent, privateContent: null }).catch(() => {});
      return;
    }
    try { window.localStorage.setItem(storageKey, JSON.stringify(modelContent)); } catch {}
  }
  function choose(key) {
    if (!Object.hasOwn(poses, key)) return;
    state.key = key;
    render();
    persist();
  }
  modeButtons.forEach(button => button.addEventListener('click', () => {
    if (button.dataset.mode === poses[state.key].mode) return;
    choose(Object.keys(poses).find(key => poses[key].mode === button.dataset.mode));
  }));
  sexButtons.forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.sex;
    if (next === state.body.sex || !Object.hasOwn(sexDefaults, next)) return;
    const before = sexDefaults[state.body.sex];
    if (state.body.height === before.height && state.body.mass === before.mass)
      Object.assign(state.body, sexDefaults[next]);
    state.body.sex = next;
    render();
    persist();
  }));
  poseSelect.addEventListener('change', () => choose(poseSelect.value));
  legChoice.addEventListener('change', () => {
    const preset = state.overrides[state.key] ??= {};
    for (const key of Object.keys(legLimits)) delete preset[key];
    preset.legPreset = legChoice.value;
    render();
    persist();
  });
  followPelvis.addEventListener('change', () => {
    const preset = state.overrides[state.key] ??= {};
    preset.followPelvis = followPelvis.checked;
    render();
    persist();
  });
  measureSelect.addEventListener('change', () => {
    state.measure = measureSelect.value;
    render();
    persist();
  });
  bodyInputs.forEach(input => {
    input.addEventListener('input', () => {
      state.body[input.dataset.body] = input.type === 'range' ? Number(input.value) : input.value;
      render();
    });
    input.addEventListener('change', persist);
  });
  poseInputs.forEach(input => {
    input.addEventListener('input', () => {
      state.overrides[state.key] ??= {};
      state.overrides[state.key][input.dataset.posture] = Number(input.value);
      render();
    });
    input.addEventListener('change', persist);
  });
  window.addEventListener('openai:set_globals', event => {
    if (event.detail?.globals?.widgetState?.modelContent) {
      savedState(event.detail.globals.widgetState.modelContent);
      render();
    }
  });

  function scheduleDraw() {
    if (drawScheduled || !ctx) return;
    drawScheduled = true;
    requestAnimationFrame(() => {
      drawScheduled = false;
      draw();
    });
  }

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const pixelRatio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const style = getComputedStyle(root);
    const colors = ['neutral', 'muted', 'bg', 'border', 'bone', 'gold', 'teal', 'violet'];
    const palette = Object.fromEntries(colors.map(name => {
      canvas.style.color = style.getPropertyValue('--ll-' + name).trim();
      return [name, getComputedStyle(canvas).color];
    }));

    const spotlight = style.getPropertyValue('--stage-spotlight').trim();
    if (spotlight) palette.spotlight = spotlight;
    drawScene(ctx, { width, height, palette, pose, result: current, sex: state.body.sex });
  }

  if (typeof ResizeObserver === 'function') new ResizeObserver(scheduleDraw).observe(canvas);
  window.addEventListener('resize', scheduleDraw);
  new MutationObserver(scheduleDraw).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  const saved = window.openai?.widgetState;
  if (saved) {
    savedState(saved.modelContent ?? saved);
  } else if (!window.openai?.setWidgetState) {
    try { savedState(JSON.parse(window.localStorage.getItem(storageKey))); } catch {}
  }
  render();
}
