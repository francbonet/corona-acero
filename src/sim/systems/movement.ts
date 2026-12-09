import { isNavalUnit } from '../../data/units';
import { FP_ONE, FP_SHIFT, fixedLength, idiv } from '../../engine/fixed';
import { Comp, type Entities, MoveState, Order } from '../entities';
import type { Simulation } from '../simulation';

/** Ticks seguidos casi sin avanzar para considerar atascada una unidad. */
const STUCK_TICKS = 15;
/** Tiempo para que un giro lateral deje sitio suficiente para volver a avanzar. */
const AVOIDANCE_STUCK_TICKS = STUCK_TICKS * 2;
const AVOIDANCE_PROGRESS = FP_ONE >> 3;
/** Un roce breve no interrumpe una tarea. Solo se cede el paso si el contacto persiste. */
const HEAD_ON_CONTACT_TICKS = 6;
/** Recálculos de camino antes de rendirse y quedarse quieta. */
const MAX_REPATHS = 3;
/** Empuje máximo por tick al separar unidades (1/6 de casilla). */
const MAX_PUSH = 42;
/** Solape que se tolera entre dos unidades sin separarlas (≈ medio píxel). */
const ROZE = 6;
/** Distancia a la que se da por alcanzado un punto intermedio del camino (≈ 0,4 casillas). */
const WAYPOINT_SLACK = 100;
/** Giros de 30°, 60° y 90° para esquivar, en punto fijo. */
const SIDESTEP_TURNS = [[221, 128], [128, 221], [0, FP_ONE]] as const;
const SIDES = [1, -1] as const;

const MOVER = Comp.Position | Comp.Mover;
const UNIT = Comp.Position | Comp.Unit;

function indexUnitPositions(sim: Simulation): void {
  const e = sim.entities;
  sim.spatial.clear();
  for (let id = 1; id < e.highWater; id++) {
    if ((e.mask[id] & UNIT) === UNIT) sim.spatial.insert(id, e.x[id], e.y[id]);
  }
}

/** En una columna con rumbo común la separación existente basta para que las unidades sigan avanzando. */
function movingSameWay(e: Entities, other: number, dx: number, dy: number, step2: number): boolean {
  if (e.moveState[other] !== MoveState.Moving || e.deployState[other] !== 0 || e.stuckTicks[other] >= STUCK_TICKS / 2) return false;
  const path = e.path[other];
  if (!path) return false;
  const i = e.pathIndex[other] * 2;
  const ox = path[i] - e.x[other];
  const oy = path[i + 1] - e.y[other];
  const dot = ox * dx + oy * dy;
  return dot > 0 && 2 * dot * dot >= (ox * ox + oy * oy) * step2;
}

/** Dos rutas que convergen de frente hacia la posición de la otra unidad. */
export function routesHeadOn(e: Entities, a: number, b: number): boolean {
  if (e.moveState[a] === MoveState.Idle || e.moveState[b] === MoveState.Idle) return false;
  if (e.attackTarget[a] || e.attackTarget[b] || e.deployState[a] || e.deployState[b]) return false;
  const pathA = e.path[a];
  const pathB = e.path[b];
  if (!pathA || !pathB) return false;
  const ai = e.pathIndex[a] * 2;
  const bi = e.pathIndex[b] * 2;
  const ax = pathA[ai] - e.x[a];
  const ay = pathA[ai + 1] - e.y[a];
  const bx = pathB[bi] - e.x[b];
  const by = pathB[bi + 1] - e.y[b];
  const dx = e.x[b] - e.x[a];
  const dy = e.y[b] - e.y[a];
  return ax * bx + ay * by < 0 && ax * dx + ay * dy >= 0 && bx * dx + by * dy <= 0;
}

function startAvoidance(e: Entities, id: number, distance?: number): void {
  if (e.avoidanceDistance[id] !== 0) return;
  const path = e.path[id];
  if (!path) return;
  const waypoint = e.pathIndex[id] * 2;
  e.avoidanceDistance[id] = distance ?? fixedLength(path[waypoint] - e.x[id], path[waypoint + 1] - e.y[id]);
  e.stuckTicks[id] = 0;
}

/** ¿Cruza el paso el espacio de la otra unidad? Un paso que la deja atrás también sirve para salir de un solape. */
export function unitObstructsStep(e: Entities, id: number, other: number, x: number, y: number, nx: number, ny: number): boolean {
  const dx = nx - x;
  const dy = ny - y;
  const rx = e.x[other] - x;
  const ry = e.y[other] - y;
  const ahead = rx * dx + ry * dy;
  if (ahead <= 0) return false;
  const clearance = e.radius[id] + e.radius[other] - (ROZE >> 1);
  const step2 = dx * dx + dy * dy;
  if (ahead < step2) {
    const cross = rx * dy - ry * dx;
    return cross * cross < clearance * clearance * step2;
  }
  const endX = rx - dx;
  const endY = ry - dy;
  return endX * endX + endY * endY < clearance * clearance;
}

