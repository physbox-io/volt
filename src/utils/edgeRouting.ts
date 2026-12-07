import { type Edge, type Node, type Position, getSmoothStepPath } from '@xyflow/react';
import { getEffectiveMcuConfig } from './mcuConfig';
import { getPinHeaderSize, getCutoutSize } from '../components/nodes/boardGeometry';
import { pinBoxPart } from '../components/nodes/pinBoxParts';

/**
 * How big a part is on the canvas, and how a wire gets from one of its pins to
 * another without crossing anything: the A* router, its obstacle map and the
 * passes that tidy the result.
 *
 * All of this lived in `AuraEdge.tsx` beside the edge component, where it cost
 * the canvas its Fast Refresh — a module that exports anything but components
 * is reloaded whole, and a full reload here throws away the running simulation
 * and the view the user was part-way through editing. It also put the router on
 * both sides of an import cycle: `nodeGeometry.ts` needs the part dimensions,
 * and the router needs `nodeGeometry`'s handle coordinates.
 */
export function getNodeDimensions(type: string, data: Node['data'] | undefined) {
  const orientation = data?.orientation || 'horizontal';
  const isHorizontal = orientation === 'horizontal' || orientation === 'left';

  const box = pinBoxPart(type);
  if (box) return { width: box.width, height: box.height };

  switch (type) {
    case 'resistor':
    case 'inductor':
    case 'capacitor':
    case 'diode':
    case 'zener':
    case 'tvs':
      return isHorizontal ? { width: 40, height: 24 } : { width: 24, height: 40 };
    case 'varcap':
    case 'crystal':
    case 'varactor':
      return isHorizontal ? { width: 36, height: 32 } : { width: 32, height: 36 };
    case 'led':
      return { width: 32, height: 32 };
    case 'photodiode':
      return { width: 44, height: 44 };
    case 'thermistor':
      return isHorizontal ? { width: 48, height: 36 } : { width: 36, height: 48 };
    case 'piezo':
      return isHorizontal ? { width: 56, height: 48 } : { width: 48, height: 56 };
    case 'switch':
      if (data?.switchType === 'spdt') return { width: 48, height: 48 };
      return isHorizontal ? { width: 48, height: 40 } : { width: 40, height: 48 };
    case 'scr':
    case 'triac':
      return isHorizontal ? { width: 48, height: 40 } : { width: 40, height: 48 };
    case 'voltage':
    case 'ground':
    case 'powerrail':
      return { width: 24, height: 24 };
    case 'netlabel':
      return { width: 64, height: 20 };
    case 'opamp':
    case 'comparator':
    case 'schmitt_inv':
      return { width: 80, height: 80 };
    case 'signalgen':
    case 'clock':
      return { width: 88, height: 64 };
    case 'vco':
    case 'analog_switch':
      return { width: 64, height: 56 };
    case 'vreg':
      return { width: 72, height: 56 };
    case 'relay':
      return { width: 72, height: 64 };
    case 'optocoupler':
    case 'bridge_rect':
      return { width: 64, height: 48 };
    case 'pll':
      return { width: 112, height: 108 };
    case 'counter':
      return { width: 96, height: 112 };
    case 'shift_reg':
      return { width: 104, height: 144 };
    case 'bcd_decoder':
      return { width: 96, height: 128 };
    case 'jk_ff':
      return { width: 88, height: 104 };
    case 'servo':
      return { width: 104, height: 72 };
    case 'rgb_led':
      return { width: 76, height: 72 };
    case 'speaker':
    case 'microphone':
      return { width: 64, height: 48 };
    case 'scope':
      return { width: 220, height: 160 };
    case 'multimeter':
      return { width: 140, height: 96 };
    case 'heltec_v4':
      return { width: 160, height: 220 };
    case 'sevenseg':
      return { width: 64, height: 88 };
    case 'timer555':
      return { width: 128, height: 156 };
    // The registry spells these `dff`, `npn` and `pmos` — the old
    // `dFlipFlop`/`transistorNPN` spellings matched no node type, so every one
    // of these parts silently took the 48x32 default instead.
    case 'dff':
      return { width: 80, height: 80 };
    case 'potentiometer':
      return { width: 48, height: 48 };
    case 'npn':
    case 'pnp':
      return { width: 32, height: 32 };
    case 'nmos':
    case 'pmos':
    case 'njf':
    case 'pjf':
      return { width: 48, height: 48 };
    case 'transformer':
    case 'tline':
    case 'rf_mixer':
      return { width: 48, height: 48 };
    case 'rf_source':
    case 'antenna_tx':
      return { width: 64, height: 48 };
    case 'acvoltage':
    case 'currentsource':
      return { width: 40, height: 40 };
    case 'mcu': {
      const cfg = getEffectiveMcuConfig(data);
      const leftCount = cfg.pins.filter(p => p.side === 'left').length;
      const rightCount = cfg.pins.filter(p => p.side === 'right').length;
      const topCount = cfg.pins.filter(p => p.side === 'top').length;
      const bottomCount = cfg.pins.filter(p => p.side === 'bottom').length;
      const maxSidePins = Math.max(leftCount, rightCount, 4);
      const maxEdgePins = Math.max(topCount, bottomCount, 0);
      const width = Math.max(96, (maxEdgePins + 1) * 24);
      const height = Math.max(128, 28 + maxSidePins * 22);
      return { width, height };
    }
    case 'pinheader':
      return getPinHeaderSize(data);
    case 'via':
      return { width: 16, height: 16 };
    case 'mountinghole':
      return { width: 22, height: 22 };
    case 'jumper':
      return isHorizontal ? { width: 44, height: 24 } : { width: 24, height: 44 };
    case 'ldr':
      return { width: 48, height: 48 };
    case 'cutout':
      return getCutoutSize(data);
    /*
     * Everything else — the instrument cards, whose height follows their
     * content and so cannot be stated here honestly. This is only ever a
     * stand-in for code with no rendered node to measure; anything that can
     * reach `measured` must prefer it, and `clampToPin` refuses to work from
     * this figure at all.
     */
    default:
      return { width: 48, height: 32 };
  }
}



interface Point {
  x: number;
  y: number;
}

interface Obstacle {
  x: number;
  y: number;
  width: number;
  height: number;
}

function manhattanDistance(p1: Point, p2: Point): number {
  return Math.abs(p1.x - p2.x) + Math.abs(p1.y - p2.y);
}

