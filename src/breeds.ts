export const SPRITE_BREEDS = ['dafeiyu', 'xiaoxiyue', 'xiaonuangyang'] as const;

export type SpriteBreed = (typeof SPRITE_BREEDS)[number];

export interface ExternalSpriteEyePalette {
  scleraTop?: string;
  scleraMid?: string;
  scleraBottom?: string;
  outerRing?: string;
  irisTop?: string;
  irisMid?: string;
  irisBottom?: string;
  pupil?: string;
  lowerGlow?: string;
}

export interface ExternalSpriteEyeSocket {
  side: -1 | 1;
  ix: number;
  iy: number;
  irx: number;
  iry: number;
  pts: ReadonlyArray<readonly [number, number]>;
}

export interface SpritePackManifest {
  id: string;
  name: string;
  emoji?: string;
  armStyle?: string;
  sleeveColor?: string;
  sleeveStripeColor?: string;
  sleeveCuffColor?: string;
  sleeveOutlineColor?: string;
  skinColor?: string;
  skinHighlightColor?: string;
  skinShadowColor?: string;
  skinOutlineColor?: string;
  accentColor?: string;
  accentSideColor?: string;
  blushColor?: string;
  rippleColor?: string;
  particleHeart?: string;
  particleSparkle?: string;
  headTopNormY?: number;
  shL?: readonly [number, number];
  shR?: readonly [number, number];
  eyeL?: readonly [number, number];
  eyeR?: readonly [number, number];
  cheeks?: readonly [readonly [number, number], readonly [number, number]];
  drawW?: number;
  baseCharY?: number;
  armWidthScale?: number;
  outlineWidth?: number;
  liveEyesEnabled?: boolean;
  eyeIrisPalette?: ExternalSpriteEyePalette;
  eyes?: ReadonlyArray<ExternalSpriteEyeSocket>;
}

export interface ExternalSpritePack {
  id: string;
  name: string;
  emoji?: string;
  manifest: SpritePackManifest;
  idleUrl: string;
  blinkUrl?: string;
  shyUrl?: string;
  happyUrl?: string;
  crossUrl?: string;
}

const externalSpritePacks = new Map<string, ExternalSpritePack>();
const externalSpriteHints = new Set<string>();
let externalPacksVersion = 0;

export function registerExternalSpritePacks(packs: ReadonlyArray<ExternalSpritePack> | null | undefined): boolean {
  const nextList = Array.isArray(packs) ? packs : [];
  const nextIds = new Set(nextList.map((p) => p.id));
  let changed = nextIds.size !== externalSpritePacks.size;
  if (!changed) {
    for (const p of nextList) {
      const prev = externalSpritePacks.get(p.id);
      if (
        !prev ||
        prev.idleUrl !== p.idleUrl ||
        prev.blinkUrl !== p.blinkUrl ||
        prev.shyUrl !== p.shyUrl ||
        prev.happyUrl !== p.happyUrl ||
        prev.crossUrl !== p.crossUrl ||
        JSON.stringify(prev.manifest) !== JSON.stringify(p.manifest)
      ) {
        changed = true;
        break;
      }
    }
  }
  externalSpritePacks.clear();
  for (const p of nextList) {
    if (p && p.id && p.idleUrl) {
      externalSpritePacks.set(p.id, p);
      externalSpriteHints.add(p.id);
    }
  }
  if (changed) externalPacksVersion += 1;
  return changed;
}

export function syncExternalSpriteHints(cats: ReadonlyArray<{ id: string; spritePack?: boolean }> | null | undefined): void {
  externalSpriteHints.clear();
  if (!Array.isArray(cats)) return;
  for (const c of cats) {
    if (c && c.id && c.spritePack) {
      externalSpriteHints.add(c.id);
    }
  }
}

export function getExternalSpritePack(id: string | null | undefined): ExternalSpritePack | undefined {
  if (!id) return undefined;
  return externalSpritePacks.get(id);
}

export function getExternalSpritePacksVersion(): number {
  return externalPacksVersion;
}

export function isBuiltinSpriteBreed(id: string | null | undefined): boolean {
  return !!id && (SPRITE_BREEDS as readonly string[]).includes(id);
}

export function isSpriteBreed(id: string | null | undefined): boolean {
  if (!id) return false;
  return isBuiltinSpriteBreed(id) || externalSpritePacks.has(id) || externalSpriteHints.has(id);
}

export function isDafeiyu(id: string | null | undefined): boolean {
  return id === 'dafeiyu';
}
