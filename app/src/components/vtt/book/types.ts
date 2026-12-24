import type { BookInfo } from '@/lib/adventures/bookQuery';
import type { SceneGm } from '@/lib/adventures/sceneGm';

/**
 * What the map page hands to the Book tab. It exists only for the game master of a campaign with an
 * installed adventure (`books` is empty when it came without a Book); for a player the map page passes null and never reads these tables.
 */
export type BookPanelData = {
  books: BookInfo[];
  /** The open map as a scene of an installed adventure (null for an ordinary map). */
  scene: { installId: string; key: string; gm: SceneGm; tokenNotes: Record<string, string> } | null;
};

/** A request to open a section of the Book (from the scene notes and pins). `n` makes each one new. */
export type BookOpenRequest = { sectionKey: string; n: number };
