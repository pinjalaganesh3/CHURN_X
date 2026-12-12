import { Html, Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useSettings } from '../../hooks/useSettings'

const labels = ['PREPARE', 'SPLIT', 'ENCODE', 'SCALE', 'TRAIN', 'PREDICT', 'EVALUATE']

function Pipeline({ stages }: { stages: Record<string, string> }) {
  const group = useRef<THREE.Group>(null)
  const { reducedMotion } = useSettings()
  const keys = ['data_preparation', 'split', 'encoding', 'scaling', 'training', 'prediction', 'evaluation']
  const nodes = useMemo(() => keys.map((key, index) => ({ key, position: [(index - 3) * 1.25, Math.sin(index * .9) * .8, Math.cos(index * .9) * .8] as [number, number, number] })), [])
  useFrame((state, delta) => {
    if (!group.current || reducedMotion) return
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, state.pointer.x * .08, 3, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -state.pointer.y * .05, 3, delta)
  })
  return <group ref={group}>
    <Line points={nodes.map(node => node.position)} color="#3A3D43" lineWidth={1} />
    {nodes.map((node, index) => {
      const status = stages[node.key] ?? 'pending'
      const color = status === 'complete' ? '#38C997' : status === 'active' ? '#FF5924' : '#44484F'
      return <group key={node.key} position={node.position}>
        <mesh rotation={[index * .2, index * .35, 0]}><octahedronGeometry args={[status === 'active' ? .3 : .23, 1]} /><meshStandardMaterial color={color} metalness={.85} roughness={.24} emissive={color} emissiveIntensity={status === 'active' ? .35 : .05} /></mesh>
        <mesh><sphereGeometry args={[.36, 12, 8]} /><meshBasicMaterial color={color} wireframe transparent opacity={status === 'pending' ? .04 : .12} /></mesh>
        <Html position={[0, -.55, 0]} center transform distanceFactor={9}><div className="w-24 text-center font-mono text-[8px] tracking-wider" style={{ color }}>{String(index + 1).padStart(2, '0')} {labels[index]}<br /><span className="text-[6px] text-[#777B84]">{status.toUpperCase()}</span></div></Html>
      </group>
    })}
  </group>
}

export default function ReactorScene({ stages }: { stages: Record<string, string> }) {
  const { lowPerformance, reducedMotion } = useSettings()
  return <Canvas dpr={lowPerformance ? 1 : [1, 1.5]} camera={{ position: [0, 2.2, 10.5], fov: 46 }} gl={{ antialias: !lowPerformance, alpha: true }} frameloop={reducedMotion ? 'demand' : 'always'}>
    <ambientLight intensity={.7} /><directionalLight position={[2, 5, 5]} intensity={2.5} /><pointLight position={[0, -3, 3]} intensity={9} color="#FF5924" />
    <Pipeline stages={stages} /><OrbitControls enableZoom={false} enablePan={false} autoRotate={!reducedMotion && !lowPerformance} autoRotateSpeed={.15} />
  </Canvas>
}
