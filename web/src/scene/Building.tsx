import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { C, mat } from "./materials";
import { lighting } from "./lighting";
import { LOW_WALL_H, ROOMS, WALL_H, type RoomSpec } from "./layout";

/**
 * The building shell as a cut-away diorama: north and west walls stand full height
 * with big windows, the south and east walls are cut low so you can look in.
 * The Cabinet Room is a glass meeting room in the middle of the north row.
 */

const T = 0.16; // wall thickness

function Box({ at, size, color, cast = false, receive = true }: { at: [number, number, number]; size: [number, number, number]; color: string; cast?: boolean; receive?: boolean }) {
  return (
    <mesh position={at} castShadow={cast} receiveShadow={receive} material={mat(color)}>
      <boxGeometry args={size} />
    </mesh>
  );
}

function Floor({ room }: { room: RoomSpec }) {
  const [x, z] = room.at;
  const [w, d] = room.size;
  const cx = x + w / 2;
  const cz = z + d / 2;
  const strips = useMemo(() => {
    if (room.floor !== "parquet") return [];
    const out: { x: number; z: number; len: number; dark: boolean }[] = [];
    // staggered planks for a real floor, not stripes
    for (let i = 0, zz = z + 0.2; zz < z + d - 0.05; zz += 0.4, i++) {
      let xx = x + (i % 3) * 0.55;
      const first = xx - x;
      if (first > 0.05) out.push({ x: x + first / 2, z: zz, len: first - 0.02, dark: i % 2 === 1 });
      for (; xx < x + w - 0.05; xx += 1.65) {
        const len = Math.min(1.63, x + w - xx);
        out.push({ x: xx + len / 2, z: zz, len: len - 0.02, dark: (i + Math.round(xx)) % 2 === 0 });
      }
    }
    return out;
  }, [room.floor, x, z, w, d]);
  const chips = useMemo(() => {
    if (room.floor !== "tile") return [];
    const out: { x: number; z: number; s: number }[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 70; i++) out.push({ x: x + 0.2 + rnd() * (w - 0.4), z: z + 0.2 + rnd() * (d - 0.4), s: 0.05 + rnd() * 0.09 });
    return out;
  }, [room.floor, x, z, w, d]);

  const base = room.floor === "baize" ? C.sageDark : room.floor === "tile" ? C.terrazzo : C.parquetDark;
  return (
    <group>
      <Box at={[cx, -0.05, cz]} size={[w, 0.1, d]} color={base} />
      {strips.map((p, i) => (
        <Box key={i} at={[p.x, 0.002, p.z]} size={[p.len, 0.004, 0.38]} color={p.dark ? C.parquetDark : C.parquet} />
      ))}
      {chips.map((c, i) => (
        <mesh key={i} position={[c.x, 0.003, c.z]} rotation={[-Math.PI / 2, 0, i]} material={mat(i % 3 ? C.terrazzoChip : "#a8b8ad")}>
          <circleGeometry args={[c.s, 5]} />
        </mesh>
      ))}
      {room.floor === "baize" && <Box at={[cx, 0.004, cz]} size={[w - 0.9, 0.008, d - 0.9]} color={C.sage} />}
    </group>
  );
}

function Wall({ from, to, full, door }: { from: [number, number]; to: [number, number]; full: boolean; door?: [number, number] }) {
  const h = full ? WALL_H : LOW_WALL_H;
  const horizontal = from[1] === to[1];
  const segs: [number, number][] = [];
  const a = horizontal ? from[0] : from[1];
  const b = horizontal ? to[0] : to[1];
  if (door) {
    if (door[0] > a) segs.push([a, door[0]]);
    if (door[1] < b) segs.push([door[1], b]);
  } else segs.push([a, b]);
  return (
    <group>
      {segs.map(([s, e]) => {
        const len = e - s;
        const mid = (s + e) / 2;
        const pos: [number, number, number] = horizontal ? [mid, h / 2, from[1]] : [from[0], h / 2, mid];
        const size: [number, number, number] = horizontal ? [len, h, T] : [T, h, len];
        const cap: [number, number, number] = horizontal ? [mid, h + 0.015, from[1]] : [from[0], h + 0.015, mid];
        const capSize: [number, number, number] = horizontal ? [len, 0.03, T + 0.03] : [T + 0.03, 0.03, len];
        return (
          <group key={`${s}-${e}`}>
            <Box at={pos} size={size} color={full ? C.wall : C.wallLow} cast={full} />
            <Box at={cap} size={capSize} color={full ? C.wallTop : C.trim} />
            {full && <Box at={horizontal ? [mid, 0.05, from[1] + T / 2 + 0.005] : [from[0] + T / 2 + 0.005, 0.05, mid]} size={horizontal ? [len, 0.1, 0.012] : [0.012, 0.1, len]} color={C.trim} />}
          </group>
        );
      })}
    </group>
  );
}

