export interface Desktop2DViewportParams {
  canvasWidth: number;
  canvasHeight: number;
  stageCssWidth: number;
  logicalWidth: number;
  logicalHeight: number;
  renderScale: number;
}

export interface Desktop2DViewportTransform {
  offsetX: number;
  offsetY: number;
  uniformScale: number;
}

/**
 * Pure desktop 2D viewport transform helper (#177).
 *
 * Uses the stage container's CSS width (`#pet-stage` / `canvas.parentElement.clientWidth`)
 * rather than `window.innerWidth` so horizontal AI bubble aprons widening the native window
 * beyond `#pet-stage` never distort `dpr = cw / cssW` or shrink the pet and keyboard.
 */
export function computeDesktop2DViewportTransform(
  params: Desktop2DViewportParams,
): Desktop2DViewportTransform {
  const cw = params.canvasWidth;
  const ch = params.canvasHeight;
  const cssW = Math.max(1, params.stageCssWidth);
  const dpr = cw / cssW;
  const fitScale = Math.min(cw / params.logicalWidth, ch / params.logicalHeight);
  const uniformScale = Math.min(fitScale, params.renderScale * dpr);
  const drawW = params.logicalWidth * uniformScale;
  const drawH = params.logicalHeight * uniformScale;
  return {
    offsetX: cw - drawW,
    offsetY: ch - drawH,
    uniformScale,
  };
}

export interface BodySpotTransformParams {
  spotX: number;
  spotY: number;
  spotRy: number;
  catHeight: number;
  purrShift: number;
  bellySwell: number;
  sampleSpine: (t: number) => { x: number; y: number };
}

export interface BodySpotTransform {
  cx: number;
  cy: number;
  scaleX: number;
  shearX: number;
  scaleY: number;
}

/**
 * Maps a custom 2D body spot `(spot.x, spot.y)` onto the live torso spine (#144).
 *
 * Torso outline slices in `drawCustomCatBody` deform by horizontal shear along
 * `spinePoint(t, breath)` with dynamic width `bellySwell`, NOT rigid rotation around
 * `midTorso (t = 0.70)`. Evaluating the spine at the spot's own vertical parameter `spotT`
 * plus the local spine Jacobian keeps spots bit-for-bit identical at rest while eliminating
 * horizontal lag, vertical hunch/sleep creep, and off-center vertical skew during lean/sway.
 */
export function computeBodySpotTransform(params: BodySpotTransformParams): BodySpotTransform {
  const { spotX, spotY, spotRy, catHeight, purrShift, bellySwell, sampleSpine } = params;
  const safeHeight = Math.max(1, catHeight);
  const rawT = 0.7 + (spotY * 65) / safeHeight;
  const spotT = Math.max(0.38, Math.min(1.0, rawT));
  const overflowY = (rawT - spotT) * safeHeight;

  const sp = sampleSpine(spotT);
  const swellWeight = Math.max(0, Math.min(1, (spotT - 0.38) / (0.47 - 0.38)));
  const scaleX = 1 + (bellySwell - 1) * swellWeight;

  const spanDt = Math.max(0.04, Math.min(0.12, Math.max(2, spotRy) / safeHeight));
  const tUp = Math.max(0.32, spotT - spanDt);
  const tDn = Math.min(1.0, spotT + spanDt);
  const spUp = sampleSpine(tUp);
  const spDn = sampleSpine(tDn);
  const restSpanY = Math.max(1, (tDn - tUp) * safeHeight);
  const liveSpanY = Math.max(1, spDn.y - spUp.y);

  const shearX = (spDn.x - spUp.x) / restSpanY;
  const scaleY = Math.max(0.55, Math.min(1.35, liveSpanY / restSpanY));

  return {
    cx: sp.x + purrShift + spotX * 65 * scaleX,
    cy: sp.y + overflowY * scaleY,
    scaleX,
    shearX,
    scaleY,
  };
}

export interface ExternalSpritePlacementParams {
  baseCharY: number;
  drawW: number;
  shoulderNormY: number;
  keyboardLayout: '65' | '98' | '108' | 'macbook';
}

/**
 * Ensures imported 2D external sprite packs never sink their chin/shoulders into the keyboard deck.
 *
 * Big-headed chibi packs with low `shL`/`shR` or taller keyboards (`macbook` top at y=309 vs `65`
 * top at y=316) would otherwise spawn arms out of the face or inside the keybed. Lifts `baseCharY`
 * upward only when the resolved shoulder world Y encroaches within 32px of the keyboard top edge.
 */
export function computeExternalSpriteBaseCharY(params: ExternalSpritePlacementParams): number {
  const { baseCharY, drawW, shoulderNormY, keyboardLayout } = params;
  const drawH = drawW * (278 / 224);
  const shNorm = Math.max(0.35, Math.min(0.85, shoulderNormY));
  const kbTop =
    keyboardLayout === '98'
      ? 307
      : keyboardLayout === '108'
        ? 308
        : keyboardLayout === 'macbook'
          ? 309
          : 316;
  const maxSafeShWorldY = kbTop - 32;
  const shWorldY = baseCharY - (1 - shNorm) * drawH;
  if (shWorldY <= maxSafeShWorldY) {
    return baseCharY;
  }
  const lifted = baseCharY - (shWorldY - maxSafeShWorldY);
  return Math.max(336, Math.min(430, Math.round(lifted * 10) / 10));
}
