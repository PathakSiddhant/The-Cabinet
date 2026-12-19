import { Html } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Presence } from "../lib/api";
import { onLiveEvent } from "../lib/live";
import { dragState, getHome, onHomeChange, setHome } from "./homes";
import { BALTHAZAR_STATIONS } from "./layout";
import { mat } from "./materials";

/**
 * Balthazar, a chunky cartoon common myna (Acridotheres tristis).
 * Warm chestnut body, glossy charcoal head, big yellow eye patches and beak,
 * white wing flashes, a teal minister's scarf and a brass monocle. He hops between
 * stations as his pipeline moves, has opinions about all of it, and can be picked
 * up and put down anywhere on the plot.
 */

const BODY = "#9a6440";
const BELLY = "#c48a5e";
const HEAD = "#33303b";
const YELLOW = "#ffc933";
const WHITE = "#fbf8f1";
const SCARF = "#2fa39a";
const BRASS = "#c9a45c";

/** He can be dropped anywhere on the lawn plot, never off the edge of the table. */
const LIMIT = { x: 20, z: 15 };
const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type Emote = { kind: "celebrate" | "wave" | "think" | "oops" | "hello" | "held" | "landed"; text: string; until: number };

const QUIPS = {
  start: ["On it!", "New brief, love it.", "Let me look them up.", "Fetching my reading glasses."],
  done: ["Drafted! It's in Gmail.", "Letter's in the post room.", "Another one ready for you.", "Sealed, not sent."],
  waiting: ["Hmm, we've met them before?", "Wait, didn't we write to them?"],
  oops: ["That didn't go well.", "Something broke. Details in the log."],
  hello: ["Hi! Need a letter written?", "Balthazar, Minister of Outreach.", "Got companies for me?", "I write like you. Only faster."],
  held: ["Whoa!", "I can fly, you know.", "Mind the monocle!", "Wheee!"],
  landed: ["Nice spot.", "I'll hang out here.", "Good view from here.", "Fine. I like it."],
};
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

