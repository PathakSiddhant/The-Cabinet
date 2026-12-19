import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { lighting } from "./lighting";
import { C, glowMat, mat } from "./materials";

/** Low-poly furniture for a bright, modern office. Everything is boxes and cylinders, so every room shares one hand-made look. */

type V3 = [number, number, number];

export function B({ p, s, c, cast = true, m, r }: { p: V3; s: V3; c?: string; cast?: boolean; m?: THREE.Material; r?: V3 }) {
  return (
    <mesh position={p} rotation={r} castShadow={cast} receiveShadow material={m ?? mat(c ?? C.wood)}>
      <boxGeometry args={s} />
    </mesh>
  );
}

function Cyl({ p, r, h, c, seg = 12, rot, m }: { p: V3; r: number | [number, number]; h: number; c?: string; seg?: number; rot?: V3; m?: THREE.Material }) {
  const [rt, rb] = Array.isArray(r) ? r : [r, r];
  return (
    <mesh position={p} rotation={rot} castShadow receiveShadow material={m ?? mat(c ?? C.wood)}>
      <cylinderGeometry args={[rt, rb, h, seg]} />
    </mesh>
  );
}

/** White desk top on oak legs. */
export function Desk({ at, rot = 0, w = 1.8, d = 0.85, top = C.white }: { at: [number, number]; rot?: number; w?: number; d?: number; top?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, rot, 0]}>
      <B p={[0, 0.74, 0]} s={[w, 0.05, d]} c={top} />
      {[
        [-w / 2 + 0.08, -d / 2 + 0.08],
        [w / 2 - 0.08, -d / 2 + 0.08],
        [-w / 2 + 0.08, d / 2 - 0.08],
        [w / 2 - 0.08, d / 2 - 0.08],
      ].map(([x, z]) => (
        <B key={`${x}${z}`} p={[x, 0.36, z]} s={[0.05, 0.72, 0.05]} c={C.woodDark} />
      ))}
      <B p={[0, 0.66, -d / 2 + 0.06]} s={[w - 0.2, 0.1, 0.02]} c={C.wood} cast={false} />
    </group>
  );
}

/** Desk lamp with a mustard shade. Lights up when its owner works here, and with the dusk outside. */
export function Lamp({ at, y = 0.77, on }: { at: [number, number]; y?: number; on: boolean }) {
  const light = useRef<THREE.PointLight>(null);
  const shade = useMemo(() => glowMat(C.mustard, "#ffcf6a"), []);
  useFrame((_, dt) => {
    const target = Math.max(on ? 2.4 : 0, lighting.interior * 1.8);
    if (light.current) light.current.intensity += (target - light.current.intensity) * Math.min(1, dt * 3);
    shade.emissiveIntensity = (light.current?.intensity ?? 0) * 0.18;
  });
  return (
    <group position={[at[0], y, at[1]]}>
      <Cyl p={[0, 0.02, 0]} r={0.1} h={0.04} c="#2b3a45" />
      <B p={[0.05, 0.22, 0]} s={[0.025, 0.42, 0.025]} r={[0, 0, -0.25]} c="#2b3a45" />
      <mesh position={[0.14, 0.42, 0.05]} rotation={[0.3, 0, -0.4]} castShadow material={shade}>
        <coneGeometry args={[0.12, 0.16, 10, 1, true]} />
      </mesh>
      <pointLight ref={light} position={[0.14, 0.3, 0.12]} color={C.lamp} distance={4} decay={1.6} intensity={0} />
    </group>
  );
}

