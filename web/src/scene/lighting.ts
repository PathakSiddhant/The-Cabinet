/**
 * Frame-level lighting values, written once per frame by <SkyLights> and read by
 * any lamp, window or screen that needs to react to the time of day. A plain
 * mutable object, so nothing re-renders 60 times a second.
 */
export const lighting = {
  /** 0 = daylight, lamps off. 1 = night, every lamp on. */
  interior: 0,
  /** 0..1 how dark it is outside, for street lamps and window glow. */
  night: 0,
  skyTop: "#5ea2ec",
  skyHorizon: "#d6ecfb",
};