function Figure({ refs }: { refs: { head: React.RefObject<THREE.Group | null>; wingL: React.RefObject<THREE.Group | null>; wingR: React.RefObject<THREE.Group | null>; body: React.RefObject<THREE.Group | null>; lids: React.RefObject<THREE.Group | null> } }) {
  return (
    <group ref={refs.body}>
      {/* round body */}
      <mesh position={[0, 0.45, 0]} scale={[0.36, 0.34, 0.42]} castShadow material={mat(BODY, { roughness: 0.7 })}>
        <icosahedronGeometry args={[1, 2]} />
      </mesh>
      {/* belly */}
      <mesh position={[0, 0.4, 0.2]} scale={[0.26, 0.24, 0.2]} material={mat(BELLY, { roughness: 0.7 })}>
        <icosahedronGeometry args={[1, 2]} />
      </mesh>
      {/* tail with white tip */}
      <group position={[0, 0.5, -0.4]} rotation={[0.55, 0, 0]}>
        <mesh position={[0, 0, -0.12]} castShadow material={mat(HEAD)}>
          <boxGeometry args={[0.24, 0.05, 0.3]} />
        </mesh>
        <mesh position={[0, 0, -0.29]} material={mat(WHITE)}>
          <boxGeometry args={[0.24, 0.05, 0.06]} />
        </mesh>
      </group>
      {/* wings */}
      {[
        [refs.wingL, 1],
        [refs.wingR, -1],
      ].map(([ref, s]) => (
        <group key={s as number} ref={ref as React.RefObject<THREE.Group>} position={[0.33 * (s as number), 0.5, -0.02]}>
          <mesh position={[0.02 * (s as number), -0.02, -0.06]} scale={[0.08, 0.2, 0.32]} castShadow material={mat("#7a4c30", { roughness: 0.7 })}>
            <icosahedronGeometry args={[1, 1]} />
          </mesh>
          <mesh position={[0.07 * (s as number), -0.07, -0.2]} scale={[0.04, 0.08, 0.1]} material={mat(WHITE)}>
            <icosahedronGeometry args={[1, 1]} />
          </mesh>
        </group>
      ))}
      {/* scarf */}
      <mesh position={[0, 0.66, 0.06]} rotation={[Math.PI / 2 - 0.25, 0, 0]} material={mat(SCARF)}>
        <torusGeometry args={[0.2, 0.05, 6, 18]} />
      </mesh>
      <mesh position={[0.12, 0.56, 0.24]} rotation={[0.3, 0, -0.35]} castShadow material={mat(SCARF)}>
        <boxGeometry args={[0.09, 0.2, 0.03]} />
      </mesh>
      {/* big head */}
      <group ref={refs.head} position={[0, 0.86, 0.16]}>
        <mesh scale={[0.3, 0.29, 0.29]} castShadow material={mat(HEAD, { roughness: 0.35, flat: false })}>
          <icosahedronGeometry args={[1, 2]} />
        </mesh>
        {/* glossy crown highlight */}
        <mesh position={[0.06, 0.2, 0.06]} scale={[0.1, 0.04, 0.08]} material={mat("#5d5a6b", { flat: false })}>
          <icosahedronGeometry args={[1, 1]} />
        </mesh>
        {[1, -1].map((s) => (
          <group key={s}>
            {/* bare yellow skin behind the eye: the myna's signature */}
            <mesh position={[0.2 * s, 0.04, 0.1]} rotation={[0, 0.5 * s, 0]} scale={[0.05, 0.12, 0.13]} material={mat(YELLOW)}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
            {/* eye white + pupil + shine */}
            <mesh position={[0.205 * s, 0.05, 0.15]} scale={0.07} material={mat("#ffffff", { flat: false, roughness: 0.3 })}>
              <icosahedronGeometry args={[1, 2]} />
            </mesh>
            <mesh position={[0.245 * s, 0.05, 0.18]} scale={0.042} material={mat("#1a1620", { flat: false, roughness: 0.2 })}>
              <icosahedronGeometry args={[1, 2]} />
            </mesh>
            <mesh position={[0.265 * s, 0.075, 0.2]} scale={0.014} material={mat("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.8 })}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
            {/* rosy cheek */}
            <mesh position={[0.2 * s, -0.08, 0.17]} scale={[0.04, 0.025, 0.04]} material={mat("#f08a7a", { transparent: true, opacity: 0.8 })}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
          </group>
        ))}
        {/* eyelids for blinking */}
        <group ref={refs.lids} scale={[1, 0.001, 1]}>
          {[1, -1].map((s) => (
            <mesh key={s} position={[0.225 * s, 0.05, 0.165]} scale={[0.075, 0.075, 0.075]} material={mat(HEAD)}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
          ))}
        </group>
        {/* brass monocle over his left eye, on a little chain */}
        <group position={[0.262, 0.05, 0.19]} rotation={[0, 0.93, 0]}>
          <mesh material={mat(BRASS, { metalness: 0.6, roughness: 0.3, flat: false })}>
            <torusGeometry args={[0.078, 0.014, 8, 24]} />
          </mesh>
          <mesh material={mat("#dff3f6", { transparent: true, opacity: 0.35, roughness: 0.05, flat: false })}>
            <circleGeometry args={[0.072, 20]} />
          </mesh>
          <mesh position={[0.015, -0.2, -0.02]} rotation={[0, 0, 0.12]} material={mat(BRASS, { metalness: 0.6, roughness: 0.3 })}>
            <cylinderGeometry args={[0.005, 0.005, 0.26, 4]} />
          </mesh>
        </group>
        {/* beak */}
        <mesh position={[0, -0.04, 0.34]} rotation={[Math.PI / 2 + 0.15, 0, 0]} castShadow material={mat(YELLOW)}>
          <coneGeometry args={[0.07, 0.24, 8]} />
        </mesh>
      </group>
      {/* legs */}
      {[0.11, -0.11].map((x) => (
        <group key={x} position={[x, 0, 0.04]}>
          <mesh position={[0, 0.08, 0]} castShadow material={mat(YELLOW)}>
            <cylinderGeometry args={[0.022, 0.025, 0.18, 6]} />
          </mesh>
          <mesh position={[0, 0.01, 0.05]} material={mat(YELLOW)}>
            <boxGeometry args={[0.09, 0.025, 0.16]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** A burst of confetti when a draft lands. */
function Confetti({ at }: { at: number }) {
  const ref = useRef<THREE.Group>(null);
  const bits = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        v: new THREE.Vector3((Math.random() - 0.5) * 2.4, 2.4 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4),
        c: ["#ffc933", "#ef7f61", "#2fa39a", "#b7a6e0", "#ffffff"][i % 5],
        r: Math.random() * 6,
      })),
    [at],
  );
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    const t = s.clock.elapsedTime - at;
    g.visible = t >= 0 && t < 1.8;
    g.children.forEach((m, i) => {
      const b = bits[i];
      m.position.set(b.v.x * t, 1 + b.v.y * t - 4.5 * t * t, b.v.z * t);
      m.rotation.set(b.r + t * 8, b.r * 2 + t * 6, 0);
    });
  });
  return (
    <group ref={ref} visible={false}>
      {bits.map((b, i) => (
        <mesh key={i} material={mat(b.c)}>
          <boxGeometry args={[0.07, 0.07, 0.015]} />
        </mesh>
      ))}
    </group>
  );
}

export function Balthazar({ presence, onSelect, selected }: { presence: Presence; onSelect: () => void; selected: boolean }) {
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const lids = useRef<THREE.Group>(null);
  const clock = useRef(0);
  const [hover, setHover] = useState(false);
  const [emote, setEmote] = useState<Emote | null>(null);
  const [confettiAt, setConfettiAt] = useState(-10);
  const [home, setHomeState] = useState(() => getHome("balthazar"));
  const [held, setHeld] = useState(false);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const grab = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null);
  const holdAt = useRef(new THREE.Vector3());
  const swing = useRef({ prevX: 0, prevZ: 0, angleX: 0, angleZ: 0 });

  // While idle he hangs out wherever you last put him; work always pulls him to his stations.
  const idle = presence.mood === "idle";
  const station = BALTHAZAR_STATIONS[presence.station] ?? BALTHAZAR_STATIONS.lounge;
  const atHome = idle && !!home;
  const target = useMemo(
    () => (atHome ? new THREE.Vector3(home![0], 0, home![1]) : new THREE.Vector3(station.at[0], 0, station.at[1])),
    [atHome, home, station],
  );
  const restFace = atHome ? Math.atan2(22 - home![0], 22 - home![1]) : station.face;
  const st = useRef({ heading: station.face, hop: 0, nextBlink: 2, nextQuirk: 6, quirk: "" as "" | "hop" | "preen" | "spin", quirkStart: 0 });

  // React to what is happening in his runs.
  useEffect(
    () =>
      onLiveEvent((e) => {
        if (e.agentId !== "balthazar") return;
        const now = clock.current;
        if (e.type === "stage" && e.stage === "intake") setEmote({ kind: "hello", text: pick(QUIPS.start), until: now + 3.5 });
        if (e.type === "result" && e.message.startsWith("Ready in Gmail Drafts")) {
          setEmote({ kind: "celebrate", text: pick(QUIPS.done), until: now + 4 });
          setConfettiAt(now);
        }
        if (e.type === "warn" && e.message.startsWith("Possible duplicate")) setEmote({ kind: "think", text: pick(QUIPS.waiting), until: now + 5 });
        if (e.type === "error") setEmote({ kind: "oops", text: pick(QUIPS.oops), until: now + 4 });
      }),
    [],
  );

  useEffect(() => onHomeChange("balthazar", setHomeState), []);

  // Selected: wave hello and bring him to the front of the view.
  useEffect(() => {
    if (!selected) return;
    setEmote({ kind: "wave", text: pick(QUIPS.hello), until: clock.current + 3 });
    const p = root.current?.position;
    if (p) window.dispatchEvent(new CustomEvent("cabinet:fly", { detail: { at: [p.x, p.z], zoom: 70 } }));
  }, [selected]);

  // Bubbles clear themselves.
  useEffect(() => {
    if (!emote) return;
    const id = setTimeout(() => setEmote(null), Math.max(0, emote.until - clock.current) * 1000);
    return () => clearTimeout(id);
  }, [emote]);

  useFrame((s, dt) => {
    const g = root.current;
    if (!g) return;
    const t = s.clock.elapsedTime;
    clock.current = t;
    const S = st.current;

    // Held in the air: follow the pointer across the floor, dangle and flap.
    if (held) {
      s.raycaster.setFromCamera(s.pointer, s.camera);
      const hit = new THREE.Vector3();
      if (s.raycaster.ray.intersectPlane(FLOOR_PLANE, hit)) {
        hit.x = THREE.MathUtils.clamp(hit.x, -LIMIT.x, LIMIT.x);
        hit.z = THREE.MathUtils.clamp(hit.z, -LIMIT.z, LIMIT.z);
        holdAt.current.copy(hit);
      }
      const k = Math.min(1, dt * 14);
      g.position.x += (holdAt.current.x - g.position.x) * k;
      g.position.z += (holdAt.current.z - g.position.z) * k;
      g.position.y += (1.4 + Math.sin(t * 5) * 0.06 - g.position.y) * k;
      // Swing opposite to the direction of travel, like something held by the scruff.
      const W = swing.current;
      const vx = (g.position.x - W.prevX) / Math.max(dt, 1e-3);
      const vz = (g.position.z - W.prevZ) / Math.max(dt, 1e-3);
      W.prevX = g.position.x;
      W.prevZ = g.position.z;
      W.angleZ += (THREE.MathUtils.clamp(-vx * 0.06, -0.7, 0.7) - W.angleZ) * 0.15;
      W.angleX += (THREE.MathUtils.clamp(vz * 0.06, -0.7, 0.7) - W.angleX) * 0.15;
      g.rotation.set(W.angleX, Math.atan2(22 - g.position.x, 22 - g.position.z), W.angleZ);
      if (wingL.current && wingR.current) {
        wingL.current.rotation.z = -1.1 - Math.sin(t * 26) * 0.5;
        wingR.current.rotation.z = 1.1 + Math.sin(t * 26) * 0.5;
      }
      if (head.current) head.current.rotation.set(-0.25, 0, Math.sin(t * 3) * 0.15);
      return;
    }
    // Settle upright after being put down.
    g.rotation.x *= 0.8;
    g.rotation.z *= 0.8;

    if (reduceMotion) {
      g.position.copy(target);
      g.rotation.y = restFace;
      return;
    }

    const toTarget = target.clone().sub(g.position);
    toTarget.y = 0;
    const dist = toTarget.length();
    const moving = dist > 0.05;
    const celebrating = emote?.kind === "celebrate" && t < emote.until;
    const waving = emote?.kind === "wave" && t < emote.until;

    if (moving) {
      const step = Math.min(dist, dt * 2.8);
      g.position.addScaledVector(toTarget.normalize(), step);
      S.heading = Math.atan2(toTarget.x, toTarget.z);
      S.hop += dt * 12;
      g.position.y = Math.abs(Math.sin(S.hop)) * 0.2;
    } else {
      S.heading = hover || waving ? Math.atan2(22 - g.position.x, 22 - g.position.z) : restFace; // look at you
      let y = 0;
      if (celebrating) {
        y = Math.abs(Math.sin(t * 9)) * 0.35;
        S.heading += t * 6;
      } else if (S.quirk === "hop" && t - S.quirkStart < 0.9) {
        y = Math.abs(Math.sin((t - S.quirkStart) * 7)) * 0.25;
      } else if (S.quirk === "spin" && t - S.quirkStart < 1) {
        S.heading += (t - S.quirkStart) * Math.PI * 2;
      }
      // Fall back to the floor with a little gravity if he was just dropped.
      g.position.y = g.position.y > y + 0.02 ? Math.max(y, g.position.y - dt * 7) : g.position.y + (y - g.position.y) * 0.35;

      // Idle quirks, only when nothing important is happening.
      if (presence.mood === "idle" && t > S.nextQuirk) {
        S.quirk = (["hop", "preen", "spin", "hop"] as const)[Math.floor(Math.random() * 4)];
        S.quirkStart = t;
        S.nextQuirk = t + 5 + Math.random() * 7;
      }
    }

    // Wings: flap while hopping, wave when greeting, flutter when celebrating.
    if (wingL.current && wingR.current) {
      let l = 0;
      let r = 0;
      if (moving) {
        const f = Math.sin(S.hop * 2) * 0.5;
        l = -0.2 - f;
        r = 0.2 + f;
      } else if (celebrating) {
        l = -0.9 - Math.sin(t * 20) * 0.4;
        r = 0.9 + Math.sin(t * 20) * 0.4;
      } else if (waving) {
        l = -1.3 - Math.sin(t * 10) * 0.35;
      } else if (S.quirk === "preen" && t - S.quirkStart < 1.6) {
        r = 0.5;
      }
      wingL.current.rotation.z += (l - wingL.current.rotation.z) * 0.3;
      wingR.current.rotation.z += (r - wingR.current.rotation.z) * 0.3;
    }

    let diff = S.heading - g.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    g.rotation.y += diff * Math.min(1, dt * (celebrating ? 20 : 8));

    // Blink.
    if (lids.current) {
      if (t > S.nextBlink) S.nextBlink = t + 2.5 + Math.random() * 3.5;
      const since = S.nextBlink - t;
      const closed = since > 0 && since < 0.12;
      lids.current.scale.y += ((closed ? 1 : 0.001) - lids.current.scale.y) * 0.6;
    }

    // Head: depends on the job at hand.
    const h = head.current;
    const b = body.current;
    if (h && b && !moving) {
      let pitch = 0;
      let yaw = 0;
      let roll = 0;
      if (presence.mood === "working") {
        switch (presence.station) {
          case "desk":
            pitch = 0.3 + Math.max(0, Math.sin(t * 14)) * 0.25;
            break;
          case "writing":
            pitch = 0.45;
            yaw = Math.sin(t * 3) * 0.25;
            break;
          case "inspection":
            pitch = 0.3;
            roll = Math.sin(t * 0.9) * 0.35;
            break;
          case "archive":
            pitch = 0.15 + Math.sin(t * 6) * 0.15;
            yaw = Math.sin(t * 1.7) * 0.3;
            break;
          case "library":
            pitch = 0.2;
            roll = 0.3;
            yaw = Math.sin(t * 0.6) * 0.4;
            break;
          default:
            pitch = Math.sin(t * 4) * 0.1;
        }
      } else if (presence.mood === "waiting") {
        roll = 0.45;
        yaw = Math.sin(t * 0.8) * 0.5;
      } else if (S.quirk === "preen" && t - S.quirkStart < 1.6) {
        yaw = -1.1;
        pitch = 0.5 + Math.sin(t * 16) * 0.1;
      } else {
        yaw = Math.sin(t * 0.37) * 0.6;
        roll = Math.sin(t * 0.23) * 0.25;
      }
      h.rotation.x += (pitch - h.rotation.x) * 0.15;
      h.rotation.y += (yaw - h.rotation.y) * 0.1;
      h.rotation.z += (roll - h.rotation.z) * 0.1;
      const breathe = 1 + Math.sin(t * 2.2) * 0.02;
      b.scale.set(breathe, 1 + Math.sin(t * 2.2 + 0.6) * 0.025, breathe);
    }
  });

  const initial = useMemo(() => target.clone(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const showEmote = !!emote;
  const showActivity = presence.mood !== "idle";

  // Pick up and put down. A press that barely moves is a click (opens his profile).
  const release = (e: ThreeEvent<PointerEvent>) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    e.stopPropagation();
    (e.target as Element | null)?.releasePointerCapture?.(e.pointerId);
    grab.current = null;
    dragState.active = false;
    if (controls) controls.enabled = true;
    document.body.style.cursor = hover ? "grab" : "";
    if (!g.moved) {
      onSelect();
      return;
    }
    setHeld(false);
    const spot: [number, number] = [Number(holdAt.current.x.toFixed(2)), Number(holdAt.current.z.toFixed(2))];
    setHome("balthazar", spot);
    setHomeState(spot);
    setEmote({ kind: "landed", text: pick(QUIPS.landed), until: clock.current + 2.5 });
  };

  return (
    <group
      ref={root}
      position={initial}
      rotation={[0, station.face, 0]}
      scale={1.15}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
        grab.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
        dragState.active = true;
        if (controls) controls.enabled = false;
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g || g.moved || g.id !== e.pointerId) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
        g.moved = true;
        const p = root.current!.position;
        holdAt.current.set(p.x, 0, p.z);
        swing.current.prevX = p.x;
        swing.current.prevZ = p.z;
        setHeld(true);
        setEmote({ kind: "held", text: pick(QUIPS.held), until: clock.current + 60 });
        document.body.style.cursor = "grabbing";
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        if (!grab.current) document.body.style.cursor = "grab";
      }}
      onPointerOut={() => {
        setHover(false);
        if (!grab.current) document.body.style.cursor = "";
      }}
    >
      <Figure refs={{ head, wingL, wingR, body, lids }} />
      <Confetti at={confettiAt} />
      {/* soft contact shadow + selection ring */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat("#000000", { transparent: true, opacity: 0.18, flat: false })}>
        <circleGeometry args={[0.38, 24]} />
      </mesh>
      {(selected || hover) && (
        <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat(YELLOW, { emissive: YELLOW, emissiveIntensity: selected ? 0.9 : 0.4, flat: false })}>
          <ringGeometry args={[0.52, 0.6, 40]} />
        </mesh>
      )}
      {(showEmote || showActivity || hover) && (
        <Html position={[0, 1.45, 0]} center zIndexRange={[8, 0]} style={{ pointerEvents: "none" }}>
          <div className="flex flex-col items-center gap-1">
            {showEmote && (
              <div key={emote!.text} className="bubble-pop whitespace-nowrap rounded-xl rounded-bl-[3px] px-2.5 py-1 text-[12px] font-semibold shadow-lg" style={{ background: "#ffffff", color: "#2b3a45" }}>
                {emote!.text}
              </div>
            )}
            {(showActivity || hover) && !showEmote && (
              <div
                className="max-w-65 truncate whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium shadow-md"
                style={{
                  background: presence.mood === "waiting" ? "#ffc933" : presence.mood === "error" ? "#ef7f61" : "oklch(0.25 0.02 250 / 0.88)",
                  color: presence.mood === "waiting" ? "#3a2a00" : "#ffffff",
                }}
              >
                {showActivity ? presence.activity : "Balthazar, Minister of Outreach"}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