/** A slim monitor. The screen wakes and scrolls while research runs. */
export function Terminal({ at, rot = 0, active }: { at: [number, number]; rot?: number; active: boolean }) {
  const screenMat = useMemo(() => glowMat(C.screen, C.screenOn), []);
  const lines = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const target = active ? 0.9 + Math.sin(t * 18) * 0.05 : 0.12;
    screenMat.emissiveIntensity += (target - screenMat.emissiveIntensity) * 0.08;
    if (lines.current) {
      lines.current.visible = active;
      lines.current.children.forEach((l, i) => {
        l.position.y = 0.17 - ((t * 0.35 + i * 0.12) % 1) * 0.34;
        l.scale.x = 0.35 + Math.abs(Math.sin(i * 7.1 + Math.floor(t * 2))) * 0.6;
      });
    }
  });
  return (
    <group position={[at[0], 0.77, at[1]]} rotation={[0, rot, 0]}>
      <B p={[0, 0.01, 0]} s={[0.28, 0.02, 0.2]} c="#2b3a45" />
      <B p={[0, 0.17, -0.04]} s={[0.04, 0.32, 0.04]} c="#2b3a45" />
      <B p={[0, 0.42, 0]} s={[0.86, 0.5, 0.035]} c="#1d262d" />
      <mesh position={[0, 0.42, 0.019]} material={screenMat}>
        <boxGeometry args={[0.8, 0.44, 0.004]} />
      </mesh>
      <group ref={lines} position={[0, 0.42, 0.023]}>
        {Array.from({ length: 7 }).map((_, i) => (
          <mesh key={i} position={[-0.08, 0, 0]} material={mat("#e9fff4", { emissive: "#c9ffe6", emissiveIntensity: 1 })}>
            <boxGeometry args={[0.5, 0.018, 0.002]} />
          </mesh>
        ))}
      </group>
      <B p={[0, 0.012, 0.32]} s={[0.5, 0.02, 0.16]} c="#e6e3dc" />
      <B p={[0.36, 0.012, 0.34]} s={[0.08, 0.02, 0.12]} c="#e6e3dc" />
      {/* coffee mug */}
      <Cyl p={[-0.5, 0.06, 0.28]} r={0.045} h={0.1} c={C.coral} />
    </group>
  );
}

/** A modern task chair. Colour per seat keeps the office cheerful. */
export function Chair({ at, rot = 0, seat = C.teal }: { at: [number, number]; rot?: number; seat?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, rot, 0]}>
      <B p={[0, 0.46, 0]} s={[0.5, 0.08, 0.48]} c={seat} />
      <B p={[0, 0.8, -0.22]} s={[0.48, 0.56, 0.07]} c={seat} />
      <Cyl p={[0, 0.24, 0]} r={0.035} h={0.42} c="#2b3a45" />
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return <B key={i} p={[Math.cos(a) * 0.17, 0.04, Math.sin(a) * 0.17]} s={[0.34, 0.035, 0.05]} r={[0, -a, 0]} c="#2b3a45" />;
      })}
    </group>
  );
}

/** Pendant light. Glows from dusk onwards. */
export function Pendant({ at, y = 2.2, color = C.mustard, cord = 0.5 }: { at: [number, number]; y?: number; color?: string; cord?: number }) {
  const shade = useMemo(() => glowMat(color, "#ffd98a"), [color]);
  const bulb = useMemo(() => glowMat("#fff6dd", "#ffe2a0"), []);
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const k = lighting.interior;
    shade.emissiveIntensity = k * 0.25;
    bulb.emissiveIntensity = 0.2 + k * 2;
    if (light.current) light.current.intensity = k * 3.2;
  });
  return (
    <group position={[at[0], y, at[1]]}>
      <mesh position={[0, cord / 2, 0]} material={mat("#2b3a45")}>
        <cylinderGeometry args={[0.008, 0.008, cord, 4]} />
      </mesh>
      <mesh material={shade} castShadow>
        <coneGeometry args={[0.26, 0.24, 14, 1, true]} />
      </mesh>
      <mesh position={[0, -0.09, 0]} material={bulb}>
        <sphereGeometry args={[0.07, 8, 6]} />
      </mesh>
      <pointLight ref={light} position={[0, -0.25, 0]} color="#ffdca0" distance={6} decay={1.5} intensity={0} />
    </group>
  );
}

