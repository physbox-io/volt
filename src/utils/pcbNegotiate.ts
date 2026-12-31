/**
 * Negotiated-congestion routing for one copper layer.
 *
 * The ordered router in `pcbRouter` commits each net before it looks at the
 * next, so a net laid across the only gap another one needed stays there, and
 * its spanning tree is fixed before any copper is: a ground net is told which
 * pad each pad must reach, even when its own copper already runs past.
 *
 * Here every net is routed at once and overlaps are allowed, for a price. Each
 * round, nets in conflict are ripped up and routed again with the price of
 * sharing raised, and cells that keep being fought over stay dear for good, so
 * whichever net has somewhere else to go eventually goes there. (PathFinder,
 * McMurchie & Ebeling 1995.) Nets grow as trees: each pin joins the nearest
 * copper its net already has.
 *
 * What comes back is always legal. A crossing with no way round leaves its
 * conflict standing however dear it gets, so once the rounds stop helping, the
 * branches still in conflict are dropped one at a time and retried in the room
 * that is really there. A net left in pieces is reported as such.
 */

export interface NegotiateGrid {
  cols: number;
  rows: number;
  gridMm: number;
  /** 0 free, -1 blocked to all, otherwise the only net that may enter. */
  cells: Int32Array;
}

export interface NegotiateNet {
  /** The net's number in `cells`. */
  index: number;
  /** Each pin's cell. */
  pins: number[];
  /** Pairs of positions in `pins` already joined without copper. */
  links?: [number, number][];
}

export interface NegotiateOptions {
  /** Least distance between two nets' trace centrelines. */
  spacingMm: number;
  bendPenalty: number;
  deadline: number;
  maxRounds?: number;
  onRound?: (round: number, conflicts: number) => void;
}

