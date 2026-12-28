import { COLLISION_OBSTACLES, COLLISION_WORLD, MOBILE_COLLISION_RADIUS, type CollisionObstacle } from './collisionEngine'
import { MOBILE_ROBOT, type MobilePose, type WheelCommand } from './mobileDrive'

export type NavigationPoint = { x: number; z: number }
export type NavigationPlan = { path: NavigationPoint[]; expandedNodes: number; resolution: number }
export type NavigationStatus = 'idle' | 'navigating' | 'arrived' | 'blocked' | 'no_path'

const RESOLUTION = 0.05
const CLEARANCE = 0.035
const MAX_EXPANSIONS = 30000
const DIRECTIONS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
] as const

function dimensions() {
  return {
    cols: Math.floor((COLLISION_WORLD.maxX - COLLISION_WORLD.minX) / RESOLUTION),
    rows: Math.floor((COLLISION_WORLD.maxZ - COLLISION_WORLD.minZ) / RESOLUTION),
  }
}
function cellCenter(col: number, row: number): NavigationPoint {
  return { x: COLLISION_WORLD.minX + (col + 0.5) * RESOLUTION, z: COLLISION_WORLD.minZ + (row + 0.5) * RESOLUTION }
}
function toCell(point: NavigationPoint) {
  const { cols, rows } = dimensions()
  return {
    col: Math.max(0, Math.min(cols - 1, Math.floor((point.x - COLLISION_WORLD.minX) / RESOLUTION))),
    row: Math.max(0, Math.min(rows - 1, Math.floor((point.z - COLLISION_WORLD.minZ) / RESOLUTION))),
  }
}
function key(col: number, row: number, cols: number) { return row * cols + col }

function isFree(col: number, row: number, cols: number, rows: number, obstacles: CollisionObstacle[]): boolean {
  if (col < 0 || row < 0 || col >= cols || row >= rows) return false
  const p = cellCenter(col, row)
  const margin = MOBILE_COLLISION_RADIUS + CLEARANCE
  if (p.x - margin < COLLISION_WORLD.minX || p.x + margin > COLLISION_WORLD.maxX ||
      p.z - margin < COLLISION_WORLD.minZ || p.z + margin > COLLISION_WORLD.maxZ) return false
  return !obstacles.some(box =>
    Math.abs(p.x - box.x) < box.width / 2 + margin &&
    Math.abs(p.z - box.z) < box.depth / 2 + margin)
}
function heuristic(ax: number, az: number, bx: number, bz: number) {
  const dx = Math.abs(ax - bx), dz = Math.abs(az - bz)
  return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)
}

/** A* plans against static geometry plus the moving-obstacle snapshot supplied by the caller. */
export function planNavigationPath(
  start: NavigationPoint,
  goal: NavigationPoint,
  dynamicObstacles: CollisionObstacle[] = [],
): NavigationPlan | null {
  const obstacles = [...COLLISION_OBSTACLES, ...dynamicObstacles]
  const { cols, rows } = dimensions()
  const s = toCell(start), g = toCell(goal)
  if (!isFree(s.col, s.row, cols, rows, obstacles) || !isFree(g.col, g.row, cols, rows, obstacles)) return null
  const startKey = key(s.col, s.row, cols), goalKey = key(g.col, g.row, cols)
  const open = new Set<number>([startKey])
  const cameFrom = new Map<number, number>()
  const gScore = new Map<number, number>([[startKey, 0]])
  const fScore = new Map<number, number>([[startKey, heuristic(s.col, s.row, g.col, g.row)]])
  let expandedNodes = 0
  while (open.size && expandedNodes < MAX_EXPANSIONS) {
    let current = -1, best = Infinity
    for (const candidate of open) {
      const score = fScore.get(candidate) ?? Infinity
      if (score < best) { best = score; current = candidate }
    }
    if (current === goalKey) {
      const cells = [current]
      while (cameFrom.has(cells[0])) cells.unshift(cameFrom.get(cells[0])!)
      const path = cells.map(id => cellCenter(id % cols, Math.floor(id / cols)))
      path[0] = { x: start.x, z: start.z }
      path[path.length - 1] = { x: goal.x, z: goal.z }
      return { path, expandedNodes, resolution: RESOLUTION }
    }
    open.delete(current)
    expandedNodes += 1
    const cx = current % cols, cz = Math.floor(current / cols)
    for (const [dx, dz, cost] of DIRECTIONS) {
      const nx = cx + dx, nz = cz + dz
      if (!isFree(nx, nz, cols, rows, obstacles)) continue
      if (dx !== 0 && dz !== 0 &&
          (!isFree(cx + dx, cz, cols, rows, obstacles) || !isFree(cx, cz + dz, cols, rows, obstacles))) continue
      const neighbor = key(nx, nz, cols)
      const tentative = (gScore.get(current) ?? Infinity) + cost
      if (tentative >= (gScore.get(neighbor) ?? Infinity)) continue
      cameFrom.set(neighbor, current)
      gScore.set(neighbor, tentative)
      fScore.set(neighbor, tentative + heuristic(nx, nz, g.col, g.row))
      open.add(neighbor)
    }
  }
  return null
}

