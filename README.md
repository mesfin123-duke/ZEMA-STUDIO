## Phase 2.0 — MuJoCo WebAssembly rigid-body physics (initial mobile-robot integration)

- Added the official Google DeepMind `@mujoco/mujoco` JavaScript/WebAssembly engine (pinned to 4.2.0) and a browser-side MJCF model for the differential-drive robot.
- The physics model contains a free-moving chassis, two independently actuated hinge wheels, caster contacts, a ground plane, static walls and three collision obstacles.
- The simulation advances with a fixed 2 ms MuJoCo timestep, gravity, rigid-body inertia, frictional contact, collision constraints and torque-limited wheel-speed servos.
- The MuJoCo pose is sent back to the existing Three.js mobile-robot viewport. Use the **MuJoCo Physics Engine** panel in the inspector to initialize, start, pause and reset the physics simulation. Wheel-speed sliders / the existing `drive(left, right)` command provide wheel-speed targets.
- The engine runs in the browser through the official single-threaded WASM build; it does not require a physics server or multi-threading headers.
- Scope: this is the first real-physics integration for the built-in differential-drive robot. UR5, Planar 2R and imported URDF models still use their existing kinematic controls; they are not yet compiled into MuJoCo. The existing A* navigation and virtual sensor pipelines are not yet coupled to MuJoCo contact state. External URDF mesh assets, robot model conversion, simulation recording, and hardware validation remain future work.
- The official JS bindings are still a work in progress; the upstream project documents browser support and platform caveats. Validate performance in the target browser and device.

## Phase 1.8.6 — YOLO image-based object detection

- Added ONNX Runtime Web and a browser-side YOLO inference engine. The inference input is the actual rendered virtual-camera canvas, resized with letterboxing and converted to an RGB NCHW tensor.
- Load a YOLO detection model exported to ONNX using the **Load YOLO ONNX** control in the robot RGB camera panel. The inference loop runs against live camera frames and draws purple image-space bounding boxes with class labels and confidence scores. It supports common YOLO detection outputs: YOLOv8/YOLO11-style raw tensors, YOLOv5-style objectness tensors, and six-column post-NMS detections.
- The default label map is the 80-class COCO label set. Models trained with custom class names require a matching label map to be added; class IDs otherwise display as `class-N`.
- Python API: `yolo_detections()` returns the latest YOLO detections with class ID, label, confidence, and normalized image bounding box. Existing `camera_detections()` remains the separate simulator-geometry tracking API used for world position and obstacle tracking.
- YOLO image boxes alone do not provide metric depth or world coordinates. Navigation continues to use the simulator's geometric obstacle tracks and collision model; YOLO detections are not silently treated as metric navigation obstacles.
- Model weights are not bundled with the site. Users must load a compatible ONNX model file. The model runs locally in the browser through WebAssembly; speed depends on model size and device. This phase is real neural-network inference when a model is loaded, not a claim that a pretrained model is already included.

Example (select Differential Drive and load a compatible ONNX model first):

```python
for detection in yolo_detections():
    log(detection["label"] + " · " + str(round(detection["confidence"] * 100)) + "%")
```

Export a small Ultralytics detection model to ONNX (run locally where Ultralytics is installed):

```bash
yolo export model=yolo11n.pt format=onnx imgsz=640
```

## Phase 1.8.5 — camera-based object detection and tracking

- Added a robot-mounted virtual RGB camera panel for the built-in differential-drive robot. The camera follows the mobile robot pose and renders a live perspective view of the simulated workspace.
- Added a geometric camera-perception engine that projects static and moving 3D obstacle bounds into the camera image and generates normalized 2D bounding boxes, labels, confidence estimates, and range estimates.
- Added persistent object tracks with stable simulator track IDs, smoothed bounding boxes, and estimated world-frame X/Z velocities.
- The current camera tracks for moving obstacles are passed into the navigation planner's obstacle snapshot. Collision checking remains grounded in the simulator's full obstacle state as a safety layer.
- Added the Python API `camera_detections()`, returning visible tracked objects with ID, label, world position, confidence, range, and estimated velocity.
- Scope and limitation: detections are generated from known simulator geometry and camera projection, not from a trained neural network or pixel-level image classifier. Occlusion reasoning, image noise, lighting robustness, YOLO/ONNX inference, external USB/IP cameras, and real-world calibration are future work.