/** Unidad hacia la que se acerca este paso hasta invadir su espacio. Permite alejarse de un solape previo. */
function unitInStep(sim: Simulation, id: number, x: number, y: number, nx: number, ny: number, naval: boolean): number {
  const e = sim.entities;
  const hash = sim.spatial;
  const dx = nx - x;
  const dy = ny - y;
  const step2 = dx * dx + dy * dy;
  if (step2 === 0) return 0;
  const minX = (Math.min(x, nx) >> FP_SHIFT) - 1;
  const maxX = (Math.max(x, nx) >> FP_SHIFT) + 1;
  const minY = (Math.min(y, ny) >> FP_SHIFT) - 1;
  const maxY = (Math.max(y, ny) >> FP_SHIFT) + 1;
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      for (let other = hash.first(tx, ty); other !== -1; other = hash.next(other)) {
        if (other !== id && unitObstructsStep(e, id, other, x, y, nx, ny)
          && naval === isNavalUnit(e.unitType[other]) && !movingSameWay(e, other, dx, dy, step2)) return other;
      }
    }
  }
  return 0;
}

/** Prueba un paso lateral sin salir del terreno transitable ni entrar en el espacio de otra unidad. */
function sidestep(sim: Simulation, id: number, x: number, y: number, dx: number, dy: number, speed: number, naval: boolean): readonly [number, number] | null {
  const grid = sim.grid;
  const owner = sim.entities.owner[id];
  const distance = fixedLength(dx, dy);
  const length = (distance * distance === dx * dx + dy * dy ? distance : distance + 1) * FP_ONE;
  const cx = x >> FP_SHIFT;
  const cy = y >> FP_SHIFT;
  for (const [cos, sin] of SIDESTEP_TURNS) {
    // El mismo lado relativo a la marcha en los empates: dos unidades de frente se apartan en sentidos opuestos.
    for (const side of SIDES) {
      const nx = x + idiv((dx * cos - dy * sin * side) * speed, length);
      const ny = y + idiv((dy * cos + dx * sin * side) * speed, length);
      const tx = nx >> FP_SHIFT;
      const ty = ny >> FP_SHIFT;
      if (nx === x && ny === y) continue;
      if (!grid.passableFor(tx, ty, owner, naval)) continue;
      if (tx !== cx && ty !== cy && (!grid.passableFor(tx, cy, owner, naval) || !grid.passableFor(cx, ty, owner, naval))) continue;
      if (!unitInStep(sim, id, x, y, nx, ny, naval)) return [nx, ny];
    }
  }
  return null;
}

export function stopUnit(e: Entities, id: number): void {
  e.moveState[id] = MoveState.Idle;
  e.path[id] = null;
  e.pathIndex[id] = 0;
  e.stuckTicks[id] = 0;
  e.avoidanceDistance[id] = 0;
  e.headOnTicks[id] = 0;
  e.speedCap[id] = 0;
}

/**
 * Avanza cada unidad por sus puntos de paso. Lo que sobra del paso al llegar a un punto se gasta en el siguiente.
 * El camino se calcula entre centros de casilla, pero la unidad puede ir desplazada dentro de la suya y rozar
 * la esquina de un obstáculo: en ese caso se desliza por el eje libre en vez de entrar en la casilla bloqueada.
 */
