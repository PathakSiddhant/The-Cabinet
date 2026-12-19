import * as THREE from "three";

/** Shared, flat-shaded materials. One palette for the whole building so new rooms always match. */

const cache = new Map<string, THREE.Material>();

export interface MatOpts {
  emissive?: string;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  flat?: boolean;
  transparent?: boolean;
  opacity?: number;
}

export function mat(color: string, opts: MatOpts = {}) {
  const key = JSON.stringify([color, opts]);
  let m = cache.get(key);
  if (!m) {
    const params: THREE.MeshStandardMaterialParameters = {
      color,
      flatShading: opts.flat ?? true,
      roughness: opts.roughness ?? 0.82,
      metalness: opts.metalness ?? 0,
    };
    if (opts.emissive) {
      params.emissive = new THREE.Color(opts.emissive);
      params.emissiveIntensity = opts.emissiveIntensity ?? 1;
    }
    if (opts.transparent) {
      params.transparent = true;
      params.opacity = opts.opacity ?? 1;
      params.depthWrite = false;
    }
    m = new THREE.MeshStandardMaterial(params);
    cache.set(key, m);
  }
  return m;
}

/** A material whose emissive glow is driven per frame (screens, lamps). Not cached. */
export function glowMat(color: string, emissive: string) {
  return new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(emissive), emissiveIntensity: 0, flatShading: true, roughness: 0.6 });
}

/** A bright, modern startup office: light oak, warm white walls, sage and mustard accents. */
export const C = {
  // outside
  grass: "#7fb069",
  grassDark: "#6a9a58",
  soil: "#8a6a4c",
  soilDark: "#6e5239",
  path: "#e3dccf",
  road: "#5d6066",
  roadLine: "#f4efe2",
  trunk: "#7a5236",
  leaf: "#5fa35a",
  leafLight: "#86c06a",
  leafWarm: "#d9a441",

  // building
  parquet: "#d4a675",
  parquetDark: "#c49466",
  sage: "#a8c3b0",
  sageDark: "#94b29d",
  terrazzo: "#ece7df",
  terrazzoChip: "#cbbfae",
  concrete: "#d7d4ce",
  wall: "#f2eee7",
  wallTop: "#fbf9f5",
  wallLow: "#ebe6dd",
  trim: "#c99d6c",
  glass: "#bfe3f2",

  // furniture
  wood: "#c8945f",
  woodDark: "#a5764a",
  woodLight: "#e0b887",
  white: "#f7f5f0",
  paper: "#ffffff",
  paperDim: "#eeebe3",
  ink: "#2b3a45",
  steel: "#9aa7ae",
  steelDark: "#6f7c84",
  screen: "#23313a",
  screenOn: "#a8f0d0",
  lamp: "#ffd98a",
  brass: "#c9a45c",
  mustard: "#e8b43a",
  coral: "#ef7f61",
  teal: "#3f9c94",
  navy: "#34507a",
  blush: "#f2b8a6",
  lilac: "#b7a6e0",
  red: "#d9483b",
  sheet: "#e9ece6",
  rugA: "#e9c46a",
  rugB: "#f4a261",
};
