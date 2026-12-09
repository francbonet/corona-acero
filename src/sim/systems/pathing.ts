import { isNavalUnit } from '../../data/units';
import { fixedToTile, tileCenterFixed } from '../../engine/fixed';
import { Comp, MoveState } from '../entities';
import { Pathfinder, smoothPath, type PathObstacles } from '../pathfinding';
import type { Simulation } from '../simulation';
import { routesHeadOn, unitObstructsStep } from './movement';

interface PathRequest {
  readonly entity: number;
  readonly requestId: number;
  readonly avoidUnits?: boolean;
}

/** Reserva las casillas de las unidades que taponan el paso o vienen de frente durante este cálculo. */
function nearbyBlockers(sim: Simulation, mover: number, sx: number, sy: number, gx: number, gy: number, naval: boolean): PathObstacles | undefined {
  const e = sim.entities;
  const tiles = new Set<number>();
  const nearby: number[] = [];
  for (const id of sim.unitIds) {
    if (id === mover || !e.has(id, Comp.Unit | Comp.Position)) continue;
    const x = fixedToTile(e.x[id]);
    const y = fixedToTile(e.y[id]);
    if (Math.abs(x - sx) > 3 || Math.abs(y - sy) > 3 || naval !== isNavalUnit(e.unitType[id])) continue;
    if (e.moveState[id] !== MoveState.Idle && !routesHeadOn(e, mover, id)) continue;
    if (Math.abs(x - sx) <= 2 && Math.abs(y - sy) <= 2) nearby.push(id);
    if ((x !== sx || y !== sy) && (x !== gx || y !== gy)) tiles.add(y * sim.grid.width + x);
  }
  if (nearby.length === 0 && tiles.size === 0) return undefined;
  return {
    tiles,
    canLeaveStart: (x, y) => {
      const nx = tileCenterFixed(x);
      const ny = tileCenterFixed(y);
      return !nearby.some((id) => unitObstructsStep(e, mover, id, e.x[mover], e.y[mover], nx, ny));
    },
  };
}

/**
 * Peticiones de camino con presupuesto por tick: se atienden en orden de llegada hasta gastar
 * `nodeBudget` nodos de A*, y el resto espera al tick siguiente. Así un grupo grande no congela el juego.
 */
export class PathingSystem {
  nodeBudget = 12000;
  private readonly queue: PathRequest[] = [];
  private head = 0;
  private nextRequestId = 1;
  private readonly finder: Pathfinder;

  constructor(private readonly sim: Simulation) {
    this.finder = new Pathfinder(sim.grid);
  }

  /** Peticiones aún sin atender. */
  get pending(): number {
    return this.queue.length - this.head;
  }

  /** Para el hash de estado. */
  get requestCounter(): number {
    return this.nextRequestId;
  }

  /** Pide un camino hasta el destino guardado en goalX/goalY de la entidad. Invalida cualquier petición anterior. */
  request(id: number, avoidUnits = false): void {
    const e = this.sim.entities;
    const requestId = this.nextRequestId++;
    e.pathRequest[id] = requestId;
    e.moveState[id] = MoveState.WaitingPath;
    e.stuckTicks[id] = 0;
    e.avoidanceDistance[id] = 0;
    e.headOnTicks[id] = 0;
    this.queue.push({ entity: id, requestId, avoidUnits });
  }

  process(): void {
    const e = this.sim.entities;
    const grid = this.sim.grid;
    let used = 0;
    let solved = 0;
    while (this.head < this.queue.length && (solved === 0 || used < this.nodeBudget)) {
      const { entity: id, requestId, avoidUnits } = this.queue[this.head++];
      if (!e.isAlive(id) || e.pathRequest[id] !== requestId) continue; // obsoleta: no gasta presupuesto

      const sx = fixedToTile(e.x[id]);
      const sy = fixedToTile(e.y[id]);
      const gx = fixedToTile(e.goalX[id]);
      const gy = fixedToTile(e.goalY[id]);
      const owner = e.owner[id];
      const naval = isNavalUnit(e.unitType[id]);
      let obstacles = avoidUnits ? nearbyBlockers(this.sim, id, sx, sy, gx, gy, naval) : undefined;
      let result = this.finder.find(sx, sy, gx, gy, grid.width * grid.height, owner, naval, obstacles);
      used += result.expanded;
      if (obstacles && !result.reached) {
        // El bloqueo es temporal. Si no hay rodeo, conserva la ruta de terreno para poder retomarla.
        obstacles = undefined;
        result = this.finder.find(sx, sy, gx, gy, grid.width * grid.height, owner, naval);
        used += result.expanded;
      }
      solved++;

      const first = obstacles ? result.tiles[0] : undefined;
      // No borra el primer giro del rodeo: el A* lo comprobó desde la posición exacta de la unidad.
      const tiles = first === undefined
        ? smoothPath(grid, sx, sy, result.tiles, owner, naval)
        : [first, ...smoothPath(
          grid, first % grid.width, Math.floor(first / grid.width), result.tiles.slice(1), owner, naval, obstacles?.tiles,
        )];
      const waypoints = new Int32Array((tiles.length + (result.reached ? 1 : 0)) * 2);
      let k = 0;
      // Si se llega, el último punto intermedio es el destino exacto en vez del centro de su casilla.
      const keep = result.reached && tiles.length > 0 ? tiles.length - 1 : tiles.length;
      for (let i = 0; i < keep; i++) {
        waypoints[k++] = tileCenterFixed(tiles[i] % grid.width);
        waypoints[k++] = tileCenterFixed(Math.floor(tiles[i] / grid.width));
      }
      if (result.reached) {
        waypoints[k++] = e.goalX[id];
        waypoints[k++] = e.goalY[id];
      }

      const path = waypoints.subarray(0, k);
      if (path.length === 0) {
        e.moveState[id] = MoveState.Idle;
        e.path[id] = null;
        continue;
      }
      e.path[id] = path;
      e.pathIndex[id] = 0;
      e.moveState[id] = MoveState.Moving;
    }
    if (this.head > 256 && this.head * 2 > this.queue.length) {
      this.queue.splice(0, this.head);
      this.head = 0;
    }
  }
}