export function moveUnits(sim: Simulation): void {
  const e = sim.entities;
  const grid = sim.grid;
  sim.walkDeltaX.fill(0, 0, e.highWater);
  sim.walkDeltaY.fill(0, 0, e.highWater);
  let positionsIndexed = false;
  for (let id = 1; id < e.highWater; id++) {
    if ((e.mask[id] & MOVER) !== MOVER || e.moveState[id] !== MoveState.Moving) continue;
    const path = e.path[id];
    if (!path) {
      stopUnit(e, id);
      continue;
    }
    // Asedio montado: primero hay que desmontarlo (se queda quieto mientras tanto).
    if (e.deployState[id] !== 0) {
      if (e.deployState[id] === 2 || e.deployState[id] === 1) {
        e.deployState[id] = 3;
        e.deployTicks[id] = sim.deployTicks(e.unitType[id]);
      }
      continue;
    }
    const owner = e.owner[id];
    const naval = isNavalUnit(e.unitType[id]);
    // Las demás marchas también se apartan cuando la separación ha detectado un cruce de frente.
    const avoidUnits = e.order[id] === Order.Move || (e.avoidanceDistance[id] > 0 && e.attackTarget[id] === 0);
    if (avoidUnits && !positionsIndexed) {
      indexUnitPositions(sim);
      positionsIndexed = true;
    }
    let x: number = e.x[id];
    let y: number = e.y[id];
    let wi = e.pathIndex[id];
    // En formación, al paso del más lento del grupo.
    let remaining = e.speedCap[id] > 0 ? Math.min(e.speed[id], e.speedCap[id]) : e.speed[id];
    while (remaining > 0 && wi * 2 < path.length) {
      const dx: number = path[wi * 2] - x;
      const dy: number = path[wi * 2 + 1] - y;
      const dist = fixedLength(dx, dy);
      // Un punto intermedio basta con rozarlo: si todas las unidades de un grupo tuvieran que pisar su centro
      // exacto, se agolparían en cada recodo. El destino final sí es exacto.
      if (dist <= WAYPOINT_SLACK && wi * 2 < path.length - 2) {
        wi++;
        continue;
      }
      const reach = dist <= remaining;
      let nx = reach ? x + dx : x + idiv(dx * remaining, dist);
      let ny = reach ? y + dy : y + idiv(dy * remaining, dist);
      // Si ya está en una casilla bloqueada (caso raro), se le deja salir hacia donde sea.
      const free = !grid.passableFor(x >> FP_SHIFT, y >> FP_SHIFT, owner, naval)
        || grid.passableFor(nx >> FP_SHIFT, ny >> FP_SHIFT, owner, naval);
      if (!free) {
        if (grid.passableFor(nx >> FP_SHIFT, y >> FP_SHIFT, owner, naval)) ny = y;
        else if (grid.passableFor(x >> FP_SHIFT, ny >> FP_SHIFT, owner, naval)) nx = x;
        else break;
      }
      const blocking = avoidUnits ? unitInStep(sim, id, x, y, nx, ny, naval) : 0;
      if (blocking) {
        startAvoidance(e, id, dist);
        const next = sidestep(sim, id, x, y, nx - x, ny - y, remaining, naval);
        if (next) {
          [x, y] = next;
          break;
        }
        if (e.moveState[blocking] !== MoveState.Moving || routesHeadOn(e, id, blocking)) break;
      }
      x = nx;
      y = ny;
      if (!free || !reach) break;
      remaining -= dist;
      wi++;
    }
    sim.walkDeltaX[id] = x - e.x[id];
    sim.walkDeltaY[id] = y - e.y[id];
    e.x[id] = x;
    e.y[id] = y;
    if (wi !== e.pathIndex[id]) e.avoidanceDistance[id] = 0;
    e.pathIndex[id] = wi;
    if (wi * 2 >= path.length) stopUnit(e, id);
  }
}

/**
 * Separa las unidades que se solapan. Las que se mueven empujan más a las quietas, como en los RTS clásicos.
 * Los empujes se acumulan y luego se aplican eje por eje, sin meter a nadie en una casilla bloqueada.
 */