/** Writing desk with paper, a pen pot and a quill that scribbles while Balthazar writes. */
export function WritingTable({ at, writing }: { at: [number, number]; writing: boolean }) {
  const quill = useRef<THREE.Group>(null);
  const sheet = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (quill.current) {
      quill.current.position.x = writing ? 0.12 + Math.sin(t * 6) * 0.12 : 0.32;
      quill.current.position.z = writing ? 0.05 + Math.sin(t * 1.3) * 0.08 : 0.08;
      quill.current.rotation.z = writing ? -0.5 + Math.sin(t * 12) * 0.08 : -0.3;
    }
    if (sheet.current) sheet.current.scale.z = writing ? 0.75 + ((t * 0.05) % 0.25) : 1;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Desk at={[0, 0]} w={1.7} d={0.9} top={C.woodLight} />
      <group position={[0, 0.775, 0]}>
        <mesh ref={sheet} position={[0, 0, 0.02]} receiveShadow material={mat(C.paper)}>
          <boxGeometry args={[0.5, 0.008, 0.66]} />
        </mesh>
        <B p={[-0.34, 0.004, -0.05]} s={[0.46, 0.006, 0.6]} c={C.paperDim} cast={false} r={[0, 0.12, 0]} />
      </group>
      <Cyl p={[0.62, 0.84, -0.25]} r={[0.07, 0.07]} h={0.16} c={C.teal} />
      <group ref={quill} position={[0.32, 0.92, 0.08]}>
        <mesh rotation={[0, 0, -0.3]} castShadow material={mat(C.coral)}>
          <coneGeometry args={[0.035, 0.42, 4]} />
        </mesh>
      </group>
    </group>
  );
}

/** Filing cabinet in sage. The top drawer slides out when Balthazar checks the ledger. */
export function LedgerCabinet({ at, open }: { at: [number, number]; open: boolean }) {
  const drawer = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!drawer.current) return;
    const target = open ? 0.38 : 0;
    drawer.current.position.x += (target - drawer.current.position.x) * Math.min(1, dt * 5);
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <B p={[0, 0.7, 0]} s={[0.62, 1.4, 1.0]} c={C.sageDark} />
      {[0.25, 0.6, 0.95].map((y) => (
        <group key={y}>
          <B p={[0.315, y, 0]} s={[0.02, 0.3, 0.9]} c={C.sage} cast={false} />
          <B p={[0.335, y + 0.06, 0]} s={[0.03, 0.03, 0.22]} c={C.woodDark} cast={false} />
        </group>
      ))}
      <group ref={drawer} position={[0, 1.25, 0]}>
        <B p={[0.0, 0, 0]} s={[0.6, 0.28, 0.9]} c={C.sage} />
        <B p={[0.315, 0, 0]} s={[0.02, 0.28, 0.9]} c={C.sageDark} />
        {[-0.3, -0.18, -0.06, 0.06, 0.18].map((z, i) => (
          <B key={z} p={[0, 0.16, z]} s={[0.5, 0.1, 0.008]} c={i % 2 ? C.mustard : C.paper} cast={false} />
        ))}
      </group>
      {/* succulent on top */}
      <Cyl p={[0, 1.47, -0.25]} r={[0.09, 0.07]} h={0.14} c={C.coral} />
      <mesh position={[0, 1.6, -0.25]} material={mat(C.leaf)}>
        <icosahedronGeometry args={[0.11, 0]} />
      </mesh>
    </group>
  );
}

/** Round review table with a swing-arm magnifier lamp. */
export function ReviewTable({ at, active }: { at: [number, number]; active: boolean }) {
  const arm = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (arm.current) arm.current.rotation.y = active ? Math.sin(state.clock.elapsedTime * 0.8) * 0.35 : 0.2;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Cyl p={[0, 0.72, 0]} r={0.62} h={0.05} c={C.white} seg={20} />
      <Cyl p={[0, 0.36, 0]} r={0.05} h={0.7} c={C.woodDark} />
      <Cyl p={[0, 0.03, 0]} r={0.32} h={0.04} c={C.woodDark} seg={16} />
      <B p={[-0.12, 0.755, 0.05]} s={[0.36, 0.008, 0.48]} c={C.paper} />
      <group ref={arm} position={[0.4, 0.75, -0.3]}>
        <Cyl p={[0, 0.04, 0]} r={0.08} h={0.06} c="#2b3a45" />
        <Cyl p={[0, 0.3, 0]} r={0.015} h={0.5} c="#2b3a45" />
        <group position={[-0.32, 0.55, 0.22]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mat(C.coral)}>
            <torusGeometry args={[0.12, 0.02, 6, 18]} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mat("#cfeaf5", { transparent: true, opacity: 0.35 })}>
            <circleGeometry args={[0.11, 16]} />
          </mesh>
          {active && <pointLight color="#fff3d6" intensity={1.6} distance={2.2} position={[0, -0.1, 0]} />}
        </group>
      </group>
      <Chair at={[0.85, 0]} rot={-Math.PI / 2} seat={C.mustard} />
    </group>
  );
}

