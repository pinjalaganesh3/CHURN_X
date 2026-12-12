import { AdaptiveDpr, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useSettings } from '../../hooks/useSettings'
import { riskColors, riskFromProbability } from '../../lib/utils'
import type { UniversePoint } from '../../lib/types'

interface Props {
  points: UniversePoint[]
  visibleIds: Set<string>
  moderate: number
  high: number
  onSelect: (point: UniversePoint) => void
  onHover: (point: UniversePoint | null, event?: ThreeEvent<PointerEvent>) => void
}

function CustomerInstances({ points, visibleIds, moderate, high, onSelect, onHover }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const scales = useRef<Float32Array>(new Float32Array(points.length))
  const { reducedMotion } = useSettings()

  useEffect(() => {
    if (!mesh.current) return
    points.forEach((point, index) => {
      const color = new THREE.Color(riskColors[riskFromProbability(point.churn_probability, moderate, high)])
      mesh.current!.setColorAt(index, color)
    })
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  }, [points, moderate, high])

  useFrame((_state, delta) => {
    if (!mesh.current) return
    points.forEach((point, index) => {
      const target = visibleIds.has(point.customerID) ? 1 : 0
      scales.current[index] = reducedMotion ? target : THREE.MathUtils.damp(scales.current[index], target, 8, delta)
      const scale = Math.max(scales.current[index], .0001)
      dummy.position.set(point.x, point.y, point.z)
      dummy.scale.setScalar(scale)
      dummy.updateMatrix()
      mesh.current!.setMatrixAt(index, dummy.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })

  function hover(event: ThreeEvent<PointerEvent>) {
    event.stopPropagation()
    const point = event.instanceId === undefined ? null : points[event.instanceId]
    if (point && visibleIds.has(point.customerID)) { onHover(point, event); document.body.style.cursor = 'crosshair' }
  }

  return <instancedMesh ref={mesh} args={[undefined, undefined, points.length]} onPointerMove={hover} onPointerOut={() => { onHover(null); document.body.style.cursor = 'default' }} onClick={event => { if (event.instanceId !== undefined) { const point = points[event.instanceId]; if (visibleIds.has(point.customerID)) onSelect(point) } }}>
    <sphereGeometry args={[.047, 6, 4]} />
    <meshStandardMaterial vertexColors metalness={.2} roughness={.32} transparent opacity={.92} />
  </instancedMesh>
}

export default function UniverseScene(props: Props) {
  const { lowPerformance, reducedMotion } = useSettings()
  return <Canvas dpr={lowPerformance ? 1 : [1, 1.5]} camera={{ position: [7.8, 5.4, 8.8], fov: 48 }} gl={{ antialias: !lowPerformance, powerPreference: 'high-performance' }} frameloop={reducedMotion ? 'demand' : 'always'}>
    <color attach="background" args={['#090A0C']} />
    <fog attach="fog" args={['#090A0C', 11, 24]} />
    <ambientLight intensity={.75} /><directionalLight position={[4, 8, 6]} intensity={2.4} /><pointLight position={[-5, -2, 3]} intensity={10} color="#FF5924" />
    <gridHelper args={[12, 12, '#292C31', '#17191D']} position={[0, -5.1, 0]} />
    <CustomerInstances {...props} />
    <OrbitControls makeDefault enableDamping={!reducedMotion} dampingFactor={.07} minDistance={4} maxDistance={22} autoRotate={!reducedMotion && !lowPerformance} autoRotateSpeed={.18} />
    <AdaptiveDpr pixelated />
  </Canvas>
}
