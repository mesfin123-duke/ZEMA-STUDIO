import { calculateUR5 } from './ur5Kinematics'

export type IKResult = {
  joints: number[]
  converged: boolean
  error: number
  iterations: number
}

type Point = { x: number; y: number; z: number }

function solve3x3(matrix: number[][], vector: number[]) {
  const a = matrix.map((row, i) => [...row, vector[i]])
  for (let col = 0; col < 3; col += 1) {
    let pivot = col
    for (let row = col + 1; row < 3; row += 1) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    }
    if (Math.abs(a[pivot][col]) < 1e-12) return [0, 0, 0]
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = col; j < 4; j += 1) a[col][j] /= divisor
    for (let row = 0; row < 3; row += 1) {
      if (row === col) continue
      const factor = a[row][col]
      for (let j = col; j < 4; j += 1) a[row][j] -= factor * a[col][j]
    }
  }
  return [a[0][3], a[1][3], a[2][3]]
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

/**
 * Damped-least-squares position IK for the six-axis UR5.
 * Position-only IK intentionally leaves tool orientation unconstrained.
 */
export function solveUR5PositionIK(
  target: Point,
  startingJoints: number[],
  options: { maxIterations?: number; tolerance?: number; damping?: number } = {},
): IKResult {
  const maxIterations = options.maxIterations ?? 180
  const tolerance = options.tolerance ?? 0.004
  const damping = options.damping ?? 0.055
  const step = 0.0005
  const joints = Array.from({ length: 6 }, (_, i) => startingJoints[i] ?? 0)
  let error = Number.POSITIVE_INFINITY
  let iterations = 0

  for (; iterations < maxIterations; iterations += 1) {
    const current = calculateUR5(joints).endEffector
    const currentPoint = { x: current.x, y: current.y, z: current.z }
    const delta = [target.x - currentPoint.x, target.y - currentPoint.y, target.z - currentPoint.z]
    error = Math.hypot(...delta)
    if (error <= tolerance) break

    const jacobian = Array.from({ length: 3 }, () => Array(6).fill(0))
    for (let joint = 0; joint < 6; joint += 1) {
      const perturbed = [...joints]
      perturbed[joint] += step * (180 / Math.PI)
      const next = calculateUR5(perturbed).endEffector
      jacobian[0][joint] = (next.x - currentPoint.x) / step
      jacobian[1][joint] = (next.y - currentPoint.y) / step
      jacobian[2][joint] = (next.z - currentPoint.z) / step
    }

    const normal = Array.from({ length: 3 }, (_, row) =>
      Array.from({ length: 3 }, (_, col) => {
        let value = 0
        for (let joint = 0; joint < 6; joint += 1) value += jacobian[row][joint] * jacobian[col][joint]
        return value + (row === col ? damping * damping : 0)
      }),
    )
    const correction = solve3x3(normal, delta)
    for (let joint = 0; joint < 6; joint += 1) {
      let change = 0
      for (let axis = 0; axis < 3; axis += 1) change += jacobian[axis][joint] * correction[axis]
      const boundedChange = Math.max(-0.15, Math.min(0.15, change))
      joints[joint] += boundedChange * (180 / Math.PI)
      joints[joint] = Math.max(-360, Math.min(360, joints[joint]))
    }
  }

  const finalPoint = calculateUR5(joints).endEffector
  error = distance(finalPoint, target)
  return { joints, converged: error <= tolerance, error, iterations }
}
