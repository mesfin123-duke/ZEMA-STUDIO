import { COLLISION_OBSTACLES, COLLISION_WORLD, type CollisionObstacle } from './collisionEngine'
import type { MobilePose } from './mobileDrive'

export type LidarReading = { angle: number; distance: number; hit: boolean; obstacle: string | null }
export type SensorConfig = { lidarBeams: number; lidarRange: number; ultrasonicRange: number; ultrasonicHalfAngleDegrees: number }
export const DEFAULT_SENSOR_CONFIG: SensorConfig = { lidarBeams: 36, lidarRange: 4, ultrasonicRange: 2, ultrasonicHalfAngleDegrees: 15 }

type RayHit = { distance: number; obstacle: string | null }

function rayAabb(ox: number, oz: number, dx: number, dz: number, box: CollisionObstacle, maxRange: number): number | null {
  const minX = box.x - box.width / 2, maxX = box.x + box.width / 2
  const minZ = box.z - box.depth / 2, maxZ = box.z + box.depth / 2
  let near = 0, far = maxRange
  for (const [origin, direction, min, max] of [[ox, dx, minX, maxX], [oz, dz, minZ, maxZ]] as const) {
    if (Math.abs(direction) < 1e-9) { if (origin < min || origin > max) return null; continue }
    let t1 = (min - origin) / direction, t2 = (max - origin) / direction
    if (t1 > t2) [t1, t2] = [t2, t1]
    near = Math.max(near, t1); far = Math.min(far, t2)
    if (near > far) return null
  }
  return near >= 0 && near <= maxRange ? near : null
}

function rayWorld(ox: number, oz: number, dx: number, dz: number, maxRange: number): number | null {
  const candidates: number[] = []
  if (dx > 1e-9) candidates.push((COLLISION_WORLD.maxX - ox) / dx)
  if (dx < -1e-9) candidates.push((COLLISION_WORLD.minX - ox) / dx)
  if (dz > 1e-9) candidates.push((COLLISION_WORLD.maxZ - oz) / dz)
  if (dz < -1e-9) candidates.push((COLLISION_WORLD.minZ - oz) / dz)
  const valid = candidates.filter(t => t >= 0 && t <= maxRange && Number.isFinite(t)).filter(t => {
    const x = ox + dx * t, z = oz + dz * t
    return x >= COLLISION_WORLD.minX - 1e-6 && x <= COLLISION_WORLD.maxX + 1e-6 && z >= COLLISION_WORLD.minZ - 1e-6 && z <= COLLISION_WORLD.maxZ + 1e-6
  })
  return valid.length ? Math.min(...valid) : null
}

export function castDistanceRay(
  pose: MobilePose,
  relativeAngleDegrees: number,
  maxRange = DEFAULT_SENSOR_CONFIG.lidarRange,
  dynamicObstacles: CollisionObstacle[] = [],
): RayHit {
  const angle = pose.heading + relativeAngleDegrees * Math.PI / 180
  const dx = Math.sin(angle), dz = Math.cos(angle)
  let nearest = rayWorld(pose.x, pose.z, dx, dz, maxRange) ?? maxRange
  let name: string | null = nearest < maxRange ? 'World boundary' : null
  for (const obstacle of [...COLLISION_OBSTACLES, ...dynamicObstacles]) {
    const distance = rayAabb(pose.x, pose.z, dx, dz, obstacle, maxRange)
    if (distance !== null && distance < nearest) { nearest = distance; name = obstacle.name }
  }
  return { distance: Math.max(0, Math.min(maxRange, nearest)), obstacle: name }
}

export function scanLidar(pose: MobilePose, config: SensorConfig = DEFAULT_SENSOR_CONFIG, dynamicObstacles: CollisionObstacle[] = []): LidarReading[] {
  const beams = Math.max(1, Math.min(720, Math.floor(config.lidarBeams)))
  return Array.from({ length: beams }, (_, index) => {
    const angle = index * 360 / beams
    const hit = castDistanceRay(pose, angle, config.lidarRange, dynamicObstacles)
    return { angle, distance: hit.distance, hit: hit.obstacle !== null, obstacle: hit.obstacle }
  })
}

export function readUltrasonic(pose: MobilePose, config: SensorConfig = DEFAULT_SENSOR_CONFIG, dynamicObstacles: CollisionObstacle[] = []): number {
  const samples = [-config.ultrasonicHalfAngleDegrees, -config.ultrasonicHalfAngleDegrees / 2, 0, config.ultrasonicHalfAngleDegrees / 2, config.ultrasonicHalfAngleDegrees]
  return Math.min(...samples.map(angle => castDistanceRay(pose, angle, config.ultrasonicRange, dynamicObstacles).distance))
}
