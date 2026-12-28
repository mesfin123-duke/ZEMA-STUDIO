export type MobilePose = { x: number; z: number; heading: number }
export type WheelCommand = { left: number; right: number }
export const MOBILE_ROBOT = { wheelRadius: 0.05, trackWidth: 0.31, maxWheelSpeed: 8 } as const
export function integrateDifferentialDrive(pose: MobilePose, command: WheelCommand, dt: number): MobilePose {
  const left = Math.max(-MOBILE_ROBOT.maxWheelSpeed, Math.min(MOBILE_ROBOT.maxWheelSpeed, command.left))
  const right = Math.max(-MOBILE_ROBOT.maxWheelSpeed, Math.min(MOBILE_ROBOT.maxWheelSpeed, command.right))
  const velocity = MOBILE_ROBOT.wheelRadius * (right + left) / 2
  const angularVelocity = MOBILE_ROBOT.wheelRadius * (right - left) / MOBILE_ROBOT.trackWidth
  const headingMid = pose.heading + angularVelocity * dt / 2
  return { x: pose.x + velocity * Math.sin(headingMid) * dt, z: pose.z + velocity * Math.cos(headingMid) * dt, heading: pose.heading + angularVelocity * dt }
}
export function resetMobilePose(): MobilePose { return { x: 0, z: 0, heading: 0 } }
