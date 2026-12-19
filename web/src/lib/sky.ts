import { Color } from "three";

/**
 * The sky engine. Computes where the sun really is for the owner's location and
 * time (standard solar position formulas, as used by SunCalc), names the phase of
 * the day, and blends a full lighting palette continuously from the sun's altitude.
 * The outside decides the inside: the office lights come up as the daylight fades.
 */

const rad = Math.PI / 180;
const dayMs = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const e = rad * 23.4397; // obliquity of the Earth

const toDays = (date: Date) => date.valueOf() / dayMs - 0.5 + J1970 - J2000;
const rightAscension = (l: number, b: number) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
const declination = (l: number, b: number) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const siderealTime = (d: number, lw: number) => rad * (280.16 + 360.9856235 * d) - lw;
const solarMeanAnomaly = (d: number) => rad * (357.5291 + 0.98560028 * d);
function eclipticLongitude(M: number) {
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  return M + C + rad * 102.9372 + Math.PI;
}

/** Sun azimuth (radians, from south towards west) and altitude (radians above the horizon). */
export function sunPosition(date: Date, lat: number, lng: number) {
  const lw = rad * -lng;
  const phi = rad * lat;
  const d = toDays(date);
  const M = solarMeanAnomaly(d);
  const L = eclipticLongitude(M);
  const dec = declination(L, 0);
  const ra = rightAscension(L, 0);
  const H = siderealTime(d, lw) - ra;
  const azimuth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  const altitude = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  // Hour angle wrapped to [-pi, pi]: negative before solar noon.
  const hourAngle = Math.atan2(Math.sin(H), Math.cos(H));
  return { azimuth, altitude, hourAngle };
}

export interface SkyState {
  date: Date;
  altitudeDeg: number;
  rising: boolean;
  phase: string;
  /** One short line about the phase, shown next to the dial. */
  note: string;
  theme: "light" | "dark";
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  sunIntensity: number;
  /** Unit vector pointing from the scene towards the light source (sun by day, moon by night). */
  lightDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambient: number;
  /** 0 (lights off, daylight) to 1 (every lamp on). */
  interior: number;
  stars: number;
  cloud: string;
  ground: string;
}

interface Key {
  alt: number;
  top: string;
  horizon: string;
  sun: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  ambient: number;
  interior: number;
  stars: number;
  cloud: string;
  ground: string;
}

// Keyframes by sun altitude. Morning and evening differ: sunsets run warmer and pinker.
const MORNING: Key[] = [
  { alt: -40, top: "#070b1d", horizon: "#141b36", sun: "#8ea6ff", sunI: 0.32, hemiSky: "#34467a", hemiGround: "#0b0e17", hemiI: 0.4, ambient: 0.16, interior: 1, stars: 1, cloud: "#2a3150", ground: "#25402f" },
  { alt: -16, top: "#0d1430", horizon: "#2c3563", sun: "#94a8ff", sunI: 0.3, hemiSky: "#3c4c84", hemiGround: "#0e121c", hemiI: 0.42, ambient: 0.16, interior: 1, stars: 0.75, cloud: "#363d63", ground: "#294533" },
  { alt: -8, top: "#1b2a5c", horizon: "#8c7aa6", sun: "#c9a6d6", sunI: 0.35, hemiSky: "#6878b0", hemiGround: "#1a1d2a", hemiI: 0.5, ambient: 0.18, interior: 0.9, stars: 0.3, cloud: "#8d86ad", ground: "#2e4d38" },
  { alt: -2, top: "#3456a0", horizon: "#f2b59a", sun: "#ffb18a", sunI: 0.6, hemiSky: "#9aa9db", hemiGround: "#3b3a3e", hemiI: 0.62, ambient: 0.2, interior: 0.7, stars: 0.05, cloud: "#f0c2b4", ground: "#3a5a40" },
  { alt: 3, top: "#4f7fca", horizon: "#ffc796", sun: "#ffb46e", sunI: 1.4, hemiSky: "#b6c6ec", hemiGround: "#6d5d4c", hemiI: 0.75, ambient: 0.22, interior: 0.45, stars: 0, cloud: "#ffe0c4", ground: "#4a6b45" },
  { alt: 10, top: "#5b95e0", horizon: "#ffe2bf", sun: "#ffd29c", sunI: 2.2, hemiSky: "#cbdcff", hemiGround: "#857257", hemiI: 0.9, ambient: 0.25, interior: 0.18, stars: 0, cloud: "#fff2e4", ground: "#54774b" },
  { alt: 25, top: "#5ea2ec", horizon: "#d6ecfb", sun: "#fff1dc", sunI: 2.8, hemiSky: "#d8e8ff", hemiGround: "#8d7b60", hemiI: 1.05, ambient: 0.28, interior: 0.06, stars: 0, cloud: "#ffffff", ground: "#5b8050" },
  { alt: 60, top: "#4f9cf0", horizon: "#dcf0ff", sun: "#ffffff", sunI: 3.1, hemiSky: "#e1eeff", hemiGround: "#95836a", hemiI: 1.15, ambient: 0.3, interior: 0.04, stars: 0, cloud: "#ffffff", ground: "#5e8552" },
];

const EVENING: Key[] = MORNING.map((k) => {
  if (k.alt === -8) return { ...k, top: "#1e2558", horizon: "#b0628a", sun: "#e08aa0", cloud: "#a86f93" };
  if (k.alt === -2) return { ...k, top: "#2e3f86", horizon: "#ff9a6e", sun: "#ff8f66", cloud: "#ffab8f" };
  if (k.alt === 3) return { ...k, top: "#4a6fbf", horizon: "#ffae6e", sun: "#ff9a4f", sunI: 1.5, cloud: "#ffc8a0" };
  if (k.alt === 10) return { ...k, horizon: "#ffd29e", sun: "#ffc07a", cloud: "#ffe6cc" };
  return k;
});

