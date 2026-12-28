import loadMujoco from '@mujoco/mujoco'
import { WORKCELL_COLLIDERS } from './workcellGeometry'

export type UR5PhysicsTelemetry = {
  time: number
  contacts: number
  jointAngles: number[]
  jointVelocities: number[]
  actuatorForces: number[]
  gripperOpening: number
  gripperForces: number[]
  objectPosition: [number, number, number]
  toolForce: [number, number, number]
  toolTorque: [number, number, number]
  leftPadForce: number
  rightPadForce: number
  graspQuality: number
  graspStatus: 'NO_CONTACT' | 'SINGLE_CONTACT' | 'UNBALANCED' | 'STABLE_GRASP'
  graspStableSeconds: number
  safetyState: 'NORMAL' | 'PROTECTIVE_STOP' | 'EMERGENCY_STOP'
  safetyReason: string
  peakJointSpeed: number
  peakJointTorque: number
  toolForceMagnitude: number
  toolTorqueMagnitude: number
  selfCollisionCount: number
  environmentCollisionCount: number
  workcellCollisionCount: number
  objectCollisionCount: number
  intendedGraspContacts: number
  collisionEvents: Array<{kind:string;geomA:string;geomB:string;penetration:number}>
  conveyorPackagePosition: [number,number,number]
  conveyorRunning: boolean
  conveyorSpeed: number
  opticalInfeed: boolean
  opticalPickup: boolean
  opticalExit: boolean
  productionAuto: boolean
  packagesDetected: number
  packagesCompleted: number
  activePackageId: number
  sortBinA: number
  sortBinB: number
  cycleTime: number
  lastCycleTime: number
  sortingDestination: 'A' | 'B'
}

