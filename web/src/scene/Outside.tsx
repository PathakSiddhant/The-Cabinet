import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useSky } from "../lib/useSky";
import { lighting } from "./lighting";
import { C, glowMat, mat } from "./materials";

/**
 * Everything outside the office, and the light it casts inside.
 * The building sits on a lawn plot like a model on a table; the sky behind it is the page itself.
 */

/** Sun, sky fill and the "outside decides the inside" lamp level, all from the real sky. */
export function SkyLights() {
  const { sky } = useSky();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const target = useMemo(
    () => ({
      sunColor: new THREE.Color(),
      hemiSky: new THREE.Color(),
      hemiGround: new THREE.Color(),
      dir: new THREE.Vector3(),
    }),
    [],
  );

  useFrame((_, dt) => {
    const k = Math.min(1, dt * 1.5); // glide between states when the time preview jumps
    target.sunColor.set(sky.sunColor);
    target.hemiSky.set(sky.hemiSky);
    target.hemiGround.set(sky.hemiGround);
    target.dir.set(...sky.lightDir).multiplyScalar(40);
    if (sun.current) {
      sun.current.color.lerp(target.sunColor, k);
      sun.current.intensity += (sky.sunIntensity - sun.current.intensity) * k;
      sun.current.position.lerp(target.dir, k);
    }
    if (hemi.current) {
      hemi.current.color.lerp(target.hemiSky, k);
      hemi.current.groundColor.lerp(target.hemiGround, k);
      hemi.current.intensity += (sky.hemiIntensity - hemi.current.intensity) * k;
    }
    if (amb.current) amb.current.intensity += (sky.ambient - amb.current.intensity) * k;
    lighting.interior += (sky.interior - lighting.interior) * k;
    lighting.night += (sky.stars - lighting.night) * k;
    lighting.skyTop = sky.skyTop;
    lighting.skyHorizon = sky.skyHorizon;
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={["#d8e8ff", "#8d7b60", 1]} />
      <ambientLight ref={amb} intensity={0.25} />
      <directionalLight
        ref={sun}
        position={[10, 30, 20]}
        intensity={2.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
    </>
  );
}

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

function Tree({ at, s = 1, kind = 0 }: { at: [number, number]; s?: number; kind?: number }) {
  const leaf = kind === 2 ? C.leafWarm : kind === 1 ? C.leafLight : C.leaf;
  return (
    <group position={[at[0], 0, at[1]]} scale={s}>
      <mesh position={[0, 0.6, 0]} castShadow material={mat(C.trunk)}>
        <cylinderGeometry args={[0.1, 0.15, 1.2, 6]} />
      </mesh>
      {kind === 1 ? (
        <>
          <mesh position={[0, 1.6, 0]} castShadow material={mat(leaf)}>
            <coneGeometry args={[0.8, 1.6, 7]} />
          </mesh>
          <mesh position={[0, 2.3, 0]} castShadow material={mat(leaf)}>
            <coneGeometry args={[0.6, 1.2, 7]} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, 1.7, 0]} castShadow material={mat(leaf)}>
            <icosahedronGeometry args={[0.85, 0]} />
          </mesh>
          <mesh position={[0.45, 1.35, 0.2]} castShadow material={mat(leaf)}>
            <icosahedronGeometry args={[0.55, 0]} />
          </mesh>
          <mesh position={[-0.35, 2.1, -0.2]} castShadow material={mat(leaf)}>
            <icosahedronGeometry args={[0.5, 0]} />
          </mesh>
        </>
      )}
    </group>
  );
}

function Bush({ at, s = 1, flowers }: { at: [number, number]; s?: number; flowers?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} scale={s}>
      <mesh position={[0, 0.3, 0]} castShadow material={mat(C.grassDark)}>
        <icosahedronGeometry args={[0.42, 0]} />
      </mesh>
      {flowers &&
        [
          [0.2, 0.55, 0.15],
          [-0.18, 0.5, 0.2],
          [0.05, 0.62, -0.2],
        ].map((p, i) => (
          <mesh key={i} position={p as [number, number, number]} material={mat(flowers)}>
            <icosahedronGeometry args={[0.07, 0]} />
          </mesh>
        ))}
    </group>
  );
}