export function separateUnits(sim: Simulation): void {
  const e = sim.entities;
  const hash = sim.spatial;
  const pushX = sim.scratchA;
  const pushY = sim.scratchB;
  let headOn: Set<number> | undefined;

  hash.clear();
  for (let id = 1; id < e.highWater; id++) {
    if ((e.mask[id] & UNIT) !== UNIT) continue;
    hash.insert(id, e.x[id], e.y[id]);
    pushX[id] = 0;
    pushY[id] = 0;
  }

  for (let i = 1; i < e.highWater; i++) {
    if ((e.mask[i] & UNIT) !== UNIT) continue;
    const xi = e.x[i];
    const yi = e.y[i];
    const ri = e.radius[i];
    const cx = xi >> FP_SHIFT;
    const cy = yi >> FP_SHIFT;
    const movingI = e.moveState[i] === MoveState.Moving;
    const navalI = isNavalUnit(e.unitType[i]);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        for (let j = hash.first(cx + ox, cy + oy); j !== -1; j = hash.next(j)) {
          if (j <= i) continue; // cada pareja una sola vez
          let dx = e.x[j] - xi;
          let dy = e.y[j] - yi;
          const minDist = ri + e.radius[j];
          const d2 = dx * dx + dy * dy;
          if (d2 >= minDist * minDist) continue;
          if (navalI !== isNavalUnit(e.unitType[j])) continue;
          let d = fixedLength(dx, dy);
          if (d === 0) {
            // Misma posición exacta: dirección determinista según los ids.
            dx = (i + j) & 1 ? 1 : 0;
            dy = (i + j) & 1 ? 0 : 1;
            d = 1;
          }
          // Roces mínimos no se corrigen (zona muerta): así no tiemblan las que están juntas. Dos que trabajan
          // codo con codo pueden solaparse un poco más.
          const tolerance = e.working[i] === 1 && e.working[j] === 1 ? minDist >> 2 : ROZE;
          const overlap = minDist - d - tolerance;
          if (overlap <= 0) continue;
          const movingJ = e.moveState[j] === MoveState.Moving;
          if (movingI && movingJ && routesHeadOn(e, i, j)) {
            headOn ??= new Set();
            headOn.add(i);
            headOn.add(j);
            if (Math.max(e.headOnTicks[i], e.headOnTicks[j]) + 1 >= HEAD_ON_CONTACT_TICKS) {
              startAvoidance(e, i);
              startAvoidance(e, j);
            }
          }
          let wi = 1;
          let wj = 1;
          if (movingI && !movingJ) wj = 3;
          else if (!movingI && movingJ) wi = 3;
          // Quien está trabajando (talando, construyendo…) aguanta su sitio: el otro se aparta.
          const workingI = e.working[i] === 1;
          const workingJ = e.working[j] === 1;
          if (workingI && !workingJ) {
            wi = 1;
            wj = 3;
          } else if (workingJ && !workingI) {
            wj = 1;
            wi = 3;
          }
          const total = (wi + wj) * d;
          pushX[i] -= idiv(dx * overlap * wi, total);
          pushY[i] -= idiv(dy * overlap * wi, total);
          pushX[j] += idiv(dx * overlap * wj, total);
          pushY[j] += idiv(dy * overlap * wj, total);
        }
      }
    }
  }

  const grid = sim.grid;
  const maxX = grid.width * FP_ONE - 1;
  const maxY = grid.height * FP_ONE - 1;
  for (let id = 1; id < e.highWater; id++) {
    if ((e.mask[id] & UNIT) !== UNIT) continue;
    e.headOnTicks[id] = headOn?.has(id) ? Math.min(HEAD_ON_CONTACT_TICKS, e.headOnTicks[id] + 1) : 0;
    const px = Math.max(-MAX_PUSH, Math.min(MAX_PUSH, pushX[id]));
    const py = Math.max(-MAX_PUSH, Math.min(MAX_PUSH, pushY[id]));
    const owner = e.owner[id];
    const naval = isNavalUnit(e.unitType[id]);
    if (px !== 0) {
      const nx = Math.max(0, Math.min(maxX, e.x[id] + px));
      if (grid.passableFor(nx >> FP_SHIFT, e.y[id] >> FP_SHIFT, owner, naval)) e.x[id] = nx;
    }
    if (py !== 0) {
      const ny = Math.max(0, Math.min(maxY, e.y[id] + py));
      if (grid.passableFor(e.x[id] >> FP_SHIFT, ny >> FP_SHIFT, owner, naval)) e.y[id] = ny;
    }
  }
}

/**
 * Detecta unidades que no avanzan (atrapadas en un atasco). Si están cerca del destino dan la orden por cumplida;
 * si no, recalculan el camino unas pocas veces antes de rendirse.
 */
export function resolveStuck(sim: Simulation): void {
  const e = sim.entities;
  for (let id = 1; id < e.highWater; id++) {
    if ((e.mask[id] & MOVER) !== MOVER || e.moveState[id] !== MoveState.Moving || e.deployState[id] !== 0) continue;
    const path = e.path[id];
    const waypoint = e.pathIndex[id] * 2;
    const avoiding = e.avoidanceDistance[id] > 0 && path !== null;
    // Los pasos laterales repetidos pueden mover la unidad sin acercarla al siguiente punto.
    const makingProgress = avoiding
      ? fixedLength(path[waypoint] - e.x[id], path[waypoint + 1] - e.y[id]) + AVOIDANCE_PROGRESS <= e.avoidanceDistance[id]
      : fixedLength(e.x[id] - e.prevX[id], e.y[id] - e.prevY[id]) * 3 >= e.speed[id];
    if (makingProgress) {
      e.stuckTicks[id] = 0;
      e.avoidanceDistance[id] = 0;
      continue;
    }
    if (++e.stuckTicks[id] < (avoiding ? AVOIDANCE_STUCK_TICKS : STUCK_TICKS)) continue;
    const toGoal = fixedLength(e.goalX[id] - e.x[id], e.goalY[id] - e.y[id]);
    if (toGoal <= FP_ONE + e.radius[id] * 2 || e.repaths[id] >= MAX_REPATHS) {
      stopUnit(e, id);
    } else {
      e.repaths[id]++;
      sim.pathing.request(id, avoiding);
    }
  }
}