const UR5_CB3_MJCF = `
<mujoco model="ZEMA UR5 CB3 DH-aligned industrial arm">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="0.002" gravity="0 0 -9.81" integrator="implicitfast" solver="Newton" iterations="100" tolerance="1e-9" filterparent="1"/>
  <default>
    <joint limited="true" range="-6.283185 6.283185" damping="1.6" armature="0.08"/>
    <geom condim="3" friction="1.1 0.04 0.004" solref="0.006 1" solimp="0.95 0.99 0.001"/>
    <motor ctrllimited="true" ctrlrange="-120 120"/>
  </default>
  <worldbody>
    <light pos="1 -1 2.5" dir="-0.3 0.2 -1"/>
    <geom name="ground" type="plane" size="3 3 0.1" rgba="0.16 0.21 0.26 1"/>
    ${WORKCELL_COLLIDERS.map(item => `<geom name="workcell_${item.id.replace(/-/g,'_')}" type="box" pos="${item.x} ${-item.z} ${item.height/2}" size="${item.width/2} ${item.depth/2} ${item.height/2}" mass="0" rgba="0.35 0.42 0.48 1" friction="1.2 0.05 0.005"/>`).join('\n    ')}
    <!-- DH base frame is 120 mm above the floor; joint 1 rotates about local Z. -->
    <body name="base" pos="0 0 0.12">
      <geom name="base_cylinder" type="cylinder" pos="0 0 -0.06" size="0.12 0.06" mass="4.0" rgba="0.20 0.31 0.38 1"/>
      <body name="shoulder_pan_link">
        <joint name="shoulder_pan_joint" type="hinge" axis="0 0 1"/>
        <geom name="shoulder_pan_geom" type="cylinder" size="0.085 0.055" mass="1.8" rgba="0.15 0.48 0.55 1"/>
        <!-- A1: d1=0.089159 m, alpha1=+90 degrees. -->
        <body name="shoulder_lift_link" pos="0 0 0.089159" quat="0.70710678 0.70710678 0 0">
          <joint name="shoulder_lift_joint" type="hinge" axis="0 0 1"/>
          <geom name="shoulder_lift_geom" type="capsule" fromto="0 0 0 -0.425 0 0" size="0.075" mass="3.7" rgba="0.82 0.85 0.87 1"/>
          <geom name="shoulder_lift_tip_geom" type="sphere" pos="-0.425 0 0" size="0.078" mass="0.5" rgba="0.15 0.48 0.55 1"/>
          <!-- A2: a2=-0.425 m, alpha2=0. -->
          <body name="elbow_link" pos="-0.425 0 0">
            <joint name="elbow_joint" type="hinge" axis="0 0 1"/>
            <geom name="elbow_geom" type="capsule" fromto="0 0 0 -0.39225 0 0" size="0.060" mass="2.6" rgba="0.82 0.85 0.87 1"/>
            <!-- A3: a3=-0.39225 m, alpha3=0. -->
            <body name="wrist_1_link" pos="-0.39225 0 0">
              <joint name="wrist_1_joint" type="hinge" axis="0 0 1"/>
              <geom name="wrist_1_geom" type="cylinder" size="0.052 0.055" mass="1.2" rgba="0.15 0.48 0.55 1"/>
              <!-- A4: d4=0.10915 m, alpha4=+90 degrees. -->
              <body name="wrist_2_link" pos="0 0 0.10915" quat="0.70710678 0.70710678 0 0">
                <joint name="wrist_2_joint" type="hinge" axis="0 0 1"/>
                <geom name="wrist_2_geom" type="cylinder" size="0.047 0.045" mass="0.9" rgba="0.82 0.85 0.87 1"/>
                <!-- A5: d5=0.09465 m, alpha5=-90 degrees. -->
                <body name="wrist_3_link" pos="0 0 0.09465" quat="0.70710678 -0.70710678 0 0">
                  <joint name="wrist_3_joint" type="hinge" axis="0 0 1"/>
                  <geom name="wrist_3_geom" type="cylinder" size="0.041 0.041" mass="0.65" rgba="0.15 0.48 0.55 1"/>
                  <!-- A6: d6=0.0823 m; flange and tool are mounted at this frame. -->
                  <body name="tool_flange_link" pos="0 0 0.0823">
                    <geom name="tool_flange" type="cylinder" pos="0 0 0.012" size="0.038 0.012" mass="0.25" rgba="0.85 0.57 0.20 1"/>
                    <geom name="tool_adapter" type="cylinder" pos="0 0 0.044" size="0.044 0.009" mass="0.04" rgba="0.58 0.66 0.71 1"/>
                    <body name="gripper_mount" pos="0 0 0.079" quat="0.70710678 0 0.70710678 0">
                      <geom name="gripper_palm" type="box" size="0.058 0.046 0.029" mass="0.18" rgba="0.18 0.34 0.42 1"/>
                      <geom name="gripper_cover" type="box" pos="0 0 0.032" size="0.043 0.034 0.006" mass="0.02" rgba="0.08 0.66 0.56 1"/>
                      <site name="tool_ft_site" pos="0 0 0.018" size="0.006" rgba="0.2 0.9 0.7 0.3"/>
                      <!-- Closed jaw centres at +/-12 mm; 40 mm slide opens each jaw outward. -->
                      <body name="left_finger" pos="-0.012 0 -0.064">
                        <joint name="left_finger_slide" type="slide" axis="-1 0 0" range="0 0.04" damping="3" armature="0.01"/>
                        <geom name="left_finger_geom" type="box" size="0.009 0.016 0.0525" mass="0.09" rgba="0.72 0.78 0.82 1"/>
                        <geom name="left_finger_pad" type="box" pos="0.006 0 0.046" size="0.004 0.016 0.018" mass="0.015" friction="2.0 0.08 0.01" rgba="0.12 0.72 0.62 1"/>
                        <site name="left_pad_site" pos="0.006 0 0.046" size="0.006"/>
                      </body>
                      <body name="right_finger" pos="0.012 0 -0.064">
                        <joint name="right_finger_slide" type="slide" axis="1 0 0" range="0 0.04" damping="3" armature="0.01"/>
                        <geom name="right_finger_geom" type="box" size="0.009 0.016 0.0525" mass="0.09" rgba="0.72 0.78 0.82 1"/>
                        <geom name="right_finger_pad" type="box" pos="-0.006 0 0.046" size="0.004 0.016 0.018" mass="0.015" friction="2.0 0.08 0.01" rgba="0.12 0.72 0.62 1"/>
                        <site name="right_pad_site" pos="-0.006 0 0.046" size="0.006"/>
                      </body>
                    </body>
                  </body>
                </body>
              </body>
            </body>
          </body>
        </body>
      </body>
    </body>
    <body name="conveyor_package" pos="-0.58 -0.72 0.245">
      <freejoint name="conveyor_package_free"/>
      <geom name="conveyor_package_geom" type="box" size="0.055 0.055 0.045" mass="0.25" friction="1.8 0.08 0.01" rgba="0.91 0.48 0.16 1"/>
    </body>
  </worldbody>
  <actuator>
    <motor name="motor_j1" joint="shoulder_pan_joint"/>
    <motor name="motor_j2" joint="shoulder_lift_joint"/>
    <motor name="motor_j3" joint="elbow_joint"/>
    <motor name="motor_j4" joint="wrist_1_joint"/>
    <motor name="motor_j5" joint="wrist_2_joint"/>
    <motor name="motor_j6" joint="wrist_3_joint"/>
    <position name="left_finger_servo" joint="left_finger_slide" kp="220" kv="18" ctrllimited="true" ctrlrange="0 0.04" forcelimited="true" forcerange="-35 35"/>
    <position name="right_finger_servo" joint="right_finger_slide" kp="220" kv="18" ctrllimited="true" ctrlrange="0 0.04" forcelimited="true" forcerange="-35 35"/>
  </actuator>
  <sensor>
    <force name="tool_force_sensor" site="tool_ft_site"/>
    <torque name="tool_torque_sensor" site="tool_ft_site"/>
    <touch name="left_pad_touch" site="left_pad_site"/>
    <touch name="right_pad_touch" site="right_pad_site"/>
  </sensor>
</mujoco>`

