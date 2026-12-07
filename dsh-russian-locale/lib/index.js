/**
 * dsh-russian-locale — host-половина.
 *
 * Весь функционал плагина живёт на client-половине (lib/client.js): языковой
 * пакет регистрируется в браузерном locale-сервисе DSH. Host-половина нужна
 * только как валидная точка входа бандла: без неё loader не импортирует пакет.
 * @module dsh-russian-locale
 */

export const name = 'dsh-russian-locale'

export const version = '1.0.0'

/** Сервисов host-половине не нужно. */
export const inject = []

/**
 * Активации на host нет — клиент самодостаточен.
 * @param {unknown} _ctx - host context (не используется).
 * @param {unknown} _config - config плагина (не используется).
 */
export function apply(_ctx, _config) {
  void _ctx
  void _config
}