function snapToGrid(val: number, step = 8): number {
  return Math.round(val / step) * step;
}

class MinHeap<T extends { f: number }> {
  private data: T[] = [];
  get size() { return this.data.length; }
  push(item: T) {
    this.data.push(item);
    let i = this.data.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.data[p].f <= this.data[i].f) break;
      [this.data[p], this.data[i]] = [this.data[i], this.data[p]];
      i = p;
    }
  }
  pop(): T | undefined {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0 && last !== undefined) {
      this.data[0] = last;
      let i = 0;
      const n = this.data.length;
      while (true) {
        let smallest = i;
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        if (l < n && this.data[l].f < this.data[smallest].f) smallest = l;
        if (r < n && this.data[r].f < this.data[smallest].f) smallest = r;
        if (smallest === i) break;
        [this.data[i], this.data[smallest]] = [this.data[smallest], this.data[i]];
        i = smallest;
      }
    }
    return top;
  }
}

// Removes points that are redundant because their neighbors are already
// collinear with them (handles both same-list runs and points introduced by
// splicing separate point lists, e.g. lead-in + route + lead-out).
function simplifyCollinear(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const result: Point[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = result[result.length - 1];
    const curr = points[i];
    const next = points[i + 1];
    const isCollinear = (prev.x === curr.x && curr.x === next.x) || (prev.y === curr.y && curr.y === next.y);
    if (!isCollinear) {
      result.push(curr);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

/**
 * Pull the first and last straight runs onto their handle's own axis.
 *
 * A* works on a snapped grid, so its first point can sit up to gridStep/2 off
 * the true pin coordinate on the cross axis. Joining them directly draws a
 * short diagonal off every pin; inserting an elbow instead draws a 1-3px jog.
 * Neither belongs on a schematic. Shifting the whole terminal run onto the pin
 * axis removes both: the wire leaves the pin perpendicular and stays on its
 * axis until the first real corner, which absorbs the remainder.
 */
function alignTerminalRuns(
  points: Point[],
  sourceX: number,
  sourceY: number,
  sourcePosition: string,
  targetX: number,
  targetY: number,
  targetPosition: string,
  obstacles: Obstacle[] = [],
): Point[] {
  if (points.length < 3) return points;
  const pts = points.map(p => ({ ...p }));
  const isHorizontal = (pos: string) => pos === 'left' || pos === 'right';
  const isVertical = (pos: string) => pos === 'top' || pos === 'bottom';
  const same = (a: number, b: number) => Math.abs(a - b) < 0.01;

  // Leading run: every interior point sharing pts[1]'s cross-axis value.
  // Only skip the shift if moving onto the pin axis introduces a NEW obstacle hit.
  const last = pts.length - 1;
  if (isHorizontal(sourcePosition)) {
    const runY = pts[1].y;
    const endIdx: number[] = [];
    for (let i = 1; i < last && same(pts[i].y, runY); i++) endIdx.push(i);
    if (endIdx.length > 0 && !same(runY, sourceY)) {
      const k = endIdx[endIdx.length - 1];
      const wasHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: pts[1].x, y: runY }, { x: pts[k].x, y: runY }, obstacles);
      const nowHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: pts[1].x, y: sourceY }, { x: pts[k].x, y: sourceY }, obstacles);
      if (!nowHit || wasHit) for (const i of endIdx) pts[i].y = sourceY;
    }
  } else if (isVertical(sourcePosition)) {
    const runX = pts[1].x;
    const endIdx: number[] = [];
    for (let i = 1; i < last && same(pts[i].x, runX); i++) endIdx.push(i);
    if (endIdx.length > 0 && !same(runX, sourceX)) {
      const k = endIdx[endIdx.length - 1];
      const wasHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: runX, y: pts[1].y }, { x: runX, y: pts[k].y }, obstacles);
      const nowHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: sourceX, y: pts[1].y }, { x: sourceX, y: pts[k].y }, obstacles);
      if (!nowHit || wasHit) for (const i of endIdx) pts[i].x = sourceX;
    }
  }

  // Trailing run, walked back from the target end.
  if (isHorizontal(targetPosition)) {
    const runY = pts[last - 1].y;
    const endIdx: number[] = [];
    for (let i = last - 1; i > 0 && same(pts[i].y, runY); i--) endIdx.push(i);
    if (endIdx.length > 0 && !same(runY, targetY)) {
      const k = endIdx[endIdx.length - 1];
      const wasHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: pts[k].x, y: runY }, { x: pts[last - 1].x, y: runY }, obstacles);
      const nowHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: pts[k].x, y: targetY }, { x: pts[last - 1].x, y: targetY }, obstacles);
      if (!nowHit || wasHit) for (const i of endIdx) pts[i].y = targetY;
    }
  } else if (isVertical(targetPosition)) {
    const runX = pts[last - 1].x;
    const endIdx: number[] = [];
    for (let i = last - 1; i > 0 && same(pts[i].x, runX); i--) endIdx.push(i);
    if (endIdx.length > 0 && !same(runX, targetX)) {
      const k = endIdx[endIdx.length - 1];
      const wasHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: runX, y: pts[k].y }, { x: runX, y: pts[last - 1].y }, obstacles);
      const nowHit = obstacles.length > 0 && segmentIntersectsObstacle({ x: targetX, y: pts[k].y }, { x: targetX, y: pts[last - 1].y }, obstacles);
      if (!nowHit || wasHit) for (const i of endIdx) pts[i].x = targetX;
    }
  }

  return pts;
}

/**
 * Insert a corner wherever a segment still runs diagonally.
 *
 * `alignTerminalRuns` can leave one when a path's leading and trailing runs are
 * the same run — a straight hop between two pins whose cross-axis coordinates
 * differ by a pixel or two. Both ends want that run on their own axis and the
 * second write wins, so the mismatch reappears as a slant. Giving it its own
 * corner turns it into a (tiny) step, which is what a schematic would draw.
 */
function squareOffDiagonals(points: Point[], sourcePosition: string): Point[] {
  const out: Point[] = [points[0]];
  let incomingHorizontal = sourcePosition === 'left' || sourcePosition === 'right';

  for (let i = 1; i < points.length; i++) {
    const prev = out[out.length - 1];
    const cur = points[i];
    const dx = Math.abs(cur.x - prev.x);
    const dy = Math.abs(cur.y - prev.y);

    if (dx > 0.01 && dy > 0.01) {
      out.push(incomingHorizontal ? { x: cur.x, y: prev.y } : { x: prev.x, y: cur.y });
      incomingHorizontal = !incomingHorizontal;
    } else if (dx > 0.01 || dy > 0.01) {
      incomingHorizontal = dx > dy;
    }
    out.push(cur);
  }

  return out;
}

