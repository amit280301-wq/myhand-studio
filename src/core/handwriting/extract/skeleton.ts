import type { Bitmap } from "./bitmap";

/** Offsets of the 8 neighbours, clockwise from north. */
const DX = [0, 1, 1, 1, 0, -1, -1, -1];
const DY = [-1, -1, 0, 1, 1, 1, 0, -1];

/**
 * Guo-Hall thinning to one-pixel-wide centre lines, with corner pixels removed so
 * that a pixel inside a line has exactly two neighbours. (The better-known Zhang-Suen
 * method eats diagonal lines from their ends.) The bitmap must have an
 * empty border. O(pixels x stroke width).
 */
export function skeletonize({ width, height, data }: Bitmap): Bitmap {
  const out = Uint8Array.from(data);
  const ink: number[] = [];
  out.forEach((v, i) => v === 1 && ink.push(i));
  const neighbours = (i: number): number[] => DX.map((dx, k) => out[i + DY[k]! * width + dx]!);

  for (let changed = true; changed; ) {
    changed = false;
    for (const phase of [0, 1]) {
      const remove = ink.filter((i) => {
        if (out[i] === 0) return false;
        const [p2, p3, p4, p5, p6, p7, p8, p9] = neighbours(i) as [
          number, number, number, number, number, number, number, number,
        ];
        const branches =
          ((1 - p2) & (p3 | p4)) + ((1 - p4) & (p5 | p6)) + ((1 - p6) & (p7 | p8)) + ((1 - p8) & (p9 | p2));
        if (branches !== 1) return false;
        const size = Math.min(
          (p9 | p2) + (p3 | p4) + (p5 | p6) + (p7 | p8),
          (p2 | p3) + (p4 | p5) + (p6 | p7) + (p8 | p9),
        );
        if (size < 2 || size > 3) return false;
        return phase === 0 ? ((p6 | p7 | (1 - p9)) & p8) === 0 : ((p2 | p3 | (1 - p5)) & p4) === 0;
      });
      for (const i of remove) out[i] = 0;
      changed ||= remove.length > 0;
    }
  }

  // Remove "staircase" pixels: those whose neighbours stay connected without them.
  for (const i of ink) {
    if (out[i] === 0) continue;
    const n = neighbours(i);
    // Only true corners (two ink neighbours at a right angle): removing other pixels
    // would eat a diagonal line from its end.
    if (![0, 2, 4, 6].some((k) => n[k] === 1 && n[(k + 2) % 8] === 1)) continue;
    let gaps = 0;
    for (const k of [0, 2, 4, 6]) {
      if (n[k] === 0 && (n[k + 1] === 1 || n[(k + 2) % 8] === 1)) gaps++;
    }
    const isInterior = [0, 2, 4, 6].every((k) => n[k] === 1);
    if (gaps === 1 && !isInterior) out[i] = 0;
  }
  return { width, height, data: out };
}

/**
 * Distance in pixels from each ink pixel to the nearest paper (3-4 chamfer), i.e.
 * half the stroke width along the centre line. O(pixels).
 */
export function distanceToPaper({ width, height, data }: Bitmap): Float32Array {
  const dist = Float32Array.from(data, (v) => (v === 1 ? Infinity : 0));
  const relax = (i: number, j: number, cost: number): void => {
    if (dist[j]! + cost < dist[i]!) dist[i] = dist[j]! + cost;
  };
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      relax(i, i - 1, 1);
      relax(i, i - width, 1);
      relax(i, i - width - 1, 4 / 3);
      relax(i, i - width + 1, 4 / 3);
    }
  }
  for (let y = height - 2; y > 0; y--) {
    for (let x = width - 2; x > 0; x--) {
      const i = y * width + x;
      relax(i, i + 1, 1);
      relax(i, i + width, 1);
      relax(i, i + width + 1, 4 / 3);
      relax(i, i + width - 1, 4 / 3);
    }
  }
  return dist;
}

interface Edge {
  a: number;
  b: number;
  path: number[];
}

/**
 * Turns a skeleton into pen strokes (lists of pixel indices). At a crossing, the
 * branches that continue each other most directly are joined into one stroke.
 * `distance` is used to drop the short spurs that thinning leaves behind.
 */
