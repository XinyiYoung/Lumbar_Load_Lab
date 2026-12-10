import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = new URL('../', import.meta.url);
const source = name => readFile(new URL('src/' + name, base), 'utf8');
const [view, styles, site, ...modules] = await Promise.all([
  source('view.html'), source('lab.css'), source('site.css'),
  source('legs.mjs'), source('physics.mjs'), source('renderer.mjs'), source('app.mjs')
]);

// Module sources use one-line static imports. They are concatenated in dependency
// order so both the standalone page and chat widget can run without a server.
const inlineModule = code => code
  .replace(/^import [^\n]+;\n/gm, '')
  .replace(/^export /gm, '')
  .trim();
const bundle = [
  '<script>', '(() => {', "'use strict';",
  ...modules.map(inlineModule),
  "const root = document.getElementById('lumbar-load-lab');",
  'if (root) mountLab(root);', '})();', '</script>'
].join('\n');
const fragment = view.trim() + '\n\n<style>\n' + styles.trim() + '\n</style>\n\n' + bundle + '\n';
const standalone = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="用体型、姿势与支撑参数比较成人 L4/L5 腰椎静态受力。">
  <title>成人腰椎受力实验室 · Lumbar Load Lab</title>
  <style>
${styles}
${site}
  </style>
</head>
<body>
  <div class="site-wrap">
    <header class="site-header">
      <a href="#lumbar-load-lab" class="site-brand">Lumbar Load Lab</a>
      <nav aria-label="项目资料">
        <a href="docs/model.md">模型与公式</a>
        <a href="media/demo.webm">演示视频</a>
        <button type="button" class="btn theme-toggle" id="ll-theme-toggle" aria-label="切换明暗主题">
          <span class="theme-icon" aria-hidden="true"></span>
          <span class="theme-label">深色</span>
        </button>
      </nav>
    </header>
    <main>
${view.trim()}
    </main>
    <footer class="site-footer">成人 L4/L5 二维静态教育模型 · <a href="LICENSE">MIT 许可</a></footer>
  </div>
<script>
(() => {
  const key = 'lumbar-load-lab.theme';
  const root = document.documentElement;
  const toggle = document.getElementById('ll-theme-toggle');
  const label = toggle && toggle.querySelector('.theme-label');
  const media = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  function current() {
    if (root.dataset.theme === 'dark' || root.dataset.theme === 'light') return root.dataset.theme;
    return media && media.matches ? 'dark' : 'light';
  }
  function apply(theme, save) {
    root.dataset.theme = theme;
    if (label) label.textContent = theme === 'dark' ? '浅色' : '深色';
    if (toggle) toggle.setAttribute('aria-pressed', String(theme === 'dark'));
    if (save) { try { window.localStorage.setItem(key, theme); } catch {} }
  }
  let stored = null;
  try { stored = window.localStorage.getItem(key); } catch {}
  apply(stored === 'dark' || stored === 'light' ? stored : current(), false);
  if (toggle) toggle.addEventListener('click', () => apply(current() === 'dark' ? 'light' : 'dark', true));
})();
</script>
${bundle}
</body>
</html>
`;

const argv = process.argv.slice(2);
const index = new URL('index.html', base);
if (argv[0] === '--check') {
  const existing = await readFile(index, 'utf8');
  if (existing !== standalone) throw Error('index.html is out of date. Run npm run build.');
} else if (argv[0] === '--fragment' && argv.length === 2) {
  await writeFile(resolve(argv[1]), fragment);
} else if (argv.length === 0) {
  await writeFile(index, standalone);
} else {
  throw Error('Usage: node scripts/build.mjs [--check | --fragment PATH]');
}