const mix = (a: string, b: string, t: number) => "#" + new Color(a).lerp(new Color(b), t).getHexString();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function sample(keys: Key[], alt: number): Key {
  if (alt <= keys[0].alt) return keys[0];
  if (alt >= keys[keys.length - 1].alt) return keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (alt >= a.alt && alt <= b.alt) {
      const t = (alt - a.alt) / (b.alt - a.alt);
      return {
        alt,
        top: mix(a.top, b.top, t),
        horizon: mix(a.horizon, b.horizon, t),
        sun: mix(a.sun, b.sun, t),
        sunI: lerp(a.sunI, b.sunI, t),
        hemiSky: mix(a.hemiSky, b.hemiSky, t),
        hemiGround: mix(a.hemiGround, b.hemiGround, t),
        hemiI: lerp(a.hemiI, b.hemiI, t),
        ambient: lerp(a.ambient, b.ambient, t),
        interior: lerp(a.interior, b.interior, t),
        stars: lerp(a.stars, b.stars, t),
        cloud: mix(a.cloud, b.cloud, t),
        ground: mix(a.ground, b.ground, t),
      };
    }
  }
  return keys[0];
}

function localHour(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h + m / 60;
}

/** Names the phase the way people actually talk about the day. */
function phaseOf(alt: number, rising: boolean, hour: number): { phase: string; note: string } {
  if (alt < -18) {
    if (hour >= 23 || hour < 1.5) return { phase: "Midnight", note: "The office is lamplit and quiet." };
    if (hour >= 1.5 && hour < 12) return { phase: "Small hours", note: "Deep night. Morning is still a while away." };
    if (hour < 21) return { phase: "Evening", note: "Dark out. The lamps are on." };
    return { phase: "Night", note: "Night has settled in." };
  }
  if (alt < -12) return rising ? { phase: "First light", note: "The sky is just starting to pale." } : { phase: "Nightfall", note: "The last light is leaving the sky." };
  if (alt < -6) return rising ? { phase: "Dawn", note: "Morning is on its way." } : { phase: "Dusk", note: "Day is done, night is not quite here." };
  if (alt < -0.8) return rising ? { phase: "Daybreak", note: "Blue hour, just before sunrise." } : { phase: "Blue hour", note: "The sun has just gone down." };
  if (alt < 6) return rising ? { phase: "Sunrise", note: "Golden light, low and long." } : { phase: "Sunset", note: "Golden light across the floor." };
  if (alt < 15) return rising ? { phase: "Early morning", note: "Soft light, long shadows." } : { phase: "Late afternoon", note: "The light is turning gold." };
  if (hour < 11) return { phase: "Morning", note: "Bright and clear." };
  if (hour < 13.5) return { phase: "Midday", note: "The sun is high." };
  return { phase: "Afternoon", note: "Full daylight." };
}

export function skyAt(date: Date, lat: number, lng: number, tz = "Asia/Kolkata"): SkyState {
  const { azimuth, altitude, hourAngle } = sunPosition(date, lat, lng);
  const altDeg = altitude / rad;
  const rising = hourAngle < 0;
  const k = sample(rising ? MORNING : EVENING, altDeg);
  const { phase, note } = phaseOf(altDeg, rising, localHour(date, tz));

  // Light direction: the sun when it is up, otherwise a cool high moon-ish light opposite it.
  let dir: [number, number, number];
  if (altDeg > -4) {
    const alt = Math.max(altitude, 6 * rad); // keep shadows readable near the horizon
    dir = [-Math.sin(azimuth) * Math.cos(alt), Math.sin(alt), Math.cos(azimuth) * Math.cos(alt)];
  } else {
    const az = azimuth + Math.PI;
    const alt = 55 * rad;
    dir = [-Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
  }

  return {
    date,
    altitudeDeg: altDeg,
    rising,
    phase,
    note,
    theme: altDeg > -3 ? "light" : "dark",
    skyTop: k.top,
    skyHorizon: k.horizon,
    sunColor: k.sun,
    sunIntensity: k.sunI,
    lightDir: dir,
    hemiSky: k.hemiSky,
    hemiGround: k.hemiGround,
    hemiIntensity: k.hemiI,
    ambient: k.ambient,
    interior: k.interior,
    stars: k.stars,
    cloud: k.cloud,
    ground: k.ground,
  };
}

// ------------------------------------------------------------------ location

export interface Place {
  lat: number;
  lng: number;
  source: "device" | "default";
}

/** Fallback when the browser will not share a location: central India. */
export const DEFAULT_PLACE: Place = { lat: 23.25, lng: 77.41, source: "default" };
const KEY = "cabinet.place";

export function savedPlace(): Place | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return p && typeof p.lat === "number" ? p : null;
  } catch {
    return null;
  }
}

export function requestPlace(): Promise<Place> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(savedPlace() ?? DEFAULT_PLACE);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Rounded to ~1 km: plenty for the sun, and nothing more precise is stored.
        const place: Place = { lat: Math.round(pos.coords.latitude * 100) / 100, lng: Math.round(pos.coords.longitude * 100) / 100, source: "device" };
        localStorage.setItem(KEY, JSON.stringify(place));
        resolve(place);
      },
      () => resolve(savedPlace() ?? DEFAULT_PLACE),
      { maximumAge: 6 * 3600_000, timeout: 8000 },
    );
  });
}
