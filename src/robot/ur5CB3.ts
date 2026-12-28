// UR5 CB3 kinematic reference data.
// Dimensions are metres; angles are radians. Geometry envelope values are
// visualization approximations, not manufacturing/CAD dimensions.
export const UR5_CB3_SPEC = {
  name: 'Universal Robots UR5 CB3',
  generation: 'CB3',
  dof: 6,
  units: { length: 'm', angle: 'rad' },
  dh: {
    d: [0.089159, 0, 0, 0.10915, 0.09465, 0.0823],
    a: [0, -0.425, -0.39225, 0, 0, 0],
    alpha: [Math.PI / 2, 0, 0, Math.PI / 2, -Math.PI / 2, 0],
  },
  // The standard UR5 joint range is represented here as +/- 360 degrees.
  // Actual usable range depends on controller configuration and cable routing.
  jointLimitsDegrees: Array.from({ length: 6 }, () => [-360, 360] as [number, number]),
  visualEnvelope: {
    baseRadius: 0.12,
    shoulderRadius: 0.079,
    elbowRadius: 0.056,
    wristRadius: 0.043,
    upperArmLength: 0.425,
    forearmLength: 0.39225,
  },
} as const