/** Street lamp: off in daylight, warm pool of light after dusk. */
function StreetLamp({ at }: { at: [number, number] }) {
  const bulb = useMemo(() => glowMat("#fff2cf", "#ffcf73"), []);
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const on = THREE.MathUtils.smoothstep(lighting.night, 0.05, 0.4);
    bulb.emissiveIntensity = on * 2.2;
    if (light.current) light.current.intensity = on * 4;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 1.4, 0]} castShadow material={mat("#3b4148")}>
        <cylinderGeometry args={[0.05, 0.07, 2.8, 6]} />
      </mesh>
      <mesh position={[0, 2.85, 0]} material={mat("#3b4148")}>
        <coneGeometry args={[0.28, 0.25, 6]} />
      </mesh>
      <mesh position={[0, 2.68, 0]} material={bulb}>
        <sphereGeometry args={[0.13, 10, 8]} />
      </mesh>
      <pointLight ref={light} position={[0, 2.5, 0]} color="#ffcf80" distance={7} decay={1.6} intensity={0} />
    </group>
  );
}

function Cloud({ seed, y }: { seed: number; y: number }) {
  const ref = useRef<THREE.Group>(null);
  const { sky } = useSky();
  const parts = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: 4 + Math.floor(r() * 3) }, () => ({ p: [(r() - 0.5) * 2.6, r() * 0.5, (r() - 0.5) * 1.2] as [number, number, number], s: 0.6 + r() * 0.7 }));
  }, [seed]);
  const start = useMemo(() => rng(seed + 3)() * 70 - 35, [seed]);
  const lane = useMemo(() => (rng(seed + 9)() > 0.5 ? -22 : 20) + rng(seed + 11)() * 6, [seed]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", flatShading: true, transparent: true, opacity: 0.92, roughness: 1 }), []);
  useFrame((s) => {
    if (!ref.current) return;
    const x = ((start + s.clock.elapsedTime * 0.35 + 40) % 80) - 40;
    ref.current.position.set(x, y, lane);
    material.color.lerp(new THREE.Color(sky.cloud), 0.05);
  });
  return (
    <group ref={ref}>
      {parts.map((pt, i) => (
        <mesh key={i} position={pt.p} scale={pt.s} material={material}>
          <icosahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
    </group>
  );
}

export function Outside() {
  const { sky } = useSky();
  const grass = useMemo(() => new THREE.MeshStandardMaterial({ color: C.grass, flatShading: true, roughness: 1 }), []);
  useFrame(() => {
    // Grass picks up the colour of the hour too.
    grass.color.lerp(new THREE.Color(C.grass).lerp(new THREE.Color(sky.ground), 0.35), 0.05);
  });

  const trees = useMemo(() => {
    const r = rng(42);
    const out: { at: [number, number]; s: number; kind: number }[] = [];
    // ring of trees around the plot, leaving the front open as the entrance
    for (let i = 0; i < 34; i++) {
      const side = i % 4;
      let x = 0;
      let z = 0;
      if (side === 0) [x, z] = [-17 + r() * 34, -12.2 - r() * 2.4];
      if (side === 1) [x, z] = [-17.8 - r() * 2.2, -11 + r() * 21];
      if (side === 2) [x, z] = [16.4 + r() * 3, -11 + r() * 13];
      if (side === 3) [x, z] = [-17 + r() * 9, 11.4 + r() * 2];
      out.push({ at: [x, z], s: 0.8 + r() * 0.6, kind: r() > 0.8 ? 2 : r() > 0.5 ? 1 : 0 });
    }
    return out;
  }, []);

  return (
    <group>
      {/* the plot: grass on a thick slab of earth, like a model on a table */}
      <mesh position={[0, -0.2, 0]} receiveShadow material={grass}>
        <boxGeometry args={[42, 0.3, 32]} />
      </mesh>
      <mesh position={[0, -1.2, 0]} material={mat(C.soil)}>
        <boxGeometry args={[41.8, 1.7, 31.8]} />
      </mesh>
      <mesh position={[0, -2.1, 0]} material={mat(C.soilDark)}>
        <boxGeometry args={[41.6, 0.3, 31.6]} />
      </mesh>

      {/* building plinth */}
      <mesh position={[0, -0.09, 0]} receiveShadow material={mat("#cfc9bf")}>
        <boxGeometry args={[27.2, 0.12, 18.2]} />
      </mesh>

      {/* the street along the south edge */}
      <mesh position={[0, -0.04, 13.4]} receiveShadow material={mat(C.road)}>
        <boxGeometry args={[42, 0.04, 3.4]} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[-19 + i * 3.5, -0.015, 13.4]} material={mat(C.roadLine)}>
          <boxGeometry args={[1.6, 0.01, 0.12]} />
        </mesh>
      ))}
      <mesh position={[0, -0.03, 11.25]} receiveShadow material={mat(C.path)}>
        <boxGeometry args={[42, 0.06, 0.9]} />
      </mesh>
      {/* front path to the door */}
      <mesh position={[-0.25, -0.03, 9.95]} receiveShadow material={mat(C.path)}>
        <boxGeometry args={[1.8, 0.06, 1.8]} />
      </mesh>
      {/* side path to the Post Room */}
      <mesh position={[15.2, -0.03, 0.25]} receiveShadow material={mat(C.path)}>
        <boxGeometry args={[4, 0.06, 1.6]} />
      </mesh>

      {trees.map((t, i) => (
        <Tree key={i} {...t} />
      ))}
      {[
        [-11, 10, "#f2b8a6"],
        [-8, 10.1, undefined],
        [-4, 10, "#ffd166"],
        [3.5, 10.1, "#f2b8a6"],
        [7.5, 10, undefined],
        [11, 10.1, "#b7a6e0"],
        [-14.6, -2, "#ffd166"],
        [14.6, -4, undefined],
        [14.8, 4, "#f2b8a6"],
      ].map(([x, z, f], i) => (
        <Bush key={i} at={[x as number, z as number]} s={1.1} flowers={f as string | undefined} />
      ))}

      {[-16, -8, 0, 8, 16].map((x) => (
        <StreetLamp key={x} at={[x, 11.9]} />
      ))}
      <StreetLamp at={[15.2, -1.6]} />

      {/* a bench and a bicycle by the entrance */}
      <group position={[4, 0, 10.4]}>
        <mesh position={[0, 0.42, 0]} castShadow material={mat(C.wood)}>
          <boxGeometry args={[1.6, 0.08, 0.45]} />
        </mesh>
        <mesh position={[0, 0.7, -0.2]} castShadow material={mat(C.wood)}>
          <boxGeometry args={[1.6, 0.35, 0.06]} />
        </mesh>
        {[-0.7, 0.7].map((x) => (
          <mesh key={x} position={[x, 0.2, 0]} material={mat("#3b4148")}>
            <boxGeometry args={[0.06, 0.4, 0.4]} />
          </mesh>
        ))}
      </group>
      <group position={[-3.6, 0, 10.3]} rotation={[0, 0.3, 0]}>
        {[-0.45, 0.45].map((x) => (
          <mesh key={x} position={[x, 0.32, 0]} rotation={[0, Math.PI / 2, 0]} material={mat("#2b3a45")}>
            <torusGeometry args={[0.3, 0.035, 6, 16]} />
          </mesh>
        ))}
        <mesh position={[0, 0.5, 0]} rotation={[0, 0, 0.3]} material={mat(C.coral)}>
          <boxGeometry args={[0.9, 0.05, 0.05]} />
        </mesh>
      </group>

      {[1, 2, 3, 4, 5, 6].map((s) => (
        <Cloud key={s} seed={s * 97} y={9 + (s % 3) * 1.4} />
      ))}
    </group>
  );
}