/** Returns true when a remaining route waypoint enters a dynamic obstacle's inflated footprint. */
export function pathIntersectsObstacles(path: NavigationPoint[], fromIndex: number, obstacles: CollisionObstacle[]): boolean {
  const margin = MOBILE_COLLISION_RADIUS + CLEARANCE
  return path.slice(Math.max(0, fromIndex)).some(point => obstacles.some(box =>
    Math.abs(point.x - box.x) < box.width / 2 + margin &&
    Math.abs(point.z - box.z) < box.depth / 2 + margin))
}

function wrapAngle(angle: number) {
  while (angle > Math.PI) angle -= Math.PI * 2
  while (angle < -Math.PI) angle += Math.PI * 2
  return angle
}

export function computeNavigationCommand(
  pose: MobilePose,
  path: NavigationPoint[],
  waypointIndex: number,
): { command: WheelCommand; waypointIndex: number; status: NavigationStatus; distanceToGoal: number } {
  if (!path.length) return { command: { left: 0, right: 0 }, waypointIndex: 0, status: 'no_path', distanceToGoal: Infinity }
  const goal = path[path.length - 1]
  const distanceToGoal = Math.hypot(goal.x - pose.x, goal.z - pose.z)
  if (distanceToGoal < 0.085) return { command: { left: 0, right: 0 }, waypointIndex: path.length - 1, status: 'arrived', distanceToGoal }
  let index = Math.min(waypointIndex, path.length - 1)
  while (index < path.length - 1 && Math.hypot(path[index].x - pose.x, path[index].z - pose.z) < 0.13) index += 1
  const target = path[index]
  const desiredHeading = Math.atan2(target.x - pose.x, target.z - pose.z)
  const headingError = wrapAngle(desiredHeading - pose.heading)
  const linear = Math.min(0.32, distanceToGoal * 0.8) * Math.max(0, Math.cos(headingError))
  const angular = Math.max(-1.5, Math.min(1.5, 2.2 * headingError))
  const leftVelocity = linear - angular * MOBILE_ROBOT.trackWidth / 2
  const rightVelocity = linear + angular * MOBILE_ROBOT.trackWidth / 2
  const left = Math.max(-MOBILE_ROBOT.maxWheelSpeed, Math.min(MOBILE_ROBOT.maxWheelSpeed, leftVelocity / MOBILE_ROBOT.wheelRadius))
  const right = Math.max(-MOBILE_ROBOT.maxWheelSpeed, Math.min(MOBILE_ROBOT.maxWheelSpeed, rightVelocity / MOBILE_ROBOT.wheelRadius))
  return { command: { left, right }, waypointIndex: index, status: 'navigating', distanceToGoal }
}
