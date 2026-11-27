# PLAN — dsh-theme-claude-code

Bundle: `D:\Projects\dsh_plgn\dsh-theme-claude-code` (installed into profile `desktop` as
`dsh-theme-claude-code`). Everything visual counts as done only with a screenshot of the
running GUI, never with "installation applied".

| # | Iteration (vertical slice) | Definition of done | State |
|---|---|---|---|
| 1 | Bundle skeleton: manifest, patch, host no-op, locales, icon, README | `install_bundle` → `application: applied`; row `include:theme-claude-code` active | [x] |
| 2 | Token layer through `ctx.theme.overrideTokens` (both palettes) | 151 `--dsw-*` pairs in `{light, dark}` shape; settings row registered; no JS error on load | [x] |
| 3 | Settings → General row with a real `role="switch"` | Row renders title/description/palette chip/switch; turning it off disposes the layer, on re-stacks it | [x] |
| 4 | Offline harness `tools/check-client.cjs` | 23 checks green, exit 0 — catches token-shape, registration and toggle regressions | [x] |
| 5 | Live palette proof | Real page reports `body` background `#1b1a18` (dark) / `#faf9f5` (light) and the matching inline tokens | [x] |
| 6 | Settings → General in the live GUI | Screenshot shows the "Тема Claude Code" row between "Размер шрифта" and "Детали работы"; slot entry renders, no crash | [x] |
| 7 | Live toggle round-trip | Off removes `--dsw-alias-bg-base` from `body.style`, on restores it; `localStorage` keeps the choice across reloads | [x] |
| 8 | Contrast audit | `tools/contrast.cjs` exits 0: text tiers ≥ 4.5:1 on main surfaces, state colours ≥ 3:1, filled controls verified | [x] |
| 9 | Delivery shots + cleanup | Chat/settings/row screenshots for both schemes in `docs/shots`; scratch profiles and processes gone; README matches reality | [x] |
| 10 | Plugin package (portable tarball) | `npm pack` artifact at `..\artifacts\dsh-theme-claude-code-1.0.0.tgz`; extracted copy passes `node --check` + harness; packed `client.js` is byte-identical to the running one; `install_bundle` from the tarball → `application: applied` | [x] |

## Decisions (fixed, do not re-litigate)

- **Token layer, not `theme.register()`.** A registered theme carries one colour scheme only and
  the stock Appearance row lists just Light/Dark/System, so a registered id would be unreachable.
  `overrideTokens` keeps the user's preference working and carries both palettes.
- **Light primary fill is iron `#141413`** with a white label; the dark primary fill is coral with
  the ink label `#1b1411`. Both stay ≥ 4.5:1 (measured 18.4:1 and 5.8:1).
- **Coral as text.** Light mode uses the deeper coral `#b8532e` for accent text/caret/ring
  (4.6:1 on ivory); dark keeps `#d97757` (5.6:1 on graphite).
- **Radii** are part of the look (`--dsw-radius-*`: 4/6/10/12/16/22 px) — a terminal-leaning
  geometry that still reads as the host's panels.
- **Static and `dimmed` tokens stay out**: statics would recolour third-party artwork, and the
  disabled tier is the host's, not the theme's.

## Verification log

- `node --check client.js` → 0
- `node tools/check-client.cjs` → all checks passed, 23/23
- `node tools/contrast.cjs` → "contrast: all required pairs pass"
- `node tools/shot.cjs <gui-url>` → dark and light: palette applied, row found (564×93 px), off → token
  removed, on → token restored; persistence `0` → reload off → `1` → reload on
- `node tools/probe-plugins.cjs <gui-url>` → bundle row with localized title, description and icon
- `npm pack --pack-destination ..\artifacts` → 19 files, SHA-256 `36C7637A…28090A`;
  extracted copy: `node --check` 0, harness 23/23, `client.js` hash matches the live source

