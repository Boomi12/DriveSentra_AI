import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSimStore } from '../../store/useSimStore.js';

export default function SteeringWheel() {
  const wheelRef = useRef();
  const dragStartRef = useRef(null);

  const setInput = useSimStore((s) => s.setInput);

  useFrame(() => {
    if (!wheelRef.current) return;
    const { steeringAngle } = useSimStore.getState().vehicle;
    // Rotate up to +/- 160 degrees visually
    wheelRef.current.rotation.z = -steeringAngle * 2.1;
  });

  const onPointerDown = (e) => {
    e.stopPropagation();
    dragStartRef.current = e.clientX;
    e.target.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (dragStartRef.current === null) return;
    const dx = e.clientX - dragStartRef.current;
    const normalized = Math.max(-1, Math.min(1, dx / 110));
    setInput('wheelDrag', normalized);
  };

  const onPointerUp = () => {
    dragStartRef.current = null;
    setInput('wheelDrag', 0);
  };

  return (
    <group
      position={[-0.36, 0.96, -0.58]}
      rotation={[-0.32, 0, 0]}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      {/* Steering column shaft */}
      <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.068, 0.36, 16]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.3} />
      </mesh>

      {/* Rotating wheel assembly */}
      <group ref={wheelRef}>
        {/* Outer leather rim */}
        <mesh castShadow>
          <torusGeometry args={[0.21, 0.024, 18, 48]} />
          <meshStandardMaterial color="#0f172a" roughness={0.48} metalness={0.18} />
        </mesh>

        {/* Top red center racing marker */}
        <mesh position={[0, 0.21, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.024, 0.008, 8, 16]} />
          <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.4} roughness={0.4} />
        </mesh>

        {/* Horizontal brushed aluminum spokes */}
        <mesh position={[-0.1, -0.015, 0]} rotation={[0, 0, 0.12]}>
          <boxGeometry args={[0.17, 0.036, 0.022]} />
          <meshStandardMaterial color="#64748b" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh position={[0.1, -0.015, 0]} rotation={[0, 0, -0.12]}>
          <boxGeometry args={[0.17, 0.036, 0.022]} />
          <meshStandardMaterial color="#64748b" metalness={0.78} roughness={0.28} />
        </mesh>

        {/* Bottom spoke */}
        <mesh position={[0, -0.11, 0]}>
          <boxGeometry args={[0.044, 0.16, 0.022]} />
          <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.3} />
        </mesh>

        {/* Center airbag horn hub */}
        <mesh position={[0, -0.01, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.072, 0.08, 0.045, 24]} />
          <meshStandardMaterial color="#111827" roughness={0.55} metalness={0.25} />
        </mesh>

        {/* Center DriveSentra badge ring */}
        <mesh position={[0, -0.01, 0.034]}>
          <torusGeometry args={[0.024, 0.003, 8, 24]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.9} metalness={0.8} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}

