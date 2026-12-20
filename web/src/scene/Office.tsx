import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Presence } from "../lib/api";
import { useLive } from "../lib/live";
import { Building } from "./Building";
import { Envelopes, MailTube, ToolChips } from "./Effects";
import { BeanBag, CabinetTable, Chair, Desk, Lamp, LedgerCabinet, LetterShelf, Outbox, Pantry, Pendant, Perch, Plant, Postbox, ReviewTable, Rug, Sofa, Terminal, VacantDesk, Whiteboard, WritingTable } from "./Furniture";
import { C } from "./materials";
import { FURNITURE } from "./layout";
import { Balthazar } from "./Balthazar";
import { Outside, SkyLights } from "./Outside";

const IDLE: Presence = { agentId: "balthazar", mood: "idle", station: "lounge", activity: "Waiting for the next brief", runId: null, since: "" };

/** Balthazar's bureau: every piece of furniture reacts to what he is doing. */
function OutreachBureau({ presence }: { presence: Presence }) {
  const working = presence.mood === "working";
  const at = (s: string) => working && presence.station === s;
  return (
    <group>
      <Rug at={[-8.6, -4.7]} size={[5.4, 3.6]} color={C.rugA} round />
      <Rug at={[-8.6, -4.7]} size={[4.6, 2.9]} color="#f3d98b" round />

      <Desk at={FURNITURE.researchDesk} w={2.1} />
      <Terminal at={[-10.5, -7.6]} active={at("desk")} />
      <Lamp at={[-11.45, -7.7]} on={at("desk")} />
      <Chair at={[-10.6, -6.6]} rot={Math.PI} seat={C.mustard} />

      <WritingTable at={FURNITURE.writingTable} writing={at("writing")} />
      <Lamp at={[-6.15, -7.75]} on={at("writing")} />
      <Chair at={[-6.9, -6.55]} rot={Math.PI} seat={C.coral} />

      <LedgerCabinet at={FURNITURE.ledgerCabinet} open={at("archive")} />
      <ReviewTable at={FURNITURE.reviewTable} active={at("inspection")} />
      <Outbox at={FURNITURE.outbox} busy={at("mailroom")} />
      <LetterShelf at={FURNITURE.letterShelf} />
      <Perch at={FURNITURE.perch} />
      <Whiteboard at={[-8.6, -8.48]} />
      <Plant at={[-12.4, -7.9]} pot={C.coral} />
      <Plant at={[-3.3, -8.0]} s={0.85} />
      <Plant at={[-12.4, -1.6]} s={0.8} pot={C.mustard} />
      <BeanBag at={[-11.4, -5]} color={C.teal} />
      <Pendant at={[-10.6, -6.9]} />
      <Pendant at={[-6.9, -6.9]} color={C.teal} />
      <Pendant at={[-8.6, -3.6]} color={C.coral} />
    </group>
  );
}

function CabinetRoom({ seats }: { seats: { color: string | null }[] }) {
  return (
    <group>
      <CabinetTable at={FURNITURE.cabinetTable} seats={seats} />
      <Pendant at={[0.6, -4.75]} y={2.15} color={C.white} />
      <Pendant at={[2.9, -4.75]} y={2.15} color={C.white} />
      <Plant at={[-1.9, -7.95]} pot={C.teal} />
      <Plant at={[5.8, -7.95]} s={0.9} />
      <Whiteboard at={[1.75, -8.48]} />
    </group>
  );
}

function VacantOffices() {
  return (
    <group>
      {/* north-east office */}
      <VacantDesk at={[9.8, -6.9]} />
      <Plant at={[12.4, -7.9]} s={0.8} />
      {/* south-west office: a lounge corner waiting for a team */}
      <VacantDesk at={[-10.2, 7.3]} rot={Math.PI} />
      <VacantDesk at={[-6.6, 7.3]} rot={Math.PI} />
      <Sofa at={[-9.6, 3.2]} color={C.navy} />
      <Rug at={[-9.6, 4.2]} size={[3.2, 2]} color={C.blush} />
      <BeanBag at={[-7.6, 4.3]} color={C.mustard} />
      <Plant at={[-12.4, 2.3]} pot={C.coral} />
      {/* south-middle office */}
      <VacantDesk at={[0.2, 7.3]} rot={Math.PI} />
      <VacantDesk at={[3.6, 7.3]} rot={Math.PI} />
      <Plant at={[5.6, 2.3]} s={0.9} pot={C.teal} />
      <Pendant at={[-8.4, 5]} color={C.mustard} />
      <Pendant at={[1.9, 5]} color={C.teal} />
      <Pendant at={[9.8, -5.5]} color={C.coral} />
    </group>
  );
}

function PostRoom({ flash }: { flash: number }) {
  return (
    <group>
      <Postbox at={FURNITURE.postbox} flash={flash} />
      <Pantry at={[9.2, 7.95]} />
      <Desk at={[8.4, 3.6]} w={1.4} d={1.4} top={C.woodLight} />
      <Chair at={[8.4, 2.6]} rot={Math.PI} seat={C.teal} />
      <Chair at={[8.4, 4.6]} seat={C.coral} />
      <Plant at={[12.4, 2.3]} s={0.85} pot={C.mustard} />
      <Pendant at={[8.4, 3.6]} color={C.coral} />
    </group>
  );
}

