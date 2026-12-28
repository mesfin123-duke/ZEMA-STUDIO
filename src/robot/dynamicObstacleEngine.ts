import type { CollisionObstacle } from './collisionEngine'

export type DynamicObstacle = CollisionObstacle & {
  dynamic: true
  velocityX: number
  velocityZ: number
}

export function getDynamicObstacles(timeSeconds: number): DynamicObstacle[] {
  const t = Math.max(0, timeSeconds)
  const a = t * 0.55
  const b = t * 0.42 + Math.PI / 3
  return [
    {
      id: 'moving-cart',
      name: 'Moving cart',
      x: -0.35 + 0.62 * Math.sin(a),
      z: 0.92,
      width: 0.34,
      depth: 0.30,
      dynamic: true,
      velocityX: 0.62 * 0.55 * Math.cos(a),
      velocityZ: 0,
    },
    {
      id: 'moving-pallet',
      name: 'Moving pallet',
      x: 0.58,
      z: -0.38 + 0.48 * Math.sin(b),
      width: 0.30,
      depth: 0.34,
      dynamic: true,
      velocityX: 0,
      velocityZ: 0.48 * 0.42 * Math.cos(b),
    },
  ]
}