/** A glass partition with slim oak mullions. */
function Glass({ from, to, door }: { from: [number, number]; to: [number, number]; door?: [number, number] }) {
  const horizontal = from[1] === to[1];
  const a = horizontal ? from[0] : from[1];
  const b = horizontal ? to[0] : to[1];
  const segs: [number, number][] = door ? [[a, door[0]], [door[1], b]].filter(([s, e]) => e - s > 0.05) as [number, number][] : [[a, b]];
  const h = 2.1;
  return (
    <group>
      {segs.map(([s, e]) => {
        const len = e - s;
        const mid = (s + e) / 2;
        const mullions = Math.max(1, Math.round(len / 1.2));
        return (
          <group key={`${s}-${e}`}>
            <mesh position={horizontal ? [mid, h / 2, from[1]] : [from[0], h / 2, mid]} material={mat(C.glass, { transparent: true, opacity: 0.22, roughness: 0.1 })}>
              <boxGeometry args={horizontal ? [len, h, 0.03] : [0.03, h, len]} />
            </mesh>
            {Array.from({ length: mullions + 1 }, (_, i) => {
              const p = s + (len * i) / mullions;
              return <Box key={i} at={horizontal ? [p, h / 2, from[1]] : [from[0], h / 2, p]} size={[0.05, h, 0.05]} color={C.woodDark} cast />;
            })}
            <Box at={horizontal ? [mid, h, from[1]] : [from[0], h, mid]} size={horizontal ? [len, 0.05, 0.06] : [0.06, 0.05, len]} color={C.woodDark} />
            <Box at={horizontal ? [mid, 0.03, from[1]] : [from[0], 0.03, mid]} size={horizontal ? [len, 0.06, 0.06] : [0.06, 0.06, len]} color={C.woodDark} />
          </group>
        );
      })}
    </group>
  );
}

/** Windows show the sky outside; after dark they glow faintly warm from the lamps inside. */
function Window({ x, z, w = 1.8, side = "north" }: { x: number; z: number; w?: number; side?: "north" | "west" }) {
  const glass = useRef<THREE.MeshStandardMaterial>(null);
  const color = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const m = glass.current;
    if (!m) return;
    color.set(lighting.skyHorizon).lerp(new THREE.Color("#ffd9a0"), lighting.night * 0.35);
    m.color.copy(color);
    m.emissive.copy(color);
    m.emissiveIntensity = 0.25 + (1 - lighting.night) * 0.35;
  });
  const rot: [number, number, number] = side === "north" ? [0, 0, 0] : [0, Math.PI / 2, 0];
  const offset = T / 2 + 0.012;
  const pos: [number, number, number] = side === "north" ? [x, 1.35, z + offset] : [x + offset, 1.35, z];
  return (
    <group position={pos} rotation={rot}>
      <mesh>
        <boxGeometry args={[w, 1.5, 0.02]} />
        <meshStandardMaterial ref={glass} flatShading roughness={0.15} />
      </mesh>
      {[-w / 2, 0, w / 2].map((p) => (
        <mesh key={p} position={[p, 0, 0.015]} material={mat(C.woodDark)}>
          <boxGeometry args={[0.05, 1.55, 0.03]} />
        </mesh>
      ))}
      <mesh position={[0, 0.76, 0.015]} material={mat(C.woodDark)}>
        <boxGeometry args={[w + 0.05, 0.05, 0.03]} />
      </mesh>
      <mesh position={[0, -0.78, 0.06]} material={mat(C.white)}>
        <boxGeometry args={[w + 0.15, 0.05, 0.14]} />
      </mesh>
    </group>
  );
}

export function Building() {
  return (
    <group>
      {ROOMS.map((r) => (
        <Floor key={r.id} room={r} />
      ))}

      {/* corridor: polished concrete with a mustard runner */}
      <Box at={[0, -0.04, 0.25]} size={[26.2, 0.08, 2.5]} color={C.concrete} />
      <Box at={[0, 0.003, 0.25]} size={[24, 0.006, 0.95]} color={C.mustard} />
      <Box at={[0, 0.005, 0.25]} size={[23.6, 0.006, 0.75]} color="#f0c75e" />

      {/* north outer wall with windows */}
      <Wall from={[-13.1, -8.6]} to={[13.1, -8.6]} full />
      {[-10.8, -6.6, 0.2, 3.4, 9.8].map((x) => (
        <Window key={x} x={x} z={-8.6} />
      ))}
      {/* west outer wall with windows */}
      <Wall from={[-13.1, -8.6]} to={[-13.1, 8.6]} full />
      {[-5.6, 4.9].map((z) => (
        <Window key={z} x={-13.1} z={z} side="west" w={2.2} />
      ))}

      {/* Balthazar's bureau: solid wall to the Cabinet Room, low wall on the corridor */}
      <Wall from={[-2.5, -8.6]} to={[-2.5, -1]} full door={[-4.7, -3.3]} />
      {/* The Cabinet Room is glass on the corridor and east sides */}
      <Glass from={[-2.5, -1]} to={[6.5, -1]} door={[1.1, 2.4]} />
      <Glass from={[6.5, -8.6]} to={[6.5, -1]} />
      <Wall from={[-13.1, -1]} to={[-2.5, -1]} full={false} door={[-6.2, -4.7]} />
      <Wall from={[6.5, -1]} to={[13.1, -1]} full={false} door={[8.6, 10]} />

      {/* South row: low walls */}
      <Wall from={[-13.1, 1.5]} to={[13.1, 1.5]} full={false} door={[-8.4, -7]} />
      <Wall from={[-2.5, 1.5]} to={[-2.5, 8.6]} full={false} />
      <Wall from={[6.5, 1.5]} to={[6.5, 8.6]} full={false} />
      <Wall from={[-13.1, 8.6]} to={[13.1, 8.6]} full={false} door={[-1, 0.5]} />
      <Wall from={[13.1, -8.6]} to={[13.1, 8.6]} full={false} door={[-0.8, 1.3]} />
    </group>
  );
}