const BOUNDS = 28;

/** Canvas-style navigation extras: glide to a focus point, arrow keys, and stay within the plot. */
function CameraRig({ focus, controls }: { focus: { at: [number, number]; seq: number } | null; controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera, size } = useThree();
  const flying = useRef<{ to: THREE.Vector3; zoom: number | null } | null>(null);
  const keys = useRef(new Set<string>());

  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.zoom = Math.max(16, Math.min(60, Math.min(size.width / 36, size.height / 26)));
    cam.updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (focus) flying.current = { to: new THREE.Vector3(focus.at[0], 0, focus.at[1]), zoom: Math.max((camera as THREE.OrthographicCamera).zoom, 48) };
  }, [focus, camera]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select, [contenteditable]")) return;
      keys.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const fly = (e: Event) => {
      const d = (e as CustomEvent<{ at: [number, number]; zoom?: number }>).detail;
      flying.current = { to: new THREE.Vector3(d.at[0], 0, d.at[1]), zoom: d.zoom ?? null };
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("cabinet:fly", fly);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("cabinet:fly", fly);
    };
  }, []);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const cam = camera as THREE.OrthographicCamera;

    // Keyboard panning, relative to where the camera is looking.
    const k = keys.current;
    // Arrow keys only: letters are shortcuts for the dock.
    const fwd = (k.has("arrowup") ? 1 : 0) - (k.has("arrowdown") ? 1 : 0);
    const side = (k.has("arrowright") ? 1 : 0) - (k.has("arrowleft") ? 1 : 0);
    if (fwd || side) {
      flying.current = null;
      const dir = new THREE.Vector3();
      cam.getWorldDirection(dir);
      dir.y = 0;
      dir.normalize();
      const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
      const speed = (18 / cam.zoom) * 40 * dt;
      const move = dir.multiplyScalar(fwd * speed).add(right.multiplyScalar(side * speed));
      c.target.add(move);
      cam.position.add(move);
    }

    // Glide to a focus point, keeping the current viewing angle.
    const f = flying.current;
    if (f) {
      const t = Math.min(1, dt * 3);
      const delta = f.to.clone().sub(c.target).multiplyScalar(t);
      c.target.add(delta);
      cam.position.add(delta);
      if (f.zoom) {
        cam.zoom += (f.zoom - cam.zoom) * t;
        cam.updateProjectionMatrix();
      }
      if (c.target.distanceTo(f.to) < 0.03 && (!f.zoom || Math.abs(cam.zoom - f.zoom) < 0.3)) flying.current = null;
    }

    // Keep the view over the plot.
    const clamped = c.target.clone().clamp(new THREE.Vector3(-BOUNDS, -1, -BOUNDS), new THREE.Vector3(BOUNDS, 4, BOUNDS));
    if (!clamped.equals(c.target)) {
      const back = clamped.sub(c.target);
      c.target.add(back);
      cam.position.add(back);
    }
    c.update();
  });
  return null;
}

export function Office({ selected, onSelect, focus }: { selected: string | null; onSelect: (id: string | null) => void; focus: { at: [number, number]; seq: number } | null }) {
  const presence = useLive((s) => s.presence.balthazar) ?? IDLE;
  const agents = useLive((s) => s.agents);
  const controls = useRef<OrbitControlsImpl>(null);
  const [flash, setFlash] = useState(0);
  const clockRef = useRef<THREE.Clock | null>(null);

  const ministers = Object.values(agents);
  const seats = Array.from({ length: 6 }, (_, i) => ({ color: ministers[i] ? ministers[i].manifest.character.palette.accent : null }));

  const flyTo = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent("cabinet:fly", { detail: { at: [e.point.x, e.point.z] } }));
  };

  return (
    <Canvas
      shadows
      orthographic
      dpr={[1, 2]}
      camera={{ position: [24, 26, 24], zoom: 30, near: -200, far: 400 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      style={{ position: "absolute", inset: 0 }}
      onPointerMissed={(e) => e.type === "click" && onSelect(null)}
      onCreated={(s) => (clockRef.current = s.clock)}
    >
      <Suspense fallback={null}>
        <SkyLights />
        <group onDoubleClick={flyTo}>
          <Outside />
          <Building />
          <OutreachBureau presence={presence} />
          <CabinetRoom seats={seats} />
          <VacantOffices />
          <PostRoom flash={flash} />
        </group>
        <MailTube />
        <Envelopes onArrive={() => setFlash(clockRef.current?.elapsedTime ?? 0)} />
        <ToolChips />
        <Balthazar presence={presence} selected={selected === "balthazar"} onSelect={() => onSelect("balthazar")} />

      </Suspense>
      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping
        dampingFactor={0.12}
        zoomToCursor
        screenSpacePanning={false}
        minZoom={12}
        maxZoom={160}
        minPolarAngle={0.25}
        maxPolarAngle={1.2}
        mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
        touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      />
      <CameraRig focus={focus} controls={controls} />
    </Canvas>
  );
}
