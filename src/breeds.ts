export const SPRITE_BREEDS = ['dafeiyu', 'xiaoxiyue', 'xiaonuangyang'] as const;

export type SpriteBreed = (typeof SPRITE_BREEDS)[number];

export function isSpriteBreed(id: string | null | undefined): boolean {
  return !!id && (SPRITE_BREEDS as readonly string[]).includes(id);
}

export function isDafeiyu(id: string | null | undefined): boolean {
  return id === 'dafeiyu';
}
