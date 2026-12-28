import loadMujoco from '@mujoco/mujoco'

export type PhysicsPose = { x: number; z: number; heading: number }
export type PhysicsTelemetry = { time: number; contacts: number; height: number; leftWheelSpeed: number; rightWheelSpeed: number }

const MOBILE_MJCF = `
<mujoco model="ZEMA differential drive robot">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="0.002" gravity="0 0 -9.81" integrator="implicitfast" solver="Newton" iterations="60"/>
  <default>
    <joint damping="0.02" armature="0.002"/>
    <geom condim="3" friction="1.2 0.02 0.002" solref="0.008 1" solimp="0.95 0.99 0.001"/>
    <motor ctrllimited="true" ctrlrange="-2 2"/>
  </default>
  <worldbody>
    <light pos="0 0 4" dir="0 0 -1" diffuse="0.8 0.8 0.8"/>
    <geom name="ground" type="plane" size="5 5 0.1" rgba="0.16 0.21 0.26 1"/>
    <geom name="north_wall" type="box" pos="0 2.1 0.25" size="2.1 0.05 0.25" rgba="0.35 0.42 0.48 1"/>
    <geom name="south_wall" type="box" pos="0 -2.1 0.25" size="2.1 0.05 0.25" rgba="0.35 0.42 0.48 1"/>
    <geom name="east_wall" type="box" pos="2.1 0 0.25" size="0.05 2.1 0.25" rgba="0.35 0.42 0.48 1"/>
    <geom name="west_wall" type="box" pos="-2.1 0 0.25" size="0.05 2.1 0.25" rgba="0.35 0.42 0.48 1"/>
    <body name="mobile_base" pos="0 0 0.145">
      <freejoint name="base_free"/>
      <geom name="chassis" type="box" size="0.19 0.24 0.075" mass="7" rgba="0.12 0.34 0.43 1"/>
      <geom name="top_cover" type="box" pos="0 0 0.082" size="0.13 0.15 0.012" mass="0.3" rgba="0.65 0.72 0.77 1"/>
      <body name="left_wheel" pos="-0.205 0 -0.055">
        <joint name="left_wheel_joint" type="hinge" axis="1 0 0" damping="0.04" armature="0.01"/>
        <geom name="left_tire" type="cylinder" size="0.085 0.035" euler="0 90 0" mass="0.65" rgba="0.07 0.09 0.11 1"/>
      </body>
      <body name="right_wheel" pos="0.205 0 -0.055">
        <joint name="right_wheel_joint" type="hinge" axis="1 0 0" damping="0.04" armature="0.01"/>
        <geom name="right_tire" type="cylinder" size="0.085 0.035" euler="0 90 0" mass="0.65" rgba="0.07 0.09 0.11 1"/>
      </body>
      <geom name="front_caster" type="sphere" pos="0 0.19 -0.105" size="0.035" mass="0.12" rgba="0.45 0.52 0.57 1"/>
      <geom name="rear_caster" type="sphere" pos="0 -0.19 -0.105" size="0.035" mass="0.12" rgba="0.45 0.52 0.57 1"/>
    </body>
    <geom name="obstacle_a" type="box" pos="0.85 0.65 0.18" size="0.225 0.225 0.18" rgba="0.55 0.38 0.22 1"/>
    <geom name="obstacle_b" type="box" pos="-0.9 -0.55 0.18" size="0.3 0.175 0.18" rgba="0.34 0.44 0.53 1"/>
    <geom name="obstacle_c" type="box" pos="0.15 -1.05 0.18" size="0.425 0.14 0.18" rgba="0.34 0.44 0.53 1"/>
  </worldbody>
  <actuator>
    <motor name="left_drive_motor" joint="left_wheel_joint" gear="1"/>
    <motor name="right_drive_motor" joint="right_wheel_joint" gear="1"/>
  </actuator>
</mujoco>`

export class ZemaMuJoCoMobile {
  private mujoco: any
  private model: any
  private data: any
  private disposed = false
  private targetLeft = 0
  private targetRight = 0
  private readonly wheelRadius = 0.085
  private readonly halfTrack = 0.205

  private constructor(mujoco: any, model: any, data: any) {
    this.mujoco = mujoco
    this.model = model
    this.data = data
  }

  static async create(): Promise<ZemaMuJoCoMobile> {
    const mujoco = await loadMujoco()
    const model = mujoco.MjModel.from_xml_string(MOBILE_MJCF)
    if (!model) throw new Error('MuJoCo could not compile the mobile robot MJCF model.')
    try {
      const data = new mujoco.MjData(model)
      mujoco.mj_forward(model, data)
      return new ZemaMuJoCoMobile(mujoco, model, data)
    } catch (error) {
      model.delete()
      throw error
    }
  }

  setWheelSpeeds(leftRadPerSecond: number, rightRadPerSecond: number) {
    this.targetLeft = Math.max(-8, Math.min(8, Number(leftRadPerSecond) || 0))
    this.targetRight = Math.max(-8, Math.min(8, Number(rightRadPerSecond) || 0))
  }

  step(realDeltaSeconds: number): { pose: PhysicsPose; telemetry: PhysicsTelemetry } {
    if (this.disposed) throw new Error('MuJoCo simulation has been disposed.')
    const dt = Math.max(0, Math.min(0.05, realDeltaSeconds))
    const maxSteps = 30
    let remaining = dt
    let steps = 0
    while (remaining > 1e-8 && steps < maxSteps) {
      const h = Math.min(remaining, Number(this.model.opt.timestep))
      // Torque-limited wheel-speed servos. MuJoCo resolves inertia, gravity,
      // friction, ground contact and collisions for every integration step.
      const qvel = this.data.qvel as Float64Array
      const leftTorque = Math.max(-2, Math.min(2, 0.75 * (this.targetLeft - qvel[6])))
      const rightTorque = Math.max(-2, Math.min(2, 0.75 * (this.targetRight - qvel[7])))
      this.data.ctrl[0] = leftTorque
      this.data.ctrl[1] = rightTorque
      const substeps = Math.max(1, Math.round(h / Number(this.model.opt.timestep)))
      for (let i = 0; i < substeps; i++) this.mujoco.mj_step(this.model, this.data)
      remaining -= h
      steps++
    }
    const q = this.data.qpos as Float64Array
    const w = q[3], x = q[4], y = q[5], z = q[6]
    const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))
    return {
      pose: { x: q[0], z: q[1], heading: -yaw },
      telemetry: {
        time: Number(this.data.time),
        contacts: Number(this.data.ncon),
        height: q[2],
        leftWheelSpeed: Number(qvel[6]),
        rightWheelSpeed: Number(qvel[7]),
      },
    }
  }

  reset() {
    this.mujoco.mj_resetData(this.model, this.data)
    this.mujoco.mj_forward(this.model, this.data)
    this.targetLeft = 0
    this.targetRight = 0
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.data?.delete()
    this.model?.delete()
  }
}
