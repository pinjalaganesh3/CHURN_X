import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useSettings } from '../../hooks/useSettings'
import { riskColors, riskFromProbability } from '../../lib/utils'

function Instrument({ probability }: { probability: number }) {
  const group = useRef<THREE.Group>(null)
  const { reducedMotion } = useSettings()
  const segments = 72
  const active = Math.round(probability * segments)
  const color = riskColors[riskFromProbability(probability)]
  const meshes = useMemo(() => Array.from({ length: segments }, (_, index) => {
    const angle = (index / segments) * Math.PI * 2 - Math.PI / 2
    return { angle, x: Math.cos(angle) * 1.45, y: Math.sin(angle) * 1.45 }
  }), [])
  useFrame((state, delta) => {
    if (!group.current || reducedMotion) return
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -.28 + state.pointer.y * .08, 3, delta)
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, state.pointer.x * .16, 3, delta)
  })
  return <group ref={group} rotation={[-.28, 0, 0]}>
    {meshes.map((segment, index) => <mesh key={index} position={[segment.x, segment.y, 0]} rotation={[0, 0, segment.angle + Math.PI / 2]}>
      <boxGeometry args={[.085, index % 6 === 0 ? .32 : .22, .12]} />
      <meshStandardMaterial color={index < active ? color : '#26292E'} emissive={index < active ? color : '#000000'} emissiveIntensity={index < active ? .22 : 0} metalness={.82} roughness={.28} />
    </mesh>)}
    <mesh><torusGeometry args={[1.45, .018, 6, 128]} /><meshStandardMaterial color="#8B9096" metalness={1} roughness={.2} /></mesh>
    <mesh position={[0, 0, -.12]}><circleGeometry args={[1.18, 64]} /><meshStandardMaterial color="#0D0F12" metalness={.65} roughness={.45} /></mesh>
  </group>
}

export default function RiskRing({ probability }: { probability: number }) {
  const { lowPerformance, reducedMotion } = useSettings()
  return <Canvas dpr={lowPerformance ? 1 : [1, 1.5]} camera={{ position: [0, 0, 4.5], fov: 48 }} gl={{ antialias: !lowPerformance, alpha: true }} frameloop={reducedMotion ? 'demand' : 'always'}>
    <ambientLight intensity={.7} /><directionalLight position={[2, 4, 5]} intensity={3} /><pointLight position={[-3, -2, 3]} intensity={7} color="#FF5924" />
    <Instrument probability={probability} />
  </Canvas>
}
