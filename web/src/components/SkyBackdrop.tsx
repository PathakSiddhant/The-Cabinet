import { useMemo } from "react";
import { useSky } from "../lib/useSky";

/**
 * The sky behind the diorama: a gradient from the live palette, stars after dark,
 * and the sun or moon placed by real altitude.
 */
export function SkyBackdrop() {
  const { sky } = useSky();
  const stars = useMemo(() => {
    let seed = 11;
    const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    return Array.from({ length: 140 }, () => ({ x: r() * 100, y: r() * 70, s: r() < 0.12 ? 2 : 1, d: r() * 4 }));
  }, []);
  const sunUp = sky.altitudeDeg > -2;
  // Sun or moon drifts across the top of the sky with the time of day.
  const discY = sunUp ? 38 - Math.min(1, Math.max(0, sky.altitudeDeg / 60)) * 30 : 14;
  const discX = sky.rising ? 18 + Math.min(1, Math.max(0, (sky.altitudeDeg + 6) / 66)) * 32 : 82 - Math.min(1, Math.max(0, (sky.altitudeDeg + 6) / 66)) * 32;

  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" style={{ background: `linear-gradient(180deg, ${sky.skyTop} 0%, ${sky.skyHorizon} 100%)`, transition: "background 2s linear" }}>
      <div className="absolute inset-0" style={{ opacity: sky.stars, transition: "opacity 2s linear" }}>
        {stars.map((s, i) => (
          <span key={i} className="twinkle absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />
        ))}
      </div>
      <div
        className="absolute rounded-full"
        style={{
          left: `${discX}%`,
          top: `${discY}%`,
          width: sunUp ? 64 : 44,
          height: sunUp ? 64 : 44,
          transform: "translate(-50%, -50%)",
          background: sunUp ? "radial-gradient(circle, #fffdf2 0%, #fff1c2 45%, rgba(255,225,150,0) 72%)" : "radial-gradient(circle at 40% 40%, #f4f1e6 0%, #d9d5c7 55%, rgba(220,215,200,0) 72%)",
          boxShadow: sunUp ? "0 0 120px 40px rgba(255, 230, 160, 0.35)" : "0 0 60px 10px rgba(220, 225, 255, 0.18)",
          transition: "left 2s linear, top 2s linear",
        }}
      />
    </div>
  );
}