export interface SoftObstacleGrid {
  horiz: Set<string>;
  vert: Set<string>;
}

export function routeOrthogonal({
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  obstacles = [],
  gridStep = 4,
  bendPenalty = 20,
  padding = 160,
  softObstacles,
  trunkCells,
  tieBreak = 0,
}: {
  sourceX: number;
  sourceY: number;
  sourcePosition: string;
  targetX: number;
  targetY: number;
  targetPosition: string;
  obstacles?: Obstacle[];
  gridStep?: number;
  bendPenalty?: number;
  padding?: number;
  softObstacles?: Map<string, number> | SoftObstacleGrid;
  trunkCells?: Set<string>;
  tieBreak?: number;
}): string | null {
  const leadLength = 8;
  // Offset start and end points in their exit/entry directions to guarantee clean leads
  let startX = sourceX;
  let startY = sourceY;
  if (sourcePosition === 'right') startX += leadLength;
  else if (sourcePosition === 'left') startX -= leadLength;
  else if (sourcePosition === 'bottom') startY += leadLength;
  else if (sourcePosition === 'top') startY -= leadLength;

  let endX = targetX;
  let endY = targetY;
  if (targetPosition === 'right') endX += leadLength;
  else if (targetPosition === 'left') endX -= leadLength;
  else if (targetPosition === 'bottom') endY += leadLength;
  else if (targetPosition === 'top') endY -= leadLength;

  const start = { x: snapToGrid(startX, gridStep), y: snapToGrid(startY, gridStep) };
  const end = { x: snapToGrid(endX, gridStep), y: snapToGrid(endY, gridStep) };

  // Map handle positions to entry/exit directions
  const exitDirMap: Record<string, 'left' | 'right' | 'up' | 'down'> = {
    right: 'right',
    left: 'left',
    top: 'up',
    bottom: 'down',
  };
  const entryDirMap: Record<string, 'left' | 'right' | 'up' | 'down'> = {
    right: 'left',
    left: 'right',
    top: 'down',
    bottom: 'up',
  };

  const startDir = exitDirMap[sourcePosition] || 'none';
  const expectedEndDir = entryDirMap[targetPosition] || 'none';

  // Define search area boundary with padding
  const minX = Math.min(start.x, end.x) - padding;
  const maxX = Math.max(start.x, end.x) + padding;
  const minY = Math.min(start.y, end.y) - padding;
  const maxY = Math.max(start.y, end.y) + padding;

  const snappedObstacles = obstacles.map(o => ({
    x1: Math.floor((o.x - 2) / gridStep) * gridStep,
    y1: Math.floor((o.y - 2) / gridStep) * gridStep,
    x2: Math.ceil((o.x + o.width + 2) / gridStep) * gridStep,
    y2: Math.ceil((o.y + o.height + 2) / gridStep) * gridStep,
  }));

  function isBlocked(x: number, y: number): boolean {
    if ((x === start.x && y === start.y) || (x === end.x && y === end.y)) {
      return false;
    }
    if (x < minX || x > maxX || y < minY || y > maxY) return true;
    
    for (let i = 0; i < snappedObstacles.length; i++) {
      const obs = snappedObstacles[i];
      if (x >= obs.x1 && x <= obs.x2 && y >= obs.y1 && y <= obs.y2) {
        return true;
      }
    }
    return false;
  }

  interface State {
    x: number;
    y: number;
    dir: 'none' | 'left' | 'right' | 'up' | 'down';
    f: number;
  }

  const openSet = new MinHeap<State>();
  const gScore = new Map<string, number>();
  const cameFrom = new Map<string, State>();
  const closedSet = new Set<string>();

  const startStateKey = `${start.x},${start.y},${startDir}`;
  gScore.set(startStateKey, 0);

  // Barely-inflated heuristic: at 1.5 the search was greedy enough to commit
  // to corridor-hugging routes with extra lane-shift zigzags (each one two
  // needless bends) rather than exploring a clean 2-bend detour around a
  // component. 1.1 keeps most of the speedup without visibly suboptimal wires.
  const H_WEIGHT = 1.1;

  openSet.push({
    x: start.x,
    y: start.y,
    dir: startDir,
    f: H_WEIGHT * manhattanDistance(start, end) + tieBreak,
  });

  const getNeighbors = (curr: State): State[] => {
    const dirs: { dx: number; dy: number; name: 'left' | 'right' | 'up' | 'down' }[] = [
      { dx: gridStep, dy: 0, name: 'right' },
      { dx: -gridStep, dy: 0, name: 'left' },
      { dx: 0, dy: gridStep, name: 'down' },
      { dx: 0, dy: -gridStep, name: 'up' },
    ];
    
    return dirs
      .map(d => ({
        x: curr.x + d.dx,
        y: curr.y + d.dy,
        dir: d.name,
        f: 0,
      }))
      .filter(n => !isBlocked(n.x, n.y));
  };

  let endState: State | null = null;
  let iterations = 0;
  const maxIterations = 24000;

  while (openSet.size > 0 && iterations < maxIterations) {
    iterations++;

    const curr = openSet.pop()!;

    if (curr.x === end.x && curr.y === end.y) {
      endState = curr;
      break;
    }

    const currKey = `${curr.x},${curr.y},${curr.dir}`;
    if (closedSet.has(currKey)) continue;
    closedSet.add(currKey);

    const currG = gScore.get(currKey) ?? Infinity;

    for (const neighbor of getNeighbors(curr)) {
      const isBend = curr.dir !== 'none' && curr.dir !== neighbor.dir;

      // Wires on the same net should share one trunk and branch late, not run
      // as parallel duplicates. Travelling along a cell an already-routed
      // same-net wire occupies is nearly free, so A* prefers to merge onto
      // it. Only the TRAVEL is discounted — discounting bends as well let
      // routes bounce on and off a trunk for free, drawing 4px zigzags along
      // pin rows wherever an obstacle interrupted the trunk.
      let travel = gridStep;
      if (trunkCells && trunkCells.has(`${neighbor.x},${neighbor.y}`)) {
        travel *= TRUNK_DISCOUNT;
      }
      let stepCost = travel + (isBend ? bendPenalty : 0);

      // Check target entry direction alignment
      if (neighbor.x === end.x && neighbor.y === end.y) {
        if (expectedEndDir !== 'none' && neighbor.dir !== expectedEndDir) {
          stepCost += bendPenalty;
        }
      }

      // Soft-obstacle nudge to keep different-net wires from routing on top of
      // each other: collinear overlap costs OVERLAP_PENALTY (120, beating a
      // 2-bend lane shift) while perpendicular crossings cost only CROSSING_PENALTY (6).
      if (softObstacles && !(neighbor.x === end.x && neighbor.y === end.y) && !(neighbor.x === start.x && neighbor.y === start.y)) {
        const key = `${neighbor.x},${neighbor.y}`;
        if (softObstacles instanceof Map) {
          stepCost += softObstacles.get(key) || 0;
        } else {
          const movingHoriz = neighbor.dir === 'left' || neighbor.dir === 'right';
          const hasH = softObstacles.horiz.has(key);
          const hasV = softObstacles.vert.has(key);
          if (movingHoriz ? hasH : hasV) stepCost += OVERLAP_PENALTY;
          else if (movingHoriz ? hasV : hasH) stepCost += CROSSING_PENALTY;
        }
      }

      const tentativeG = currG + stepCost;

      const neighborKey = `${neighbor.x},${neighbor.y},${neighbor.dir}`;
      const neighborG = gScore.get(neighborKey) ?? Infinity;

      if (tentativeG < neighborG) {
        gScore.set(neighborKey, tentativeG);
        cameFrom.set(neighborKey, curr);

        openSet.push({
          x: neighbor.x,
          y: neighbor.y,
          dir: neighbor.dir,
          f: tentativeG + H_WEIGHT * manhattanDistance(neighbor, end) + tieBreak,
        });
      }
    }
  }

  if (!endState) return null;

  const pathPoints: Point[] = [];
  let temp: State | null = endState;
  while (temp) {
    pathPoints.push({ x: temp.x, y: temp.y });
    const key = `${temp.x},${temp.y},${temp.dir}`;
    temp = cameFrom.get(key) || null;
  }
  pathPoints.reverse();

  if (pathPoints.length === 0) return null;

  // Simplify intermediate points
  const simplifiedPoints = simplifyCollinear(pathPoints);

  // Join the routed grid path to the true (unsnapped) handle points. The
  // cross-axis gap here is only ever the grid-snapping remainder — at most
  // gridStep/2 — because `start`/`end` are the handle points offset along
  // their own axis and then snapped. `alignTerminalRuns` below absorbs that
  // remainder into the first real corner, so no elbow is needed here.
  const startPts: Point[] = [{ x: sourceX, y: sourceY }, start];
  const endPts: Point[] = [end, { x: targetX, y: targetY }];

  // Merge segments orthogonally
  const finalPoints: Point[] = [...startPts];
  for (let i = 1; i < simplifiedPoints.length - 1; i++) {
    finalPoints.push(simplifiedPoints[i]);
  }
  for (const pt of endPts) {
    if (finalPoints.length > 0) {
      const last = finalPoints[finalPoints.length - 1];
      if (last.x === pt.x && last.y === pt.y) continue;
    }
    finalPoints.push(pt);
  }

  // Collinear point reduction — run again post-merge since splicing
  // startPts/route/endPts together can introduce redundant points that
  // weren't collinear within any single sub-list.
  const resultPoints = simplifyCollinear(
    squareOffDiagonals(
      alignTerminalRuns(finalPoints, sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, obstacles),
      sourcePosition,
    )
  );

  let d = `M ${resultPoints[0].x} ${resultPoints[0].y}`;
  for (let i = 1; i < resultPoints.length; i++) {
    d += ` L ${resultPoints[i].x} ${resultPoints[i].y}`;
  }
  return d;
}