const ROBOT_GEOM_NAMES = ['base_cylinder','shoulder_pan_geom','shoulder_lift_geom','shoulder_lift_tip_geom','elbow_geom','wrist_1_geom','wrist_2_geom','wrist_3_geom','tool_flange','tool_adapter','gripper_palm','gripper_cover','left_finger_geom','left_finger_pad','right_finger_geom','right_finger_pad']
const GRIPPER_PAD_GEOMS = new Set(['left_finger_pad','right_finger_pad'])
const WORKCELL_GEOM_NAMES = WORKCELL_COLLIDERS.map(item => 'workcell_' + item.id.replace(/-/g,'_'))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export class ZemaMuJoCoUR5 {
  private mujoco: any
  private model: any
  private data: any
  private target: number[]
  private gripperTarget = 0.04
  private accumulator = 0
  private disposed = false
  private graspStableSeconds = 0
  private safetyState: 'NORMAL' | 'PROTECTIVE_STOP' | 'EMERGENCY_STOP' = 'NORMAL'
  private safetyReason = ''
  private geomNames = new Map<number,string>()
  private groundGeomId = -1
  private objectGeomId = -1
  private objectBodyId = -1
  private workcellGeomIds = new Set<number>()
  private conveyorPackageGeomId = -1
  private conveyorPackageQposAdr = -1
  private conveyorPackageDofAdr = -1
  private conveyorRunning = false
  private conveyorSpeed = 0.12
  private productionAuto = false
  private stationLatched = false
  private opticalInfeed = false
  private opticalPickup = false
  private opticalExit = false
  private packagesDetected = 0
  private packagesCompleted = 0
  private activePackageId = 0
  private nextPackageId = 1
  private sortBinA = 0
  private sortBinB = 0
  private sortingDestination: 'A' | 'B' = 'A'
  private packageCycleStart = 0
  private lastCycleTime = 0
  private safetyLimits = { toolForce: 150, toolTorque: 25, jointTorque: 110, jointSpeed: 220, gripperForce: 32, contactPairs: 14 }
  private constructor(m: any, model: any, data: any, initial: number[]) {
    this.mujoco=m; this.model=model; this.data=data
    const resolveGeomId=(name:string):number=>Number(this.mujoco.mj_name2id(this.model,this.mujoco.mjtObj.mjOBJ_GEOM.value,name))
    for(const name of ROBOT_GEOM_NAMES){const id=resolveGeomId(name);if(id>=0)this.geomNames.set(id,name)}
    this.groundGeomId=resolveGeomId('ground')
    this.conveyorPackageGeomId=resolveGeomId('conveyor_package_geom')
    // The conveyor package is the single physical object used for detection,
    // finger contact, grasp validation, lifting and placement.
    this.objectGeomId=this.conveyorPackageGeomId
    this.objectBodyId=Number(this.mujoco.mj_name2id(this.model,this.mujoco.mjtObj.mjOBJ_BODY.value,'conveyor_package'))
    const packageJointId=Number(this.mujoco.mj_name2id(this.model,this.mujoco.mjtObj.mjOBJ_JOINT.value,'conveyor_package_free'))
    if(packageJointId<0)throw new Error('MuJoCo conveyor package free joint was not found.')
    this.conveyorPackageQposAdr=Number(this.model.jnt_qposadr[packageJointId])
    this.conveyorPackageDofAdr=Number(this.model.jnt_dofadr[packageJointId])
    for(const name of WORKCELL_GEOM_NAMES){const id=resolveGeomId(name);if(id>=0){this.workcellGeomIds.add(id);this.geomNames.set(id,name)}}
    this.target=initial.map(v=>v*Math.PI/180)
  }
  static async create(initialDegrees: number[]) {
    const mujoco = await loadMujoco()
    const model = mujoco.MjModel.from_xml_string(UR5_CB3_MJCF)
    if (!model) throw new Error('MuJoCo could not compile the UR5 CB3 gripper model.')
    try {
      const data = new mujoco.MjData(model)
      const engine = new ZemaMuJoCoUR5(mujoco, model, data, initialDegrees)
      engine.reset(initialDegrees)
      return engine
    } catch (error) { model.delete(); throw error }
  }
  setTargets(degrees: number[]) {
    this.target = Array.from({length:6},(_,i)=>clamp(Number(degrees[i] ?? 0)*Math.PI/180,-2*Math.PI,2*Math.PI))
  }
  setGripperOpening(opening: number) { this.gripperTarget = clamp(Number(opening),0,1)*0.04 }
  setConveyorRunning(running: boolean) { this.conveyorRunning = Boolean(running) }
  setConveyorSpeed(speed: number) { this.conveyorSpeed = clamp(Number(speed),0.02,0.30) }
  startProduction() { this.productionAuto = true; this.stationLatched = false; this.conveyorRunning = true }
  resumeProduction() { this.stationLatched = true; this.conveyorRunning = true }
  finishProduction(destination: 'A' | 'B' = 'A') {
    if (this.activePackageId <= 0) return false
    this.sortingDestination = destination
    this.packagesCompleted++
    if (destination === 'A') this.sortBinA++; else this.sortBinB++
    this.lastCycleTime = Math.max(0, Number(this.data.time) - this.packageCycleStart)
    this.activePackageId = 0
    this.stationLatched = true
    return true
  }
  completeProduction(destination: 'A' | 'B' = 'A') {
    if (this.activePackageId <= 0 || !this.opticalPickup) return false
    this.sortingDestination = destination
    this.packagesCompleted++
    if (destination === 'A') this.sortBinA++; else this.sortBinB++
    this.lastCycleTime = Math.max(0, Number(this.data.time) - this.packageCycleStart)
    this.activePackageId = 0
    this.stationLatched = true
    this.conveyorRunning = true
    return true
  }
  step(delta: number): { joints: number[]; telemetry: UR5PhysicsTelemetry } {
    if (this.disposed) throw new Error('MuJoCo UR5 simulation has been disposed.')
    this.accumulator += clamp(delta,0,0.05)
    const dt = Number(this.model.opt.timestep)
    let count=0
    while(this.accumulator>=dt && count<25) {
      const q=this.data.qpos as Float64Array
      const v=this.data.qvel as Float64Array
      for(let i=0;i<6;i++) this.data.ctrl[i]=this.safetyState==='NORMAL'?clamp(55*(this.target[i]-q[i])-8*v[i],-120,120):0
      const packageHeight=Number(q[this.conveyorPackageQposAdr+2]??0)
      const packageXBefore = Number(q[this.conveyorPackageQposAdr] ?? -0.58)
      const atPickupBefore = Math.abs(packageXBefore - (-0.15)) <= 0.055
      if (this.productionAuto && atPickupBefore && !this.stationLatched) {
        this.stationLatched = true
        this.conveyorRunning = false
      }
      v[this.conveyorPackageDofAdr]=this.conveyorRunning&&packageHeight<0.45?this.conveyorSpeed:0
      this.data.ctrl[6]=this.gripperTarget
      this.data.ctrl[7]=this.gripperTarget
      this.mujoco.mj_step(this.model,this.data)
      const packageState=this.data.qpos as Float64Array
      if(this.conveyorRunning&&packageState[this.conveyorPackageQposAdr]>0.12&&packageState[this.conveyorPackageQposAdr+2]<0.45){
        packageState[this.conveyorPackageQposAdr]=-0.58
        packageState[this.conveyorPackageQposAdr+1]=-0.72
        packageState[this.conveyorPackageQposAdr+2]=0.245
        packageState[this.conveyorPackageQposAdr+3]=1
        packageState[this.conveyorPackageQposAdr+4]=0
        packageState[this.conveyorPackageQposAdr+5]=0
        packageState[this.conveyorPackageQposAdr+6]=0
        for(let axis=0;axis<6;axis++)v[this.conveyorPackageDofAdr+axis]=0
        this.mujoco.mj_forward(this.model,this.data)
      }
      const packageX = Number((this.data.qpos as Float64Array)[this.conveyorPackageQposAdr] ?? -0.58)
      const infeedNow = Math.abs(packageX - (-0.48)) <= 0.055
      const pickupNow = Math.abs(packageX - (-0.15)) <= 0.055
      const exitNow = Math.abs(packageX - 0.06) <= 0.055
      if (infeedNow && !this.opticalInfeed) {
        this.packagesDetected++
        this.activePackageId = this.nextPackageId++
        this.packageCycleStart = Number(this.data.time)
      }
      if (!pickupNow) this.stationLatched = false
      this.opticalInfeed = infeedNow
      this.opticalPickup = pickupNow
      this.opticalExit = exitNow
      this.accumulator-=dt; count++
    }
    const q=this.data.qpos as Float64Array, v=this.data.qvel as Float64Array, f=this.data.actuator_force as Float64Array
    // Resolve free-body positions from named MuJoCo body/joint addresses; MuJoCo is Z-up.
    const xpos=this.data.xpos as Float64Array
    const sensor=this.data.sensordata as Float64Array
    const toolForce:[number,number,number]=[Number(sensor[0]??0),Number(sensor[1]??0),Number(sensor[2]??0)]
    const toolTorque:[number,number,number]=[Number(sensor[3]??0),Number(sensor[4]??0),Number(sensor[5]??0)]
    const leftPadForce=Math.abs(Number(sensor[6]??0)), rightPadForce=Math.abs(Number(sensor[7]??0))
    const smaller=Math.min(leftPadForce,rightPadForce), larger=Math.max(leftPadForce,rightPadForce)
    const graspQuality=larger>0.2?clamp(smaller/larger,0,1):0
    const bilateral=leftPadForce>0.2&&rightPadForce>0.2
    const balanced=bilateral&&graspQuality>=0.35
    this.graspStableSeconds=balanced?this.graspStableSeconds+count*dt:0
    const graspStatus:UR5PhysicsTelemetry['graspStatus']=!bilateral?(leftPadForce>0.2||rightPadForce>0.2?'SINGLE_CONTACT':'NO_CONTACT'):(balanced&&this.graspStableSeconds>=0.5?'STABLE_GRASP':'UNBALANCED')
    const objectOffset=this.objectBodyId*3
    const objectPosition:[number,number,number]=[Number(xpos[objectOffset]??0),Number(xpos[objectOffset+2]??0),-Number(xpos[objectOffset+1]??0)]
    const packageQ=this.data.qpos as Float64Array
    const conveyorPackagePosition:[number,number,number]=[Number(packageQ[this.conveyorPackageQposAdr]??-0.58),Number(packageQ[this.conveyorPackageQposAdr+2]??0.245),-Number(packageQ[this.conveyorPackageQposAdr+1]??-0.72)]
    const peakJointSpeed=Math.max(...Array.from({length:6},(_,i)=>Math.abs(v[i]*180/Math.PI)))
    const peakJointTorque=Math.max(...Array.from({length:6},(_,i)=>Math.abs(Number(f[i]??0))))
    const toolForceMagnitude=Math.hypot(...toolForce), toolTorqueMagnitude=Math.hypot(...toolTorque)
    const collisionEvents:Array<{kind:string;geomA:string;geomB:string;penetration:number}>=[]
    let selfCollisionCount=0,environmentCollisionCount=0,workcellCollisionCount=0,objectCollisionCount=0,intendedGraspContacts=0
    const contactVector=this.data.contact
    try {
      for(let i=0;i<contactVector.size();i++){
        const contact=contactVector.get(i)
        if(!contact)continue
        const idA=Number(contact.geom1 ?? contact.geom?.[0] ?? -1)
        const idB=Number(contact.geom2 ?? contact.geom?.[1] ?? -1)
        const nameA=this.geomNames.get(idA) ?? (idA===this.groundGeomId?'ground':idA===this.objectGeomId?'conveyor_package_geom':idA===this.conveyorPackageGeomId?'conveyor_package_geom':`geom_${idA}`)
        const nameB=this.geomNames.get(idB) ?? (idB===this.groundGeomId?'ground':idB===this.objectGeomId?'conveyor_package_geom':idB===this.conveyorPackageGeomId?'conveyor_package_geom':`geom_${idB}`)
        const robotA=this.geomNames.has(idA),robotB=this.geomNames.has(idB)
        const objectA=idA===this.conveyorPackageGeomId,objectB=idB===this.conveyorPackageGeomId
        const groundA=idA===this.groundGeomId,groundB=idB===this.groundGeomId
        const workcellA=this.workcellGeomIds.has(idA),workcellB=this.workcellGeomIds.has(idB)
        let kind:string|null=null
        if(robotA&&robotB){selfCollisionCount++;kind='SELF_COLLISION'}
        else if((robotA&&objectB)||(robotB&&objectA)){
          const robotName=robotA?nameA:nameB
          if(GRIPPER_PAD_GEOMS.has(robotName)){intendedGraspContacts++;kind='GRASP_CONTACT'}
          else{objectCollisionCount++;kind='OBJECT_COLLISION'}
        }else if((robotA&&(groundB||workcellB))||(robotB&&(groundA||workcellA))){
          const robotName=robotA?nameA:nameB
          const environmentName=robotA?nameB:nameA
          if(robotName!=='base_cylinder'){
            environmentCollisionCount++
            if(workcellA||workcellB){workcellCollisionCount++;kind='WORKCELL_COLLISION'}
            else kind='ENVIRONMENT_COLLISION'
          }
        }
        if(kind&&collisionEvents.length<12)collisionEvents.push({kind,geomA:nameA,geomB:nameB,penetration:Math.max(0,-Number(contact.dist??0))})
        contact.delete?.()
      }
    } finally {contactVector.delete?.()}
    if(this.safetyState==='NORMAL') {
      const reason = toolForceMagnitude>this.safetyLimits.toolForce ? 'TOOL FORCE LIMIT' : toolTorqueMagnitude>this.safetyLimits.toolTorque ? 'TOOL TORQUE LIMIT' : peakJointTorque>this.safetyLimits.jointTorque ? 'JOINT TORQUE LIMIT' : peakJointSpeed>this.safetyLimits.jointSpeed ? 'JOINT SPEED LIMIT' : Math.max(...Array.from({length:2},(_,i)=>Math.abs(Number(f[6+i]??0))))>this.safetyLimits.gripperForce ? 'GRIPPER FORCE LIMIT' : selfCollisionCount>0 ? 'ROBOT SELF-COLLISION' : workcellCollisionCount>0 ? 'WORKCELL COLLISION' : environmentCollisionCount>0 ? 'ROBOT-ENVIRONMENT COLLISION' : objectCollisionCount>0 ? 'UNINTENDED ROBOT-OBJECT COLLISION' : ''
      if(reason){this.safetyState='PROTECTIVE_STOP';this.safetyReason=reason;this.target=Array.from({length:6},(_,i)=>q[i]*180/Math.PI)}
    }
    return {
      joints:Array.from({length:6},(_,i)=>q[i]*180/Math.PI),
      telemetry:{
        time:Number(this.data.time), contacts:Number(this.data.ncon),
        jointAngles:Array.from({length:6},(_,i)=>q[i]*180/Math.PI),
        jointVelocities:Array.from({length:6},(_,i)=>v[i]*180/Math.PI),
        actuatorForces:Array.from({length:6},(_,i)=>f[i]),
        gripperOpening:24+(Math.max(q[6] ?? 0,0)+Math.max(q[7] ?? 0,0))*1000,
        gripperForces:[Number(f[6] ?? 0),Number(f[7] ?? 0)], objectPosition, toolForce, toolTorque, leftPadForce, rightPadForce, graspQuality, graspStatus, graspStableSeconds:this.graspStableSeconds, conveyorPackagePosition, conveyorRunning:this.conveyorRunning, conveyorSpeed:this.conveyorSpeed,
        opticalInfeed:this.opticalInfeed, opticalPickup:this.opticalPickup, opticalExit:this.opticalExit,
        productionAuto:this.productionAuto, packagesDetected:this.packagesDetected, packagesCompleted:this.packagesCompleted,
        activePackageId:this.activePackageId, sortBinA:this.sortBinA, sortBinB:this.sortBinB,
        cycleTime:this.activePackageId>0?Math.max(0,Number(this.data.time)-this.packageCycleStart):0,
        lastCycleTime:this.lastCycleTime, sortingDestination:this.sortingDestination, safetyState:this.safetyState, safetyReason:this.safetyReason, peakJointSpeed, peakJointTorque, toolForceMagnitude, toolTorqueMagnitude, selfCollisionCount, environmentCollisionCount, workcellCollisionCount, objectCollisionCount, intendedGraspContacts, collisionEvents
      }
    }
  }
  reset(degrees: number[]) {
    this.mujoco.mj_resetData(this.model,this.data)
    this.target=Array.from({length:6},(_,i)=>clamp(Number(degrees[i]??0)*Math.PI/180,-2*Math.PI,2*Math.PI))
    this.gripperTarget=0.04
    this.conveyorRunning=false;this.conveyorSpeed=0.12
    this.productionAuto=false;this.stationLatched=false
    this.opticalInfeed=false;this.opticalPickup=false;this.opticalExit=false
    this.packagesDetected=0;this.packagesCompleted=0;this.activePackageId=0;this.nextPackageId=1
    this.sortBinA=0;this.sortBinB=0;this.sortingDestination='A';this.packageCycleStart=0;this.lastCycleTime=0
    this.safetyState='NORMAL'; this.safetyReason=''; this.graspStableSeconds=0
    const q=this.data.qpos as Float64Array
    for(let i=0;i<6;i++) q[i]=this.target[i]
    q[6]=0.04; q[7]=0.04
    q[this.conveyorPackageQposAdr]=-0.58;q[this.conveyorPackageQposAdr+1]=-0.72;q[this.conveyorPackageQposAdr+2]=0.245
    q[this.conveyorPackageQposAdr+3]=1;q[this.conveyorPackageQposAdr+4]=0;q[this.conveyorPackageQposAdr+5]=0;q[this.conveyorPackageQposAdr+6]=0
    this.accumulator=0
    this.mujoco.mj_forward(this.model,this.data)
  }
  emergencyStop() { if(this.safetyState==='NORMAL'){this.safetyState='EMERGENCY_STOP';this.safetyReason='OPERATOR EMERGENCY STOP';this.target=Array.from({length:6},(_,i)=>Number((this.data.qpos as Float64Array)[i])*180/Math.PI)} }
  dispose() { if(this.disposed)return; this.disposed=true; this.data?.delete(); this.model?.delete() }
}
