# ZEMA Studio

A browser-based robotics engineering workspace built with React, TypeScript, Vite, Three.js and React Three Fiber.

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
- **Export pose:** downloads a JSON snapshot containing the robot name, joint angles, units, and current end-effector position.
- **Reset pose:** returns the active model to its home joint values.
- **XYZ position IK:** solves a position-only target for the built-in UR5.

## Current engineering scope

The kinematics implementation uses a standard DH parameterization for the UR5. The displayed robot is a simplified link/joint visualization, not an official Universal Robots CAD model or a validated URDF import. Joint limits are currently broad interactive ranges rather than the final controller-specific limits. The playback motion is a visual demonstration, not a planned or dynamically validated trajectory. Position-only IK is available for the built-in UR5; tool orientation, collision detection, dynamics, and MuJoCo execution are not yet implemented.

## Roadmap

1. Validate FK against reference poses and UR5 controller conventions.
2. Add URDF import and accurate link geometry.
3. Extend IK to tool orientation, joint-limit-aware optimization, and path planning.
4. Integrate MuJoCo/WASM for dynamics and collision simulation.