const TRUNK_DISCOUNT = 0.12; // running along a same-net wire is near-free
const OVERLAP_PENALTY = 120; // > 2*bendPenalty (40) so different nets never draw on top of each other
const CROSSING_PENALTY = 6;  // mild nudge against needless perpendicular crossings
const SELF_EXEMPT_RADIUS = 12; // px around own start/end; never soft-penalize there

function buildSoftObstacles(
  otherEdgesPaths: Record<string, Point[]>,
  edgeId: string,
  sameNetIds: Set<string>,
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  gridStep: number
): SoftObstacleGrid {
  const horiz = new Set<string>();
  const vert = new Set<string>();
  const otherIds = Object.keys(otherEdgesPaths);
  if (otherIds.length === 0) return { horiz, vert };

  // Deterministic lower-id-only ordering: an edge only avoids edges that
  // sort before it. This makes avoidance a DAG (no A-avoids-B-avoids-A
  // flip-flop) so the layout provably settles instead of oscillating.
  for (const otherId of otherIds) {
    if (otherId >= edgeId) continue;
    // Never repel a wire from its own net — that is what split a single trunk
    // into parallel duplicate runs.
    if (sameNetIds.has(otherId)) continue;
    const pts = otherEdgesPaths[otherId];
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const isHoriz = Math.abs(p1.y - p2.y) < 0.01 && Math.abs(p1.x - p2.x) > 0.01;
      const isVert = Math.abs(p1.x - p2.x) < 0.01 && Math.abs(p1.y - p2.y) > 0.01;
      if (!isHoriz && !isVert) continue;
      const minX = snapToGrid(Math.min(p1.x, p2.x), gridStep);
      const maxX = snapToGrid(Math.max(p1.x, p2.x), gridStep);
      const minY = snapToGrid(Math.min(p1.y, p2.y), gridStep);
      const maxY = snapToGrid(Math.max(p1.y, p2.y), gridStep);
      if (isHoriz) {
        const y = snapToGrid(p1.y, gridStep);
        for (let x = minX; x <= maxX; x += gridStep) {
          if (manhattanDistance({ x, y }, { x: sourceX, y: sourceY }) < SELF_EXEMPT_RADIUS) continue;
          if (manhattanDistance({ x, y }, { x: targetX, y: targetY }) < SELF_EXEMPT_RADIUS) continue;
          horiz.add(`${x},${y}`);
        }
      } else {
        const x = snapToGrid(p1.x, gridStep);
        for (let y = minY; y <= maxY; y += gridStep) {
          if (manhattanDistance({ x, y }, { x: sourceX, y: sourceY }) < SELF_EXEMPT_RADIUS) continue;
          if (manhattanDistance({ x, y }, { x: targetX, y: targetY }) < SELF_EXEMPT_RADIUS) continue;
          vert.add(`${x},${y}`);
        }
      }
    }
  }
  return { horiz, vert };
}