/** Out-tray feeding the brass mail tube. */
export function Outbox({ at, busy }: { at: [number, number]; busy: boolean }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <B p={[0, 0.45, 0]} s={[0.8, 0.9, 0.9]} c={C.white} />
      <B p={[0, 0.45, 0.452]} s={[0.7, 0.8, 0.01]} c={C.mustard} cast={false} />
      <B p={[0, 0.92, 0]} s={[0.66, 0.05, 0.7]} c={C.steel} />
      <B p={[0, 0.96, 0]} s={[0.5, 0.04, 0.56]} c={busy ? C.paper : C.paperDim} />
      <Cyl p={[0, 1.4, 0]} r={0.16} h={0.8} c="#c9a45c" seg={14} />
      <Cyl p={[0, 1.02, 0]} r={0.2} h={0.08} c="#c9a45c" seg={14} />
    </group>
  );
}

/** Pigeonhole shelf full of letters: the archive Balthazar reads while studying. */
export function LetterShelf({ at }: { at: [number, number] }) {
  const holes: V3[] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) holes.push([0, 0.35 + r * 0.42, -0.6 + c * 0.4]);
  const colors = [C.paper, C.mustard, C.paper, C.blush, C.paper, C.teal];
  return (
    <group position={[at[0], 0, at[1]]}>
      <B p={[0, 1.0, 0]} s={[0.45, 2.0, 1.7]} c={C.woodLight} />
      {holes.map((h, i) => (
        <group key={i}>
          <B p={[0.2, h[1], h[2]]} s={[0.06, 0.34, 0.34]} c="#9c7350" cast={false} />
          {(i * 7) % 3 !== 0 && <B p={[0.22, h[1] - 0.05, h[2] + 0.02]} s={[0.06, 0.18, 0.26]} c={colors[i % colors.length]} cast={false} />}
        </group>
      ))}
    </group>
  );
}

/** A tall perch stand with a little swing: where Balthazar hangs out between briefs. */
export function Perch({ at }: { at: [number, number] }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Cyl p={[0, 0.03, 0]} r={0.34} h={0.06} c={C.woodDark} seg={16} />
      <Cyl p={[0, 0.5, 0]} r={0.035} h={0.95} c={C.woodDark} />
      <Cyl p={[0, 0.98, 0]} r={0.035} h={0.8} c={C.mustard} rot={[0, 0, Math.PI / 2]} />
      <mesh position={[0.4, 1.0, 0]} material={mat(C.coral)}>
        <sphereGeometry args={[0.06, 8, 6]} />
      </mesh>
      <mesh position={[-0.4, 1.0, 0]} material={mat(C.coral)}>
        <sphereGeometry args={[0.06, 8, 6]} />
      </mesh>
    </group>
  );
}

export function Rug({ at, size, color, round }: { at: [number, number]; size: [number, number]; color: string; round?: boolean }) {
  if (round)
    return (
      <mesh position={[at[0], 0.008, at[1]]} scale={[size[0] / 2, 1, size[1] / 2]} receiveShadow material={mat(color)}>
        <cylinderGeometry args={[1, 1, 0.012, 28]} />
      </mesh>
    );
  return <B p={[at[0], 0.008, at[1]]} s={[size[0], 0.012, size[1]]} c={color} cast={false} />;
}