export function traceStrokes(skeleton: Bitmap, distance: Float32Array): number[][] {
  const { width, data } = skeleton;
  const neighbours = (i: number): number[] =>
    DX.map((dx, k) => i + DY[k]! * width + dx).filter((j) => data[j] === 1);

  // Nodes: end points, isolated dots and clusters of touching junction pixels.
  const nodeOf = new Map<number, number>();
  const members: number[][] = [];
  const pixels: number[] = [];
  data.forEach((v, i) => v === 1 && pixels.push(i));
  const isNode = (i: number): boolean => neighbours(i).length !== 2;
  for (const start of pixels) {
    if (!isNode(start) || nodeOf.has(start)) continue;
    const id = members.length;
    const cluster = [start];
    nodeOf.set(start, id);
    if (neighbours(start).length > 2) {
      for (let k = 0; k < cluster.length; k++) {
        for (const j of neighbours(cluster[k]!)) {
          if (!nodeOf.has(j) && neighbours(j).length > 2) {
            nodeOf.set(j, id);
            cluster.push(j);
          }
        }
      }
    }
    members.push(cluster);
  }

  // Edges: runs of line pixels between nodes.
  let edges: Edge[] = [];
  const used = new Set<number>();
  const dots: number[][] = [];
  members.forEach((cluster, id) => {
    for (const start of cluster) {
      const next = neighbours(start);
      if (next.length === 0) dots.push([start]);
      for (const first of next) {
        const direct = nodeOf.get(first);
        if (direct !== undefined) {
          if (direct > id) edges.push({ a: id, b: direct, path: [start, first] });
          continue;
        }
        if (used.has(first)) continue;
        const path = [start, first];
        used.add(first);
        for (;;) {
          const here = path.at(-1)!;
          const previous = path.at(-2)!;
          const ahead = neighbours(here).find((j) => j !== previous)!;
          path.push(ahead);
          const end = nodeOf.get(ahead);
          if (end !== undefined) {
            edges.push({ a: id, b: end, path });
            break;
          }
          used.add(ahead);
        }
      }
    }
  });

  // Closed loops have no node at all.
  const loops: number[][] = [];
  for (const start of pixels) {
    if (nodeOf.has(start) || used.has(start)) continue;
    const loop = [start];
    used.add(start);
    for (let next = neighbours(start)[0]; next !== undefined; ) {
      loop.push(next);
      used.add(next);
      next = neighbours(next).find((j) => !used.has(j));
    }
    loop.push(start);
    loops.push(loop);
  }

  const degree = (): number[] => {
    const counts = members.map(() => 0);
    for (const { a, b } of edges) {
      counts[a]!++;
      counts[b]!++;
    }
    return counts;
  };
  const before = degree();
  edges = edges.filter(({ a, b, path }) => {
    const isSpur = (before[a] === 1 && before[b]! > 2) || (before[b] === 1 && before[a]! > 2);
    const root = before[a] === 1 ? path.at(-1)! : path[0]!;
    return !isSpur || path.length > 1.5 * distance[root]!;
  });

  return [...joinEdges(edges, members.length, width), ...loops, ...dots];
}

/** Greedily pairs the straightest continuations at every node, then chains them. */
function joinEdges(edges: readonly Edge[], nodeCount: number, width: number): number[][] {
  // Edge end 2e is the start of edge e, 2e+1 its end.
  const partner = new Map<number, number>();
  const ends: number[][] = Array.from({ length: nodeCount }, () => []);
  edges.forEach(({ a, b }, e) => {
    ends[a]!.push(2 * e);
    ends[b]!.push(2 * e + 1);
  });
  const heading = (end: number): number => {
    const { path } = edges[end >> 1]!;
    const reach = Math.min(path.length - 1, 8);
    const from = end % 2 === 0 ? path[0]! : path.at(-1)!;
    const to = end % 2 === 0 ? path[reach]! : path[path.length - 1 - reach]!;
    return Math.atan2(Math.floor(to / width) - Math.floor(from / width), (to % width) - (from % width));
  };
  for (const list of ends) {
    const pairs: { i: number; j: number; bend: number }[] = [];
    for (let x = 0; x < list.length; x++) {
      for (let y = x + 1; y < list.length; y++) {
        const i = list[x]!;
        const j = list[y]!;
        const turn = Math.abs(heading(i) - heading(j));
        pairs.push({ i, j, bend: Math.PI - Math.min(turn, 2 * Math.PI - turn) });
      }
    }
    pairs.sort((p, q) => p.bend - q.bend);
    for (const { i, j, bend } of pairs) {
      if (partner.has(i) || partner.has(j)) continue;
      if (bend > Math.PI / 3 && list.length > 2) continue;
      partner.set(i, j);
      partner.set(j, i);
    }
  }

  const done = new Set<number>();
  const follow = (start: number): number[] => {
    const stroke: number[] = [];
    for (let end: number | undefined = start; end !== undefined && !done.has(end >> 1); ) {
      done.add(end >> 1);
      const { path } = edges[end >> 1]!;
      stroke.push(...(end % 2 === 0 ? path : [...path].reverse()));
      end = partner.get(end ^ 1);
    }
    return stroke;
  };
  const strokes: number[][] = [];
  const allEnds = edges.flatMap((_, e) => [2 * e, 2 * e + 1]);
  // Free ends first, so a chain is never entered in the middle; then closed chains.
  for (const end of [...allEnds.filter((e) => !partner.has(e)), ...allEnds]) {
    if (!done.has(end >> 1)) strokes.push(follow(end));
  }
  return strokes;
}
