/**
 * dsh-experts-plgn — icon catalog contract.
 *
 * Expert portraits and group scenes are cropped from the user's supplied icon
 * grids and shipped under `assets/icons`. The Host validates ids; the Client
 * loads them from the plugin's read-only icon route.
 *
 * @module dsh-experts-plgn/icon-catalog
 */

/** Face icons available to individual experts. */
export const EXPERT_ICON_IDS = Array.from({ length: 36 }, (_, index) => `face-${index + 1}`)

/** Group silhouettes available to expert teams. */
export const GROUP_ICON_IDS = Array.from({ length: 48 }, (_, index) => `group-${index + 1}`)

/** Portraits whose person is read as female. */
const FEMALE_FACE_IDS = Object.freeze(['face-2', 'face-3', 'face-6', 'face-14', 'face-16', 'face-17', 'face-20', 'face-21', 'face-22', 'face-24', 'face-27', 'face-30', 'face-33'])

/** Portraits whose person is read as male. */
const MALE_FACE_IDS = Object.freeze(['face-1', 'face-4', 'face-5', 'face-7', 'face-8', 'face-9', 'face-10', 'face-12', 'face-13', 'face-15', 'face-18', 'face-19', 'face-23', 'face-25', 'face-26', 'face-28', 'face-31', 'face-32', 'face-35'])

/**
 * Portraits that are not a person (robot, dog, globe, astronaut suit with an
 * ambiguous face). They are offered only when no gender is specified.
 */
export const NEUTRAL_FACE_IDS = Object.freeze(['face-11', 'face-29', 'face-34', 'face-36'])

/**
 * @param {'male' | 'female' | ''} gender
 * @returns {readonly string[]}
 */
export function faceIdsForGender(gender) {
  if (gender === 'female') return FEMALE_FACE_IDS
  if (gender === 'male') return MALE_FACE_IDS
  return EXPERT_ICON_IDS
}

/**
 * Whether a portrait can represent the given gender. An empty gender accepts
 * every portrait, including the neutral ones.
 * @param {unknown} icon
 * @param {'male' | 'female' | ''} gender
 * @returns {boolean}
 */
export function faceMatchesGender(icon, gender) {
  if (gender !== 'female' && gender !== 'male') return EXPERT_ICON_IDS.includes(icon)
  return faceIdsForGender(gender).includes(icon)
}

/**
 * First matching portrait for a gender, or a deterministic default.
 * @param {'male' | 'female' | ''} gender
 * @returns {string}
 */
export function defaultFaceForGender(gender) {
  return faceIdsForGender(gender)[0] ?? 'face-1'
}

/**
 * @param {'expert' | 'group'} kind
 * @returns {readonly string[]}
 */
export function iconIds(kind) {
  return kind === 'group' ? GROUP_ICON_IDS : EXPERT_ICON_IDS
}

/**
 * Stable default icon for a record without a valid one.
 * @param {'expert' | 'group'} kind
 * @param {string} key
 * @returns {string}
 */
export function defaultIcon(kind, key) {
  const list = iconIds(kind)
  let hash = 0
  const text = String(key ?? '')
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) >>> 0
  return list[hash % list.length]
}

/**
 * Validate an icon id or pick a deterministic default.
 * @param {'expert' | 'group'} kind
 * @param {unknown} value
 * @param {string} [key]
 * @returns {string}
 */
export function normalizeIcon(kind, value, key = '') {
  const list = iconIds(kind)
  const id = typeof value === 'string' ? value.trim() : ''
  return list.includes(id) ? id : defaultIcon(kind, key)
}
