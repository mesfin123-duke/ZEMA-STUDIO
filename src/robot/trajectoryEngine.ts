export type JointTrajectory = {
  start: number[]
  target: number[]
  duration: number
  velocityLimits: number[]
  accelerationLimits: number[]
}

export type TrajectorySample = { positions: number[]; velocities: number[]; accelerations: number[]; progress: number }

export const DEFAULT_UR5_VELOCITY_LIMITS = [90, 90, 90, 120, 120, 120]
export const DEFAULT_UR5_ACCELERATION_LIMITS = [180, 180, 180, 240, 240, 240]

export function planJointTrajectory(
  start: number[],
  target: number[],
  jointLimits: [number, number][],
  velocityLimits = DEFAULT_UR5_VELOCITY_LIMITS,
  accelerationLimits = DEFAULT_UR5_ACCELERATION_LIMITS,
): JointTrajectory {
  if (!start.length || start.length !== target.length || start.length !== jointLimits.length) {
    throw new Error('Trajectory dimension mismatch: start, target and joint limits must have the same non-zero length.')
  }
  if (velocityLimits.length !== start.length || accelerationLimits.length !== start.length) {
    throw new Error('Every joint needs a velocity and acceleration limit.')
  }
  target.forEach((value, i) => {
    if (!Number.isFinite(value) || !Number.isFinite(start[i])) throw new Error(`J${i + 1}: joint values must be finite.`)
    const [lower, upper] = jointLimits[i]
    if (value < lower || value > upper) throw new Error(`J${i + 1}: target ${value.toFixed(1)}° is outside [${lower}°, ${upper}°].`)
    if (!(velocityLimits[i] > 0) || !(accelerationLimits[i] > 0)) throw new Error(`J${i + 1}: velocity and acceleration limits must be positive.`)
  })
  // Quintic time scaling has peak normalized velocity 1.875 and peak
  // normalized acceleration approximately 5.774.
  let duration = 0.25
  for (let i = 0; i < start.length; i++) {
    const distance = Math.abs(target[i] - start[i])
    duration = Math.max(duration, 1.875 * distance / velocityLimits[i])
    duration = Math.max(duration, Math.sqrt(5.774 * distance / accelerationLimits[i]))
  }
  return { start: [...start], target: [...target], duration, velocityLimits: [...velocityLimits], accelerationLimits: [...accelerationLimits] }
}

export function sampleJointTrajectory(trajectory: JointTrajectory, elapsed: number): TrajectorySample {
  const u = Math.max(0, Math.min(1, elapsed / trajectory.duration))
  const s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5
  const ds = (30 * u ** 2 - 60 * u ** 3 + 30 * u ** 4) / trajectory.duration
  const dds = (60 * u - 180 * u ** 2 + 120 * u ** 3) / (trajectory.duration ** 2)
  const positions = trajectory.start.map((value, i) => value + (trajectory.target[i] - value) * s)
  const velocities = trajectory.start.map((value, i) => (trajectory.target[i] - value) * ds)
  const accelerations = trajectory.start.map((value, i) => (trajectory.target[i] - value) * dds)
  return { positions, velocities, accelerations, progress: u }
}
