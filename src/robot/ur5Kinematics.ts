import * as THREE from 'three'

// Standard Denavit-Hartenberg parameters for the UR5 (metres, radians).
const D = [0.089159, 0, 0, 0.10915, 0.09465, 0.0823]
const A = [0, -0.425, -0.39225, 0, 0, 0]
const ALPHA = [Math.PI / 2, 0, 0, Math.PI / 2, -Math.PI / 2, 0]

export type UR5Kinematics = {
  frames: THREE.Matrix4[]
  jointOrigins: THREE.Vector3[]
  endEffector: THREE.Vector3
}

function dh(theta: number, d: number, a: number, alpha: number) {
  const ct = Math.cos(theta), st = Math.sin(theta)
  const ca = Math.cos(alpha), sa = Math.sin(alpha)
  return new THREE.Matrix4().set(
    ct, -st * ca, st * sa, a * ct,
    st, ct * ca, -ct * sa, a * st,
    0, sa, ca, d,
    0, 0, 0, 1,
  )
}

// Convert the robot's Z-up DH coordinates into the Y-up Three.js scene.
export function toSceneVector(point: THREE.Vector3) {
  return new THREE.Vector3(point.x, point.z, -point.y)
}

export function calculateUR5(jointsDegrees: number[]): UR5Kinematics {
  const angles = Array.from({ length: 6 }, (_, i) =>
    THREE.MathUtils.degToRad(jointsDegrees[i] ?? 0),
  )
  const transform = new THREE.Matrix4()
  const frames: THREE.Matrix4[] = [transform.clone()]
  const jointOrigins: THREE.Vector3[] = [toSceneVector(new THREE.Vector3())]

  for (let i = 0; i < 6; i += 1) {
    transform.multiply(dh(angles[i], D[i], A[i], ALPHA[i]))
    frames.push(transform.clone())
    const origin = new THREE.Vector3().setFromMatrixPosition(transform)
    jointOrigins.push(toSceneVector(origin))
  }

  return {
    frames,
    jointOrigins,
    endEffector: jointOrigins[jointOrigins.length - 1].clone(),
  }
}
