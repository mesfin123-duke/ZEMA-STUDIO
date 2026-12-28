# ZEMA Studio — Robotics Workspace

Browser-based robotics design and simulation environment.

## Phase 1
- React + TypeScript + Vite application shell
- Interactive Three.js viewport with orbit and zoom controls
- Procedural six-axis robot visualization (UR5-inspired placeholder)
- Joint sliders update the visual robot hierarchy
- Project hierarchy, robot library, inspector, and console UI

> Scope: this is a visual prototype, not an official UR5 CAD/URDF model. Joint controls are visual only. Physics, collision solving, dynamics, and real robot kinematics are not implemented yet. MuJoCo is planned for Phase 2.

## Requirements
- Windows 10/11
- Node.js 20.19+ or 22.12+
- npm

## Run
```powershell
npm install
npm run dev
```
Open http://localhost:5173

## Production build
```powershell
npm run build
npm run preview
```

## Roadmap
1. Import a verified UR5 CB3 URDF model with accurate joint axes and limits.
2. Add scene editing and project persistence.
3. Integrate MuJoCo through a validated browser WASM runtime or hosted simulation service.
4. Add sensors, robot control APIs, and ROS 2 connectivity.
