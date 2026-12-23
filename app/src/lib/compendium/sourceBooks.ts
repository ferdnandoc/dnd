/** Display names for source book codes (short for tiles and chips, full for details). */
export const SOURCE_BOOKS: Record<string, { short: string; full: string }> = {
  XPHB: { short: 'PHB 2024', full: "Player's Handbook (2024)" },
  MPMM: { short: 'Multiverse', full: 'Mordenkainen Presents: Monsters of the Multiverse' },
  XGE: { short: "Xanathar's", full: "Xanathar's Guide to Everything" },
  TCE: { short: "Tasha's", full: "Tasha's Cauldron of Everything" },
  SCAG: { short: 'Sword Coast', full: "Sword Coast Adventurer's Guide" },
  BGDIA: { short: 'Descent into Avernus', full: "Baldur's Gate: Descent into Avernus" },
  FRHoF: { short: 'Heroes of Faerun', full: 'Forgotten Realms: Heroes of Faerun' },
  AI: { short: 'Acquisitions Inc.', full: 'Acquisitions Incorporated' },
  DSotDQ: { short: 'Dragonlance', full: 'Dragonlance: Shadow of the Dragon Queen' },
  BMT: { short: 'Many Things', full: 'The Book of Many Things' },
  ToA: { short: 'Tomb of Annihilation', full: 'Tomb of Annihilation' },
  // TODO(owner): full names for AU and RHW. Until then the code is shown as is.
  AU: { short: 'AU', full: 'AU' },
  RHW: { short: 'RHW', full: 'RHW' },
};

/** The book name in the requested form; an unknown code is returned unchanged. */
export function bookName(code: string, form: 'short' | 'full'): string {
  return SOURCE_BOOKS[code]?.[form] ?? code;
}
