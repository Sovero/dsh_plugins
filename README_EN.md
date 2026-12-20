# DSH plugins

Plugins for [DSH Desktop](https://www.deepseek.com/harness/): themes, tools and
extensions. Every plugin lives in its own folder and is installed with the DSH
command.

| Plugin | What it does | Version |
| --- | --- | --- |
| [`dsh-poslanik-deep-space`](dsh-poslanik-deep-space) | Deep space theme: stars, nebulae, dwarfs, suns, black holes, planets, ships with trails, comets, meteors. Pointer movement applies an electromagnetic perturbation to space. Bilingual settings panel. | 1.4.0 |
| [`dsh-ocean-theme`](dsh-ocean-theme) | Ocean theme: small-fish schools, whales, sharks, jellyfish, kelp, corals and a shipwreck on the seabed. Pointer movement breaks the surface into ripples. Dark and light schemes. | 1.0.1 |
| [`dsh-client-voice-eternia`](dsh-client-voice-eternia) | "Voice of Eternia" voice input: two buttons in the composer — a microphone for dictation and a conversation button for talking out loud. Russian speech recognition, phrases sent without Enter, spoken replies with a local voice, voice histogram. Three interface languages. | 0.2.1 |
| [`dsh-restart-buttons`](dsh-restart-buttons) | "Reload" buttons in the sidebar footer: reload the interface, or fully relaunch DSH Desktop on Windows through a detached worker. Two-step confirmation, four-sided safety fence, bilingual labels. | 1.0.0 |
| [`dsh-veil-of-ulgard`](dsh-veil-of-ulgard) | "Veil of Ulgard" theme: a night over a dead city — towers in three planes, a veiled moon, mist, ravens and ash. A living seeker's lantern follows the pointer and drives the darkness back; ash flares up inside its light. Its own settings panel in the left column, English and Russian. Dark and light schemes. | 1.3.0 |
| [`dsh-theme-claude-code`](dsh-theme-claude-code) | "Claude Code" theme: warm graphite instead of the blue-grey default, the coral accent `#d97757`, an ivory light scheme and code blocks in the Claude Dark terminal palette. A token layer — follows the Light / Dark / System preference, switch in Settings → General, English and Russian, plus a live scheme readout. | 1.0.2 |
| [`dsh-sovero-themes`](dsh-sovero-themes) | "Sovero themes" panel in the left menu: every Sovero theme in one place — a "Now: <theme>" line answers what is active, a switch on each card applies that theme and turns the rest off, missing themes install from the repository, and the stock card with its own switch restores the shipped look. | 1.0.5 |
| [`dsh-experts-plgn`](dsh-experts-plgn) | "Experts": 44 Russian role prompts and 8 teams — software, 1C, analytics, design, QA, platform, architecture/IT management, and PC/mobile game development. The «ЭКСПЕРТЫ» button left of the model selector assigns a role to the conversation, and Settings lets you enable or disable roles. The role menu has two tabs, Experts and Teams. When a task falls outside the role's domain, the expert calls `delegate`: an architect or product manager assigns a narrow specialist, and the role field switches automatically. If no suitable expert exists, the plugin proposes creating one with confirmation. Card switches enable experts and teams; enabling a team also enables its members. Portraits are filtered by gender, with 8 teams, 48 group icons, and AI-written role briefs. | 1.9.0 |
| [`dsh-deft-mcp`](dsh-deft-mcp) | Deft UI-skills MCP directory for DSH: `search_skills`, `get_skill`, `list_topics`, `browse_topic`; free read-only `usedeft.dev/mcp`. Experts consult it in UI/UX/design contexts and read the relevant SKILL.md before deciding. | 1.0.0 |
| [`dsh-camera-live`](dsh-camera-live) | "Camera live": frames from a PC or phone camera via a local link or QR, live preview in DSH, pinch-to-zoom camera control, ask about a frame, interval auto analysis and the `camera_live` tool; Russian, English and Chinese UI. | 0.3.0 |

## Install

From this repository (a subdirectory path is required):

```bash
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-poslanik-deep-space
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-ocean-theme
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-client-voice-eternia
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-restart-buttons
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-veil-of-ulgard
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-theme-claude-code
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-sovero-themes
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-experts-plgn
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-camera-live
```

Restart DSH Desktop afterwards: the host composes the profile config at startup.
Remove with `dsh plugin --profile web remove <plugin-id>`.

If your DSH version does not support the subdirectory form, unpack a release
archive and install from a local path:

```bash
dsh plugin --profile web add /absolute/path/to/dsh-poslanik-deep-space
dsh plugin --profile web add /absolute/path/to/dsh-ocean-theme
dsh plugin --profile web add /absolute/path/to/dsh-client-voice-eternia
dsh plugin --profile web add /absolute/path/to/dsh-restart-buttons
dsh plugin --profile web add /absolute/path/to/dsh-veil-of-ulgard
dsh plugin --profile web add /absolute/path/to/dsh-theme-claude-code
dsh plugin --profile web add /absolute/path/to/dsh-sovero-themes
dsh plugin --profile web add /absolute/path/to/dsh-experts-plgn
dsh plugin --profile web add /absolute/path/to/dsh-camera-live
```

## License

MIT — see [LICENSE](dsh-poslanik-deep-space/LICENSE) next to the plugin.
