# ZEMA Studio

A browser-based robotics engineering workspace built with React, TypeScript, Vite, Three.js and React Three Fiber.

## Phase 1.2 — UR5 kinematics foundation

- Six revolute joint controls.
- Standard Denavit–Hartenberg forward-kinematics chain using UR5 parameters (metres and radians internally).
- Live end-effector XYZ position in the inspector.
- Simplified 3D link visualization driven by the computed joint-frame origins.
- Scene axes and metric workspace grid.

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

## Current engineering scope

The kinematics implementation uses a standard DH parameterization for the UR5. The displayed robot is a simplified link/joint visualization, not an official Universal Robots CAD model or a validated URDF import. Joint limits are currently broad interactive ranges rather than the final controller-specific limits. The Run button is a UI state only. There is not yet inverse kinematics, trajectory planning, collision detection, dynamics, or MuJoCo execution.

## Roadmap

1. Validate FK against reference poses and UR5 controller conventions.
2. Add URDF import and accurate link geometry.
3. Add inverse kinematics and end-effector target controls.
4. Integrate MuJoCo/WASM for dynamics and collision simulation.
