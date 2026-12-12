import idleUrl from './assets/dafeiyu/notail_idle.webp';
import blinkUrl from './assets/dafeiyu/notail_blink.webp';
import shyUrl from './assets/dafeiyu/notail_shy.webp';
import happyUrl from './assets/dafeiyu/notail_happy2.webp';
import xyIdleUrl from './assets/xiaoxiyue/idle.webp';
import xyBlinkUrl from './assets/xiaoxiyue/blink.webp';
import xyShyUrl from './assets/xiaoxiyue/shy.webp';
import xyHappyUrl from './assets/xiaoxiyue/happy.webp';
import xyCrossUrl from './assets/xiaoxiyue/cross.webp';
import xnIdleUrl from './assets/xiaonuangyang/idle.webp';
import xnBlinkUrl from './assets/xiaonuangyang/blink.webp';
import xnShyUrl from './assets/xiaonuangyang/shy.webp';
import xnHappyUrl from './assets/xiaonuangyang/happy.webp';
import xnCrossUrl from './assets/xiaonuangyang/cross.webp';

import {
  getExternalSpritePack,
  getExternalSpritePacksVersion,
  isBuiltinSpriteBreed,
} from './breeds';
import { computeExternalSpriteBaseCharY } from './cat2dMath';

export type SpriteCharacterId = string;
type ArmStyle = 'sailor' | 'striped_overall' | 'toddler_short' | 'solid_sleeve' | 'paw' | 'paw_only';

function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const maybeRound = (ctx as CanvasRenderingContext2D & {
    roundRect?: (x: number, y: number, w: number, h: number, radii?: number) => void;
  }).roundRect;
  if (typeof maybeRound === 'function') {
    maybeRound.call(ctx, x, y, w, h, r);
    return;
  }
  const cr = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
  ctx.lineTo(x, y + cr);
  ctx.quadraticCurveTo(x, y, x + cr, y);
  ctx.closePath();
}

export interface DaFeiYuLayout {
  logicalW: number;
  kbCenterX: number;
  kbCenterY: number;
  kbWidth: number;
  kbHeight: number;
  kbTiltRad: number;
  mouseBtnX: number;
  mouseBtnY: number;
  cursor: { x: number; y: number } | null;
  mouseNX: number;
  mouseLeft: boolean;
  mouseRight: boolean;
  mouseActiveAt: number;
  mouseClickAt: number;
  petEnergy: number;
  privacyMode: boolean;
  privacyTypingAt: number;
  is108: boolean;
  keyboardLayout?: '65' | '98' | '108' | 'macbook';
  peekAmount?: number;
  sleepAmount?: number;
  curiousAmount?: number;
  crossAmount?: number;
  dizzyAmount?: number;
  boopAmount?: number;
  chinAmount?: number;
  thinkingAmt?: number;
  thinkingPhase?: number;
}

export interface DaFeiYuFishingPose {
  headTilt?: number;
  eyeLookX?: number;
  eyeLookY?: number;
  happy?: boolean;
  curious?: number;
  cross?: number;
  hopY?: number;
  tailBoost?: number;
}

export interface DaFeiYuFishingMetrics {
  charCenterX: number;
  charBaseY: number;
  headX: number;
  headY: number;
  crownX: number;
  crownY: number;
  headTilt: number;
  leftShoulder: { x: number; y: number };
  rightShoulder: { x: number; y: number };
}

interface CharacterLayoutMetrics {
  charX: number;
  baseCharY: number;
  drawW: number;
  mouseShiftTyping: number;
  mouseShiftIdle: number;
  typingShiftAmp: number;
  maxMouseReach: number;
  maxTypingReach: number;
}

interface EyeSocketSpec {
  side: -1 | 1;
  ix: number;
  iy: number;
  irx: number;
  iry: number;
  pts: ReadonlyArray<readonly [number, number]>;
}

interface CharacterProfile {
  shL: readonly [number, number];
  shR: readonly [number, number];
  eyeL: readonly [number, number];
  eyeR: readonly [number, number];
  cheeks: readonly [readonly [number, number], readonly [number, number]];
  headTopNormY: number;
  hasTail: boolean;
  armStyle: ArmStyle;
  armWidthScale?: number;
  outlineWidth?: number;
  isExternalSprite?: boolean;
  sleeveColor: string;
  sleeveStripeColor: string;
  sleeveCuffColor: string;
  sleeveOutlineColor: string;
  skinColor: string;
  skinHighlightColor: string;
  skinShadowColor: string;
  skinOutlineColor: string;
  rippleColor: string;
  particleHeart: string;
  particleSparkle: string;
  liveEyesEnabled: boolean;
  eyeGazeCenter: readonly [number, number];
  eyeIrisPalette: {
    scleraTop: string;
    scleraMid: string;
    scleraBottom: string;
    outerRing: string;
    irisTop: string;
    irisMid: string;
    irisBottom: string;
    pupil: string;
    lowerGlow: string;
  };
  eyes: ReadonlyArray<EyeSocketSpec>;
  metrics: (id: '65' | '98' | '108' | 'macbook') => CharacterLayoutMetrics;
}

const CHARACTER_PROFILES: Record<'dafeiyu' | 'xiaoxiyue' | 'xiaonuangyang', CharacterProfile> = {
  dafeiyu: {
    shL: [0.39, 0.653],
    shR: [0.61, 0.653],
    eyeL: [0.390, 0.476],
    eyeR: [0.598, 0.476],
    cheeks: [
      [0.372, 0.562],
      [0.616, 0.562],
    ],
    headTopNormY: 0.165,
    hasTail: true,
    armStyle: 'sailor',
    sleeveColor: '#272b4b',
    sleeveStripeColor: '#cdd4e8',
    sleeveCuffColor: '#31365e',
    sleeveOutlineColor: '#181a2e',
    skinColor: '#fde7df',
    skinHighlightColor: '#fff5f0',
    skinShadowColor: '#f1cfc4',
    skinOutlineColor: '#3d2c35',
    rippleColor: '#67d8ff',
    particleHeart: '💙',
    particleSparkle: '💧',
    liveEyesEnabled: true,
    eyeGazeCenter: [0.49, 0.495],
    eyeIrisPalette: {
      scleraTop: '#c0b4c8',
      scleraMid: '#e8dce2',
      scleraBottom: '#faf3f5',
      outerRing: '#1a2446',
      irisTop: '#162654',
      irisMid: '#28407c',
      irisBottom: '#b6e4f6',
      pupil: 'rgba(10, 30, 74, 0.92)',
      lowerGlow: 'rgba(164, 226, 248, 0.62)',
    },
    eyes: [
      {
        side: -1,
        ix: 84.5,
        iy: 137.4,
        irx: 9.7,
        iry: 10.2,
        pts: [
          [69.8, 132.8],
          [76.0, 128.0],
          [85.0, 127.4],
          [93.5, 129.4],
          [97.2, 134.5],
          [95.5, 143.5],
          [89.0, 147.2],
          [80.0, 147.2],
          [72.5, 143.8],
          [69.8, 138.0],
        ],
      },
      {
        side: 1,
        ix: 133.5,
        iy: 137.2,
        irx: 9.8,
        iry: 10.2,
        pts: [
          [120.8, 134.5],
          [124.5, 129.2],
          [133.5, 127.2],
          [142.5, 128.0],
          [148.2, 132.8],
          [148.2, 138.0],
          [145.5, 143.8],
          [138.0, 147.2],
          [129.0, 147.2],
          [122.5, 143.5],
        ],
      },
    ],
    metrics: (id) => {
      if (id === '108') {
        return {
          charX: 268,
          baseCharY: 366,
          drawW: 268,
          mouseShiftTyping: -88,
          mouseShiftIdle: -125,
          typingShiftAmp: 22,
          maxMouseReach: 96,
          maxTypingReach: 72,
        };
      }
      if (id === '98') {
        return {
          charX: 232,
          baseCharY: 365,
          drawW: 265,
          mouseShiftTyping: -64,
          mouseShiftIdle: -84,
          typingShiftAmp: 18,
          maxMouseReach: 92,
          maxTypingReach: 72,
        };
      }
      return {
        charX: 192,
        baseCharY: 364,
        drawW: 262,
        mouseShiftTyping: -38,
        mouseShiftIdle: -38,
        typingShiftAmp: 13,
        maxMouseReach: 88,
        maxTypingReach: 72,
      };
    },
  },
  xiaoxiyue: {
    shL: [0.372, 0.562],
    shR: [0.638, 0.562],
    eyeL: [0.413, 0.383],
    eyeR: [0.596, 0.383],
    cheeks: [
      [0.386, 0.435],
      [0.616, 0.435],
    ],
    headTopNormY: 0.065,
    hasTail: false,
    armStyle: 'striped_overall',
    sleeveColor: '#688fba',
    sleeveStripeColor: '#eef4fb',
    sleeveCuffColor: '#dce8f6',
    sleeveOutlineColor: '#405673',
    skinColor: '#fbd0b4',
    skinHighlightColor: '#ffe4d0',
    skinShadowColor: '#eeb898',
    skinOutlineColor: '#97624c',
    rippleColor: '#ffb56b',
    particleHeart: '🧡',
    particleSparkle: '✨',
    liveEyesEnabled: true,
    eyeGazeCenter: [0.505, 0.383],
    eyeIrisPalette: {
      scleraTop: '#cfc3c7',
      scleraMid: '#efe7e9',
      scleraBottom: '#fbf7f7',
      outerRing: '#131217',
      irisTop: '#16151c',
      irisMid: '#24222c',
      irisBottom: '#3c3745',
      pupil: 'rgba(6, 6, 10, 0.94)',
      lowerGlow: 'rgba(138, 126, 148, 0.25)',
    },
    eyes: [
      {
        side: -1,
        ix: 92.5,
        iy: 106.5,
        irx: 8.0,
        iry: 8.0,
        pts: [
          [81.0, 105.5],
          [84.0, 101.0],
          [92.0, 99.0],
          [99.0, 101.0],
          [102.0, 106.5],
          [100.0, 112.0],
          [92.5, 114.0],
          [84.5, 111.5],
        ],
      },
      {
        side: 1,
        ix: 133.5,
        iy: 106.5,
        irx: 8.0,
        iry: 8.0,
        pts: [
          [124.0, 106.5],
          [127.0, 101.0],
          [134.0, 99.0],
          [141.5, 101.5],
          [144.5, 106.0],
          [141.5, 112.0],
          [133.5, 114.0],
          [126.0, 112.0],
        ],
      },
    ],
    metrics: (id) => {
      if (id === '108') {
        return {
          charX: 274,
          baseCharY: 396,
          drawW: 252,
          mouseShiftTyping: -82,
          mouseShiftIdle: -116,
          typingShiftAmp: 20,
          maxMouseReach: 120,
          maxTypingReach: 112,
        };
      }
      if (id === '98') {
        return {
          charX: 240,
          baseCharY: 396,
          drawW: 250,
          mouseShiftTyping: -60,
          mouseShiftIdle: -80,
          typingShiftAmp: 17,
          maxMouseReach: 114,
          maxTypingReach: 108,
        };
      }
      return {
        charX: 200,
        baseCharY: 396,
        drawW: 248,
        mouseShiftTyping: -36,
        mouseShiftIdle: -42,
        typingShiftAmp: 13,
        maxMouseReach: 108,
        maxTypingReach: 104,
      };
    },
  },
  xiaonuangyang: {
    shL: [0.342, 0.674],
    shR: [0.668, 0.674],
    eyeL: [0.413, 0.460],
    eyeR: [0.647, 0.444],
    cheeks: [
      [0.365, 0.522],
      [0.680, 0.506],
    ],
    headTopNormY: 0.075,
    hasTail: false,
    armStyle: 'toddler_short',
    sleeveColor: '#29292d',
    sleeveStripeColor: '#52525b',
    sleeveCuffColor: '#18181b',
    sleeveOutlineColor: '#18181b',
    skinColor: '#fbd0b4',
    skinHighlightColor: '#ffe4d0',
    skinShadowColor: '#eeb898',
    skinOutlineColor: '#9b6750',
    rippleColor: '#ffd166',
    particleHeart: '💛',
    particleSparkle: '☀️',
    liveEyesEnabled: true,
    eyeGazeCenter: [0.530, 0.452],
    eyeIrisPalette: {
      scleraTop: '#d3c2bb',
      scleraMid: '#f2e8e4',
      scleraBottom: '#fcf7f5',
      outerRing: '#1b0e07',
      irisTop: '#241209',
      irisMid: '#4c2614',
      irisBottom: '#784423',
      pupil: 'rgba(18, 8, 3, 0.94)',
      lowerGlow: 'rgba(186, 118, 66, 0.34)',
    },
    eyes: [
      {
        side: -1,
        ix: 92.5,
        iy: 128.0,
        irx: 8.2,
        iry: 8.2,
        pts: [
          [80.0, 129.0],
          [82.5, 122.5],
          [91.5, 119.5],
          [99.5, 122.0],
          [102.0, 127.5],
          [100.0, 133.5],
          [92.5, 136.0],
          [83.0, 133.5],
        ],
      },
      {
        side: 1,
        ix: 145.0,
        iy: 123.5,
        irx: 8.2,
        iry: 8.2,
        pts: [
          [135.5, 124.0],
          [138.0, 118.0],
          [146.0, 115.0],
          [153.0, 118.0],
          [155.5, 123.5],
          [153.5, 129.0],
          [145.5, 132.0],
          [137.5, 129.5],
        ],
      },
    ],
    metrics: (id) => {
      if (id === '108') {
        return {
          charX: 274,
          baseCharY: 382,
          drawW: 248,
          mouseShiftTyping: -82,
          mouseShiftIdle: -116,
          typingShiftAmp: 20,
          maxMouseReach: 112,
          maxTypingReach: 100,
        };
      }
      if (id === '98') {
        return {
          charX: 240,
          baseCharY: 382,
          drawW: 246,
          mouseShiftTyping: -60,
          mouseShiftIdle: -80,
          typingShiftAmp: 17,
          maxMouseReach: 108,
          maxTypingReach: 96,
        };
      }
      return {
        charX: 200,
        baseCharY: 382,
        drawW: 244,
        mouseShiftTyping: -36,
        mouseShiftIdle: -42,
        typingShiftAmp: 13,
        maxMouseReach: 104,
        maxTypingReach: 92,
      };
    },
  },
};