/**
 * Merge near-miss parallel runs onto a same-net sibling's run.
 *
 * The A* trunk-cell discount only helps when the search actually expands the
 * trunk corridor — its heuristic prices all travel at full cost, so a
 * discounted lane a few px off the explored corridor is never reached, and
 * two same-net wires end up descending 4-8px apart ("two wires doing the
 * same thing"). This post-pass fixes that geometrically: any interior run
 * lying within SNAP_DIST of a parallel sibling run with substantial overlap
 * is shifted exactly onto it, provided the moved run and the small neighbor
 * extensions stay clear of obstacles. Only lower-sorted siblings are snapped
 * to (same rank order as trunk-following), and a snapped run lands exactly
 * on the sibling, so the pass is idempotent and the layout still settles.
 */
const SNAP_DIST = 8;

function snapRunsToSiblings(points: Point[], sibPaths: Point[][], obstacles: Obstacle[]): Point[] {
  const pts = points.map(p => ({ ...p }));

  for (let i = 1; i + 2 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const vertical = Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) > 0.01;
    const horizontal = Math.abs(a.y - b.y) < 0.01 && Math.abs(a.x - b.x) > 0.01;
    if (!vertical && !horizontal) continue;

    const runLo = vertical ? Math.min(a.y, b.y) : Math.min(a.x, b.x);
    const runHi = vertical ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
    const runPos = vertical ? a.x : a.y;
    const minOverlap = Math.min(24, (runHi - runLo) / 2);

    let snapTo: number | null = null;
    let snapGap = SNAP_DIST + 1;
    for (const sib of sibPaths) {
      for (let s = 0; s < sib.length - 1; s++) {
        const p1 = sib[s];
        const p2 = sib[s + 1];
        const sibVertical = Math.abs(p1.x - p2.x) < 0.01;
        if (sibVertical !== vertical) continue;
        const sibPos = vertical ? p1.x : p1.y;
        const gap = Math.abs(sibPos - runPos);
        if (gap < 0.01 || gap > SNAP_DIST || gap >= snapGap) continue;
        const sibLo = vertical ? Math.min(p1.y, p2.y) : Math.min(p1.x, p2.x);
        const sibHi = vertical ? Math.max(p1.y, p2.y) : Math.max(p1.x, p2.x);
        if (Math.min(runHi, sibHi) - Math.max(runLo, sibLo) < minOverlap) continue;
        snapTo = sibPos;
        snapGap = gap;
      }
    }
    if (snapTo == null) continue;

    // The shift must not flip either neighbor segment's direction.
    const prev = pts[i - 1];
    const next = pts[i + 2];
    const prevAnchor = vertical ? prev.x : prev.y;
    const nextAnchor = vertical ? next.x : next.y;
    if ((prevAnchor - runPos) * (prevAnchor - snapTo) < 0) continue;
    if ((nextAnchor - runPos) * (nextAnchor - snapTo) < 0) continue;

    // The moved run plus the two tiny neighbor extensions must stay clear.
    const moved: [Point, Point] = vertical
      ? [{ x: snapTo, y: runLo }, { x: snapTo, y: runHi }]
      : [{ x: runLo, y: snapTo }, { x: runHi, y: snapTo }];
    const extA: [Point, Point] = vertical
      ? [{ x: Math.min(runPos, snapTo), y: a.y }, { x: Math.max(runPos, snapTo), y: a.y }]
      : [{ x: a.x, y: Math.min(runPos, snapTo) }, { x: a.x, y: Math.max(runPos, snapTo) }];
    const extB: [Point, Point] = vertical
      ? [{ x: Math.min(runPos, snapTo), y: b.y }, { x: Math.max(runPos, snapTo), y: b.y }]
      : [{ x: b.x, y: Math.min(runPos, snapTo) }, { x: b.x, y: Math.max(runPos, snapTo) }];
    if (
      segmentIntersectsObstacle(moved[0], moved[1], obstacles) ||
      segmentIntersectsObstacle(extA[0], extA[1], obstacles) ||
      segmentIntersectsObstacle(extB[0], extB[1], obstacles)
    ) continue;

    if (vertical) {
      a.x = snapTo;
      b.x = snapTo;
    } else {
      a.y = snapTo;
      b.y = snapTo;
    }
  }

  return simplifyCollinear(pts);
}

// Whether an orthogonal polyline passes within `tol` px of a point. For
// axis-aligned segments the inflated-bbox test IS the distance test.
export function pathNearPoint(pts: Point[], p: Point, tol: number): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (
      p.x >= Math.min(a.x, b.x) - tol && p.x <= Math.max(a.x, b.x) + tol &&
      p.y >= Math.min(a.y, b.y) - tol && p.y <= Math.max(a.y, b.y) + tol
    ) return true;
  }
  return false;
}

function segmentIntersectsObstacle(p1: Point, p2: Point, obstacles: Obstacle[]): boolean {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);
  return obstacles.some(o => minX < o.x + o.width && maxX > o.x && minY < o.y + o.height && maxY > o.y);
}

function pathIntersectsObstacles(path: string, obstacles: Obstacle[]): boolean {
  const points: Point[] = [];
  const matches = path.matchAll(/[ML]\s*(-?\d+\.?\d*)\s*[\s,]\s*(-?\d+\.?\d*)/g);
  for (const match of matches) {
    points.push({ x: parseFloat(match[1]), y: parseFloat(match[2]) });
  }
  for (let i = 0; i < points.length - 1; i++) {
    if (segmentIntersectsObstacle(points[i], points[i + 1], obstacles)) return true;
  }
  return false;
}

