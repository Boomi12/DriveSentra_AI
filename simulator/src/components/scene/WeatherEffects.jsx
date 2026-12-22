import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSimStore } from '../../store/useSimStore.js';

const RAIN_COUNT = 900;

export default function WeatherEffects() {
  const rainRef = useRef();
  const flashLightRef = useRef();
  const flashCooldownRef = useRef(2.5);

  const weather = useSimStore((s) => s.environment.weather);
  const rainIntensity = useSimStore((s) => s.environment.rainIntensity);
  const isRaining = rainIntensity > 0 || ['light_rain', 'heavy_rain', 'storm'].includes(weather);
  const isStorm = weather === 'storm';

  const rainPositions = useMemo(() => {
    const arr = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 26;
      arr[i * 3 + 1] = Math.random() * 14;
      arr[i * 3 + 2] = -Math.random() * 38 + 2;
    }
    return arr;
  }, []);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    return geo;
  }, [rainPositions]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (rainRef.current && isRaining) {
      const pos = rainRef.current.geometry.attributes.position.array;
      const speedY = 16 + (rainIntensity / 100) * 18;
      const speedZ = 6 + (useSimStore.getState().vehicle.speed / 3.6) * 0.45;
      for (let i = 0; i < RAIN_COUNT; i++) {
        pos[i * 3 + 1] -= speedY * dt;
        pos[i * 3 + 2] += speedZ * dt;
        if (pos[i * 3 + 1] < 0) {
          pos[i * 3 + 1] = 12 + Math.random() * 4;
        }
        if (pos[i * 3 + 2] > 2.5) {
          pos[i * 3 + 2] = -36;
        }
      }
      rainRef.current.geometry.attributes.position.needsUpdate = true;
    }

    // Lightning flashes during storms
    if (flashLightRef.current) {
      if (isStorm) {
        flashCooldownRef.current -= dt;
        if (flashCooldownRef.current <= 0) {
          flashLightRef.current.intensity = 3.5;
          flashCooldownRef.current = 3 + Math.random() * 5;
        } else {
          flashLightRef.current.intensity = Math.max(0, flashLightRef.current.intensity - dt * 16);
        }
      } else {
        flashLightRef.current.intensity = 0;
      }
    }
  });

  const visibleOpacity = isRaining ? Math.min(0.85, 0.25 + (rainIntensity / 100) * 0.6) : 0;

  return (
    <group>
      {isRaining && (
        <points ref={rainRef} geometry={geometry}>
          <pointsMaterial
            color="#cbd5e1"
            size={isStorm ? 0.14 : 0.1}
            transparent
            opacity={visibleOpacity}
            depthWrite={false}
          />
        </points>
      )}
      <directionalLight ref={flashLightRef} position={[6, 20, -35]} color="#e0f2fe" intensity={0} />
    </group>
  );
}

