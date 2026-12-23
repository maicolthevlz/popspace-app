/**
 * Photo catalogue — every photographic slot the Editorial Scrapbook screens use.
 *
 * Single source of truth for paths, so the owner's files have ONE place to be
 * named and the screens never hardcode a string. Each entry maps to a file in
 * `frontend/public/photos/` (see the README there for sizes and framing).
 *
 * Until a file exists, `<app-photo>` renders the slot with its real shape and
 * says which file is missing — nothing is faked.
 */

export const PHOTOS = {
  /** Hero of the space: El Peñol over the Guatapé reservoir, daylight. */
  cover: 'photos/guatape-cover.png',
  home: 'photos/home-hero.png',
  /** Goodbye hero: the same view at sunset. */
  sunset: 'photos/sunset-rock.png',
  /** Live Experience hero: the group from behind, facing the rock. */
  groupBacks: 'photos/group-backs.png',
  /** Scrapbook print: the group selfie. */
  groupSelfie: 'photos/group-selfie.png',
  kayak: 'photos/kayak.png',
  boatFriends: 'photos/boat-friends.png',
  football: 'photos/football.png',
  town: 'photos/town.png',
  food: 'photos/food.png',
  dinner: 'photos/dinner.png',
  /** Recap mosaic tiles. */
  recap: [
    'photos/town.png',
    'photos/kayak.png',
    'photos/group-selfie.png',
    'photos/food.png',
  ],
} as const;

/**
 * Resolves a catalogue path to a real file.
 *
 * The catalogue above names the **source** PNG, which is the editable art and
 * no longer ships (`angular.json` keeps `photos/*.png` out of the bundle: they
 * were 2,7 MB each). What ships is the WebP set built by
 * `scripts/optimize-photos.py`.
 *
 * `<app-photo>` does this expansion itself and adds a full `srcset`, so it does
 * NOT need this helper. This is for the few places that need a single URL:
 * a raw `<img>`, or the poster generator, which fetches the bytes.
 *
 * Anything that is not a catalogue path — a `blob:` from a local upload, a
 * signed Studio URL, a generated artwork — passes through untouched.
 */
export function photoSrc(path: string, width: 640 | 1024 = 1024): string {
  const match = path.match(/^photos\/([a-z0-9-]+)\.png(#.*)?$/);
  return match ? `photos/${match[1]}-${width}.webp` : path;
}

/** Participant portraits, keyed by the demo cast of the references. */
export const AVATARS: Record<string, string> = {
  Mariana: 'photos/group-selfie.png#portrait=1',
  Santi: 'photos/group-selfie.png#portrait=0',
  Vale: 'photos/group-selfie.png#portrait=6',
  Camila: 'photos/group-selfie.png#portrait=4',
  Juan: 'photos/group-selfie.png#portrait=3',
  Laura: 'photos/group-selfie.png#portrait=7',
  Andrés: 'photos/group-selfie.png#portrait=5',
  Sofía: 'photos/group-selfie.png#portrait=6',
  Sofi: 'photos/group-selfie.png#portrait=6',
  Camilo: 'photos/group-selfie.png#portrait=3',
  Santiago: 'photos/group-selfie.png#portrait=0',
  Valentina: 'photos/group-selfie.png#portrait=4',
  Diego: 'photos/group-selfie.png#portrait=2',
  Nico: 'photos/group-selfie.png#portrait=3',
};

/** Portrait path for a name, falling back to a slot that names itself. */
export function avatarFor(name: string): string {
  return AVATARS[name.split(' ')[0]] ?? 'photos/group-selfie.png';
}
