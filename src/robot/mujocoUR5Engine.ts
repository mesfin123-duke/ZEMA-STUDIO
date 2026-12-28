import loadMujoco from '@mujoco/mujoco'

export type UR5PhysicsTelemetry = { time: number; contacts: number; jointAngles: number[]; jointVelocities: number[]; actuatorForces: number[] }

const UR5_CB3_MJCF = `
<mujoco model="ZEMA UR5 CB3">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="0.002" gravity="0 0 -9.81" integrator="implicitfast" solver="Newton" iterations="80"/>
  <default>
    <joint limited="true" range="-6.283185 6.283185" damping="1.2" armature="0.08"/>
    <geom condim="3" friction="0.9 0.02 0.002" solref="0.008 1" solimp="0.95 0.99 0.001"/>
    <motor ctrllimited="true" ctrlrange="-120 120"/>
  </default>
  <worldbody>
    <light pos="1 -1 2.5" dir="-0.3 0.2 -1"/>
    <geom name="ground" type="plane" size="3 3 0.1" rgba="0.16 0.21 0.26 1"/>
    <body name="base" pos="0 0 0.12">
      <geom name="base_cylinder" type="cylinder" size="0.12 0.06" mass="4.0" rgba="0.20 0.31 0.38 1"/>
      <body name="shoulder_pan_link" pos="0 0 0.06">
        <joint name="shoulder_pan_joint" type="hinge" axis="0 0 1"/>
        <geom type="cylinder" size="0.085 0.055" pos="0 0 0.015" mass="1.8" rgba="0.15 0.48 0.55 1"/>
        <body name="shoulder_lift_link" pos="0 0 0.04">
          <joint name="shoulder_lift_joint" type="hinge" axis="0 1 0"/>
          <geom type="capsule" fromto="0 0 0 -0.2125 0 0" size="0.075" mass="3.7" rgba="0.72 0.77 0.81 1"/>
          <geom type="sphere" pos="-0.425 0 0" size="0.078" mass="0.5" rgba="0.15 0.48 0.55 1"/>
          <body name="elbow_link" pos="-0.425 0 0">
            <joint name="elbow_joint" type="hinge" axis="0 1 0"/>
            <geom type="capsule" fromto="0 0 0 -0.196125 0 0" size="0.060" mass="2.6" rgba="0.72 0.77 0.81 1"/>
            <body name="wrist_1_link" pos="-0.39225 0 0">
              <joint name="wrist_1_joint" type="hinge" axis="0 1 0"/>
              <geom type="cylinder" size="0.052 0.055" euler="0 90 0" mass="1.2" rgba="0.15 0.48 0.55 1"/>
              <body name="wrist_2_link" pos="0 0 0.10915">
                <joint name="wrist_2_joint" type="hinge" axis="0 0 1"/>
                <geom type="cylinder" size="0.047 0.045" euler="0 90 0" mass="0.9" rgba="0.72 0.77 0.81 1"/>
                <body name="wrist_3_link" pos="0 0 0.09465">
                  <joint name="wrist_3_joint" type="hinge" axis="0 1 0"/>
                  <geom type="cylinder" size="0.041 0.041" euler="0 90 0" mass="0.65" rgba="0.15 0.48 0.55 1"/>
                  <geom name="tool_flange" type="cylinder" size="0.038 0.025" pos="0 0 0.04115" mass="0.25" rgba="0.85 0.57 0.20 1"/>
                </body>
              </body>
            </body>
          </body>
        </body>
      </body>
    </body>
  </worldbody>
  <actuator>
    <motor name="motor_j1" joint="shoulder_pan_joint"/>
    <motor name="motor_j2" joint="shoulder_lift_joint"/>
    <motor name="motor_j3" joint="elbow_joint"/>
    <motor name="motor_j4" joint="wrist_1_joint"/>
    <motor name="motor_j5" joint="wrist_2_joint"/>
    <motor name="motor_j6" joint="wrist_3_joint"/>
  </actuator>
</mujoco>`

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export class ZemaMuJoCoUR5 {
  private mujoco: any
  private model: any
  private data: any
  private target: number[]
  private accumulator = 0
  private disposed = false
  private constructor(m: any, model: any, data: any, initial: number[]) { this.mujoco=m; this.model=model; this.data=data; this.target=initial.map(v=>v*Math.PI/180) }
  static async create(initialDegrees: number[]) {
    const mujoco = await loadMujoco()
    const model = mujoco.MjModel.from_xml_string(UR5_CB3_MJCF)
    if (!model) throw new Error('MuJoCo could not compile the UR5 CB3 MJCF model.')
    try {
      const data = new mujoco.MjData(model)
      const engine = new ZemaMuJoCoUR5(mujoco, model, data, initialDegrees)
      engine.reset(initialDegrees)
      return engine
    } catch (error) { model.delete(); throw error }
  }
  setTargets(degrees: number[]) { this.target = Array.from({length:6},(_,i)=>clamp(Number(degrees[i] ?? 0)*Math.PI/180,-2*Math.PI,2*Math.PI)) }
  step(delta: number): { joints: number[]; telemetry: UR5PhysicsTelemetry } {
    if (this.disposed) throw new Error('MuJoCo UR5 simulation has been disposed.')
    this.accumulator += clamp(delta,0,0.05)
    const dt = Number(this.model.opt.timestep)
    let count=0
    while(this.accumulator>=dt && count<25) {
      const q=this.data.qpos as Float64Array
      const v=this.data.qvel as Float64Array
      for(let i=0;i<6;i++) this.data.ctrl[i]=clamp(55*(this.target[i]-q[i])-8*v[i],-120,120)
      this.mujoco.mj_step(this.model,this.data)
      this.accumulator-=dt; count++
    }
    const q=this.data.qpos as Float64Array, v=this.data.qvel as Float64Array, f=this.data.actuator_force as Float64Array
    return { joints:Array.from({length:6},(_,i)=>q[i]*180/Math.PI), telemetry:{time:Number(this.data.time),contacts:Number(this.data.ncon),jointAngles:Array.from({length:6},(_,i)=>q[i]*180/Math.PI),jointVelocities:Array.from({length:6},(_,i)=>v[i]*180/Math.PI),actuatorForces:Array.from({length:6},(_,i)=>f[i])} }
  }
  reset(degrees: number[]) {
    this.mujoco.mj_resetData(this.model,this.data)
    this.target=Array.from({length:6},(_,i)=>clamp(Number(degrees[i]??0)*Math.PI/180,-2*Math.PI,2*Math.PI))
    const q=this.data.qpos as Float64Array
    for(let i=0;i<6;i++) q[i]=this.target[i]
    this.accumulator=0
    this.mujoco.mj_forward(this.model,this.data)
  }
  dispose() { if(this.disposed)return; this.disposed=true; this.data?.delete(); this.model?.delete() }
}