Python example (select Differential Drive first):

```python
for item in camera_detections():
    log(item["label"] + " · " + str(round(item["distance"], 2)) + " m")
    log("Estimated velocity X: " + str(round(item["velocity_x"], 2)) + " m/s")
```

## Phase 1.8.4 — dynamic obstacle detection and real-time replanning

- Added two deterministic moving obstacles (a moving cart and moving pallet) with time-based positions and velocity estimates, rendered in amber in the 3D scene.
- Dynamic obstacle footprints are included in the mobile robot's collision checks and in the 36-beam LiDAR and front ultrasonic raycasts.
- A* planning now accepts the current moving-obstacle snapshot and inflates each footprint by the robot radius plus the existing clearance margin.
- During autonomous navigation, the controller checks the remaining route against moving obstacles and replans from the robot's current odometry to the original goal when the route becomes obstructed. Replanning is rate-limited to avoid repeated grid searches every frame.
- If no safe replacement route is available, navigation enters the blocked state and stops the wheel command. Python `lidar_scan()` and `ultrasonic_read()` also include the current moving obstacles.
- Scope: this is deterministic, time-driven 2D obstacle motion and snapshot-based A* replanning. It is not camera/real-world detection, SLAM, probabilistic tracking, predictive trajectory planning, multi-agent coordination, or MuJoCo physics.

## Phase 1.8.3 — autonomous navigation engine

- Added an A* planner on an 8-connected 5 cm occupancy grid for the built-in differential-drive robot.
- The planner inflates the shared static obstacle footprints by the robot's conservative collision radius plus a clearance margin, and prevents diagonal corner cutting.
- Added waypoint tracking that converts the planned route into left/right wheel angular-speed commands.
- The planned route is drawn in amber in the 3D viewport. The inspector reports navigation state, goal, remaining distance, path points, and A* expanded-node count.
- Python APIs (select Differential Drive first): `navigate_to(x, z)` plans and starts a goal in world metres; `navigation_status()` returns `idle`, `navigating`, `arrived`, `blocked`, or `no_path`; `cancel_navigation()` stops the active goal. Manual `drive(left, right)` cancels autonomous navigation.
- A demo goal and Stop navigation controls are available in the inspector.
- Scope: navigation plans against the current three static 2D obstacles and rectangular world boundary. It is a kinematic grid planner/controller, not SLAM, dynamic-obstacle avoidance, a global/local planner stack, or MuJoCo physics. Sensor noise, moving obstacles, recovery/replanning after a blocked state, and navigation for UR5/URDF models are not included.

Python example (select Differential Drive first):

```python
log("Planning route...")
if navigate_to(-0.2, 1.0):
    while navigation_status() == "navigating":
        log("Navigation: " + navigation_status())
        await wait(0.5)
    log("Final state: " + navigation_status())
else:
    log("No safe path to that goal")
```

# ZEMA Studio

A browser-based robotics engineering workspace built with React, TypeScript, Vite, Three.js and React Three Fiber.

## Phase 1.5 — UR5 CB3 visual model

- Replaced the plain bar-and-sphere arm with a more detailed CB3-style procedural assembly: pedestal/base stack, shoulder and elbow housings, tapered arm castings, joint trim rings, and a tool mounting flange.
- Added a centralized UR5 CB3 reference specification in `src/robot/ur5CB3.ts` for standard DH dimensions, six joint ranges, and approximate visual envelope dimensions.
- Forward kinematics now reads its dimensions from that shared specification.
- Important: the current rendering is a procedural visual model informed by UR5 CB3 dimensions, not official Universal Robots CAD geometry. Accurate manufacturer meshes, detailed cable routing, and validated controller-specific limits remain future work.

## Phase 1.4 — UR5 position inverse kinematics

- Set a target end-effector XYZ position in metres.
- Solve joint angles using a damped-least-squares numerical Jacobian.
- Shows the target marker in the 3D viewport and reports residual position error.
- Position-only IK: tool orientation is not constrained.
- Solver uses bounded joint updates and a finite iteration limit; reachability and collision-free motion are not guaranteed.

## Phase 1.3 — URDF import foundation

