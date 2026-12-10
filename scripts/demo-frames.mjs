import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defaults, makePose, sexDefaults, solve } from '../src/physics.mjs';
import { drawScene } from '../src/renderer.mjs';
import { VectorCanvas, xml } from './vector-canvas.mjs';

const require = createRequire(import.meta.url);
const sharp = require(process.env.LUMBAR_SHARP_MODULE || 'sharp');
const output = resolve(process.argv[2] || 'demo-frames');
await mkdir(output, { recursive: true });

const css = await readFile(new URL('../src/site.css', import.meta.url), 'utf8');
function themeVariables(selector) {
  const start = css.indexOf(selector + ' {');
  if (start < 0) throw Error('Theme not found: ' + selector);
  const end = css.indexOf('\n}', start);
  return Object.fromEntries(Array.from(css.slice(start, end).matchAll(
    /--([a-z0-9-]+): (#[0-9a-f]{6});/g
  ), ([, key, value]) => [key, value]));
}
const lightTheme = themeVariables(':root');
const darkTheme = { ...lightTheme, ...themeVariables(':root[data-theme="dark"]') };
const fps = 12;
const legExamples = [
  ['feet', '双脚落地'], ['crossLegs', '盘腿坐'], ['oneTucked', '单脚踩椅面'], ['twoTucked', '双脚踩椅面']
];
const steps = (values, t) => values[Math.min(values.length - 1, Math.floor(t * values.length))];

const sections = [
  { seconds: 3, title: '成人腰椎受力实验室', sub: '交互比较坐、站、躺的 L4/L5 静态受力', key: 'sitUpright',
    choice: () => '双脚落地', settings: () => ({}) },
  { seconds: 5, title: '站姿｜改变上身倾角', sub: '上身质心前移时，重力对腰椎的力臂随之增大', key: 'standLean',
    choice: t => '躯干倾角 ' + Math.round(13 + 26 * t) + '°', settings: t => ({ tilt: 13 + 26 * t }) },
  { seconds: 5, title: '坐姿｜改变桌面支撑', sub: '保持躯干倾角，逐步增加桌面分担的力矩', key: 'sitDesk', dark: true,
    choice: t => '桌面分担力矩 ' + Math.round(60 * t) + '%', settings: t => ({ support: 60 * t }) },
  { seconds: 6, title: '坐姿｜保持上身，切换腿姿', sub: '观察骨盆后倾与后方韧带等效拉力的变化', key: 'sitSlouch',
    profile: () => ({ sex: 'female' }),
    choice: t => steps(legExamples, t)[1], settings: t => ({ legPreset: steps(legExamples, t)[0] }) },
  { seconds: 6, title: '体型｜比较两套性别参数', sub: '保持年龄、身高、体重和姿势，比较轴向压缩与强度参考比', key: 'standLean',
    profile: t => ({ sex: t < 0.5 ? 'male' : 'female', height: 168, mass: 65 }),
    choice: t => t < 0.5 ? '男性参数组' : '女性参数组', settings: () => ({}), compare: true },
  { seconds: 5, title: '卧姿｜调节枕面高度', sub: '观察枕头和其余床面的两处支撑反力', key: 'lieSide', dark: true,
    profile: () => ({ sex: 'female' }),
    choice: t => '枕面相对高度 +' + Math.round(6 * t) + ' cm', settings: t => ({ pillow: 6 * t }) }
];

const width = 1280;
const height = 720;
const stage = { x: 53, y: 156, w: 740, h: 468 };
const total = sections.reduce((sum, section) => sum + section.seconds, 0);
const fonts = "'PingFang SC','Heiti SC','Noto Sans CJK SC',sans-serif";
const text = (x, y, value, size, color, weight = 400) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}">${xml(value)}</text>`;
const number = (value, decimals = 0) => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: decimals }).format(value || 0);
const rounded = (x, y, w, h, r, fill, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const readings = [
  ['腰椎压缩力', 'compression', 'N'], ['椎间滑动力', 'shear', 'N'], ['弯转力矩', 'moment', 'N·m']
];

function frame(seconds) {
  let start = 0;
  const chapter = sections.find(section => {
    if (seconds < start + section.seconds) return true;
    start += section.seconds;
    return false;
  }) ?? sections.at(-1);
  const t = Math.max(0, Math.min(1, ((seconds - start) / chapter.seconds - 0.12) / 0.76));
  const eased = t * t * (3 - 2 * t);
  const pose = { ...makePose(chapter.key), ...chapter.settings(eased) };
  const group = chapter.profile?.(eased) ?? {};
  const sex = group.sex ?? defaults.sex;
  const profile = { ...defaults, ...sexDefaults[sex], ...group, sex };
  const result = solve(profile, pose);
  const theme = chapter.dark ? darkTheme : lightTheme;
  const palette = {
    neutral: theme.foreground, muted: theme['muted-foreground'], bg: theme.background,
    bone: theme['viz-series-5'], gold: theme.orange, teal: theme.green, violet: theme.purple,
    spotlight: chapter.dark ? undefined : theme['stage-tint']
  };
  const drawing = new VectorCanvas();
  drawScene(drawing, { width: stage.w, height: stage.h, palette, pose, result, sex: profile.sex });
  const readout = readings.map(([label, key, unit], index) => {
    const y = 272 + index * 78;
    const family = ['lavender', 'blush', 'butter'][index];
    const fill = theme[family];
    const line = theme[family + '-border'];
    return rounded(826, y, 400, 67, 12, fill, line) +
      text(845, y + 24, label, 18, palette.muted) +
      text(845, y + 52, number(result[key], key === 'moment' ? 1 : 0) + ' ' + unit, 25, palette.neutral, 600);
  }).join('');
  const detail = result.legs
    ? '骨盆后倾 ' + number(result.legs.pelvis, 1) + '° · 韧带拉力 ' + number(result.ligamentForce) + ' N'
    : '接触反力 ' + number(Math.hypot(result.supportForce.x, result.supportForce.z)) + ' N';
  const lowerPanel = chapter.compare ? [
    rounded(826, 508, 400, 91, 12, theme.card, theme.border),
    text(846, 534, '占平均极限抗压强度', 17, palette.muted),
    text(1153, 534, number(result.strengthRatio * 100) + '%', 21, palette.violet, 600),
    rounded(846, 546, 358, 5, 2.5, theme.border),
    rounded(846, 546, 358 * Math.max(0, Math.min(1, result.strengthRatio)), 5, 2.5, palette.bone),
    text(846, 578, '群体研究参考 · 个体差异较大', 16, palette.muted)
  ].join('') : text(828, 546, detail, 19, palette.teal);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="${fonts}">
  <defs><clipPath id="stageClip"><rect width="${stage.w}" height="${stage.h}" rx="18"/></clipPath></defs>
  <rect width="${width}" height="${height}" fill="${theme.page}"/>
  <path d="M53 55H1226 M53 653H1226" stroke="${theme.border}"/>
  <path d="M58 34l6-6 6 6-6 6z" fill="none" stroke="${palette.gold}" stroke-width="2"/>
  ${text(81, 40, 'LUMBAR LOAD LAB', 17, palette.neutral)}
  ${text(1050, 40, chapter.dark ? '深色主题' : '浅色主题', 17, palette.muted)}
  ${text(53, 110, chapter.title, 44, palette.neutral, 600)}
  ${text(55, 139, chapter.sub, 20, palette.muted)}
  <g transform="translate(${stage.x},${stage.y})" clip-path="url(#stageClip)">${drawing.markup()}</g>
  ${rounded(stage.x, stage.y, stage.w, stage.h, 18, 'none', theme.border)}
  ${text(72, 183, pose.coronal ? '冠状面投影' : '矢状面受力示意', 15, palette.muted)}
  ${rounded(826, 156, 400, 104, 14, theme.card, theme.border)}
  ${text(846, 192, pose.name, 18, palette.muted)}
  ${text(846, 230, chapter.choice(eased), 26, palette.neutral, 600)}
  ${readout}
  ${lowerPanel}
  ${text(828, 624, (profile.sex === 'female' ? '女性' : '男性') +
    ' · ' + profile.age + ' 岁 · ' + profile.height + ' cm · ' + profile.mass + ' kg', 16, palette.muted)}
  ${text(53, 682, 'L4/L5 截面 · 轴向力以 N 计 · 力矩以 N·m 计', 16, palette.muted)}
  ${rounded(966, 670, 260, 4, 2, theme.border)}
  ${rounded(966, 670, 260 * seconds / total, 4, 2, palette.gold)}
  </svg>`;
}

if (process.argv.includes('--poster')) {
  await sharp(Buffer.from(frame(0.5))).png().toFile(join(output, 'poster.png'));
} else {
  const count = total * fps;
  for (let index = 0; index < count; index += 8) {
    await Promise.all(Array.from({ length: Math.min(8, count - index) }, (_, offset) => {
      const n = index + offset;
      const file = 'frame-' + String(n).padStart(4, '0') + '.png';
      return sharp(Buffer.from(frame(n / fps))).png().toFile(join(output, file));
    }));
  }
  await sharp(Buffer.from(frame(0.5))).png().toFile(join(output, 'poster.png'));
  console.log(`${count} frames at ${fps} fps · ${total} seconds`);
}
