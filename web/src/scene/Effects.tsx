import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { onLiveEvent } from "../lib/live";
import { FURNITURE, TUBE_POINTS } from "./layout";
import { C, mat } from "./materials";

/** The brass pneumatic tube that carries finished drafts to the Post Room. */
export function MailTube() {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(TUBE_POINTS.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.15), []);
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 120, 0.09, 8, false), [curve]);
  const ringPositions = useMemo(() => Array.from({ length: 14 }, (_, i) => curve.getPointAt((i + 0.5) / 14)), [curve]);
  return (
    <group>
      <mesh geometry={geo} castShadow material={mat(C.brass, { metalness: 0.4, roughness: 0.45, flat: false })} />
      {ringPositions.map((p, i) => (
        <mesh key={i} position={p} material={mat("#8f7442")}>
          <sphereGeometry args={[0.12, 8, 6]} />
        </mesh>
      ))}
    </group>
  );
}

/** An envelope that whooshes through the tube when a draft lands in Gmail. */
export function Envelopes({ onArrive }: { onArrive: () => void }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(TUBE_POINTS.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.15), []);
  const [flights, setFlights] = useState<{ id: number; start: number }[]>([]);
  const clock = useRef(0);

  useEffect(
    () =>
      onLiveEvent((e) => {
        if (e.type === "result" && e.message.startsWith("Ready in Gmail Drafts")) {
          setFlights((f) => [...f, { id: e.id, start: clock.current }]);
        }
      }),
    [],
  );

  useFrame((s) => {
    clock.current = s.clock.elapsedTime;
  });

  return (
    <>
      {flights.map((f) => (
        <Flight
          key={f.id}
          curve={curve}
          start={f.start}
          onDone={() => {
            onArrive();
            setFlights((all) => all.filter((x) => x.id !== f.id));
          }}
        />
      ))}
    </>
  );
}

function Flight({ curve, start, onDone }: { curve: THREE.CatmullRomCurve3; start: number; onDone: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const done = useRef(false);
  useFrame((s) => {
    const k = Math.min(1, (s.clock.elapsedTime - start) / 2.6);
    // ease in-out so it shoots off and slows into the box
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    if (ref.current) {
      const p = curve.getPointAt(e);
      const ahead = curve.getPointAt(Math.min(1, e + 0.01));
      ref.current.position.copy(p);
      ref.current.lookAt(ahead);
    }
    if (k >= 1 && !done.current) {
      done.current = true;
      onDone();
    }
  });
  return (
    <group ref={ref}>
      <mesh material={mat(C.paper, { emissive: "#fff6d8", emissiveIntensity: 0.6 })}>
        <boxGeometry args={[0.32, 0.03, 0.22]} />
      </mesh>
      <mesh position={[0, 0.02, 0]} material={mat("#b2342a")}>
        <cylinderGeometry args={[0.04, 0.04, 0.012, 10]} />
      </mesh>
      <pointLight color="#ffe6a8" intensity={1.2} distance={2} />
    </group>
  );
}

/** Search queries and pages Balthazar reads float up from his terminal, then fade. */
export function ToolChips() {
  const [chips, setChips] = useState<{ id: number; text: string; kind: "search" | "read" | "think"; born: number }[]>([]);

  useEffect(
    () =>
      onLiveEvent((e) => {
        if (e.agentId !== "balthazar") return;
        let kind: "search" | "read" | "think" | null = null;
        let text = e.message;
        if (e.type === "tool" && e.message.startsWith("Searching:")) {
          kind = "search";
          text = e.message.replace("Searching: ", "");
        } else if (e.type === "tool" && e.message.startsWith("Reading ")) {
          kind = "read";
          text = e.message.replace("Reading ", "").replace(/^https?:\/\/(www\.)?/, "").slice(0, 48);
        }
        if (!kind) return;
        const born = performance.now();
        setChips((c) => [...c.slice(-3), { id: e.id, text, kind: kind!, born }]);
        setTimeout(() => setChips((c) => c.filter((x) => x.id !== e.id)), 5200);
      }),
    [],
  );

  const [dx, dz] = FURNITURE.researchDesk;
  return (
    <>
      {chips.map((c, i) => (
        <Html key={c.id} position={[dx, 1.6 + (chips.length - 1 - i) * 0.42, dz]} center zIndexRange={[7, 0]} style={{ pointerEvents: "none" }}>
          <div
            className="feed-in flex max-w-[280px] items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2 py-[3px] font-mono text-[10.5px] shadow-md"
            style={{
              background: c.kind === "search" ? "oklch(0.85 0.16 92 / 0.95)" : "oklch(0.93 0.01 160 / 0.95)",
              color: "oklch(0.22 0.03 100)",
              opacity: 1 - i * 0.12,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            <span className="font-sans text-[10px] font-semibold uppercase opacity-70">{c.kind === "search" ? "search" : "read"}</span>
            <span className="truncate">{c.text}</span>
          </div>
        </Html>
      ))}
    </>
  );
}