function normalizeArmStyle(raw?: string | null): ArmStyle {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'sailor') return 'sailor';
  if (s === 'striped' || s === 'striped_overall') return 'striped_overall';
  if (s === 'solid' || s === 'solid_sleeve' || s === 'long_sleeve') return 'solid_sleeve';
  if (s === 'paw_only' || s === 'bongo' || s === 'hands_only') return 'paw_only';
  if (s === 'paw') return 'paw';
  if (s === 'short_sleeve' || s === 'toddler_short') return 'toddler_short';
  return 'toddler_short';
}

function buildExternalProfile(id: string): CharacterProfile {
  const pack = getExternalSpritePack(id);
  const m = pack?.manifest;
  const fallback = CHARACTER_PROFILES.xiaoxiyue;
  const drawWBase =
    typeof m?.drawW === 'number' && Number.isFinite(m.drawW)
      ? Math.max(180, Math.min(320, m.drawW))
      : 250;
  const baseCharYBase =
    typeof m?.baseCharY === 'number' && Number.isFinite(m.baseCharY)
      ? Math.max(320, Math.min(430, m.baseCharY))
      : 390;
  const eyeL: readonly [number, number] =
    Array.isArray(m?.eyeL) && m.eyeL.length === 2 ? [m.eyeL[0], m.eyeL[1]] : [0.41, 0.42];
  const eyeR: readonly [number, number] =
    Array.isArray(m?.eyeR) && m.eyeR.length === 2 ? [m.eyeR[0], m.eyeR[1]] : [0.59, 0.42];
  const shL: readonly [number, number] =
    Array.isArray(m?.shL) && m.shL.length === 2 ? [m.shL[0], m.shL[1]] : [0.36, 0.60];
  const shR: readonly [number, number] =
    Array.isArray(m?.shR) && m.shR.length === 2 ? [m.shR[0], m.shR[1]] : [0.64, 0.60];
  const cheeks: readonly [readonly [number, number], readonly [number, number]] =
    Array.isArray(m?.cheeks) && m.cheeks.length === 2
      ? [
          [m.cheeks[0][0], m.cheeks[0][1]],
          [m.cheeks[1][0], m.cheeks[1][1]],
        ]
      : [
          [Math.max(0.2, eyeL[0] - 0.03), Math.min(0.75, eyeL[1] + 0.058)],
          [Math.min(0.8, eyeR[0] + 0.03), Math.min(0.75, eyeR[1] + 0.058)],
        ];
  const eyes: ReadonlyArray<EyeSocketSpec> = Array.isArray(m?.eyes)
    ? m.eyes
        .filter((e) => e && Array.isArray(e.pts) && e.pts.length >= 3)
        .map((e) => ({
          side: e.side < 0 ? -1 : 1,
          ix: e.ix,
          iy: e.iy,
          irx: e.irx,
          iry: e.iry,
          pts: e.pts.map((pt: readonly [number, number]) => [pt[0], pt[1]] as const),
        }))
    : [];
  const pal = m?.eyeIrisPalette;
  const sleeveColor = m?.sleeveColor || m?.accentColor || '#688fba';
  const skinColor = m?.skinColor || '#fbd0b4';

  return {
    shL,
    shR,
    eyeL,
    eyeR,
    cheeks,
    headTopNormY:
      typeof m?.headTopNormY === 'number' && Number.isFinite(m.headTopNormY)
        ? Math.max(0.02, Math.min(0.35, m.headTopNormY))
        : 0.08,
    hasTail: false,
    armStyle: normalizeArmStyle(m?.armStyle),
    armWidthScale:
      typeof m?.armWidthScale === 'number' && Number.isFinite(m.armWidthScale)
        ? Math.max(0.65, Math.min(1.45, m.armWidthScale))
        : 1.0,
    outlineWidth:
      typeof m?.outlineWidth === 'number' && Number.isFinite(m.outlineWidth)
        ? Math.max(1.0, Math.min(3.5, m.outlineWidth))
        : 1.9,
    isExternalSprite: true,
    sleeveColor,
    sleeveStripeColor: m?.sleeveStripeColor || '#eef4fb',
    sleeveCuffColor: m?.sleeveCuffColor || sleeveColor,
    sleeveOutlineColor: m?.sleeveOutlineColor || '#334155',
    skinColor,
    skinHighlightColor: m?.skinHighlightColor || '#ffe8d8',
    skinShadowColor: m?.skinShadowColor || '#eab495',
    skinOutlineColor: m?.skinOutlineColor || '#8d5d48',
    rippleColor: m?.rippleColor || m?.accentColor || '#ff9fc4',
    particleHeart: m?.particleHeart || '🧡',
    particleSparkle: m?.particleSparkle || '✨',
    liveEyesEnabled: Boolean(m?.liveEyesEnabled && eyes.length >= 2),
    eyeGazeCenter: [(eyeL[0] + eyeR[0]) * 0.5, (eyeL[1] + eyeR[1]) * 0.5],
    eyeIrisPalette: {
      scleraTop: pal?.scleraTop || fallback.eyeIrisPalette.scleraTop,
      scleraMid: pal?.scleraMid || fallback.eyeIrisPalette.scleraMid,
      scleraBottom: pal?.scleraBottom || fallback.eyeIrisPalette.scleraBottom,
      outerRing: pal?.outerRing || fallback.eyeIrisPalette.outerRing,
      irisTop: pal?.irisTop || fallback.eyeIrisPalette.irisTop,
      irisMid: pal?.irisMid || fallback.eyeIrisPalette.irisMid,
      irisBottom: pal?.irisBottom || fallback.eyeIrisPalette.irisBottom,
      pupil: pal?.pupil || fallback.eyeIrisPalette.pupil,
      lowerGlow: pal?.lowerGlow || fallback.eyeIrisPalette.lowerGlow,
    },
    eyes,
    metrics: (layoutId) => {
      const avgShNormY = (shL[1] + shR[1]) * 0.5;
      if (layoutId === '108') {
        const drawW = drawWBase + 4;
        return {
          charX: 274,
          baseCharY: computeExternalSpriteBaseCharY({
            baseCharY: baseCharYBase,
            drawW,
            shoulderNormY: avgShNormY,
            keyboardLayout: '108',
          }),
          drawW,
          mouseShiftTyping: -82,
          mouseShiftIdle: -116,
          typingShiftAmp: 20,
          maxMouseReach: 118,
          maxTypingReach: 110,
        };
      }
      if (layoutId === '98') {
        const drawW = drawWBase + 2;
        return {
          charX: 240,
          baseCharY: computeExternalSpriteBaseCharY({
            baseCharY: baseCharYBase,
            drawW,
            shoulderNormY: avgShNormY,
            keyboardLayout: '98',
          }),
          drawW,
          mouseShiftTyping: -60,
          mouseShiftIdle: -80,
          typingShiftAmp: 17,
          maxMouseReach: 112,
          maxTypingReach: 104,
        };
      }
      return {
        charX: 200,
        baseCharY: computeExternalSpriteBaseCharY({
          baseCharY: baseCharYBase,
          drawW: drawWBase,
          shoulderNormY: avgShNormY,
          keyboardLayout: layoutId,
        }),
        drawW: drawWBase,
        mouseShiftTyping: -36,
        mouseShiftIdle: -42,
        typingShiftAmp: 13,
        maxMouseReach: 106,
        maxTypingReach: 98,
      };
    },
  };
}

function getCharacterProfile(id: string): CharacterProfile {
  if (id === 'dafeiyu' || id === 'xiaoxiyue' || id === 'xiaonuangyang') {
    return CHARACTER_PROFILES[id];
  }
  return buildExternalProfile(id);
}

function normalizeSpriteChar(id: string): SpriteCharacterId {
  if (isBuiltinSpriteBreed(id) || getExternalSpritePack(id)) return id;
  return 'dafeiyu';
}

function resolveBigFishLayoutMetrics(
  character: SpriteCharacterId,
  layout: DaFeiYuLayout,
): CharacterLayoutMetrics {
  const id = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
  return getCharacterProfile(character).metrics(id);
}

interface HandState {
  x: number;
  y: number;
  tx: number;
  ty: number;
  lastAt: number;
  squash: number;
  heldVks: Set<number>;
}

interface WaterRipple {
  x: number;
  y: number;
  r: number;
  life: number;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'heart' | 'drop';
}

type SpriteExprKey = 'idle' | 'blink' | 'shy' | 'happy' | 'cross';

/**
 * Unified 2D Sprite + Rigged Limbs + Live2D Eyes companion renderer for KuroCat.
 * Powers `dafeiyu` (大肥鱼), `xiaoxiyue` (小喜悦), and `xiaonuangyang` (小暖阳) with
 * armless multi-expression sprites, Live2D eye gaze tracking, two-handed keyboard typing,
 * simultaneous mouse holding, privacy eye-covering, edge-peek hands, and rich mood expressions.
 */
export class DaFeiYuRenderer {
  private sprites: Record<SpriteExprKey, HTMLImageElement> | null = null;
  private loadedPacksVersion = -1;
  private hairBangsCanvas: HTMLCanvasElement | null = null;
  private hairBangsAttempted = false;
  private character: SpriteCharacterId = 'dafeiyu';

  private lastKeyAt = -10000;
  private lastKeyGazeAt = -10000;
  private lastKeyPtX = 214;
  private lastKeyPtY = 353;
  private lastMouseClickAt = -10000;
  private keyTimes: number[] = [];
  private typingHeat = 0;
  private blushLevel = 0;
  private moodTier: 0 | 1 | 2 = 0;
  private moodChangedAt = -10000;
  private nextBlinkAt = performance.now() + 3600 + Math.random() * 2600;
  private blinkUntil = 0;

  // Live2D eye gaze offset in normalized 224x278 sprite pixel coordinates
  private eyeGazeX = 0;
  private eyeGazeY = 0;

