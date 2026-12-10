// Minimal recorded Canvas calls for deterministic, offline demo rendering.
const mixPattern = /^color-mix\(in srgb, (#[a-f\d]{6}) (\d+(?:\.\d+)?)%, (#[a-f\d]{6}|transparent)\)$/i;
const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));

function svgColor(value) {
  const match = mixPattern.exec(value);
  if (!match) return String(value);
  const [, first, weight, second] = match;
  const ratio = Number(weight) / 100;
  const base = rgb(first);
  if (second === 'transparent') return 'rgba(' + [...base, ratio].join(',') + ')';
  const other = rgb(second);
  return 'rgb(' + base.map((component, index) => Math.round(component * ratio + other[index] * (1 - ratio))).join(',') + ')';
}

export const xml = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]);

export class VectorCanvas {
  constructor() {
    this.items = [];
    this.defs = [];
    this.groups = [];
    this.dash = [];
    this.lineWidth = 1;
  }
  clearRect() { this.items.length = 0; this.defs.length = 0; }
  save() { this.items.push('<g>'); this.groups.push(1); }
  restore() { this.items.push('</g>'.repeat(this.groups.pop())); }
  transform(command) {
    this.items.push(`<g transform="${command}">`);
    this.groups[this.groups.length - 1]++;
  }
  translate(x, y) { this.transform(`translate(${x}, ${y})`); }
  scale(x, y) { this.transform(`scale(${x}, ${y})`); }
  rotate(angle) { this.transform(`rotate(${angle * 180 / Math.PI})`); }
  beginPath() { this.path = ''; this.shape = null; }
  moveTo(x, y) { this.path += ` M${x} ${y}`; }
  lineTo(x, y) { this.path += ` L${x} ${y}`; }
  bezierCurveTo(...coordinates) { this.path += ' C' + coordinates.join(' '); }
  closePath() { this.path += ' Z'; }
  setLineDash(values) { this.dash = values; }
  arc(x, y, radius) { this.ellipse(x, y, radius, radius, 0); }
  ellipse(x, y, rx, ry, angle) {
    this.shape = `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${angle * 180 / Math.PI} ${x} ${y})"`;
  }
  paint(attributes) {
    this.items.push((this.shape ?? `<path d="${this.path}"`) + ' ' + attributes + '/>');
  }
  fill() { this.paint(`fill="${svgColor(this.fillStyle)}"`); }
  stroke() {
    this.paint(`fill="none" stroke="${svgColor(this.strokeStyle)}" stroke-width="${this.lineWidth}" stroke-linecap="round" stroke-dasharray="${this.dash.join(' ')}"`);
  }
  fillRect(x, y, width, height) {
    this.items.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${svgColor(this.fillStyle)}"/>`);
  }
  fillText(value, x, y) {
    const anchor = this.textAlign === 'center' ? 'middle' : 'start';
    this.items.push(`<text x="${x}" y="${y}" fill="${svgColor(this.fillStyle)}" font-size="12" text-anchor="${anchor}" dominant-baseline="middle">${xml(value)}</text>`);
  }
  gradient(tag, geometry) {
    const id = 'canvasGradient' + this.defs.length;
    const stops = [];
    this.defs.push(() => `<${tag} id="${id}" gradientUnits="userSpaceOnUse" ${geometry}>${stops.join('')}</${tag}>`);
    return {
      toString: () => 'url(#' + id + ')',
      addColorStop: (offset, color) => stops.push(`<stop offset="${offset}" stop-color="${svgColor(color)}"/>`)
    };
  }
  createLinearGradient(x1, y1, x2, y2) { return this.gradient('linearGradient', `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`); }
  createRadialGradient(x1, y1, r1, x2, y2, r2) {
    return this.gradient('radialGradient', `fx="${x1}" fy="${y1}" fr="${r1}" cx="${x2}" cy="${y2}" r="${r2}"`);
  }
  markup() { return '<defs>' + this.defs.map(render => render()).join('') + '</defs>' + this.items.join(''); }
}