export interface NegotiateResult {
  /** Per net, in input order: each stretch of trace, as the cells it walks. */
  branches: number[][][];
  /** Per net, its pins (positions in `pins`) grouped by what is joined up: one group when it is whole. */
  pieces: number[][][];
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
/** Rounds without a new low before the conflicts left are taken as unavoidable. */
const STALLED_ROUNDS = 25;
const STEP = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

export function negotiateRoutes(
  grid: NegotiateGrid,
  nets: NegotiateNet[],
  opts: NegotiateOptions
): NegotiateResult {
  const { cols, rows, cells, gridMm } = grid;
  const n = cols * rows;

  // Offsets closer to a trace's cell than another net's cell may come. The
  // trace runs between cells too, nearest to its neighbours halfway along a
  // diagonal step, so the spacing is held from there: without that, two
  // diagonals on a grid as coarse as the spacing cross and share no cell.
  const hold = Math.hypot(opts.spacingMm, gridMm * Math.SQRT1_2);
  const reach = Math.ceil(hold / gridMm);
  const near: [number, number][] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (Math.hypot(dx, dy) * gridMm < hold - 1e-6) near.push([dx, dy]);
    }
  }

  /** How many nets' spacing covers each cell. */
  const shared = new Uint16Array(n);
  const history = new Float32Array(n);
  const cover = nets.map(() => new Set<number>());
  const branches: number[][][] = nets.map(() => []);

  const lay = (k: number, path: number[]) => {
    const own = cover[k];
    for (const c of path) {
      const x = c % cols, y = (c / cols) | 0;
      for (const [dx, dy] of near) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const i = ny * cols + nx;
        if (!own.has(i)) { own.add(i); shared[i]++; }
      }
    }
  };
  const ripUp = (k: number) => {
    for (const i of cover[k]) shared[i]--;
    cover[k].clear();
    branches[k] = [];
  };

  // Search state, stamped rather than cleared between searches.
  const g = new Float32Array(n);
  const from = new Int32Array(n);
  const heading = new Int8Array(n);
  const seen = new Int32Array(n);
  const done = new Int32Array(n);
  let stamp = 0;
  const heapP: number[] = [];
  const heapV: number[] = [];
  const push = (p: number, v: number) => {
    let i = heapP.length;
    heapP.push(p); heapV.push(v);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heapP[up] <= p) break;
      heapP[i] = heapP[up]; heapV[i] = heapV[up];
      i = up;
    }
    heapP[i] = p; heapV[i] = v;
  };
  const pop = (): number => {
    const top = heapV[0];
    const p = heapP.pop()!, v = heapV.pop()!;
    const len = heapP.length;
    if (len > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= len) break;
        if (c + 1 < len && heapP[c + 1] < heapP[c]) c++;
        if (heapP[c] >= p) break;
        heapP[i] = heapP[c]; heapV[i] = heapV[c];
        i = c;
      }
      heapP[i] = p; heapV[i] = v;
    }
    return top;
  };

  /**
   * Cheapest way from the net's copper to any goal. `price` is what one other
   * net's claim on a cell costs; Infinity forbids sharing outright.
   */
  const search = (net: number, tree: Iterable<number>, goals: Map<number, number>, price: number): number[] | null => {
    stamp++;
    heapP.length = 0; heapV.length = 0;
    let x0 = cols, x1 = 0, y0 = rows, y1 = 0;
    for (const c of goals.keys()) {
      const x = c % cols, y = (c / cols) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    // Octile distance to the box round the goals: cheap, and never an overestimate.
    const h = (x: number, y: number) => {
      const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
      const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
      return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };
    for (const c of tree) {
      seen[c] = stamp; g[c] = 0; from[c] = -1; heading[c] = -1;
      push(h(c % cols, (c / cols) | 0), c);
    }
    while (heapP.length > 0) {
      const c = pop();
      if (done[c] === stamp) continue;
      done[c] = stamp;
      if (goals.has(c)) {
        const path: number[] = [];
        for (let i = c; i !== -1; i = from[i]) path.push(i);
        return path.reverse();
      }
      const x = c % cols, y = (c / cols) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const i = ny * cols + nx;
        if (done[i] === stamp) continue;
        const owner = cells[i];
        if (owner !== 0 && owner !== net) continue;
        if (d >= 4) {
          const a = cells[y * cols + nx], b = cells[ny * cols + x];
          if ((a !== 0 && a !== net) || (b !== 0 && b !== net)) continue;
        }
        if (shared[i] > 0 && price === Infinity) continue;
        const toll = shared[i] > 0 ? shared[i] * price : 0;
        const turn = heading[c] === -1 || heading[c] === d ? 0 : opts.bendPenalty;
        const cost = g[c] + STEP[d] * (1 + history[i] + toll) + turn;
        if (seen[i] !== stamp || cost < g[i]) {
          seen[i] = stamp; g[i] = cost; from[i] = c; heading[i] = d;
          push(cost + h(nx, ny), i);
        }
      }
    }
    return null;
  };

  /** Net `k` as it stands: groups of pins and copper that touch. */
  const piecesOf = (k: number): { pins: number[]; cells: Set<number> }[] => {
    const net = nets[k];
    let out = net.pins.map((c, i) => ({ pins: [i], cells: new Set([c]) }));
    const fuse = (parts: typeof out, extra: number[]) => {
      if (parts.length === 0) return;
      const [into, ...rest] = parts;
      for (const p of rest) { into.pins.push(...p.pins); for (const c of p.cells) into.cells.add(c); }
      for (const c of extra) into.cells.add(c);
      out = out.filter(p => !rest.includes(p));
    };
    for (const [a, b] of net.links ?? []) fuse(out.filter(p => p.pins.includes(a) || p.pins.includes(b)), []);
    // A branch may start on copper laid after it, so repeat until nothing moves.
    for (let before = -1; before !== out.length; ) {
      before = out.length;
      for (const cells of branches[k]) fuse(out.filter(p => cells.some(c => p.cells.has(c))), cells);
    }
    return out;
  };

  /** Joins net `k`'s pieces, nearest first, until it is whole or stuck. */
  const grow = (k: number, price: number) => {
    let pieces = piecesOf(k);
    // A piece walled in on its own is set aside, so the rest still get joined.
    const stuck: typeof pieces = [];
    while (pieces.length > 1) {
      const [tree, ...others] = pieces;
      const goals = new Map<number, number>();
      others.forEach((p, i) => { for (const c of p.cells) goals.set(c, i); });
      const path = search(nets[k].index, tree.cells, goals, price);
      if (!path) {
        stuck.push(tree);
        pieces = others;
        continue;
      }
      const hit = others[goals.get(path[path.length - 1])!];
      branches[k].push(path);
      lay(k, path);
      const joined = { pins: [...tree.pins, ...hit.pins], cells: new Set([...tree.cells, ...hit.cells, ...path]) };
      pieces = [joined, ...others.filter(p => p !== hit)];
    }
  };

  const contested = (path: number[]): number => {
    let count = 0;
    for (const c of path) if (shared[c] > 1) count++;
    return count;
  };

  const order = nets.map((_, k) => k);
  for (const k of order) grow(k, 0.5);
  let price = 1;
  const maxRounds = opts.maxRounds ?? 200;
  let fewest = Infinity;
  let fewestAt = 0;
  for (let round = 1; round <= maxRounds; round++) {
    const fighting: number[] = [];
    let conflicts = 0;
    for (const k of order) {
      let own = 0;
      for (const path of branches[k]) {
        for (const c of path) if (shared[c] > 1) { own++; history[c] += 0.6; }
      }
      if (own === 0) continue;
      conflicts += own;
      fighting.push(k);
    }
    opts.onRound?.(round, conflicts);
    if (conflicts < fewest) { fewest = conflicts; fewestAt = round; }
    if (conflicts === 0 || round - fewestAt > STALLED_ROUNDS || Date.now() >= opts.deadline) break;
    // A different net goes first each round, so no pair trades places forever.
    const shift = round % fighting.length;
    for (const k of [...fighting.slice(shift), ...fighting.slice(0, shift)]) {
      ripUp(k);
      grow(k, price);
      if (Date.now() >= opts.deadline) break;
    }
    price = Math.min(price * 1.25, 60);
  }

  // Legalise. The most contested branch goes first; most often that is the
  // whole of the trouble, and the rest of its net keeps its copper.
  const cut = new Set<number>();
  for (;;) {
    let net = -1, branch = -1, most = 0;
    for (const k of order) {
      branches[k].forEach((path, i) => {
        const c = contested(path);
        if (c > most) { most = c; net = k; branch = i; }
      });
    }
    if (net < 0) break;
    const kept = branches[net].filter((_, i) => i !== branch);
    ripUp(net);
    branches[net] = kept;
    for (const path of kept) lay(net, path);
    cut.add(net);
  }
  for (const k of cut) grow(k, Infinity);

  return { branches, pieces: order.map(k => piecesOf(k).map(p => p.pins)) };
}