/** Big leafy plant in a pot. Startups are legally required to have several. */
export function Plant({ at, s = 1, pot = C.white }: { at: [number, number]; s?: number; pot?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} scale={s}>
      <Cyl p={[0, 0.25, 0]} r={[0.24, 0.18]} h={0.5} c={pot} seg={10} />
      <mesh position={[0, 0.85, 0]} castShadow material={mat(C.leaf)}>
        <icosahedronGeometry args={[0.45, 0]} />
      </mesh>
      <mesh position={[0.2, 1.2, 0.08]} castShadow material={mat(C.leafLight)}>
        <icosahedronGeometry args={[0.3, 0]} />
      </mesh>
      <mesh position={[-0.22, 1.1, -0.1]} castShadow material={mat(C.leafLight)}>
        <icosahedronGeometry args={[0.26, 0]} />
      </mesh>
    </group>
  );
}

/** A comfy sofa. */
export function Sofa({ at, rot = 0, color = C.navy }: { at: [number, number]; rot?: number; color?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, rot, 0]}>
      <B p={[0, 0.25, 0]} s={[2, 0.3, 0.85]} c={color} />
      <B p={[0, 0.6, -0.34]} s={[2, 0.5, 0.18]} c={color} />
      <B p={[-0.92, 0.45, 0]} s={[0.18, 0.3, 0.85]} c={color} />
      <B p={[0.92, 0.45, 0]} s={[0.18, 0.3, 0.85]} c={color} />
      <B p={[-0.45, 0.45, 0.02]} s={[0.8, 0.1, 0.7]} c={color} />
      <B p={[0.45, 0.45, 0.02]} s={[0.8, 0.1, 0.7]} c={color} />
      <B p={[0.5, 0.62, -0.18]} s={[0.32, 0.28, 0.1]} c={C.mustard} r={[0.2, 0, 0.1]} />
    </group>
  );
}

/** Whiteboard with sticky notes. */
export function Whiteboard({ at, rot = 0 }: { at: [number, number]; rot?: number }) {
  const notes: [number, number, string][] = [
    [-0.6, 0.25, C.mustard],
    [-0.25, 0.3, C.blush],
    [0.15, 0.2, C.mustard],
    [0.55, 0.28, C.sage],
    [-0.45, -0.15, C.lilac],
    [0.3, -0.18, C.blush],
  ];
  return (
    <group position={[at[0], 1.45, at[1]]} rotation={[0, rot, 0]}>
      <B p={[0, 0, 0]} s={[1.8, 1.0, 0.04]} c={C.paper} />
      <B p={[0, -0.53, 0.04]} s={[1.8, 0.04, 0.1]} c={C.steel} />
      {notes.map(([x, y, c], i) => (
        <B key={i} p={[x, y, 0.025]} s={[0.22, 0.2, 0.01]} c={c} cast={false} r={[0, 0, (i % 3) * 0.06 - 0.06]} />
      ))}
      <B p={[-0.1, 0.02, 0.025]} s={[0.9, 0.015, 0.005]} c={C.navy} cast={false} />
    </group>
  );
}

/** Oval cabinet table in the glass meeting room. Seats with a minister get a lit nameplate. */
export function CabinetTable({ at, seats }: { at: [number, number]; seats: { color: string | null }[] }) {
  const n = seats.length;
  const seatColors = [C.mustard, C.teal, C.coral, C.navy, C.lilac, C.sageDark];
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.74, 0]} scale={[1.9, 1, 1]} castShadow receiveShadow material={mat(C.woodLight)}>
        <cylinderGeometry args={[1.2, 1.2, 0.07, 32]} />
      </mesh>
      <Cyl p={[-0.9, 0.37, 0]} r={0.09} h={0.7} c={C.woodDark} />
      <Cyl p={[0.9, 0.37, 0]} r={0.09} h={0.7} c={C.woodDark} />
      {seats.map((seat, i) => {
        const a = (i / n) * Math.PI * 2 + Math.PI / 2;
        const x = Math.cos(a) * 2.75;
        const z = Math.sin(a) * 1.65;
        return (
          <group key={i}>
            <Chair at={[x, z]} rot={-a - Math.PI / 2} seat={seat.color ? seatColors[i % seatColors.length] : "#c9c4bb"} />
            <mesh position={[x * 0.66, 0.8, z * 0.66]} rotation={[0, -a - Math.PI / 2, 0]} material={mat(seat.color ?? "#d6d1c7", { emissive: seat.color ?? undefined, emissiveIntensity: seat.color ? 0.6 : 0 })}>
              <boxGeometry args={[0.36, 0.08, 0.05]} />
            </mesh>
          </group>
        );
      })}
      {/* laptops and a jug of water */}
      <B p={[-0.7, 0.785, 0.3]} s={[0.36, 0.02, 0.26]} c="#c7ccd1" />
      <Cyl p={[0.2, 0.86, -0.1]} r={[0.07, 0.09]} h={0.18} m={mat(C.glass, { transparent: true, opacity: 0.5 })} />
    </group>
  );
}

