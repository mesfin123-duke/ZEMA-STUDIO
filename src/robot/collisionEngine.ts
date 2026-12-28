import { integrateDifferentialDrive, MOBILE_ROBOT, type MobilePose, type WheelCommand } from './mobileDrive'

export type CollisionObstacle = {
  id: string
  name: string
  x: number
  z: number
  width: number
  depth: number
}

export const COLLISION_OBSTACLES: CollisionObstacle[] = [
  { id: 'workbench-east', name: 'East workbench', x: 0.85, z: 0.65, width: 0.45, depth: 0.45 },
  { id: 'storage-west', name: 'West storage block', x: -0.9, z: -0.55, width: 0.6, depth: 0.35 },
  { id: 'low-platform', name: 'South platform', x: 0.15, z: -1.05, width: 0.85, depth: 0.28 },
]

export const COLLISION_WORLD = { minX: -1.4, maxX: 1.4, minZ: -1.4, maxZ: 1.4 } as const
export const MOBILE_COLLISION_RADIUS = Math.hypot(0.38 / 2, 0.48 / 2)

export type CollisionResult = { pose: MobilePose; collided: boolean; obstacle: string | null }

function circleIntersectsAabb(x: number, z: number, radius: number, box: CollisionObstacle) {
  const closestX = Math.max(box.x - box.width / 2, Math.min(x, box.x + box.width / 2))
  const closestZ = Math.max(box.z - box.depth / 2, Math.min(z, box.z + box.depth / 2))
  const dx = x - closestX
  const dz = z - closestZ
  return dx * dx + dz * dz < radius * radius
}

function collisionAt(x: number, z: number, dynamicObstacles: CollisionObstacle[]): string | null {
  const r = MOBILE_COLLISION_RADIUS
  if (x - r < COLLISION_WORLD.minX || x + r > COLLISION_WORLD.maxX || z - r < COLLISION_WORLD.minZ || z + r > COLLISION_WORLD.maxZ) return 'World boundary'
  const obstacle = [...COLLISION_OBSTACLES, ...dynamicObstacles].find(box => circleIntersectsAabb(x, z, r, box))
  return obstacle?.name ?? null
}

/** Integrate in <=10 ms substeps and reject a step that intersects static or moving geometry. */
export function integrateMobileWithCollisions(
  pose: MobilePose,
  command: WheelCommand,
  dt: number,
  dynamicObstacles: CollisionObstacle[] = [],
): CollisionResult {
  const safeDt = Math.max(0, Math.min(dt, 0.05))
  const steps = Math.max(1, Math.ceil(safeDt / 0.01))
  const stepDt = safeDt / steps
  let current = pose
  let collidedWith: string | null = null
  for (let i = 0; i < steps; i += 1) {
    const candidate = integrateDifferentialDrive(current, command, stepDt)
    const obstacle = collisionAt(candidate.x, candidate.z, dynamicObstacles)
    if (obstacle) { collidedWith = obstacle; break }
    current = candidate
  }
  return { pose: current, collided: collidedWith !== null, obstacle: collidedWith }
}