  private bodyShiftX = 0;
  private bodyShiftVel = 0;
  private bodyShiftTarget = 0;
  private bodyTilt = 0;
  private bodyTiltVel = 0;
  private bodyTiltTarget = 0;
  private bodyDiveY = 0;
  private bodyBob = 0;
  private lastThinkAmt = 0;

  private leftHand: HandState = {
    x: 155,
    y: 312,
    tx: 155,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set(),
  };
  private rightHand: HandState = {
    x: 235,
    y: 312,
    tx: 235,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set(),
  };

  private tail = {
    relX: 84,
    relY: -36,
    activeWag: 0,
    wagPhaseX: 0,
    wagPhaseY: 0,
    slapAt: -10000,
    releaseAt: -10000,
    slapTargetX: 340,
    slapTargetY: 355,
    heldVks: new Set<number>(),
    squash: 0,
    phase: 0,
  };

  private ripples: WaterRipple[] = [];
  private particles: FloatingParticle[] = [];

  constructor() {
    // Sprites are lazy-loaded on first render so default cat skins never decode extra WebPs into RAM.
  }

  public setCharacter(id: string): void {
    const next = normalizeSpriteChar(id);
    if (this.character === next) {
      if (!isBuiltinSpriteBreed(next) && this.loadedPacksVersion !== getExternalSpritePacksVersion()) {
        this.releaseSprites();
      }
      return;
    }
    this.releaseSprites();
    this.character = next;
    this.leftHand.heldVks.clear();
    this.rightHand.heldVks.clear();
    this.tail.heldVks.clear();
    this.ripples.length = 0;
    this.particles.length = 0;
    this.keyTimes.length = 0;
    this.typingHeat = 0;
    this.moodTier = 0;
    this.blushLevel = 0;
    this.bodyShiftX = 0;
    this.bodyShiftVel = 0;
    this.bodyShiftTarget = 0;
    this.bodyTilt = 0;
    this.bodyTiltVel = 0;
    this.bodyTiltTarget = 0;
  }

  public getCharacter(): SpriteCharacterId {
    return this.character;
  }

  public showKeyboard(): boolean {
    return true;
  }

  public showCrown(): boolean {
    return this.character === 'dafeiyu';
  }

  public hasFishing(): boolean {
    return this.character === 'dafeiyu';
  }

  public hasTail(): boolean {
    return getCharacterProfile(this.character).hasTail;
  }

  public isAnimating(now: number = performance.now()): boolean {
    return (
      now - this.lastKeyAt < 750 ||
      this.leftHand.heldVks.size > 0 ||
      this.rightHand.heldVks.size > 0 ||
      this.tail.heldVks.size > 0 ||
      this.ripples.length > 0 ||
      this.particles.length > 0 ||
      now < this.blinkUntil ||
      this.lastThinkAmt > 0.02 ||
      Math.abs(this.bodyShiftVel) > 0.5 ||
      Math.abs(this.bodyTiltVel) > 0.01
    );
  }

