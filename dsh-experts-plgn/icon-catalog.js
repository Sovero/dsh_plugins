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