/** A hot desk nobody has claimed yet: boxes still taped up. */
export function VacantDesk({ at, rot = 0 }: { at: [number, number]; rot?: number }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, rot, 0]}>
      <Desk at={[0, 0]} w={1.8} />
      <Chair at={[0, 0.75]} rot={Math.PI} seat="#c9c4bb" />
      <B p={[-0.4, 0.95, -0.1]} s={[0.5, 0.36, 0.4]} c="#c9a072" />
      <B p={[-0.4, 1.135, -0.1]} s={[0.08, 0.005, 0.42]} c="#e6d3a8" cast={false} />
      <B p={[0.25, 0.86, 0.05]} s={[0.36, 0.2, 0.3]} c="#d2ab7c" r={[0, 0.3, 0]} />
    </group>
  );
}

/** The red post box in the Post Room where finished drafts arrive. */
export function Postbox({ at, flash }: { at: [number, number]; flash: number }) {
  const lampMat = useMemo(() => glowMat("#ffe9a8", "#ffcf5a"), []);
  useFrame((state) => {
    const since = state.clock.elapsedTime - flash;
    lampMat.emissiveIntensity = flash > 0 && since < 2.5 ? 1.8 * (1 - since / 2.5) + 0.25 : 0.25;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Cyl p={[0, 0.65, 0]} r={0.38} h={1.3} c={C.red} seg={16} />
      <mesh position={[0, 1.3, 0]} castShadow material={mat("#c23e32")}>
        <sphereGeometry args={[0.4, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <B p={[0, 1.05, 0.37]} s={[0.36, 0.06, 0.04]} c="#2b2b2b" cast={false} />
      <mesh position={[0, 1.82, 0]} material={lampMat}>
        <sphereGeometry args={[0.1, 10, 8]} />
      </mesh>
      <Cyl p={[0, 1.7, 0]} r={0.025} h={0.22} c={C.steelDark} />
    </group>
  );
}

/** Pantry counter with a coffee machine (the Post Room doubles as the kitchen). */
export function Pantry({ at, rot = 0 }: { at: [number, number]; rot?: number }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, rot, 0]}>
      <B p={[0, 0.45, 0]} s={[2.6, 0.9, 0.7]} c={C.white} />
      <B p={[0, 0.92, 0]} s={[2.7, 0.05, 0.76]} c={C.woodLight} />
      <B p={[-0.8, 1.15, -0.1]} s={[0.36, 0.42, 0.36]} c="#2b3a45" />
      <B p={[-0.8, 1.12, 0.09]} s={[0.1, 0.06, 0.04]} c={C.coral} cast={false} />
      <Cyl p={[-0.35, 1.0, 0.1]} r={0.05} h={0.12} c={C.mustard} />
      <Cyl p={[-0.2, 1.0, 0.1]} r={0.05} h={0.12} c={C.teal} />
      <mesh position={[0.7, 1.05, 0]} material={mat(C.mustard)}>
        <sphereGeometry args={[0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {[0.55, 0.75, 0.9].map((x, i) => (
        <mesh key={x} position={[x, 1.12, 0.02 * i]} material={mat(i === 1 ? C.coral : "#f2c14e")}>
          <sphereGeometry args={[0.06, 6, 5]} />
        </mesh>
      ))}
    </group>
  );
}

export function BeanBag({ at, color = C.coral }: { at: [number, number]; color?: string }) {
  return (
    <mesh position={[at[0], 0.25, at[1]]} scale={[0.5, 0.32, 0.5]} castShadow receiveShadow material={mat(color)}>
      <icosahedronGeometry args={[1, 1]} />
    </mesh>
  );
}