  private ensureSprites(): Record<SpriteExprKey, HTMLImageElement> {
    const curVer = getExternalSpritePacksVersion();
    if (this.sprites && !isBuiltinSpriteBreed(this.character) && this.loadedPacksVersion !== curVer) {
      this.releaseSprites();
    }
    if (!this.sprites) {
      const mk = (src: string) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        return img;
      };
      this.loadedPacksVersion = curVer;
      if (this.character === 'xiaoxiyue') {
        this.sprites = {
          idle: mk(xyIdleUrl),
          blink: mk(xyBlinkUrl),
          shy: mk(xyShyUrl),
          happy: mk(xyHappyUrl),
          cross: mk(xyCrossUrl),
        };
      } else if (this.character === 'xiaonuangyang') {
        this.sprites = {
          idle: mk(xnIdleUrl),
          blink: mk(xnBlinkUrl),
          shy: mk(xnShyUrl),
          happy: mk(xnHappyUrl),
          cross: mk(xnCrossUrl),
        };
      } else if (this.character !== 'dafeiyu') {
        const ext = getExternalSpritePack(this.character);
        if (ext) {
          this.sprites = {
            idle: mk(ext.idleUrl),
            blink: mk(ext.blinkUrl || ext.idleUrl),
            shy: mk(ext.shyUrl || ext.idleUrl),
            happy: mk(ext.happyUrl || ext.idleUrl),
            cross: mk(ext.crossUrl || ext.shyUrl || ext.idleUrl),
          };
        } else {
          this.sprites = {
            idle: mk(idleUrl),
            blink: mk(blinkUrl),
            shy: mk(shyUrl),
            happy: mk(happyUrl),
            cross: mk(shyUrl),
          };
        }
      } else {
        this.sprites = {
          idle: mk(idleUrl),
          blink: mk(blinkUrl),
          shy: mk(shyUrl),
          happy: mk(happyUrl),
          cross: mk(shyUrl),
        };
      }
    }
    return this.sprites;
  }

  public releaseSprites(): void {
    if (this.sprites) {
      for (const img of Object.values(this.sprites)) {
        img.src = '';
      }
      this.sprites = null;
    }
    if (this.hairBangsCanvas) {
      this.hairBangsCanvas.width = 0;
      this.hairBangsCanvas.height = 0;
      this.hairBangsCanvas = null;
    }
    this.hairBangsAttempted = false;
  }

  public onPrivacyModeChanged(active: boolean): void {
    if (active) {
      this.leftHand.heldVks.clear();
      this.rightHand.heldVks.clear();
      this.tail.heldVks.clear();
      this.ripples.length = 0;
    }
  }

  public onPrivacyTyping(): void {
    this.bodyBob = Math.min(0.65, this.bodyBob + 0.42);
  }

  public resetLeftHandForMouse(): void {
    this.leftHand.lastAt = -10000;
  }

  public onMouseAction(now: number = performance.now()): void {
    this.lastMouseClickAt = now;
  }

  public getHandBusyState(now: number): { leftHeld: number; rightHeld: number; rightBusy: boolean } {
    const leftHeld = this.leftHand.heldVks.size;
    const rightHeld = this.rightHand.heldVks.size;
    const rightBusy = rightHeld > 0 || now - this.rightHand.lastAt < 135;
    return { leftHeld, rightHeld, rightBusy };
  }

  public triggerTailPreview(pt: { x: number; y: number }, layout: DaFeiYuLayout): void {
    if (!this.hasTail() || layout.privacyMode) return;
    const now = performance.now();
    this.lastKeyGazeAt = now;
    this.lastKeyPtX = pt.x;
    this.lastKeyPtY = pt.y;
    this.tail.slapAt = now;
    this.tail.releaseAt = now + 220;
    this.tail.slapTargetX = pt.x;
    this.tail.slapTargetY = pt.y;
    this.tail.squash = 1;
    this.bodyBob = Math.min(1.0, this.bodyBob + 0.55);
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    this.bodyTiltTarget = normX * 0.065;
    this.bodyShiftTarget = normX * 8;
    this.ripples.push({ x: pt.x, y: pt.y, r: 6, life: 1 });
    this.ripples.push({ x: pt.x, y: pt.y, r: 2, life: 0.85 });
    this.spawnParticles(pt.x, pt.y - 8, 3, true);
  }

  public onKeyDown(
    vk: number,
    pt: { x: number; y: number },
    layout: DaFeiYuLayout,
    repeat: boolean,
    useTail: boolean,
  ): void {
    if (layout.privacyMode || repeat) return;
    const now = performance.now();
    this.lastKeyAt = now;
    this.lastKeyGazeAt = now;
    this.lastKeyPtX = pt.x;
    this.lastKeyPtY = pt.y;
    this.keyTimes.push(now);
    this.bodyBob = Math.min(1.1, this.bodyBob + 0.72);

    const metrics = resolveBigFishLayoutMetrics(this.character, layout);
    const charX = metrics.charX;
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    const mouseBusy = layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900;
    const isLeftSide = pt.x < layout.kbCenterX - 2;

    if (useTail && this.hasTail()) {
      // Animated ocean-blue whale tail slap onto any configured/smart key!
      this.tail.slapAt = now;
      this.tail.releaseAt = -10000;
      this.tail.heldVks.add(vk);
      this.tail.slapTargetX = pt.x;
      this.tail.slapTargetY = pt.y;
      this.tail.squash = 1;
      if (!mouseBusy) {
        this.bodyTiltTarget = normX >= 0 ? -0.075 : 0.055;
        this.bodyShiftTarget = normX >= 0 ? -7 : 8;
      }
      this.ripples.push({ x: pt.x, y: pt.y, r: 6, life: 1 });
      this.ripples.push({ x: pt.x, y: pt.y, r: 2, life: 0.85 });
      this.spawnParticles(pt.x, pt.y - 8, 3, true);
    } else if (mouseBusy) {
      // Simultaneous mouse + keyboard: left hand stays glued on mouse, right hand taps main keyboard!
      const shiftBase = metrics.mouseShiftTyping;
      const curCharX = charX + shiftBase;
      const comfortX = Math.max(curCharX - 10, Math.min(curCharX + 98, pt.x));
      const comfortY = Math.min(layout.kbCenterY + 6, pt.y);
      this.rightHand.tx = comfortX;
      this.rightHand.ty = comfortY;
      this.rightHand.lastAt = now;
      this.rightHand.squash = 1;
      this.rightHand.heldVks.add(vk);
    } else {
      // Cozy two-handed typing with gentle micro-sway (±5.5°)
      this.bodyTiltTarget = normX * 0.095;
      this.bodyShiftTarget = normX * metrics.typingShiftAmp;
      const comfortX =
        charX +
        this.bodyShiftTarget +
        Math.max(-84, Math.min(84, (pt.x - charX) * 0.82));
      const comfortY = Math.min(layout.kbCenterY + 10, pt.y);
      if (isLeftSide) {
        this.leftHand.tx = comfortX;
        this.leftHand.ty = comfortY;
        this.leftHand.lastAt = now;
        this.leftHand.squash = 1;
        this.leftHand.heldVks.add(vk);
      } else {
        this.rightHand.tx = comfortX;
        this.rightHand.ty = comfortY;
        this.rightHand.lastAt = now;
        this.rightHand.squash = 1;
        this.rightHand.heldVks.add(vk);
      }
      if (this.character !== 'dafeiyu') {
        this.ripples.push({ x: comfortX, y: comfortY, r: 4, life: 0.72 });
      }
    }
  }

  public onKeyUp(vk: number): void {
    const now = performance.now();
    this.leftHand.heldVks.delete(vk);
    this.rightHand.heldVks.delete(vk);
    if (this.tail.heldVks.has(vk)) {
      this.tail.heldVks.delete(vk);
      if (this.tail.heldVks.size === 0) {
        this.tail.releaseAt = now;
      }
    }
  }

  private spawnParticles(x: number, y: number, count: number, onlyDrop: boolean): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * (onlyDrop ? 28 : 48),
        y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * (onlyDrop ? 2.2 : 0.8),
        vy: -1.1 - Math.random() * 1.2,
        life: 1,
        kind: onlyDrop ? 'drop' : Math.random() > 0.45 ? 'heart' : 'drop',
      });
    }
  }

  public update(dt: number, now: number, layout: DaFeiYuLayout): void {
    this.bodyBob *= Math.exp(-12 * dt);
    const prof = getCharacterProfile(this.character);

    const sleepAmt = Math.max(0, Math.min(1, layout.sleepAmount ?? 0));
    const curiousAmt = Math.max(0, Math.min(1, layout.curiousAmount ?? 0));
    const crossAmt = Math.max(0, Math.min(1, layout.crossAmount ?? 0));
    const dizzyAmt = Math.max(0, Math.min(1, layout.dizzyAmount ?? 0));
    const boopAmt = Math.max(0, Math.min(1, layout.boopAmount ?? 0));
    const chinAmt = Math.max(0, Math.min(1, layout.chinAmount ?? 0));

    const isAsleep = !layout.privacyMode && sleepAmt > 0.35;
    const isHappy =
      !layout.privacyMode &&
      !isAsleep &&
      crossAmt < 0.25 &&
      (layout.petEnergy > 0.25 || chinAmt > 0.25 || boopAmt > 0.25);
    const isTyping =
      !layout.privacyMode &&
      !isAsleep &&
      (now - this.lastKeyAt < 550 ||
        this.tail.heldVks.size > 0 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0);
    const mouseMode =
      !layout.privacyMode &&
      !isAsleep &&
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    // 1) Calm 2.8s typing-speed window + hysteresis-locked blush mood (min 2.2s dwell, zero flicker!)
    while (this.keyTimes.length && now - this.keyTimes[0] > 2800) {
      this.keyTimes.shift();
    }
    const typingCPS = this.keyTimes.length / 2.8;
    const heatTarget =
      layout.privacyMode || isAsleep
        ? 0
        : Math.min(1, Math.max(0, (typingCPS - 2.4) / 5.4));
    if (heatTarget > this.typingHeat) {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-2.2 * dt));
    } else {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-0.65 * dt));
    }

    const dwell = now - this.moodChangedAt;
    if (this.moodTier === 0) {
      if (this.typingHeat >= 0.40 && dwell >= 1400) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 1) {
      if (this.typingHeat >= 0.78 && dwell >= 1800) {
        this.moodTier = 2;
        this.moodChangedAt = now;
      } else if (this.typingHeat < 0.22 && dwell >= 2200) {
        this.moodTier = 0;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 2) {
      if (this.typingHeat < 0.55 && dwell >= 2200) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    }

    const targetBlush = Math.max(
      this.typingHeat * 0.92,
      isHappy ? 0.52 : 0,
      layout.privacyMode ? 0.46 : 0,
      crossAmt * 0.35,
      this.moodTier === 1 ? 0.55 : this.moodTier === 2 ? 0.85 : 0,
    );
    this.blushLevel += (targetBlush - this.blushLevel) * (1 - Math.exp(-3.2 * dt));

    // Natural calm blinking every 4.5 - 7.2s
    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 135;
      this.nextBlinkAt = now + 4500 + Math.random() * 2700;
    }

    const metrics = resolveBigFishLayoutMetrics(this.character, layout);
    const charX = metrics.charX;
    if (isHappy && Math.random() < 0.055) {
      this.spawnParticles(charX + this.bodyShiftX, 118, 1, false);
    } else if (!layout.privacyMode && !isAsleep && this.moodTier === 2 && Math.random() < 0.025) {
      this.spawnParticles(charX + this.bodyShiftX, 122, 1, false);
    }

    const peekAmt = Math.max(0, Math.min(1, layout.peekAmount ?? 0));
    const isPeeking = peekAmt > 0.08;
    const thinkAmt =
      !layout.privacyMode &&
      !isHappy &&
      !isAsleep &&
      !isPeeking &&
      !mouseMode &&
      !isTyping &&
      dizzyAmt <= 0.08 &&
      crossAmt <= 0.2
        ? Math.max(0, Math.min(1, layout.thinkingAmt ?? 0))
        : 0;
    const thinkPhase = layout.thinkingPhase ?? 0;
    this.lastThinkAmt = thinkAmt;

    // 2) Body spring physics
    if (isPeeking) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = Math.sin(now * 0.0026) * 0.025;
      this.bodyDiveY *= Math.exp(-10 * dt);
    } else if (layout.privacyMode) {
      this.bodyShiftTarget = 0;
      const shySway =
        Math.sin(now * 0.0042) * 0.032 +
        (now - layout.privacyTypingAt < 240 ? Math.sin(now * 0.04) * 0.024 : 0);
      this.bodyTiltTarget = shySway;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (dizzyAmt > 0.08) {
      this.bodyShiftTarget = Math.sin(now * 0.0055) * 8 * dizzyAmt;
      this.bodyTiltTarget = Math.sin(now * 0.0072) * 0.14 * dizzyAmt;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (isAsleep) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = 0.055 * sleepAmt;
      this.bodyDiveY += (6 * sleepAmt - this.bodyDiveY) * (1 - Math.exp(-4 * dt));
    } else if (crossAmt > 0.2) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = Math.sin(now * 0.026) * 0.032 * crossAmt;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (mouseMode) {
      const baseShift = metrics.mouseShiftIdle;
      this.bodyShiftTarget = baseShift + (layout.mouseNX - 0.5) * 12;
      this.bodyTiltTarget = -0.10;
      this.bodyDiveY += (8 - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (thinkAmt > 0.005) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = (0.085 + Math.sin(thinkPhase) * 0.026) * thinkAmt;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (!isTyping) {
      this.bodyShiftTarget = 0;
      if (curiousAmt > 0.12 && layout.cursor) {
        const leanDir = Math.max(-1, Math.min(1, (layout.cursor.x - charX) / 140));
        this.bodyTiltTarget = leanDir * 0.09 * curiousAmt;
      } else {
        this.bodyTiltTarget = 0;
      }
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else {
      this.bodyDiveY *= Math.exp(-9 * dt);
    }

    const shiftAcc = (this.bodyShiftTarget - this.bodyShiftX) * 160 - this.bodyShiftVel * 18;
    this.bodyShiftVel += shiftAcc * dt;
    this.bodyShiftX += this.bodyShiftVel * dt;

    const tiltAcc = (this.bodyTiltTarget - this.bodyTilt) * 180 - this.bodyTiltVel * 17;
    this.bodyTiltVel += tiltAcc * dt;
    this.bodyTilt += this.bodyTiltVel * dt;

    // 2a) Follow the pointer between glances at keys and tail slap targets.
    const lastClickTs = Math.max(this.lastMouseClickAt, layout.mouseClickAt || -10000);
    const activeMouseClick =
      !layout.privacyMode &&
      !isAsleep &&
      !isHappy &&
      !isPeeking &&
      (layout.mouseLeft || layout.mouseRight || now - lastClickTs < 950);
    const activeKeyGaze =
      !layout.privacyMode &&
      !isAsleep &&
      !isHappy &&
      !isPeeking &&
      (now - this.lastKeyGazeAt < 950 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0 ||
        this.tail.heldVks.size > 0);

    let gazeTarget = !layout.privacyMode && !isAsleep && !isHappy ? layout.cursor : null;
    if (activeKeyGaze && (!activeMouseClick || this.lastKeyGazeAt > lastClickTs)) {
      gazeTarget = { x: this.lastKeyPtX, y: this.lastKeyPtY };
    } else if (!gazeTarget && !isPeeking && (activeMouseClick || mouseMode)) {
      gazeTarget = { x: layout.mouseBtnX, y: layout.mouseBtnY };
    }

    let gazeTx = 0;
    let gazeTy = 0;
    if (gazeTarget) {
      const g = this.computeGeom(now, layout);
      const eyeWorld = g.spritePointToWorld(prof.eyeGazeCenter[0], prof.eyeGazeCenter[1]);
      const wdx = gazeTarget.x - eyeWorld.x;
      const wdy = gazeTarget.y - eyeWorld.y;
      const c = Math.cos(-this.bodyTilt);
      const s = Math.sin(-this.bodyTilt);
      const localDx = wdx * c - wdy * s;
      const localDy = wdx * s + wdy * c;
      const maxX = this.character === 'dafeiyu' ? 4.6 : 3.2;
      const maxY = this.character === 'dafeiyu' ? 4.3 : 2.9;
      gazeTx = Math.max(-maxX, Math.min(maxX, localDx / 21));
      gazeTy = Math.max(-maxY, Math.min(maxY, localDy / 29));
    }
    if (thinkAmt > 0.005) {
      const w = thinkAmt * 0.85;
      const thinkGazeX = -2.2 + Math.sin(thinkPhase * 0.5) * 1.1;
      const thinkGazeY = -2.4;
      gazeTx = gazeTx * (1 - w) + thinkGazeX * w;
      gazeTy = gazeTy * (1 - w) + thinkGazeY * w;
    }

    const gazeRate = gazeTarget || thinkAmt > 0.05 ? 20 : 8.5;
    const gazeLerp = 1 - Math.exp(-gazeRate * dt);
    this.eyeGazeX += (gazeTx - this.eyeGazeX) * gazeLerp;
    this.eyeGazeY += (gazeTy - this.eyeGazeY) * gazeLerp;

    // 2b) Whale tail physics (only when character has tail)
    if (prof.hasTail) {
      const gTail = this.computeGeom(now, layout);
      const tailRoot = gTail.spritePointToWorld(0.56, 0.785);
      const wagSpeed = isHappy
        ? 0.015
        : this.typingHeat > 0.45
          ? 0.014
          : isTyping
            ? 0.0082
            : 0.0042;
      const wagRate = wagSpeed * 1000;
      this.tail.wagPhaseX = (this.tail.wagPhaseX + dt * wagRate) % (Math.PI * 2);
      this.tail.wagPhaseY = (this.tail.wagPhaseY + dt * wagRate * 1.15) % (Math.PI * 2);
      const idleWag = Math.sin(this.tail.wagPhaseX) * (isHappy ? 0.34 : 0.16 + this.typingHeat * 0.16);
      const maxIdleOffX = Math.max(54, Math.min(86, layout.logicalW - 26 - tailRoot.x));
      const idleOffX = maxIdleOffX + Math.sin(this.tail.wagPhaseX) * 9;
      const idleOffY = -36 + Math.cos(this.tail.wagPhaseY) * 7;

      const tailAge = Math.max(0, now - this.tail.slapAt);
      const holdingSlap =
        !layout.privacyMode &&
        (this.tail.heldVks.size > 0 || (this.tail.slapAt > 0 && tailAge < 260));
      let targetPhase = 0;
      if (holdingSlap) {
        targetPhase = Math.min(1, tailAge / 65);
      } else if (!layout.privacyMode && this.tail.slapAt > 0) {
        const holdEnd = Math.max(this.tail.slapAt + 260, this.tail.releaseAt);
        const retElapsed = Math.max(0, now - holdEnd);
        targetPhase = Math.max(0, 1 - retElapsed / 220);
      }
      this.tail.phase += (targetPhase - this.tail.phase) * (1 - Math.exp(-34 * dt));
      if (this.tail.phase < 0.002 && targetPhase === 0) this.tail.phase = 0;

      const slapOffX = this.tail.slapTargetX - tailRoot.x;
      const slapOffY = this.tail.slapTargetY - tailRoot.y;
      const targetRelX = idleOffX + (slapOffX - idleOffX) * this.tail.phase;
      const targetRelY = idleOffY + (slapOffY - idleOffY) * this.tail.phase;
      const tLerp = 1 - Math.exp(-36 * dt);
      this.tail.relX += (targetRelX - this.tail.relX) * tLerp;
      this.tail.relY += (targetRelY - this.tail.relY) * tLerp;
      this.tail.squash *= Math.exp(-11 * dt);
      this.tail.activeWag = idleWag * (1 - this.tail.phase) + -0.08 * this.tail.phase;
    }

    // 3) Ripples & particles
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 58 * dt;
      rp.life -= 2.2 * dt;
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.022 * (dt * 60);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private computeGeom(now: number, layout: DaFeiYuLayout) {
    const metrics = resolveBigFishLayoutMetrics(this.character, layout);
    const charX = metrics.charX;
    const baseCharY = metrics.baseCharY;
    const sleepAmt = Math.max(0, Math.min(1, layout.sleepAmount ?? 0));
    const breathSpeed = sleepAmt > 0.3 ? 0.0019 : 0.0034;
    const breathAmp = sleepAmt > 0.3 ? 2.6 : 2.2;
    const breath = Math.sin(now * breathSpeed) * breathAmp + this.bodyBob * 3.8 + this.bodyDiveY;
    const charCenterX = charX + this.bodyShiftX;
    const charBaseY = baseCharY + breath;
    const drawW = metrics.drawW;
    const drawH = drawW * (278 / 224);
    const pivotOff = 48;
    const pivotY = charBaseY - pivotOff;

    const spritePointToWorld = (normX: number, normY: number) => {
      const lx = (normX - 0.5) * drawW;
      const ly = normY * drawH - drawH + pivotOff;
      const c = Math.cos(this.bodyTilt);
      const s = Math.sin(this.bodyTilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    return {
      charCenterX,
      charBaseY,
      drawW,
      drawH,
      pivotOff,
      pivotY,
      spritePointToWorld,
    };
  }

  public getHeadWorldAnchor(now: number, layout: DaFeiYuLayout): { x: number; y: number } {
    const g = this.computeGeom(now, layout);
    const prof = getCharacterProfile(this.character);
    return g.spritePointToWorld(0.5, prof.headTopNormY + 0.08);
  }

  private ensureHairBangsCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
    if (this.character !== 'dafeiyu') return null;
    if (this.hairBangsAttempted) return this.hairBangsCanvas;
    if (!img.complete || img.naturalWidth <= 0) return null;
    this.hairBangsAttempted = true;
    try {
      const cropX = 60;
      const cropY = 105;
      const cropW = 102;
      const cropH = 42;
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = 224;
      srcCanvas.height = 278;
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) return null;
      sctx.drawImage(img, 0, 0, 224, 278);
      const idata = sctx.getImageData(cropX, cropY, cropW, cropH);
      const d = idata.data;
      for (let ly = 0; ly < cropH; ly++) {
        const y = cropY + ly;
        for (let lx = 0; lx < cropW; lx++) {
          const x = cropX + lx;
          const idx = (ly * cropW + lx) * 4;
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const a = d[idx + 3];
          const inCenterBangs =
            (x >= 96 && x <= 122 && y <= 137) || (x >= 100 && x <= 118 && y <= 141);
          const inOuterHair = (x <= 69 || x >= 149) && y <= 145;
          const isHairPixel =
            a > 90 && ((r < 175 && b >= r - 6) || (r < 125 && g < 120 && b < 165));
          if (!((inCenterBangs || inOuterHair) && isHairPixel)) {
            d[idx + 3] = 0;
          }
        }
      }
      const out = document.createElement('canvas');
      out.width = cropW;
      out.height = cropH;
      const octx = out.getContext('2d', { willReadFrequently: true }) ?? out.getContext('2d');
      if (!octx) return null;
      octx.putImageData(idata, 0, 0);
      this.hairBangsCanvas = out;
      return out;
    } catch {
      return null;
    }
  }

  private traceClosedSpline(
    ctx: CanvasRenderingContext2D,
    pts: ReadonlyArray<readonly [number, number]>,
  ): void {
    const n = pts.length;
    if (n < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1]);
    }
    ctx.closePath();
  }

  /**
   * Draws Live2D-style moving eyes in native 224x278 coordinate space when looking toward mouse/keyboard.
   * Smoothly crossfades to 100% original untouched sprite pixels when looking straight ahead at rest.
   */
  private renderLiveEyes(
    ctx: CanvasRenderingContext2D,
    gazeX: number,
    gazeY: number,
    idleImg: HTMLImageElement,
  ): void {
    const prof = getCharacterProfile(this.character);
    if (!prof.liveEyesEnabled || prof.eyes.length === 0) return;
    const gazeMag = Math.hypot(gazeX, gazeY);
    const alpha = Math.min(1, gazeMag / 0.55);
    if (alpha <= 0.02) return;

    const pal = prof.eyeIrisPalette;
    const isDafeiyu = this.character === 'dafeiyu';

    ctx.save();
    ctx.globalAlpha = alpha;

    for (const e of prof.eyes) {
      ctx.save();
      this.traceClosedSpline(ctx, e.pts);
      ctx.clip();

      // 1) Warm sclera + subtle upper-lash cast shadow
      const minY = Math.min(...e.pts.map((p) => p[1])) - 2;
      const maxY = Math.max(...e.pts.map((p) => p[1])) + 2;
      const scleraGrad = ctx.createLinearGradient(0, minY, 0, maxY);
      scleraGrad.addColorStop(0.0, pal.scleraTop);
      scleraGrad.addColorStop(0.35, pal.scleraMid);
      scleraGrad.addColorStop(1.0, pal.scleraBottom);
      ctx.fillStyle = scleraGrad;
      ctx.fillRect(e.ix - 20, minY, 40, maxY - minY);

      // 2) Moving iris matched to character eye palette
      const icx = e.ix + gazeX;
      const icy = e.iy + gazeY;
      const irx = e.irx;
      const iry = e.iry;

      ctx.fillStyle = pal.outerRing;
      ctx.beginPath();
      ctx.ellipse(icx, icy, irx, iry, 0, 0, Math.PI * 2);
      ctx.fill();

      const irisGrad = ctx.createLinearGradient(icx, icy - iry * 0.92, icx, icy + iry * 0.92);
      irisGrad.addColorStop(0.0, pal.irisTop);
      irisGrad.addColorStop(0.42, pal.irisMid);
      irisGrad.addColorStop(0.84, pal.irisBottom);
      irisGrad.addColorStop(1.0, pal.irisMid);
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(icx, icy, irx * 0.91, iry * 0.91, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.lowerGlow;
      ctx.beginPath();
      ctx.ellipse(icx, icy + iry * 0.44, irx * 0.62, iry * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep central pupil with subtle gaze parallax
      const pcx = icx + gazeX * 0.22;
      const pcy = icy + gazeY * 0.22 - 0.3;
      const prx = irx * 0.44;
      const pry = iry * 0.46;
      ctx.fillStyle = pal.pupil;
      ctx.beginPath();
      ctx.ellipse(pcx, pcy, prx, pry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft upper-lash shadow across top of iris
      ctx.fillStyle = 'rgba(18, 16, 28, 0.32)';
      ctx.beginPath();
      ctx.ellipse(icx, icy - iry * 0.72, irx * 0.95, iry * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy catchlights
      const hlX = icx + (isDafeiyu ? (e.side === -1 ? 0.6 : -0.3) : 2.3);
      const hlY = icy - iry * (isDafeiyu ? 0.50 : 0.34);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      ctx.beginPath();
      ctx.arc(hlX, hlY, isDafeiyu ? 2.1 : 1.75, 0, Math.PI * 2);
      ctx.fill();

      if (isDafeiyu) {
        const hl2X = icx + (e.side === -1 ? -3.4 : 3.4);
        const hl2Y = icy + iry * 0.30;
        ctx.fillStyle = 'rgba(235, 250, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(hl2X, hl2Y, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    if (isDafeiyu) {
      const bangs = this.ensureHairBangsCanvas(idleImg);
      if (bangs) {
        ctx.drawImage(bangs, 60, 105);
      }
    }

    ctx.restore();
  }

  /** Layer 1 (drawn BEFORE keyboard & mouse): waist-anchored tail + sprite + Live2D eyes + soft blush. */
  public renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    peekAmount = 0,
  ): void {
    const prof = getCharacterProfile(this.character);
    const g = this.computeGeom(now, layout);
    const sleepAmt = Math.max(0, Math.min(1, layout.sleepAmount ?? 0));
    const crossAmt = Math.max(0, Math.min(1, layout.crossAmount ?? 0));
    const dizzyAmt = Math.max(0, Math.min(1, layout.dizzyAmount ?? 0));
    const curiousAmt = Math.max(0, Math.min(1, layout.curiousAmount ?? 0));
    const boopAmt = Math.max(0, Math.min(1, layout.boopAmount ?? 0));
    const chinAmt = Math.max(0, Math.min(1, layout.chinAmount ?? 0));

    const isAsleep = !layout.privacyMode && sleepAmt > 0.35;
    const isHappy =
      !layout.privacyMode &&
      !isAsleep &&
      crossAmt < 0.25 &&
      (layout.petEnergy > 0.25 || chinAmt > 0.25 || boopAmt > 0.25);
    const isBlinking = now < this.blinkUntil;
    const peekP = Math.max(0, Math.min(1, peekAmount));

    // Draw whale tail behind body sprite & keyboard (only for dafeiyu)
    if (prof.hasTail && peekP <= 0.35) {
      const tailRoot = g.spritePointToWorld(0.56, 0.785);
      const tipX = tailRoot.x + this.tail.relX;
      const tipY = tailRoot.y + this.tail.relY;
      ctx.save();
      if (peekP > 0.05) {
        ctx.globalAlpha *= Math.max(0, 1 - (peekP - 0.05) / 0.30);
      }
      this.drawWhaleTail(
        ctx,
        tailRoot.x,
        tailRoot.y,
        tipX,
        tipY,
        this.tail.phase,
        this.tail.activeWag,
        layout.logicalW,
        'back',
      );
      ctx.restore();
    }

    let exprKey: SpriteExprKey = 'idle';
    if (layout.privacyMode || isAsleep) exprKey = 'blink';
    else if (crossAmt > 0.25) exprKey = 'cross';
    else if (isHappy || this.moodTier === 2) exprKey = 'happy';
    else if (this.moodTier === 1 || dizzyAmt > 0.25) exprKey = 'shy';
    else if (isBlinking && curiousAmt < 0.25) exprKey = 'blink';

    const sprites = this.ensureSprites();
    const img = sprites[exprKey] || sprites.idle;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      if (peekP < 0.05) {
        ctx.beginPath();
        ctx.rect(0, 0, layout.logicalW, layout.kbCenterY - layout.kbHeight * 0.36);
        ctx.clip();
      }
      ctx.translate(g.charCenterX, g.pivotY);
      ctx.rotate(this.bodyTilt);
      ctx.scale(1 + this.bodyBob * 0.022, 1 - this.bodyBob * 0.018);
      ctx.drawImage(img, -g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH);

      // Live2D eye gaze toward mouse/keyboard when eyes are open
      if (exprKey === 'idle') {
        ctx.save();
        ctx.translate(-g.drawW * 0.5, -g.drawH + g.pivotOff);
        ctx.scale(g.drawW / 224, g.drawH / 278);
        this.renderLiveEyes(ctx, this.eyeGazeX, this.eyeGazeY, sprites.idle);
        ctx.restore();
      }

      // Soft natural watercolor cheek blush strictly BELOW eyes
      if (this.blushLevel > 0.08) {
        const cheeks = prof.cheeks.map(([nx, ny]) => ({
          x: (nx - 0.5) * g.drawW,
          y: ny * g.drawH - g.drawH + g.pivotOff,
        }));
        for (const ch of cheeks) {
          const rX = 11.5 + this.blushLevel * 4.5;
          const rY = 6.2 + this.blushLevel * 2.2;
          const grad = ctx.createRadialGradient(ch.x, ch.y, 1, ch.x, ch.y, rX);
          grad.addColorStop(0, `rgba(255, 110, 148, ${(this.blushLevel * 0.42).toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(255, 138, 170, ${(this.blushLevel * 0.20).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 140, 170, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(ch.x, ch.y, rX, rY, 0, 0, Math.PI * 2);
          ctx.fill();

          if (this.blushLevel > 0.52) {
            const lineA = Math.min(1, (this.blushLevel - 0.52) / 0.40) * 0.34;
            ctx.strokeStyle = `rgba(235, 88, 132, ${lineA.toFixed(3)})`;
            ctx.lineWidth = 1.05;
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (const ox of [-3.4, 0, 3.4]) {
              ctx.moveTo(ch.x + ox - 0.9, ch.y + 1.8);
              ctx.lineTo(ch.x + ox + 1.0, ch.y - 1.5);
            }
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  /** Layer 2 (drawn AFTER keyboard & mouse): ripples, whale tail slap, animated hands, particles. */
  public renderForeground(
    ctx: CanvasRenderingContext2D,
    dt: number,
    now: number,
    layout: DaFeiYuLayout,
  ): void {
    const prof = getCharacterProfile(this.character);
    const g = this.computeGeom(now, layout);
    const shL = g.spritePointToWorld(prof.shL[0], prof.shL[1]);
    const shR = g.spritePointToWorld(prof.shR[0], prof.shR[1]);
    const tailRoot = g.spritePointToWorld(0.56, 0.785);

    const sleepAmt = Math.max(0, Math.min(1, layout.sleepAmount ?? 0));
    const crossAmt = Math.max(0, Math.min(1, layout.crossAmount ?? 0));
    const boopAmt = Math.max(0, Math.min(1, layout.boopAmount ?? 0));
    const chinAmt = Math.max(0, Math.min(1, layout.chinAmount ?? 0));
    const isAsleep = !layout.privacyMode && sleepAmt > 0.35;
    const isHappy =
      !layout.privacyMode &&
      !isAsleep &&
      crossAmt < 0.25 &&
      (layout.petEnergy > 0.25 || chinAmt > 0.25 || boopAmt > 0.25);
    const mouseMode =
      !layout.privacyMode &&
      !isAsleep &&
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    // 1) Keypress ripples on keyboard
    for (const rp of this.ripples) {
      ctx.save();
      ctx.globalAlpha = rp.life * (prof.hasTail ? 0.82 : 0.55);
      ctx.strokeStyle = prof.rippleColor;
      ctx.lineWidth = prof.hasTail ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2) Whale tail slap (dafeiyu only)
    if (prof.hasTail && this.tail.phase > 0.12) {
      const tipX = tailRoot.x + this.tail.relX;
      const tipY = tailRoot.y + this.tail.relY;
      this.drawWhaleTail(
        ctx,
        tailRoot.x,
        tailRoot.y,
        tipX,
        tipY,
        this.tail.phase,
        this.tail.activeWag,
        layout.logicalW,
        'front',
      );
    }

    // 3) Animated chibi / child hands (covering eyes in privacyMode, typing on keys, holding mouse, cheering when happy)
    const leftTyping =
      !layout.privacyMode &&
      !isAsleep &&
      !mouseMode &&
      (now - this.leftHand.lastAt < 380 || this.leftHand.heldVks.size > 0);
    const rightTyping =
      !layout.privacyMode &&
      !isAsleep &&
      (now - this.rightHand.lastAt < 380 || this.rightHand.heldVks.size > 0);

    let lTargetX: number;
    let lTargetY: number;
    let rTargetX: number;
    let rTargetY: number;
    if (layout.privacyMode) {
      const eyeL = g.spritePointToWorld(prof.eyeL[0], prof.eyeL[1] - (this.character === 'dafeiyu' ? 0 : 0.008));
      const eyeR = g.spritePointToWorld(prof.eyeR[0], prof.eyeR[1] - (this.character === 'dafeiyu' ? 0 : 0.008));
      const shyBob = Math.sin(now * 0.008) * 1.4;
      lTargetX = eyeL.x;
      lTargetY = eyeL.y + shyBob;
      rTargetX = eyeR.x;
      rTargetY = eyeR.y - shyBob;
    } else if (isAsleep) {
      lTargetX = shL.x - 10;
      lTargetY = Math.min(layout.kbCenterY - 12, shL.y + 42);
      rTargetX = shR.x + 10;
      rTargetY = Math.min(layout.kbCenterY - 12, shR.y + 42);
    } else if (isHappy) {
      const cheer = Math.sin(now * 0.016) * 5.0;
      lTargetX = shL.x - 16;
      lTargetY = shL.y + 8 + cheer;
      rTargetX = shR.x + 16;
      rTargetY = shR.y + 8 - cheer;
    } else if (crossAmt > 0.35 && !leftTyping && !rightTyping) {
      const stomp = Math.abs(Math.sin(now * 0.02)) * 4;
      lTargetX = shL.x - 12;
      lTargetY = shL.y + 32 - stomp;
      rTargetX = shR.x + 12;
      rTargetY = shR.y + 32 - stomp;
    } else {
      if (mouseMode) {
        const pressOff = layout.mouseLeft || layout.mouseRight ? 2.5 : 0;
        lTargetX = layout.mouseBtnX;
        lTargetY = layout.mouseBtnY + pressOff;
      } else if (leftTyping) {
        lTargetX = this.leftHand.tx;
        lTargetY = this.leftHand.ty;
      } else {
        lTargetX = shL.x - 14;
        lTargetY = Math.min(layout.kbCenterY - 14, shL.y + 46);
      }
      if (rightTyping) {
        rTargetX = this.rightHand.tx;
        rTargetY = this.rightHand.ty;
      } else {
        rTargetX = shR.x + 14;
        rTargetY = Math.min(layout.kbCenterY - 14, shR.y + 46);
      }
    }

    const hLerp = 1 - Math.exp(-26 * dt);
    this.leftHand.x += (lTargetX - this.leftHand.x) * hLerp;
    this.leftHand.y += (lTargetY - this.leftHand.y) * hLerp;
    this.rightHand.x += (rTargetX - this.rightHand.x) * hLerp;
    this.rightHand.y += (rTargetY - this.rightHand.y) * hLerp;
    this.leftHand.squash *= Math.exp(-14 * dt);
    this.rightHand.squash *= Math.exp(-14 * dt);

    const metrics = resolveBigFishLayoutMetrics(this.character, layout);
    const privacyReach = 128;
    const leftMax = layout.privacyMode
      ? privacyReach
      : mouseMode
        ? metrics.maxMouseReach
        : metrics.maxTypingReach;
    const rightMax = layout.privacyMode ? privacyReach : metrics.maxTypingReach;

    this.drawCharacterArm(
      ctx,
      shL.x,
      shL.y,
      this.leftHand.x,
      this.leftHand.y,
      'left',
      this.leftHand.squash,
      leftMax,
    );
    this.drawCharacterArm(
      ctx,
      shR.x,
      shR.y,
      this.rightHand.x,
      this.rightHand.y,
      'right',
      this.rightHand.squash,
      rightMax,
    );

    // 4) Floating particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = '14px sans-serif';
      ctx.fillText(p.kind === 'heart' ? prof.particleHeart : prof.particleSparkle, p.x, p.y);
      ctx.restore();
    }
  }

  private drawWhaleTail(
    ctx: CanvasRenderingContext2D,
    rootX: number,
    rootY: number,
    tipX: number,
    tipY: number,
    slapPhase: number,
    wagAngle: number,
    logicalW: number,
    layer: 'back' | 'front',
  ): void {
    const idleCtrlX = rootX + 52;
    const idleCtrlY = rootY - 6;
    const crossLeft = Math.max(0, Math.min(1, (rootX + 24 - tipX) / 145));
    const nearSlapCtrlX = Math.min(logicalW - 18, Math.max(rootX + 94, tipX + 42));
    const nearSlapCtrlY = Math.min(rootY - 42, (rootY + tipY) * 0.5 - 64);
    const farSlapCtrlX = Math.min(logicalW - 16, rootX + 104);
    const farSlapCtrlY = Math.max(rootY + 28, tipY - 14);
    const slapCtrlX = nearSlapCtrlX + (farSlapCtrlX - nearSlapCtrlX) * crossLeft;
    const slapCtrlY = nearSlapCtrlY + (farSlapCtrlY - nearSlapCtrlY) * crossLeft;

    const ctrlX = idleCtrlX + (slapCtrlX - idleCtrlX) * slapPhase;
    const ctrlY = idleCtrlY + (slapCtrlY - idleCtrlY) * slapPhase;

    const steps = 14;
    const pts: Array<{ x: number; y: number; nx: number; ny: number; r: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * 0.90;
      const omt = 1 - t;
      const x = omt * omt * rootX + 2 * omt * t * ctrlX + t * t * tipX;
      const y = omt * omt * rootY + 2 * omt * t * ctrlY + t * t * tipY;
      const tx = 2 * omt * (ctrlX - rootX) + 2 * t * (tipX - ctrlX);
      const ty = 2 * omt * (ctrlY - rootY) + 2 * t * (tipY - ctrlY);
      const len = Math.max(0.001, Math.hypot(tx, ty));
      const nx = -ty / len;
      const ny = tx / len;
      const r = t < 0.14 ? 7.2 + (t / 0.14) * 2.8 : 10.0 * (1 - ((t - 0.14) / 0.86) * 0.56);
      pts.push({ x, y, nx, ny, r });
    }

    const startIdx = layer === 'front' ? Math.floor(steps * 0.42) : 0;
    const drawFluke = layer === 'front' ? true : slapPhase <= 0.12;
    const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (layer === 'front' && slapPhase > 0.25) {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 40, 88, 0.22)';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 6, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const stemGrad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    stemGrad.addColorStop(0, 'rgba(24, 34, 68, 0.92)');
    stemGrad.addColorStop(0.18, '#1d3269');
    stemGrad.addColorStop(0.55, '#2957a4');
    stemGrad.addColorStop(1, '#52b2eb');

    ctx.beginPath();
    ctx.moveTo(
      pts[startIdx].x + pts[startIdx].nx * pts[startIdx].r,
      pts[startIdx].y + pts[startIdx].ny * pts[startIdx].r,
    );
    for (let i = startIdx + 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x + pts[i].nx * pts[i].r, pts[i].y + pts[i].ny * pts[i].r);
    }
    for (let i = pts.length - 1; i >= startIdx; i--) {
      ctx.lineTo(pts[i].x - pts[i].nx * pts[i].r, pts[i].y - pts[i].ny * pts[i].r);
    }
    ctx.closePath();
    ctx.fillStyle = stemGrad;
    ctx.fill();

    const edgeStart = Math.max(1, startIdx);
    ctx.strokeStyle = '#16203d';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = edgeStart; i < pts.length; i++) {
      const px = pts[i].x + pts[i].nx * pts[i].r;
      const py = pts[i].y + pts[i].ny * pts[i].r;
      if (i === edgeStart) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = edgeStart; i < pts.length; i++) {
      const px = pts[i].x - pts[i].nx * pts[i].r;
      const py = pts[i].y - pts[i].ny * pts[i].r;
      if (i === edgeStart) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const hlStart = Math.max(2, startIdx);
    ctx.strokeStyle = 'rgba(170, 232, 255, 0.48)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    for (let i = hlStart; i < pts.length; i++) {
      const hx = pts[i].x + pts[i].nx * (pts[i].r * 0.35);
      const hy = pts[i].y + pts[i].ny * (pts[i].r * 0.35);
      if (i === hlStart) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.stroke();

    if (!drawFluke) {
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(tipAng);
    const sq = this.tail.squash;
    const scaleMult = 1.05 + slapPhase * 0.10;
    ctx.scale(scaleMult * (1 + sq * 0.16), scaleMult * (1 - sq * 0.10));

    const flukeGrad = ctx.createRadialGradient(-6, 0, 2, 4, 0, 28);
    flukeGrad.addColorStop(0, '#96ecff');
    flukeGrad.addColorStop(0.38, '#4ba8e6');
    flukeGrad.addColorStop(0.78, '#26539e');
    flukeGrad.addColorStop(1, '#182f68');

    ctx.fillStyle = flukeGrad;
    ctx.strokeStyle = '#151f3b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-13, -4);
    ctx.bezierCurveTo(-8, -19, 8, -30, 19, -23);
    ctx.bezierCurveTo(22, -14, 14, -4, 3, 0);
    ctx.bezierCurveTo(14, 4, 22, 14, 19, 23);
    ctx.bezierCurveTo(8, 30, -8, 19, -13, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(215, 248, 255, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -2);
    ctx.quadraticCurveTo(2, -11, 13, -17);
    ctx.moveTo(-8, 2);
    ctx.quadraticCurveTo(2, 11, 13, 17);
    ctx.moveTo(-6, -1);
    ctx.quadraticCurveTo(1, -6, 8, -9);
    ctx.moveTo(-6, 1);
    ctx.quadraticCurveTo(1, 6, 8, 9);
    ctx.stroke();

    ctx.fillStyle = 'rgba(230, 252, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-4, -7, 4.2, 2.2, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  private drawCharacterArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    targetX: number,
    targetY: number,
    side: 'left' | 'right',
    squash: number,
    maxLen: number,
  ): void {
    const prof = getCharacterProfile(this.character);
    const style = prof.armStyle;
    if (style === 'sailor') {
      this.drawChubbyArm(ctx, sx, sy, targetX, targetY, side, squash, maxLen);
      return;
    }

    const dx = targetX - sx;
    const dy = targetY - sy;
    const rawLen = Math.max(1, Math.hypot(dx, dy));
    const len = Math.min(rawLen, maxLen);
    const ux = dx / rawLen;
    const uy = dy / rawLen;
    const px = sx + ux * len;
    const py = sy + uy * len;
    const nx = -uy;
    const ny = ux;
    const ang = Math.atan2(dy, dx);
    const sgn = side === 'left' ? -1 : 1;

    ctx.save();

    const wScale = prof.armWidthScale ?? 1.0;
    const lineW = prof.outlineWidth ?? 1.9;
    const featherShoulder = Boolean(prof.isExternalSprite);

    if (style === 'paw_only') {
      // Bongo-style tabletop paws only: omit the entire shoulder-to-wrist tube so big-head
      // / long-hair / 3-4 chibi portraits never get shoulder bulbs or face clipping.
      ctx.fillStyle = 'rgba(24, 26, 46, 0.14)';
      ctx.beginPath();
      ctx.ellipse(px, py + 4.5, 9.2 * wScale, 5.2 * wScale, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'striped_overall' || style === 'solid_sleeve' || style === 'paw') {
      const wristDist = Math.max(14, len - 10);
      const wx = sx + ux * wristDist;
      const wy = sy + uy * wristDist;
      const rSh = 9.0 * wScale;
      const rCuff = 10.2 * wScale;
      const midX = (sx + wx) * 0.5 + nx * (sgn * 2.2);
      const midY = (sy + wy) * 0.5 + ny * (sgn * 2.2);

      const armPath = () => {
        ctx.beginPath();
        ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
        ctx.quadraticCurveTo(midX + nx * 10.0 * wScale, midY + ny * 10.0 * wScale, wx + nx * rCuff, wy + ny * rCuff);
        ctx.lineTo(wx - nx * rCuff, wy - ny * rCuff);
        ctx.quadraticCurveTo(midX - nx * 10.0 * wScale, midY - ny * 10.0 * wScale, sx - nx * rSh, sy - ny * rSh);
        ctx.closePath();
      };

      ctx.save();
      armPath();
      ctx.clip();
      const baseGrad = ctx.createLinearGradient(sx, sy, wx, wy);
      if (featherShoulder) {
        baseGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        baseGrad.addColorStop(0.22, prof.sleeveColor);
      } else {
        baseGrad.addColorStop(0, prof.sleeveColor);
      }
      baseGrad.addColorStop(0.55, prof.sleeveColor);
      baseGrad.addColorStop(1, prof.sleeveCuffColor);
      ctx.fillStyle = baseGrad;
      ctx.fillRect(Math.min(sx, wx) - 30, Math.min(sy, wy) - 30, Math.abs(wx - sx) + 60, Math.abs(wy - sy) + 60);

      if (style === 'striped_overall') {
        ctx.strokeStyle = prof.sleeveStripeColor;
        ctx.lineWidth = 2.4 * wScale;
        for (const frac of [-0.55, 0, 0.55]) {
          ctx.beginPath();
          ctx.moveTo(sx + nx * (rSh * frac), sy + ny * (rSh * frac));
          ctx.quadraticCurveTo(midX + nx * (10.0 * wScale * frac), midY + ny * (10.0 * wScale * frac), wx + nx * (rCuff * frac), wy + ny * (rCuff * frac));
          ctx.stroke();
        }
      }
      ctx.restore();

      if (!featherShoulder) {
        ctx.fillStyle = prof.sleeveColor;
        ctx.beginPath();
        ctx.arc(sx, sy, rSh - 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (featherShoulder) {
        const strokeGrad = ctx.createLinearGradient(sx, sy, wx, wy);
        strokeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        strokeGrad.addColorStop(0.24, prof.sleeveOutlineColor);
        strokeGrad.addColorStop(1, prof.sleeveOutlineColor);
        ctx.strokeStyle = strokeGrad;
      } else {
        ctx.strokeStyle = prof.sleeveOutlineColor;
      }
      ctx.lineWidth = lineW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
      ctx.quadraticCurveTo(midX + nx * 10.0 * wScale, midY + ny * 10.0 * wScale, wx + nx * rCuff, wy + ny * rCuff);
      ctx.moveTo(sx - nx * rSh, sy - ny * rSh);
      ctx.quadraticCurveTo(midX - nx * 10.0 * wScale, midY - ny * 10.0 * wScale, wx - nx * rCuff, wy - ny * rCuff);
      ctx.stroke();

      if (style !== 'paw') {
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = prof.sleeveCuffColor;
        ctx.strokeStyle = prof.sleeveOutlineColor;
        ctx.lineWidth = Math.max(1.2, lineW * 0.9);
        ctx.beginPath();
        safeRoundRect(ctx, -rCuff - 0.5, -3.5, (rCuff + 0.5) * 2, 7.0, 3.5);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Short-sleeve cuff + bare arm matching character palette
      const armStart = 4;
      const ax = sx + ux * armStart;
      const ay = sy + uy * armStart;
      const wristDist = Math.max(12, len - 8);
      const wx = sx + ux * wristDist;
      const wy = sy + uy * wristDist;
      const rSh = 8.4 * wScale;
      const rWr = 7.4 * wScale;
      const midX = (ax + wx) * 0.5 + nx * (sgn * 2.0);
      const midY = (ay + wy) * 0.5 + ny * (sgn * 2.0);

      const skinGrad = ctx.createLinearGradient(ax - nx * rSh, ay - ny * rSh, wx + nx * rWr, wy + ny * rWr);
      skinGrad.addColorStop(0, prof.skinHighlightColor);
      skinGrad.addColorStop(0.55, prof.skinColor);
      skinGrad.addColorStop(1, prof.skinShadowColor);

      ctx.save();
      if (featherShoulder) {
        ctx.globalAlpha *= 0.94;
      }
      ctx.beginPath();
      ctx.moveTo(ax + nx * rSh, ay + ny * rSh);
      ctx.quadraticCurveTo(midX + nx * 8.4 * wScale, midY + ny * 8.4 * wScale, wx + nx * rWr, wy + ny * rWr);
      ctx.lineTo(wx - nx * rWr, wy - ny * rWr);
      ctx.quadraticCurveTo(midX - nx * 8.4 * wScale, midY - ny * 8.4 * wScale, ax - nx * rSh, ay - ny * rSh);
      ctx.closePath();
      ctx.fillStyle = skinGrad;
      ctx.fill();

      if (featherShoulder) {
        const skinStrokeGrad = ctx.createLinearGradient(ax, ay, wx, wy);
        skinStrokeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        skinStrokeGrad.addColorStop(0.22, prof.skinOutlineColor);
        skinStrokeGrad.addColorStop(1, prof.skinOutlineColor);
        ctx.strokeStyle = skinStrokeGrad;
      } else {
        ctx.strokeStyle = prof.skinOutlineColor;
      }
      ctx.lineWidth = Math.max(1.2, lineW * 0.92);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax + nx * rSh, ay + ny * rSh);
      ctx.quadraticCurveTo(midX + nx * 8.4 * wScale, midY + ny * 8.4 * wScale, wx + nx * rWr, wy + ny * rWr);
      ctx.moveTo(ax - nx * rSh, ay - ny * rSh);
      ctx.quadraticCurveTo(midX - nx * 8.4 * wScale, midY - ny * 8.4 * wScale, wx - nx * rWr, wy - ny * rWr);
      ctx.stroke();
      ctx.restore();

      if (!featherShoulder) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = prof.sleeveColor;
        ctx.strokeStyle = prof.sleeveOutlineColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10.8, 7.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Plump soft 3D-chibi hand / paw matching character skin & outline palette
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    const handScale = style === 'paw_only' ? Math.max(1.0, wScale * 1.1) : wScale;
    const rx = 8.4 * handScale * (1 + squash * 0.14);
    const ry = 8.0 * handScale * (1 - squash * 0.10);
    const handGrad = ctx.createRadialGradient(-2.0, -2.0, 1.0, 0.5, 0.5, rx * 1.15);
    handGrad.addColorStop(0, prof.skinHighlightColor);
    handGrad.addColorStop(0.45, prof.skinColor);
    handGrad.addColorStop(1, prof.skinShadowColor);
    ctx.fillStyle = handGrad;
    ctx.strokeStyle = prof.skinOutlineColor;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (style === 'paw') {
      ctx.fillStyle = prof.sleeveStripeColor;
      ctx.beginPath();
      ctx.ellipse(-0.5, 0.4, 3.2, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [tx, ty] of [
        [2.6, -2.6],
        [3.6, 0.2],
        [2.6, 2.8],
      ]) {
        ctx.beginPath();
        ctx.arc(tx, ty, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(244, 152, 138, 0.28)';
      ctx.beginPath();
      ctx.ellipse(1.5, 2.2, 4.2, 2.0, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(-2.3, -2.3, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawChubbyArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    targetX: number,
    targetY: number,
    side: 'left' | 'right',
    squash: number,
    maxLen: number,
  ): void {
    const dx = targetX - sx;
    const dy = targetY - sy;
    const rawLen = Math.max(1, Math.hypot(dx, dy));
    const len = Math.min(rawLen, maxLen);
    const ux = dx / rawLen;
    const uy = dy / rawLen;
    const px = sx + ux * len;
    const py = sy + uy * len;
    const nx = -uy;
    const ny = ux;
    const ang = Math.atan2(dy, dx);
    const sgn = side === 'left' ? -1 : 1;

    const wristDist = Math.max(14, len - 9);
    const wx = sx + ux * wristDist;
    const wy = sy + uy * wristDist;
    const rSh = 9.2;
    const rCuff = 12.0;
    const midX = (sx + wx) * 0.5 + nx * (sgn * 2.5);
    const midY = (sy + wy) * 0.5 + ny * (sgn * 2.5);

    ctx.save();
    const grad = ctx.createLinearGradient(sx, sy, wx, wy);
    grad.addColorStop(0, '#1f223b');
    grad.addColorStop(0.65, '#272b4b');
    grad.addColorStop(1, '#31365e');

    ctx.beginPath();
    ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
    ctx.quadraticCurveTo(midX + nx * 11.0, midY + ny * 11.0, wx + nx * rCuff, wy + ny * rCuff);
    ctx.lineTo(wx - nx * rCuff, wy - ny * rCuff);
    ctx.quadraticCurveTo(midX - nx * 11.0, midY - ny * 11.0, sx - nx * rSh, sy - ny * rSh);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx, sy, rSh, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#181a2e';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
    ctx.quadraticCurveTo(midX + nx * 11.0, midY + ny * 11.0, wx + nx * rCuff, wy + ny * rCuff);
    ctx.moveTo(sx - nx * rSh, sy - ny * rSh);
    ctx.quadraticCurveTo(midX - nx * 11.0, midY - ny * 11.0, wx - nx * rCuff, wy - ny * rCuff);
    ctx.stroke();

    const trimDist = Math.max(8, wristDist - 5.5);
    ctx.save();
    ctx.translate(sx + ux * trimDist, sy + uy * trimDist);
    ctx.rotate(ang + Math.PI / 2);
    ctx.strokeStyle = 'rgba(205, 212, 232, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-rCuff + 2, 0);
    ctx.lineTo(rCuff - 2, 0);
    ctx.stroke();
    ctx.fillStyle = '#e7c67b';
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = '#f8f9fe';
    ctx.strokeStyle = '#252844';
    ctx.lineWidth = 1.8;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(i * 4.4, 0, 4.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, -0.5, 10.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Pure round chibi hand (zero thumb!)
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = '#fde7df';
    ctx.strokeStyle = '#3d2c35';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.4 * (1 + squash * 0.14), 8.2 * (1 - squash * 0.10), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.arc(-2.2, -2.2, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  /**
   * Draws two cute hands wrapping flush around the vertical left/right screen edge cleanly
   * above & below the peeking head (midY ± 72) so they never overlap the face.
   */
  public renderEdgePeekHands(
    ctx: CanvasRenderingContext2D,
    edgeX: number,
    midY: number,
    isLeft: boolean,
    peekP: number,
    now: number,
  ): void {
    const alpha = Math.max(0, Math.min(1, (peekP - 0.22) / 0.38));
    if (alpha <= 0.001) return;

    const prof = getCharacterProfile(this.character);
    const style = prof.armStyle;
    const dir = isLeft ? 1 : -1;
    const slide = (1 - Math.min(1, peekP)) * 24;

    ctx.save();
    ctx.globalAlpha *= alpha;

    for (const side of [-1, 1] as const) {
      const bob = Math.sin(now * 0.0032 + (side < 0 ? 0 : Math.PI)) * 1.4;
      const py = midY + side * 72 + bob;
      const anchorX = edgeX - dir * slide;

      ctx.save();
      ctx.translate(anchorX, py);
      ctx.scale(dir, 1);

      ctx.fillStyle = 'rgba(24, 26, 46, 0.14)';
      ctx.beginPath();
      ctx.ellipse(12.8, 2.2, 10.6, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();

      if (style === 'sailor') {
        const sleeveGrad = ctx.createLinearGradient(-18, 0, 5.2, 0);
        sleeveGrad.addColorStop(0, '#1f223b');
        sleeveGrad.addColorStop(0.55, '#272b4b');
        sleeveGrad.addColorStop(1, '#31365e');

        ctx.fillStyle = sleeveGrad;
        ctx.beginPath();
        ctx.moveTo(-18, -9.4);
        ctx.quadraticCurveTo(-4, -10.2, 5.2, -11.4);
        ctx.lineTo(5.2, 11.4);
        ctx.quadraticCurveTo(-4, 10.2, -18, 9.4);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#181a2e';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-18, -9.4);
        ctx.quadraticCurveTo(-4, -10.2, 5.2, -11.4);
        ctx.moveTo(-18, 9.4);
        ctx.quadraticCurveTo(-4, 10.2, 5.2, 11.4);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(205, 212, 232, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(2.0, -9.4);
        ctx.lineTo(2.0, 9.4);
        ctx.stroke();
        ctx.fillStyle = '#e7c67b';
        ctx.beginPath();
        ctx.arc(2.0, 0, 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8f9fe';
        ctx.strokeStyle = '#252844';
        ctx.lineWidth = 1.8;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(6.6, i * 4.2, 4.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.ellipse(6.1, 0, 3.2, 9.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (
        style === 'striped_overall' ||
        style === 'solid_sleeve' ||
        style === 'paw' ||
        style === 'paw_only'
      ) {
        ctx.fillStyle = prof.sleeveColor;
        ctx.strokeStyle = prof.sleeveOutlineColor;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        safeRoundRect(ctx, -18, -9.5, 24, 19, 4);
        ctx.fill();
        ctx.stroke();
        if (style !== 'paw' && style !== 'paw_only') {
          ctx.fillStyle = prof.sleeveCuffColor;
          ctx.beginPath();
          safeRoundRect(ctx, 2, -10.2, 6, 20.4, 3);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = prof.skinColor;
        ctx.strokeStyle = prof.skinOutlineColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        safeRoundRect(ctx, -18, -8.2, 26, 16.4, 6);
        ctx.fill();
        ctx.stroke();
      }

      const handColor = style === 'sailor' ? '#fde7df' : prof.skinColor;
      const handOutline = style === 'sailor' ? '#3d2c35' : prof.skinOutlineColor;
      ctx.fillStyle = handColor;
      ctx.strokeStyle = handOutline;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(14.0, 0, 8.2, 7.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(235, 168, 158, 0.24)';
      ctx.beginPath();
      ctx.ellipse(14.8, 3.0, 5.2, 2.4, 0.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(12.0, -2.3, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  /** Returns the world-space crown anchor on headdress during normal desk mode (for 1% Golden Crown). */
  public getDesktopCrownAnchor(
    now: number,
    layout: DaFeiYuLayout,
  ): { x: number; y: number; tilt: number } {
    if (this.character !== 'dafeiyu') return { x: 0, y: -9999, tilt: 0 };
    const g = this.computeGeom(now, layout);
    const pt = g.spritePointToWorld(0.50, 0.165);
    return { x: pt.x, y: pt.y, tilt: this.bodyTilt };
  }

  /** Steps DaFeiYu's blink, Live2D bobber gaze, gentle blush, and whale tail sway during 2D Fishing mode. */
  public stepFishing(
    dt: number,
    now: number,
    pose: DaFeiYuFishingPose | null,
  ): void {
    if (this.character !== 'dafeiyu') return;
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 110 + Math.random() * 65;
      this.nextBlinkAt = now + 3200 + Math.random() * 2800;
    }

    this.bodyShiftX *= Math.exp(-12 * safeDt);
    this.bodyShiftVel = 0;
    this.bodyDiveY *= Math.exp(-12 * safeDt);
    this.bodyBob *= Math.exp(-10 * safeDt);
    this.tail.phase *= Math.exp(-14 * safeDt);
    this.tail.squash *= Math.exp(-12 * safeDt);

    const targetTilt = (pose?.headTilt ?? 0) * 0.65;
    this.bodyTilt += (targetTilt - this.bodyTilt) * (1 - Math.exp(-12 * safeDt));

    const gazeTx = Math.max(-4.2, Math.min(4.2, (pose?.eyeLookX ?? 0.25) * 4.5));
    const gazeTy = Math.max(-3.0, Math.min(4.2, (pose?.eyeLookY ?? 0.5) * 4.4));
    const gLerp = 1 - Math.exp(-14 * safeDt);
    this.eyeGazeX += (gazeTx - this.eyeGazeX) * gLerp;
    this.eyeGazeY += (gazeTy - this.eyeGazeY) * gLerp;

    const blushGoal = pose?.happy ? 0.72 : (pose?.curious ?? 0) > 0.4 || (pose?.cross ?? 0) > 0.35 ? 0.46 : 0.12;
    this.blushLevel += (blushGoal - this.blushLevel) * (1 - Math.exp(-8 * safeDt));

    const wagRate = 3.6 + (pose?.tailBoost ?? 0) * 1.45 + (pose?.happy ? 4.8 : 0);
    this.tail.wagPhaseX = (this.tail.wagPhaseX + safeDt * wagRate) % (Math.PI * 200);
    this.tail.wagPhaseY = (this.tail.wagPhaseY + safeDt * wagRate * 1.12) % (Math.PI * 200);
    this.tail.activeWag = Math.sin(this.tail.wagPhaseX) * (pose?.happy ? 0.32 : 0.18);
  }

  /** Computes DaFeiYu's standing-on-pier geometry for 2D Fishing mode. */
  public computeFishingMetrics(
    now: number,
    layout: DaFeiYuLayout,
    pose: DaFeiYuFishingPose | null,
    centerX: number,
    pierFootY: number,
  ): DaFeiYuFishingMetrics & {
    drawW: number;
    drawH: number;
    pivotY: number;
    pivotOff: number;
    spritePointToWorld: (nx: number, ny: number) => { x: number; y: number };
  } {
    const breath = Math.sin(now * 0.0034) * 1.6;
    const hopY = pose?.hopY ?? 0;
    const charCenterX = centerX;
    const charBaseY = pierFootY + breath + hopY;
    const drawW = 206;
    const drawH = drawW * (278 / 224);
    const pivotOff = 38;
    const pivotY = charBaseY - pivotOff;
    const tilt = this.bodyTilt;

    const spritePointToWorld = (normX: number, normY: number) => {
      const lx = (normX - 0.5) * drawW;
      const ly = normY * drawH - drawH + pivotOff;
      const c = Math.cos(tilt);
      const s = Math.sin(tilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    const headPt = spritePointToWorld(0.50, 0.48);
    const crownPt = spritePointToWorld(0.50, 0.175);
    const leftShoulder = spritePointToWorld(0.39, 0.653);
    const rightShoulder = spritePointToWorld(0.61, 0.653);

    return {
      charCenterX,
      charBaseY,
      headX: headPt.x,
      headY: headPt.y,
      crownX: crownPt.x,
      crownY: crownPt.y,
      headTilt: tilt,
      leftShoulder,
      rightShoulder,
      drawW,
      drawH,
      pivotY,
      pivotOff,
      spritePointToWorld,
    };
  }

  /** Renders DaFeiYu's whale tail + full maid body standing on the wooden pier during 2D Fishing mode. */
  public renderFishingBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    pose: DaFeiYuFishingPose | null,
    centerX: number,
    pierFootY: number,
  ): DaFeiYuFishingMetrics {
    const g = this.computeFishingMetrics(now, layout, pose, centerX, pierFootY);

    const tailRoot = g.spritePointToWorld(0.57, 0.82);
    const tailTipX = Math.min(layout.logicalW - 22, tailRoot.x + 74 + Math.sin(this.tail.wagPhaseX) * 8);
    const tailTipY = tailRoot.y + 10 + Math.cos(this.tail.wagPhaseY) * 6;
    this.drawWhaleTail(
      ctx,
      tailRoot.x,
      tailRoot.y,
      tailTipX,
      tailTipY,
      0,
      this.tail.activeWag,
      layout.logicalW,
      'back',
    );

    const isBlinking = now < this.blinkUntil;
    let exprKey: SpriteExprKey = 'idle';
    if (layout.privacyMode) exprKey = 'blink';
    else if (pose?.happy) exprKey = 'happy';
    else if ((pose?.cross ?? 0) > 0.7) exprKey = 'shy';
    else if (isBlinking && !(pose?.curious && pose.curious > 0.5)) exprKey = 'blink';

    const sprites = this.ensureSprites();
    const img = sprites[exprKey] || sprites.idle;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 12, 6, 0.28)';
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY + 2, 48, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const cushGrad = ctx.createLinearGradient(g.charCenterX - 42, pierFootY - 8, g.charCenterX + 42, pierFootY + 6);
      cushGrad.addColorStop(0, '#bae6fd');
      cushGrad.addColorStop(0.5, '#e0f2fe');
      cushGrad.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = cushGrad;
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY - 2, 44, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(28, 16, 40, 0.22)';
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY - 3, 28, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(g.charCenterX, g.pivotY);
      ctx.rotate(g.headTilt);
      ctx.drawImage(img, -g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH);

      if (exprKey === 'idle') {
        ctx.save();
        ctx.translate(-g.drawW * 0.5, -g.drawH + g.pivotOff);
        ctx.scale(g.drawW / 224, g.drawH / 278);
        this.renderLiveEyes(ctx, this.eyeGazeX, this.eyeGazeY, sprites.idle);
        ctx.restore();
      }

      if (this.blushLevel > 0.08) {
        const cheeks = [
          { x: (0.372 - 0.5) * g.drawW, y: 0.562 * g.drawH - g.drawH + g.pivotOff },
          { x: (0.616 - 0.5) * g.drawW, y: 0.562 * g.drawH - g.drawH + g.pivotOff },
        ];
        for (const ch of cheeks) {
          const rX = 9.5 + this.blushLevel * 3.8;
          const rY = 5.2 + this.blushLevel * 1.8;
          const grad = ctx.createRadialGradient(ch.x, ch.y, 1, ch.x, ch.y, rX);
          grad.addColorStop(0, `rgba(255, 110, 148, ${(this.blushLevel * 0.44).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 140, 170, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(ch.x, ch.y, rX, rY, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (layout.privacyMode) {
      const eyeL = g.spritePointToWorld(0.390, 0.476);
      const eyeR = g.spritePointToWorld(0.598, 0.476);
      const shyBob = Math.sin(now * 0.008) * 1.4;
      this.drawFishingArm(ctx, 'left', g.leftShoulder.x, g.leftShoulder.y, eyeL.x, eyeL.y + shyBob, 0);
      this.drawFishingArm(ctx, 'right', g.rightShoulder.x, g.rightShoulder.y, eyeR.x, eyeR.y - shyBob, 0);
    }

    return g;
  }

  /** Draws DaFeiYu's authentic navy sailor-maid sleeve + lace cuff + round chibi hand for 2D Fishing. */
  public drawFishingArm(
    ctx: CanvasRenderingContext2D,
    side: 'left' | 'right',
    sx: number,
    sy: number,
    px: number,
    py: number,
    squash = 0,
  ): void {
    if (this.character !== 'dafeiyu') return;
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 224, 255, 0.34)';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();
    this.drawChubbyArm(ctx, sx, sy, px, py, side, squash, 88);
  }
}