- Import a local `.urdf` or `.xml` robot description from the workspace toolbar.
- Build link/joint hierarchies from URDF parent-child relationships and joint origins/axes.
- Render primitive box, cylinder, and sphere visuals with URDF colors.
- Control revolute and continuous joints using generated sliders.
- Includes a sample 2R robot at `public/examples/planar-2r.urdf`.
- External mesh assets (STL/DAE), prismatic controls, and mimic joints are not yet supported.

## Phase 1.2 — UR5 kinematics foundation

- Six revolute joint controls.
- Standard Denavit–Hartenberg forward-kinematics chain using UR5 parameters (metres and radians internally).
- Live end-effector XYZ position in the inspector.
- Simplified 3D link visualization driven by the computed joint-frame origins.
- Scene axes and metric workspace grid.

Try the sample URDF: [planar-2r.urdf](https://zema-studio.onrender.com/examples/planar-2r.urdf). Download it, then use **Import URDF** in the workspace.

## Multi-robot programming workspace

- Select between the built-in UR5 CB3, a two-link planar educational arm, and a differential-drive mobile robot from the Robot Library.
- Each built-in model exposes its own joint/control sliders and scene visualization.
- Import custom URDF models using the existing URDF import flow.
- The Python tab loads Pyodide in the browser and provides a small robot-control API:
  - `move_joints([...])` sets robot joint angles in degrees.
  - `set_joint(index, angle)` changes one zero-based control input.
  - `move_linear(x, y, z)` requests position IK for the built-in UR5 only (metres).
  - `log(message)` writes to the simulation output.
  - `await wait(seconds)` pauses a program without blocking the browser.
  - `drive(left, right)` commands differential-drive wheel angular speeds in rad/s (mobile robot only).
  - `odometry()` returns estimated `x`, `z` position in metres and heading in radians for the mobile robot.
- Python executes locally in the user's browser; the Python runtime is downloaded from jsDelivr on first use. An internet connection is required for the first launch.
- Mobile drive uses a differential-drive kinematic model with configured wheel radius and track width. Odometry is integrated from commanded wheel speeds; it is an ideal estimate, not encoder-based or sensor-corrected.
- A sample indoor environment includes a floor and three static box obstacles. Phase 1.8.1 adds a 2D footprint collision engine for the differential-drive robot; obstacle avoidance and physical contact dynamics are not implemented yet.
- Python control of imported URDF joints is not connected. Python is not isolated in a worker yet, so avoid infinite loops and untrusted code. MuJoCo physics and collision simulation remain future work.

Example:

```python
move_joints([0, -90, -90, -90, 90, 0])
log("UR5 pose command sent")
await wait(1)
move_linear(0.35, 0.10, 0.40)

# For the differential-drive robot, select it in the Robot Library first:
drive(3.0, 3.0)
await wait(2)
drive(0.0, 0.0)
log(odometry())
```

## Run locally

```bash
npm install
npm run dev
```

Open the local Vite URL printed in the terminal.

## Build

```bash
npm run build
```

## Functional workspace controls

- **Run/Pause:** plays a repeatable six-joint demonstration motion for the built-in UR5 or imported revolute-joint model.
- **Undo/Redo:** restores recent manual joint edits.
- **Save project / Open project:** export and restore a JSON project snapshot containing the selected built-in robot, controls, and mobile robot odometry state.
- **Exported project limitation:** imported URDF geometry is not embedded in the JSON project; reopen the URDF separately.
- **Reset pose:** returns the active model to its home joint values.
- **XYZ position IK:** solves a position-only target for the built-in UR5.

## Current engineering scope

The kinematics implementation uses a standard DH parameterization for the UR5. The displayed UR5 CB3 is a detailed procedural visualization driven by the standard DH model, not an official Universal Robots CAD model. Joint ranges are configured as +/-360 degrees for interactive visualization; controller-specific restrictions and cable routing are not yet modeled. The playback motion is a visual demonstration, not a planned or dynamically validated trajectory. Position-only IK is available for the built-in UR5; tool orientation, UR5 arm collision checking, rigid-body dynamics, and MuJoCo execution are not yet implemented.

## Phase 1.8.2 — virtual sensor engine

- Added a deterministic 2D ray-casting sensor module that queries the same static obstacle boxes and world boundary used by collision detection.
- The built-in differential-drive robot now has a 36-beam, 360-degree virtual LiDAR with a 4 m maximum range. Beam returns are shown as teal rays in the 3D viewport.
- Added a forward ultrasonic-style sensor with a 2 m maximum range and a five-ray, 30-degree field of view.
- The inspector displays the front ultrasonic distance and nearest LiDAR return. Readings refresh with the mobile simulation step.
- Python APIs (select Differential Drive first): `lidar_scan()` returns 36 distances in metres, starting at the robot's forward direction and proceeding clockwise; `ultrasonic_read()` returns the nearest front-cone distance in metres.
- These are ideal geometric raycasts against 2D axis-aligned obstacle footprints and the rectangular world boundary. They do not model sensor noise, material reflectivity, beam divergence, occlusion by 3D geometry, or hardware timing. The sensors are currently attached to the built-in differential-drive robot only.

Python example:

```python
ranges = lidar_scan()
front = ultrasonic_read()
log("Front distance: " + str(round(front, 2)) + " m")
log("Nearest LiDAR return: " + str(round(min(ranges), 2)) + " m")
if front < 0.5:
    drive(0.0, 0.0)
    log("Obstacle detected — stopping")
else:
    drive(2.0, 2.0)
```

## Phase 1.8.1 — mobile robot collision detection

- Added a reusable collision engine in src/robot/collisionEngine.ts with circle-versus-axis-aligned-box footprint tests and a bounded rectangular world.
- The differential-drive robot is represented by a conservative circular footprint based on its rendered chassis dimensions.
- Mobile motion is integrated in small time steps (up to 10 ms each); a proposed step that intersects an obstacle or leaves the world is rejected, preventing the robot from driving through the three sample obstacles or the floor boundary.
- Collision status and the detected obstacle/boundary are shown in the viewport HUD and inspector. Resetting the robot clears the collision status.
- The visible obstacle meshes and collision footprints share the same obstacle definitions to prevent visual/physics geometry drift.
- Scope: this is deterministic 2D kinematic collision blocking for the built-in differential-drive robot, not a rigid-body physics solver. UR5/Planar 2R/URDF self-collision, contact forces, friction, and obstacle avoidance are not included.

## Phase 1.7 — mobile robot and project workflow

- Differential-drive kinematics integrate wheel angular velocity into robot world position and heading.
- Python `drive(left, right)` and `odometry()` APIs control and inspect the mobile robot.
- The viewport includes a basic sample environment with a floor and static obstacle blocks.
- Save/Open Project exports and restores the selected built-in robot, joint/control values, and mobile odometry state.
- This phase did not include MuJoCo, rigid-body dynamics, contact forces, collision detection, ray-cast sensors, or path planning; collision detection is introduced in Phase 1.8.1.

## Phase 2.1 — UR5 CB3 MuJoCo dynamics (initial integration)

- Adds a browser-side MuJoCo WebAssembly model for the built-in six-axis UR5 CB3.
- Six revolute joints use torque-limited motor actuators and closed-loop position targets.
- Includes gravity, approximate link masses/inertias, ground plane and MuJoCo contact solving.
- The inspector exposes Start/Pause/Reset controls and joint-speed, motor-torque, contact and simulation-time telemetry.
- The physics joint state is fed back into the existing Three.js UR5 visual model.

**Scope and validation:** this is an approximate MJCF dynamics model built from the project's UR5 CB3 dimensional reference, not a manufacturer-validated URDF/MJCF model. Link frames, inertias, collision geometry, joint conventions and torque limits require validation against authoritative robot data. The UR5 integration is separate from the mobile-robot physics panel. Imported URDFs and Planar 2R remain outside this physics integration. Browser runtime testing is required; a successful production build alone does not validate WASM initialization or physical behaviour.

## Roadmap

1. Validate FK against reference poses and UR5 controller conventions.
2. Add URDF import and accurate link geometry.
3. Extend IK to tool orientation, joint-limit-aware optimization, and path planning.
4. Integrate MuJoCo/WASM for dynamics and collision simulation.


## Industrial engineering workspace — staged upgrade (December 2026)

- Refined the workspace header with live simulation-mode identification, WebAssembly engine labeling, and an explicit notice that the product is not safety-certified.
- Added an engineering-readiness inspector covering browser execution, dynamics availability, motion-validation status, hardware connectivity, and the simulation-only safety scope.
- Improved keyboard focus visibility, disabled-control affordances, and responsive layouts for narrower screens.
- This is an engineering-workspace foundation, not a claim of industrial certification. The current UR5 visual/dynamics model remains approximate; the parallel gripper is visual-only; Python now runs in a terminable Web Worker; robot-specific safety validation, validated trajectory limits, verified grasp/contact behaviour, and hardware interfaces remain subsequent implementation work.

## Industrial upgrade sequence

1. Isolate Python execution in a terminable Web Worker and make Stop deterministic.
2. Add joint-space trajectory generation with explicit velocity/acceleration limits and limit checking.
3. Couple tool geometry and grasp constraints to MuJoCo contact simulation.
4. Add configurable safety envelopes, collision monitoring, fault states, and simulation emergency-stop behaviour.
5. Add validated robot model imports, ROS 2 / PLC integration adapters, simulation logs, and engineering reports.


## Python runtime isolation

Python programs run in a dedicated classic Web Worker with Pyodide. The Stop action terminates that worker, including CPU-bound loops that do not yield, and the next run creates a fresh worker/runtime. Robot commands and logs are forwarded to the main application thread; sensor and navigation reads use periodically refreshed snapshots. A command being sent to the application is not proof that a physical robot executed it. This remains browser simulation, not a certified emergency stop for connected hardware.


## Phase 2.2 — joint-space trajectory planning

- Added a reusable six-axis joint-space planner using quintic time scaling (zero velocity and acceleration at the start and end of the move).
- Trajectory duration is selected from per-joint velocity and acceleration constraints. Default UR5 simulation limits are 90°/s for the first three axes, 120°/s for the wrist axes, and 180–240°/s² acceleration.
- Targets are validated for finite values, dimensions, and configured joint bounds before a trajectory starts. Invalid targets are rejected rather than silently clamped.
- Added trajectory progress, duration, pause, resume, and cancel controls in the UR5 inspector.
- Python `move_joints([...])` now queues a planned trajectory for the built-in six-axis UR5. Planar and mobile robot commands retain their existing command path.
- If MuJoCo UR5 physics is running, the trajectory provides a changing position reference to the existing torque-limited MuJoCo servos; it does not bypass the dynamics solver.
- Limitations: the default limits are simulation configuration values, not certified UR controller limits. This phase plans in joint space only; it does not perform Cartesian path planning, self-collision checking, singularity analysis, payload compensation, or hardware execution. Imported URDF and Planar 2R trajectories are not yet enabled.


## Phase 2.3 — Gripper and contact physics

The built-in UR5 CB3 MuJoCo model now includes:
- Two independently modeled prismatic gripper fingers with position actuators.
- Frictional finger pads and a free-body grasp test block.
- MuJoCo collision/contact solving for the robot, fingers, block and environment.
- Gripper opening and actuator-force telemetry, total contact-pair count, and a 3D viewport marker driven by the simulated block pose.
- Existing UI and Python controls: **Open gripper**, **Close gripper**, `gripper_open()`, `gripper_close()`, and `set_gripper(0.0..1.0)`.

Start UR5 MuJoCo physics before expecting the jaw command to actuate the physics model. Move the arm so the test block is between the fingers, then close the gripper. The orange block is a free body and will respond to contact forces.

This remains an approximate educational model. The test block begins at a fixed world pose; the contact count includes all model contacts, not only grasp contacts. Finger geometry, friction, masses, motor forces and UR5 dynamics are not manufacturer-calibrated. No real robot, controller, safety PLC, or certified emergency stop is connected.


## Phase 2.4 — Force/Torque Sensing and Grasp Validation

The built-in UR5 CB3 MuJoCo model adds simulated sensors:
- A tool-mounted 3-axis force sensor (N) and 3-axis torque sensor (N·m).
- Separate touch sensors on the left and right gripper pads.
- Live pad-force values, tool wrench, bilateral force-balance score, and a grasp state.
- A simple validation rule: both pads must exceed 0.2 N, their force ratio must be at least 0.35, and bilateral contact must remain balanced for 0.5 simulated seconds before the UI reports `STABLE_GRASP`.
- Python APIs `tool_wrench()` and `grasp_status()` expose the latest sensor snapshot as dictionaries.

Example (select the built-in UR5, start MuJoCo physics, then run):

```python
gripper_close()
await wait(1)
wrench = tool_wrench()
grasp = grasp_status()
log("Tool force: " + str(wrench["toolForce"]) + " N")
log("Tool torque: " + str(wrench["toolTorque"]) + " Nm")
log("Left/right pad: " + str(grasp["leftPadForce"]) + " / " + str(grasp["rightPadForce"]) + " N")
log("Grasp state: " + grasp["graspStatus"])
```

**Interpretation and limits:** `STABLE_GRASP` means the simplified model detected balanced, sustained contact at both finger touch sites. It does not prove that the object is securely retained under acceleration, lifting, vibration, payload variation, or external disturbance. The force/torque values are simulated sensor outputs in the sensor frame; they are not calibrated measurements. Sensor placement, model inertias, friction, contact parameters and thresholds need validation before engineering use. This is not a safety-rated force limit or a substitute for a physical force/torque sensor.

## Phase 2.5 — Industrial Safety Monitoring (simulation)

- Adds live monitoring of tool force and torque magnitudes, peak joint actuator torque, peak joint speed, gripper actuator force, and total contact-pair count.
- Default simulation trip thresholds: tool force 150 N; tool torque 25 N·m; peak joint actuator torque 110 N·m; joint speed 220°/s; gripper actuator force 32 N; total contact pairs 14. These are demonstration values, not UR5 manufacturer limits or validated safety settings.
- Exceeding a monitored threshold latches a `PROTECTIVE_STOP` state and removes arm motor drive commands. The operator emergency-stop button latches `EMERGENCY_STOP`; use **Reset / clear safety** to reset the simulation and clear the latch.
- Python adds `safety_status()` for inspecting the safety state. The panel provides the operator emergency-stop control.
- Collision monitoring uses a coarse total-contact-count trip heuristic, not geometry-classified collision detection. It may require threshold tuning and can be affected by normal ground/contact pairs.
- This is browser simulation only, not a certified protective stop, safety PLC, physical E-stop, or authorization for hardware operation. Runtime behavior and thresholds require browser validation.


## Phase 2.6 — Collision Geometry and Self-Collision Detection

- Names the UR5 link collision geometries and resolves MuJoCo contact geometry IDs to readable link/geometry labels.
- Reads MuJoCo's current contact list and classifies robot-link self-collisions, robot-to-ground contacts, unintended robot-to-test-object contacts, and intended gripper-pad-to-object contacts separately.
- Intended finger-pad/object contact is reported as a grasp contact and does not itself trigger a collision stop. Base-to-ground support contact is ignored. Other classified robot contacts latch the existing protective-stop state.
- The panel displays collision counts and recent contact geometry names with penetration depth.
- This simplified MJCF does not yet include the Three.js environment obstacles as MuJoCo collision bodies. It is not a complete real-robot collision model or safety-rated system. Validate contact behavior in the browser before relying on results.


## Phase 2.7 — Industrial Environment and Workcell Collision Integration

- Adds `src/robot/workcellGeometry.ts` as the shared source of static workcell dimensions and ground-plane coordinates.
- The Three.js scene and UR5 MuJoCo MJCF now use the same workbench, storage block, low platform, conveyor and parts-rack dimensions and positions.
- MuJoCo creates named static collision boxes for each workcell item. Contact classification reports the exact workcell geometry and increments a dedicated workcell collision counter.
- Contact between a robot link and a workcell collider triggers the existing simulation protective-stop latch. Intended gripper-pad contact with the grasp test object remains separately classified.
- The workcell colliders are static. Moving conveyors, moving equipment, dynamic pallets, safety scanners/zones and physical hardware interfaces are not included in this phase.
- The simplified UR5 and environment dimensions are educational approximations. The simulation is not safety-rated and must not be used to validate a real industrial cell without engineering verification.


## Phase 2.8 — Dynamic Industrial Workcell

- Adds a free-body production package to the MuJoCo UR5 model, positioned on the central conveyor and supported by the static conveyor collision geometry.
- Conveyor control supports start/stop and adjustable belt speed from 0.02 to 0.30 m/s. The package is driven along the belt track while the conveyor is running and recirculates to the infeed when it reaches the end.
- The package remains a MuJoCo free body: gravity, contact and robot interaction are handled by the physics solver. When lifted clear of the belt, conveyor drive is suspended so the robot can perform a pick-and-place test.
- The Three.js viewport displays the package position reported by MuJoCo and animates conveyor slats while the conveyor is running.
- Python APIs: `conveyor_start()`, `conveyor_stop()`, and `conveyor_set_speed(0.12)` (metres per second).
- The moving package is classified as an intended grasp contact when contacted by either gripper pad; other robot/package contacts are treated as unintended object collisions by the existing protective-stop demonstration logic.
- This phase models one moving package and one straight conveyor. It does not implement a true moving belt contact surface, conveyor encoder feedback, multiple package queues, PLC integration, safety-rated zones, or physical hardware control. Validate MuJoCo browser behavior before relying on simulation results.


## Phase 2.9 — Intelligent Production Line and Sensor Integration

- Adds three virtual photoelectric beam sensors at the conveyor infeed, robot pickup station and conveyor exit. Beam state is derived from the MuJoCo package position and package footprint.
- Assigns an incrementing package ID when a package crosses the infeed sensor and tracks active, detected and completed package totals.
- Automatic production mode starts the conveyor and latches a stop when the package reaches the pickup sensor. The operator or Python program can record a completed sort to bin A or B and resume the conveyor.
- The production panel displays optical sensor states, package ID, detected/completed totals, bin counts and current/last cycle-time values.
- Python APIs: `production_start()`, `production_resume()`, `production_complete("A")` or `production_complete("B")`, and `production_status()` for sensor states, package IDs, counts, bin totals and cycle time. Existing conveyor APIs remain available.
- Sorting is currently a production-recording/routing decision only. It does not physically move the package to separate bins or autonomously execute a UR5 pick-and-place trajectory. The photoelectric sensors are ideal position triggers, not optical ray sensors with noise, latency or real hardware I/O.
- This is a single-package recirculating conveyor demonstration, not a validated PLC-controlled production line or safety-rated system.

 
Python sensor example:

```python
production_start()
while True:
    status = production_status()
    if status["opticalPickup"]:
        log("Package " + str(status["activePackageId"]) + " reached pickup")
        break
    await wait(0.1)

# Run the robot's validated pick-and-place sequence here.
production_complete("A")
log("Sorted package to bin A")
```


## Phase 3.0 — Autonomous robotic pick-and-place and production sequencing

- Adds two shared static sorting destination pads (A and B) to the rendered workcell and MuJoCo collision environment.
- Adds an autonomous UR5 sequence that can start only while MuJoCo physics is running, a package is present at the pickup sensor, and the simulated safety state is NORMAL.
- Sequence stages: stop conveyor, solve position IK for approach, descend to grasp, close gripper, validate bilateral stable finger contact, lift, transfer to the selected destination pad, lower, open gripper, record the completed production cycle, and resume the conveyor.
- Uses the existing quintic joint-space trajectory planner for each Cartesian waypoint. The sequence monitors trajectory completion and safety state between stages. Failed IK, missing grasp confirmation, timeout, or a safety stop aborts the sequence and stops the conveyor.
- UI: **Auto pick → A**, **Auto pick → B**, and **Cancel sequence** in the Intelligent Production Line panel.
- Python APIs: `pick_and_place("A")`, `pick_and_place("B")`, and `cancel_pick_and_place()`. Example:
  ```python
  production_start()
  while not production_status()["opticalPickup"]:
      await wait(0.1)
  pick_and_place("A")
  await wait(15)
  ```
- Limitations: position-only IK does not constrain tool orientation; no collision-free path planner, singularity avoidance, calibrated approach vectors, or adaptive force controller is included. Geometry and contact sensors remain approximate simulation components, not real robot validation or safety certification.


## UR5 CB3 CAD model

The built-in UR5 arm uses the UR-Description visual CAD link meshes (Base, Shoulder, UpperArm, Forearm, Wrist1, Wrist2 and Wrist3) and URDF joint-frame dimensions. Mesh assets are stored under `public/models/ur5-cb3/`; their BSD-3-Clause license and attribution are included in that directory. The parallel-jaw gripper is a ZEMA Studio tool attachment, not a manufacturer-supplied UR5 component.

The CAD arm is a visual/kinematic representation. The MuJoCo MJCF model remains a separately approximated dynamics model and must be calibrated against the same URDF frames before visual-to-physics equivalence can be claimed.
