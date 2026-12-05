// ===========================================
// DUO-IMAGES — parallax spec
// ===========================================
// the reference design's assets-duo shows two portrait photographs side by
// side. One image gets a gentle downward translate as the user
// scrolls, creating a depth effect. This spec declares which image
// parallaxes and by how much.
// ===========================================

export interface DuoParallaxSpec {
  /** Which image gets the parallax effect: 0 (first) or 1 (second). */
  imageIndex: 0 | 1;
  /**
   * Total downward translateY at the end of the scroll, in pixels.
   * The image moves from translateY(0) at `cover 0%` to
   * translateY(amplitude) at `cover 100%`.
   */
  amplitude: number;
}

export const DUO_PARALLAX: DuoParallaxSpec = {
  imageIndex: 0,
  amplitude: 300,
};
