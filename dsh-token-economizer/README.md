# dsh-token-economizer

**Experience-driven token cost control for DSH agents** — port of [Microsoft TokenEconomizer](https://github.com/microsoft/TokenEconomizer) to DeepSeek Harness.

Three mechanisms that learn from your sessions to cut waste:

| Mechanism | What it does | Savings (TokenEconomizer paper) |
|-----------|--------------|----------------------------------|
| **Micro-skills** | Learns repo facts from past sessions (build commands, env vars, file paths), injects at session start | 18–31% lower cost on SWE-Bench |
| **Tool pruning** | Tracks tool usage, disables tools unused for N prompts across M sessions | Fewer tool defs per request |
| **Failure-loop guard** | Detects repeated errors/stuck turns, injects redirect nudges | Prevents expensive dead loops |

## Install

```bash
dsh plugin --profile desktop add link:D:/Projects/dsh_plgn/dsh-token-economizer
```

Or via `plugin_manager` with spec `link:D:/Projects/dsh_plgn/dsh-token-economizer`.

After install, restart DSH or reload the bundle.

## Usage

1. Open **Settings → TokenEconomizer**
2. Enable mechanisms:
   - **Micro-skills**: `on` (learns facts), `envfacts` (only from errors, no model calls), `off`
   - **Tool pruning**: `on` (auto-disable), `propose` (only suggest), `off`
   - **Loop guard**: `on` / `off`
3. Adjust parameters (defaults match TokenEconomizer paper):
   - `microskills_propose_every=3` — propose facts every 3 sessions
   - `toolprune_evidence=10` — 10 unused prompts before prune
   - `toolprune_min_sessions=2` — evidence must span 2+ sessions
   - `loopguard_judge_confidence=0.7` — judge certainty threshold
   - `loopguard_nudges=1` — max redirects per turn
   - `loopguard_backstop_mult=2.5` — forced redirect if turn 2.5× typical length

## Commands

| Command | Description |
|---------|-------------|
| `/tokeneconomizer:status` | Show learned facts, tool usage, failure patterns |
| `/tokeneconomizer:config` | View current config |
| `/tokeneconomizer:config set key=value` | Change a setting |

## Storage

Per-repository state in `~/.tokeneconomizer/<repo-hash>/`:
- `facts.json` — learned micro-skills
- `tool-usage.json` — tool invocation counts
- `failure-patterns.json` — error signatures for loop detection

## How it works

1. **Session start**: loads facts for this repo, injects via system prompt
2. **During session**: tracks tool calls, errors, turn lengths
3. **Session end**: extracts new facts, updates tool usage, saves failure patterns
4. **Tool pruning**: after enough evidence, adds unused tools to deny list
5. **Loop guard**: on each `agent/pre-step`, checks for repeated errors or stuck turns, injects redirect nudge

## Requirements

- DSH ≥ 0.2.2 (for `system-prompt/assemble`, `tools/pre-execute`, `agent/pre-step` hooks)
- Python not required (unlike original TokenEconomizer)

## License

Apache-2.0 — see [LICENSE](LICENSE)