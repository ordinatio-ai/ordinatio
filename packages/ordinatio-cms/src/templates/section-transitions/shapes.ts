// Section transitions: the outlines of the shaped edges, as CSS `polygon()`
// values. Each helper takes a `height` from 0 (a flat edge) to 1 (the full
// shape). The flat and the full outline of one shape always have the same
// number of points, so the browser can move smoothly from one to the other;
// with unequal counts it would jump instead.

/** How many points the outline of a `polygon(...)` value has. */
export function polygonPointCount(polygon: string): number {
  const inside = /^polygon\((.*)\)$/s.exec(polygon.trim());
  return inside ? inside[1].split(',').length : 0;
}

/** The outline of a bump in the middle of a top edge, like cloth pulled up by a thumb: a bell curve. */
export function bump(height: number): string {
  const points: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const x = (i / 40) * 100;
    const y = 100 - 100 * height * Math.exp(-(((x - 50) / 17) ** 2));
    points.push(`${x.toFixed(1)}% ${y.toFixed(2)}%`);
  }
  return `polygon(${points.join(', ')}, 100% 100%, 0% 100%)`;
}

/** A top edge of round humps side by side, like the edge of a scalloped sticker. */
export function scallops(height: number): string {
  const points: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const x = (i / 80) * 100;
    points.push(`${x.toFixed(2)}% ${(100 - 100 * height * Math.abs(Math.sin((Math.PI * 10 * x) / 100))).toFixed(2)}%`);
  }
  return `polygon(${points.join(', ')}, 100% 100%, 0% 100%)`;
}

/** How far out a tooth reaches at each point along the edge, 0 to 1: a zigzag whose tips and valleys are rounded off, so there are no sharp corners. 24 teeth, 16 points each. */
export function toothLine(): Array<[number, number]> {
  const line: Array<[number, number]> = [];
  const round = 0.7;
  for (let i = 0; i <= 384; i++) {
    const x = (i / 384) * 100;
    // A sine wave pushed towards a triangle: straight sides, soft turns.
    const wave = Math.asin(round * Math.sin((2 * Math.PI * 24 * x) / 100 - Math.PI / 2)) / Math.asin(round);
    line.push([x, (wave + 1) / 2]);
  }
  return line;
}

/** A top edge of rounded teeth, like a torn ticket. */
export function teeth(height: number): string {
  return `polygon(${toothLine().map(([x, y]) => `${x.toFixed(2)}% ${(100 - 100 * height * y).toFixed(2)}%`).join(', ')}, 100% 100%, 0% 100%)`;
}

/** The same rounded teeth hanging down from a bottom edge. */
export function teethDown(height: number): string {
  return `polygon(0% 0%, 100% 0%, ${toothLine().reverse().map(([x, y]) => `${x.toFixed(2)}% ${(100 * height * y).toFixed(2)}%`).join(', ')})`;
}

/** The bump hanging down from a bottom edge, like something melting. */
export function drip(height: number): string {
  const points: string[] = [];
  for (let i = 40; i >= 0; i--) {
    const x = (i / 40) * 100;
    const y = 100 * height * Math.exp(-(((x - 50) / 17) ** 2));
    points.push(`${x.toFixed(1)}% ${y.toFixed(2)}%`);
  }
  return `polygon(0% 0%, 100% 0%, ${points.join(', ')})`;
}
