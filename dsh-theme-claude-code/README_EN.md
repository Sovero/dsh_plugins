# dsh-theme-claude-code

A Claude Code style theme for DeepSeek Harness: warm graphite instead of the
blue-grey default, the coral accent `#d97757`, an ivory light scheme and code
blocks painted in the Claude Dark terminal palette.

## What it does

It is a **token layer, not a UI replacement**: the plugin overrides the theme's
alias tokens (`--dsw-alias-*`, plus radii and code-highlight colours) through
`ctx.theme.overrideTokens()`. Hence:

- **your Light / Dark / System preference keeps working** — the layer carries
  values for both schemes and simply follows the one you picked;
- no Harness component is replaced: layout, focus handling, shortcuts and
  measurements stay stock;
- turning the switch off instantly restores the stock palette.

Palette: graphite `#1b1a18` / `#262624`, ivory `#faf9f5`, iron `#141413`,
coral `#d97757` (a deeper `#b8532e` in the light scheme, so the accent reads on
ivory).

## Where to switch it

**Settings → General → "Claude Code theme"** — the switch on the right, right
below Appearance and Font size. The theme is on after installation; the choice
is stored in this browser's `localStorage` (key
`dsh.theme.claude-code.enabled`) and nothing leaves the page.

Below the description the row shows a live readout:
`Scheme: Light · system: Dark · pinned` — the first value is the scheme the app
paints, the second is the scheme the OS asks for. If the palette changes by
itself, this line says who moved it: the app preference (Light/Dark) or the
system theme (under the System preference).

## Install

```bash
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-theme-claude-code
```

Or from a local checkout:

```bash
dsh plugin --profile web add /absolute/path/to/dsh-theme-claude-code
```

Restart DSH Desktop afterwards: the host composes the profile configuration at
startup.

## What it looks like

Dark scheme:

![Chat, dark scheme](docs/shots/chat-dark.png)

Light scheme:

![Chat, light scheme](docs/shots/chat-light.png)

The General settings page with the theme row:

![Settings, dark scheme](docs/shots/settings-dark.png)

## How it is verified

| Gate | Command | What it proves |
| --- | --- | --- |
| Syntax | `node --check client.js` | the client half parses |
| Offline harness | `node tools/check-client.cjs` | 151 tokens in `{light, dark}` shape, the settings row registers, the switch retracts and re-stacks the layer |
| Contrast | `node tools/contrast.cjs` | WCAG AA: body and supporting text ≥ 4.5:1 on every main surface in both schemes, state colours ≥ 3:1 |
| Live run | `node tools/shot.cjs <gui-url>` | in the real GUI: palette applied, row present in Settings → General, off removes the tokens, on restores them, the choice survives a reload |
| Metadata | `node tools/probe-plugins.cjs <gui-url>` | the Plugins page shows the bundle title, description and icon |

The live run drives a headless Chrome with a browser-session cookie minted from
the local credential store — your own Chrome windows and profile are never used.
The GUI port changes on every DSH restart, so pass it as an argument (or set
`DSH_GUI_URL`).

## Limitations

- Fonts are untouched: families stay with the Harness font settings.
- Static tokens (`--dsw-static-*`) are not overridden — otherwise third-party
  plugin artwork would be recoloured too; the alias layer already resolves
  through them.
- Client-only plugin: in a terminal or headless profile without the web client
  there is nothing to theme.
- The `label-dimmed` tier (disabled controls) belongs to the host, not the theme.

## Structure

| File | Purpose |
| --- | --- |
| `client.js` | palette (151 tokens), token layer, settings row |
| `index.js` | host half (empty: all work is in the client) |
| `cordis.patch.yml` | inserts the plugin row into the profile |
| `locale/*.json` | title and description for the Plugins page |
| `icon.svg` | plugin icon |
| `LICENSE` | MIT |
| `tools/` | gates: offline harness, contrast, live run, GUI inventory |
| `docs/shots/` | screenshots from the live run |
| `PLAN.md` | iterations and their definition of done |
| `CHANGELOG.md` | release history |

License: MIT.
