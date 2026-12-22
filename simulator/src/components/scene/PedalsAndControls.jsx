import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSimStore } from '../../store/useSimStore.js';

export default function PedalsAndControls() {
  const gasRef = useRef();
  const brakeRef = useRef();

  useFrame(() => {
    const { throttle, brake } = useSimStore.getState().vehicle;
    if (gasRef.current) {
      gasRef.current.rotation.x = -0.35 - throttle * 0.28;
    }
    if (brakeRef.current) {
      brakeRef.current.rotation.x = -0.35 - brake * 0.24;
    }
  });

  return (
    <group position={[-0.36, 0.56, -0.94]}>
      {/* Brake pedal (wider, left) */}
      <group ref={brakeRef} position={[-0.09, 0.02, 0]} rotation={[-0.35, 0, 0]}>
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.02, 0.14, 0.018]} />
          <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <boxGeometry args={[0.09, 0.065, 0.016]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.45} />
        </mesh>
      </group>

      {/* Accelerator pedal (tall, right) */}
      <group ref={gasRef} position={[0.09, 0.02, 0]} rotation={[-0.35, 0, 0]}>
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[0.018, 0.16, 0.016]} />
          <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.01, 0.012]}>
          <boxGeometry args={[0.058, 0.115, 0.014]} />
          <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.32} />
        </mesh>
      </group>
    </group>
  );
}