export function getSchematicPath({
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  sourceOffset = 24,
  allEdges = [],
  edgeId = '',
  nodes = [],
  otherEdgesPaths = {},
  sourceIndex = 0,
  targetIndex = 0,
  sourceId,
  targetId,
}: {
  sourceX: number;
  sourceY: number;
  sourcePosition: string;
  targetX: number;
  targetY: number;
  targetPosition: string;
  sourceOffset?: number;
  allEdges?: Edge[];
  edgeId?: string;
  nodes?: Node[];
  sourceId?: string;
  targetId?: string;
  otherEdgesPaths?: Record<string, Point[]>;
  sourceIndex?: number;
  targetIndex?: number;
  [key: string]: unknown;
}) {
  // Try obstacle-avoiding A* router first
  if (nodes && nodes.length > 0) {
    // Straight shot: when the two pins already share an axis and nothing sits
    // between them, one segment is the answer. Worth special-casing because A*
    // must approach a pin perpendicular to its face, so a horizontal wire into
    // a top-facing pin (a resistor feeding the anode of a vertical LED, say)
    // would otherwise detour above the pin and come back down — a visible bump
    // on an otherwise straight run.
    // The two nodes being joined keep their bodies as obstacles too — a wire
    // must never run through its own component (a supply's pin-to-pin line
    // would otherwise cut straight across the symbol). Their boxes are only
    // shrunk enough that a wire terminating on the boundary pin still passes.
    const PIN_INSET = 5;
    const spanObstacles: Obstacle[] = nodes
      .filter((n: Node) => n.type !== 'junction')
      .map((n: Node) => {
        const w = n.measured?.width || getNodeDimensions(n.type, n.data).width;
        const h = n.measured?.height || getNodeDimensions(n.type, n.data).height;
        const own = n.id === sourceId || n.id === targetId;
        const i = own ? PIN_INSET : 0;
        return { x: n.position.x + i, y: n.position.y + i, width: w - 2 * i, height: h - 2 * i };
      })
      .filter((o: Obstacle) => o.width > 0 && o.height > 0);
    // React Flow insets an edge endpoint a couple of px into its handle, so
    // "same axis" is a small tolerance rather than equality; the run is then
    // snapped onto the source pin's axis so it stays perfectly straight.
    let sp = clampToPin(nodes, sourceX, sourceY, sourcePosition, sourceId);
    let tp = clampToPin(nodes, targetX, targetY, targetPosition, targetId);

    // A junction is a direction-agnostic dot, but its handles are declared
    // Position.Left, which made the router leave/enter it horizontally with
    // an 8px lead — a dog-leg around every junction that sits on a vertical
    // wire. Neutralize the direction and pin the endpoint exactly on the dot
    // (React Flow reports the handle center half a px off the 1px node).
    const srcJunction = nodes.find((n: Node) => n.id === sourceId && n.type === 'junction');
    const tgtJunction = nodes.find((n: Node) => n.id === targetId && n.type === 'junction');
    const srcPos = srcJunction ? 'none' : sourcePosition;
    const tgtPos = tgtJunction ? 'none' : targetPosition;
    if (srcJunction) sp = { x: srcJunction.position.x, y: srcJunction.position.y };
    if (tgtJunction) tp = { x: tgtJunction.position.x, y: tgtJunction.position.y };

    /*
     * A clear shot between two pins that are on, or nearly on, the same axis.
     *
     * "Nearly" is the snap grid: a part nudged one step leaves its pin up to
     * AXIS_EPS off its neighbour's on the cross axis. This used to draw the run
     * at the *source's* coordinate and stop at the target's — `{x: tp.x, y:
     * sp.y}` — so the wire finished up to 4px beside the pin it was drawn to,
     * and moving the part further made it connect again because the shortcut
     * stopped applying. Both ends must land on their own pin, so the remainder
     * is taken as a step at the midpoint, which keeps the wire orthogonal and
     * puts the offset in open space rather than against a symbol.
     */
    const AXIS_EPS = 4;
    const dy = Math.abs(sp.y - tp.y);
    const dx = Math.abs(sp.x - tp.x);
    const srcFacesAwayH = (srcPos === 'left' && tp.x > sp.x) || (srcPos === 'right' && tp.x < sp.x);
    const tgtFacesAwayH = (tgtPos === 'left' && sp.x > tp.x) || (tgtPos === 'right' && sp.x < tp.x);
    const srcFacesAwayV = (srcPos === 'top' && tp.y > sp.y) || (srcPos === 'bottom' && tp.y < sp.y);
    const tgtFacesAwayV = (tgtPos === 'top' && sp.y > tp.y) || (tgtPos === 'bottom' && sp.y < tp.y);
    const hasHorizPin = srcPos === 'left' || srcPos === 'right' || tgtPos === 'left' || tgtPos === 'right' || srcPos === 'none' || tgtPos === 'none';
    const hasVertPin = srcPos === 'top' || srcPos === 'bottom' || tgtPos === 'top' || tgtPos === 'bottom' || srcPos === 'none' || tgtPos === 'none';
    const horizontalShot = dy <= AXIS_EPS && dx > 8 && !srcFacesAwayH && !tgtFacesAwayH && (dy < 0.01 || hasHorizPin);
    const verticalShot = dx <= AXIS_EPS && dy > 8 && !srcFacesAwayV && !tgtFacesAwayV && (dx < 0.01 || hasVertPin);
    if ((horizontalShot || verticalShot) && !segmentIntersectsObstacle(sp, tp, spanObstacles)) {
      const onAxis = horizontalShot ? dy < 0.01 : dx < 0.01;
      if (onAxis) {
        return `M ${sp.x} ${sp.y} L ${tp.x} ${tp.y}`;
      }
      if (horizontalShot) {
        const mx = (sp.x + tp.x) / 2;
        return `M ${sp.x} ${sp.y} L ${mx} ${sp.y} L ${mx} ${tp.y} L ${tp.x} ${tp.y}`;
      }
      const my = (sp.y + tp.y) / 2;
      return `M ${sp.x} ${sp.y} L ${sp.x} ${my} L ${tp.x} ${my} L ${tp.x} ${tp.y}`;
    }

    // Same own-node treatment as the straight-shot case above: the two nodes
    // being joined keep their bodies as obstacles, shrunk by PIN_INSET so a
    // wire can run along its own pin row. With full-size own boxes, a route
    // leaving a pin sideways had to hop 4px around its own component's
    // inflated box and back — a signature micro-zigzag at almost every pin.
    const obstacles: Obstacle[] = nodes
      .filter((n: Node) => n.type !== 'junction')
      .map((n: Node) => {
        const w = n.measured?.width || getNodeDimensions(n.type, n.data).width;
        const h = n.measured?.height || getNodeDimensions(n.type, n.data).height;
        const own = n.id === sourceId || n.id === targetId;
        const i = own ? PIN_INSET : 0;
        return { x: n.position.x + i, y: n.position.y + i, width: w - 2 * i, height: h - 2 * i };
      })
      .filter((o: Obstacle) => o.width > 0 && o.height > 0);

    const otherPaths: Record<string, Point[]> = {};
    for (const [id, pts] of Object.entries(otherEdgesPaths)) {
      if (id !== edgeId) otherPaths[id] = pts;
    }
    // Transitive same-net grouping via Union-Find across all edges and shared
    // ground/rail symbols, so daisy-chained wires and multi-GND symbols merge
    // onto one clean trunk instead of repelling each other as different nets.
    const me = allEdges.find((e: Edge) => e.id === edgeId);
    const sameNetIds = new Set<string>();
    if (me) {
      const uf = new Map<string, string>();
      const findNet = (k: string): string => {
        if (!uf.has(k)) uf.set(k, k);
        let r = k;
        while (uf.get(r) !== r) r = uf.get(r)!;
        while (uf.get(k) !== r) { const nx = uf.get(k)!; uf.set(k, r); k = nx; }
        return r;
      };
      const unionNet = (a: string, b: string) => {
        const ra = findNet(a), rb = findNet(b);
        if (ra !== rb) uf.set(ra, rb);
      };
      for (const n of nodes) {
        if (n.type === 'ground') unionNet(`${n.id}-in`, '__GND__');
      }
      for (const e of allEdges) {
        unionNet(`${e.source}-${e.sourceHandle || 'out'}`, `${e.target}-${e.targetHandle || 'in'}`);
      }
      const myRoot = findNet(`${me.source}-${me.sourceHandle || 'out'}`);
      for (const e of allEdges) {
        if (e.id === edgeId) continue;
        if (findNet(`${e.source}-${e.sourceHandle || 'out'}`) === myRoot) {
          sameNetIds.add(e.id);
        }
      }
    }

    // Only follow trunks already laid by same-net edges that sort before this
    // one. The ordering is what makes the layout settle: following ALL
    // siblings lets two same-net wires leapfrog onto each other's previous
    // lane forever (each pass they swap — a live re-render loop). Rank makes
    // it a DAG: the first-sorted edge routes free and everyone later merges
    // onto it. Whether followers CAN merge is the router's job — the A*
    // heuristic has to be near-admissible or the leader picks a lane its
    // siblings are physically unable to join (e.g. one that dead-ends inside
    // a follower's own body), which is where parallel duplicate runs came
    // from historically.
    const trunkCells = new Set<string>();
    for (const sibId of sameNetIds) {
      if (sibId >= edgeId) continue;
      const pts = otherPaths[sibId];
      if (!pts || pts.length < 2) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const p1 = pts[i], p2 = pts[i + 1];
        if (p1.x !== p2.x && p1.y !== p2.y) continue;
        const x1 = snapToGrid(Math.min(p1.x, p2.x), 4), x2 = snapToGrid(Math.max(p1.x, p2.x), 4);
        const y1 = snapToGrid(Math.min(p1.y, p2.y), 4), y2 = snapToGrid(Math.max(p1.y, p2.y), 4);
        for (let x = x1; x <= x2; x += 4) for (let y = y1; y <= y2; y += 4) trunkCells.add(`${x},${y}`);
      }
    }

    const softObstacles = buildSoftObstacles(otherPaths, edgeId, sameNetIds, sourceX, sourceY, targetX, targetY, 4);
    const tieBreak = (sourceIndex + targetIndex) * 0.001;


    let aStarPath = routeOrthogonal({
      sourceX: sp.x,
      sourceY: sp.y,
      sourcePosition: srcPos,
      targetX: tp.x,
      targetY: tp.y,
      targetPosition: tgtPos,
      obstacles,
      gridStep: 4,
      bendPenalty: 20,
      padding: 160,
      softObstacles,
      trunkCells,
      tieBreak,
    });

    if (!aStarPath) {
      // Widen the search area once before giving up on A* entirely.
      aStarPath = routeOrthogonal({
        sourceX: sp.x,
        sourceY: sp.y,
        sourcePosition: srcPos,
        targetX: tp.x,
        targetY: tp.y,
        targetPosition: tgtPos,
        obstacles,
        gridStep: 4,
        bendPenalty: 20,
        padding: 500,
        softObstacles,
        trunkCells,
        tieBreak,
      });
    }

    if (aStarPath) {
      const sibPaths = [...sameNetIds]
        .filter(sid => sid < edgeId)
        .map(sid => otherPaths[sid])
        .filter((p): p is Point[] => !!p && p.length >= 2);
      if (sibPaths.length > 0) {
        const pts: Point[] = [];
        for (const m of aStarPath.matchAll(/[ML]\s*(-?\d+\.?\d*)\s*[\s,]\s*(-?\d+\.?\d*)/g)) {
          pts.push({ x: parseFloat(m[1]), y: parseFloat(m[2]) });
        }
        const snapped = snapRunsToSiblings(pts, sibPaths, obstacles);
        aStarPath = `M ${snapped[0].x} ${snapped[0].y}`;
        for (let i = 1; i < snapped.length; i++) aStarPath += ` L ${snapped[i].x} ${snapped[i].y}`;
      }
      return aStarPath;
    }
  }

  // Fallback to step-path router if A* fails (still clamp endpoints onto their pins)
  const spFallback = clampToPin(nodes || [], sourceX, sourceY, sourcePosition, sourceId);
  const tpFallback = clampToPin(nodes || [], targetX, targetY, targetPosition, targetId);
  const dx = Math.abs(tpFallback.x - spFallback.x);
  const dy = Math.abs(tpFallback.y - spFallback.y);

  let maxOffset = sourceOffset;
  if (sourcePosition === 'left' || sourcePosition === 'right') {
    if (targetPosition === 'left' || targetPosition === 'right') {
      maxOffset = dx / 2 - 4;
    } else {
      maxOffset = dx - 4;
    }
  } else {
    if (targetPosition === 'top' || targetPosition === 'bottom') {
      maxOffset = dy / 2 - 4;
    } else {
      maxOffset = dy - 4;
    }
  }

  const sortedEdgeIds = allEdges.map((e: Edge) => e.id).sort();
  const edgeIndex = Math.max(0, sortedEdgeIds.indexOf(edgeId));

  const shiftStep = 8;
  const shiftPattern = [0, 1, -1, 2, -2];

  const obstacles: Obstacle[] = (nodes || [])
    .filter((n: Node) => n.type !== 'junction')
    .map((n: Node) => {
      const w = n.measured?.width || getNodeDimensions(n.type, n.data).width;
      const h = n.measured?.height || getNodeDimensions(n.type, n.data).height;
      return { x: n.position.x, y: n.position.y, width: w, height: h };
    });

  const computeOffset = (shiftMultiplier: number) => {
    let offset = sourceOffset + shiftMultiplier * shiftStep;
    if (maxOffset > 4) {
      offset = Math.min(maxOffset, Math.max(4, offset));
      if (offset === maxOffset && shiftMultiplier > 0) {
        offset = Math.max(4, maxOffset - shiftMultiplier * shiftStep);
      }
    } else {
      offset = Math.max(4, offset);
    }
    return offset;
  };

  // Try the deterministic offset for this edge first; if it clips an
  // obstacle (fallback has no built-in obstacle awareness), probe the rest
  // of the shift pattern for one that doesn't.
  const candidateOrder = [
    shiftPattern[edgeIndex % shiftPattern.length],
    ...shiftPattern.filter((_, i) => i !== edgeIndex % shiftPattern.length),
  ];

  let chosenPath: string | null = null;
  for (const shiftMultiplier of candidateOrder) {
    const offset = computeOffset(shiftMultiplier);
    const [path] = getSmoothStepPath({
      sourceX: spFallback.x,
      sourceY: spFallback.y,
      sourcePosition: sourcePosition as Position,
      targetPosition: targetPosition as Position,
      targetX: tpFallback.x,
      targetY: tpFallback.y,
      borderRadius: 0,
      offset,
    });
    if (obstacles.length === 0 || !pathIntersectsObstacles(path, obstacles)) {
      chosenPath = path;
      break;
    }
    if (chosenPath === null) chosenPath = path; // keep first as last-resort fallback
  }

  return chosenPath;
}

