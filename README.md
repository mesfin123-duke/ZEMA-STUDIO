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
- A basic sample environment is rendered with a floor and static box obstacles. These objects are visual only: collision detection and obstacle avoidance are not implemented.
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

The kinematics implementation uses a standard DH parameterization for the UR5. The displayed UR5 CB3 is a detailed procedural visualization driven by the standard DH model, not an official Universal Robots CAD model. Joint ranges are configured as +/-360 degrees for interactive visualization; controller-specific restrictions and cable routing are not yet modeled. The playback motion is a visual demonstration, not a planned or dynamically validated trajectory. Position-only IK is available for the built-in UR5; tool orientation, collision detection, dynamics, and MuJoCo execution are not yet implemented.

## Phase 1.7 — mobile robot and project workflow

- Differential-drive kinematics integrate wheel angular velocity into robot world position and heading.
- Python `drive(left, right)` and `odometry()` APIs control and inspect the mobile robot.
- The viewport includes a basic sample environment with a floor and static obstacle blocks.
- Save/Open Project exports and restores the selected built-in robot, joint/control values, and mobile odometry state.
- This phase does not include MuJoCo, rigid-body dynamics, contact forces, collision detection, ray-cast sensors, or path planning.

## Roadmap

1. Validate FK against reference poses and UR5 controller conventions.
2. Add URDF import and accurate link geometry.
3. Extend IK to tool orientation, joint-limit-aware optimization, and path planning.
4. Integrate MuJoCo/WASM for dynamics and collision simulation.
