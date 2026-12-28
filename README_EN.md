# DSH plugins

Plugins for [DSH Desktop](https://www.deepseek.com/harness/): themes, tools and
extensions. Every plugin lives in its own folder and is installed with the DSH
command.

| Plugin | What it does | Version |
| --- | --- | --- |
| [`dsh-poslanik-deep-space`](dsh-poslanik-deep-space) | Deep space theme: stars, nebulae, dwarfs, suns, black holes, planets, ships with trails, comets, meteors. Pointer movement applies an electromagnetic perturbation to space. Bilingual settings panel. | 1.4.0 |
| [`dsh-ocean-theme`](dsh-ocean-theme) | Ocean theme: small-fish schools, whales, sharks, jellyfish, kelp, corals and a shipwreck on the seabed. Pointer movement breaks the surface into ripples. Dark and light schemes. | 1.0.1 |
| [`dsh-restart-buttons`](dsh-restart-buttons) | "Reload" buttons in the sidebar footer: reload the interface, or fully relaunch DSH Desktop on Windows through a detached worker. Two-step confirmation, four-sided safety fence, Russian, English and Chinese labels. | 1.1.2 |
| [`dsh-veil-of-ulgard`](dsh-veil-of-ulgard) | "Veil of Ulgard" theme: a night over a dead city — towers in three planes, a veiled moon, mist, ravens and ash. A living seeker's lantern follows the pointer and drives the darkness back; ash flares up inside its light. Its own settings panel in the left column, English and Russian. Dark and light schemes. | 1.3.0 |
| [`dsh-theme-claude-code`](dsh-theme-claude-code) | "Claude Code" theme: warm graphite instead of the blue-grey default, the coral accent `#d97757`, an ivory light scheme and code blocks in the Claude Dark terminal palette. A token layer — follows the Light / Dark / System preference, switch in Settings → General, English and Russian, plus a live scheme readout. | 1.0.2 |
| [`dsh-sovero-themes`](dsh-sovero-themes) | "Sovero themes" panel in the left menu: every Sovero theme in one place — a "Now: <theme>" line answers what is active, a switch on each card applies that theme and turns the rest off, missing themes install from the repository, and the stock card with its own switch restores the shipped look. | 1.0.5 |
| [`dsh-experts-plgn`](dsh-experts-plgn) | "Experts": 139 built-in experts (318 single WorkBuddy roles are folded into direction profiles as related specializations) and 15 curated teams — software and 1C development, analytics and data, design and UX, quality and reliability, architecture and platform, games, product, HR, research, marketing, content and SEO, distribution, video and promo, presentations and documents. The «ЭКСПЕРТЫ» button left of the model selector assigns a role to the conversation, and Settings lets you enable or disable roles. The role menu has two tabs, Experts and Teams. When a task falls outside the role's domain, the expert calls `delegate`: an architect or product manager assigns a narrow specialist, and the role field switches automatically. If no suitable expert exists, the plugin proposes creating one with confirmation. Card switches enable experts and teams; enabling a team also enables its members. Unified reports with «Итог / Что сделано / Проверка / Риски и следующий шаг», personal tasks per expert and catalog-consistent grammatical gender. Work cards show only the event of that call instead of repeating the whole active-worker snapshot; task/assignments/note/artifact fields follow the user's language (Russian by default); internal reasoning is not shown in the feed; card labels follow the worker gender; toasts are compact one-line notices. Portraits are filtered by gender, with 48 group icons and AI-written role briefs. | 1.36.5 |
| [`dsh-deft-mcp`](dsh-deft-mcp) | Deft UI-skills MCP directory for DSH: `search_skills`, `get_skill`, `list_topics`, `browse_topic`; free read-only `usedeft.dev/mcp`. Experts consult it in UI/UX/design contexts and read the relevant SKILL.md before deciding. | 1.0.0 |
| [`dsh-camera-live`](dsh-camera-live) | "Camera live": frames from a PC or phone camera via a local link or QR, live preview in DSH, pinch-to-zoom camera control, ask about a frame, interval auto analysis and the `camera_live` tool; Russian, English and Chinese UI. | 0.3.1 |
| [`dsh-tariff`](dsh-tariff) | "Tariff": DeepSeek peak/off-peak UTC indicator, ×2/×0.5 multipliers, countdown to the next window, clock, timezone and schedule picker, manual mode preview. Camera-style right sidebar panel. | 1.0.1 |
| [`dsh-usage`](dsh-usage) | "Usage": real DeepSeek token and cost accounting at the UTC tariff, model call counter, cache and input/output breakdown, editable exchange rates, RUB/USD switch and live API balance when a key is saved. | 1.0.1 |
| [`dsh-snapshots`](dsh-snapshots) | "Snapshots": shadow-git project snapshots stored outside the repository, changed-file counter, auto snapshot before an agent turn, safe rollback with a safety snapshot, saved and runnable test command. | 1.0.2 |
| [`dsh-shield`](dsh-shield) | "Shield": keeps tool paths inside the project folder, blocks dangerous commands and `.env`/keys/SSH files, masks tokens in tool output, with a whitelist and interception journal. | 1.0.1 |

## Install

From this repository (a subdirectory path is required):

```bash
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-poslanik-deep-space
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-ocean-theme
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-restart-buttons
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-veil-of-ulgard
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-theme-claude-code
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-sovero-themes
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-experts-plgn
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-camera-live
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-tariff
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-usage
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-snapshots
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-shield
```

Restart DSH Desktop afterwards: the host composes the profile config at startup.
Remove with `dsh plugin --profile web remove <plugin-id>`.

If your DSH version does not support the subdirectory form, unpack a release
archive and install from a local path:

```bash
dsh plugin --profile web add /absolute/path/to/dsh-poslanik-deep-space
dsh plugin --profile web add /absolute/path/to/dsh-ocean-theme
dsh plugin --profile web add /absolute/path/to/dsh-restart-buttons
dsh plugin --profile web add /absolute/path/to/dsh-veil-of-ulgard
dsh plugin --profile web add /absolute/path/to/dsh-theme-claude-code
dsh plugin --profile web add /absolute/path/to/dsh-sovero-themes
dsh plugin --profile web add /absolute/path/to/dsh-experts-plgn
dsh plugin --profile web add /absolute/path/to/dsh-camera-live
dsh plugin --profile web add /absolute/path/to/dsh-tariff
dsh plugin --profile web add /absolute/path/to/dsh-usage
dsh plugin --profile web add /absolute/path/to/dsh-snapshots
dsh plugin --profile web add /absolute/path/to/dsh-shield
```

## License

MIT — see [LICENSE](dsh-poslanik-deep-space/LICENSE) next to the plugin.