/**
 * Pull an edge endpoint back onto the pin it belongs to.
 *
 * React Flow attaches an edge a couple of px *outside* the node along the pin
 * normal. For symbols whose handles sit on the box edge (every discrete part)
 * that leaves the wire short of the pin, so symbol leads would have to overhang
 * to meet it — and that overhang then shows as a stub whenever a wire arrives
 * perpendicular instead. Handles that genuinely sit inside their node
 * (instrument cards like the signal generator) attach inside the box and are
 * left alone.
 */
/** Fixed-size schematic symbols whose CSS box always matches `getNodeDimensions`. */
const EXACT_SYMBOL_TYPES = new Set([
  'resistor', 'capacitor', 'inductor', 'diode', 'zener', 'led', 'switch',
  'voltage', 'acvoltage', 'currentsource', 'ground', 'powerrail',
  'npn', 'pnp', 'nmos', 'pmos', 'njf', 'pjf', 'opamp',
  'transformer', 'tline', 'rf_mixer', 'rf_source', 'antenna_tx',
  'varcap', 'varactor', 'crystal', 'jumper', 'via', 'potentiometer', 'ldr',
]);

function clampToPin(nodes: Node[], x: number, y: number, pos: string, id?: string): Point {
  const n = id ? nodes.find((q: Node) => q.id === id) : null;
  if (!n) return { x, y };
  let w = n.measured?.width;
  let h = n.measured?.height;
  if ((!w || !h) && n.type && EXACT_SYMBOL_TYPES.has(n.type)) {
    const dim = getNodeDimensions(n.type, n.data);
    w = dim.width;
    h = dim.height;
  }
  if (!w || !h) return { x, y };
  // Pull an endpoint that overshoots back onto the pin. Endpoints that sit
  // inside their node are left alone: the instrument cards attach inside their
  // own box deliberately, and forcing those out to the border moves the wire
  // off the lead it is drawn to.
  if (pos === 'right' && x > n.position.x + w) return { x: n.position.x + w, y };
  if (pos === 'left' && x < n.position.x) return { x: n.position.x, y };
  if (pos === 'bottom' && y > n.position.y + h) return { x, y: n.position.y + h };
  if (pos === 'top' && y < n.position.y) return { x, y: n.position.y };
  return { x, y };
}

export function getOrthogonalPathThroughWaypoint(
  sourceX: number,
  sourceY: number,
  sourcePosition: string,
  targetX: number,
  targetY: number,
  targetPosition: string,
  W: { x: number; y: number },
  nodes: Node[] = [],
  sourceId?: string,
  targetId?: string,
) {
  const s = clampToPin(nodes, sourceX, sourceY, sourcePosition, sourceId);
  const t = clampToPin(nodes, targetX, targetY, targetPosition, targetId);
  const isSourceVert = sourcePosition === 'top' || sourcePosition === 'bottom';
  const isTargetVert = targetPosition === 'top' || targetPosition === 'bottom';

  const pts: Point[] = [s];

  // S -> W: leave the pin along its own normal, then turn once.
  if (isSourceVert) {
    pts.push({ x: s.x, y: W.y });
  } else {
    pts.push({ x: W.x, y: s.y });
  }
  pts.push({ x: W.x, y: W.y });

  // W -> T: mirror it, entering the target pin along its normal.
  if (isTargetVert) {
    const inSpan = W.x >= Math.min(s.x, t.x) && W.x <= Math.max(s.x, t.x);
    pts.push(inSpan ? { x: t.x, y: W.y } : { x: W.x, y: t.y });
  } else {
    const inSpan = W.y >= Math.min(s.y, t.y) && W.y <= Math.max(s.y, t.y);
    pts.push(inSpan ? { x: W.x, y: t.y } : { x: t.x, y: W.y });
  }
  pts.push(t);

  // Same clean-up the A* router gets: a dragged wire was previously emitted raw,
  // so it kept redundant collinear points and stopped short of its pins.
  const clean = simplifyCollinear(squareOffDiagonals(pts, sourcePosition));
  let path = `M ${clean[0].x} ${clean[0].y}`;
  for (let i = 1; i < clean.length; i++) path += ` L ${clean[i].x} ${clean[i].y}`;
  return path;
}

