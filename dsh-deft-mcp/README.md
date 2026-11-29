# Deft MCP for DSH

Connects the free, read-only Deft UI-skills directory as MCP tools:

- `mcp__deft__search_skills`
- `mcp__deft__get_skill`
- `mcp__deft__list_topics`
- `mcp__deft__browse_topic`

Endpoint: <https://usedeft.dev/mcp>. No account or API key.

The server is a directory: `get_skill` reads the source `SKILL.md` from the
author's GitHub repository. Installing a skill remains a separate user action
(`npx skills add …`); this bundle never installs anything itself.

## Install

```powershell
dsh plugin --profile web add /absolute/path/to/dsh-deft-mcp
```

Or through the plugin manager (`install_bundle`, target this directory), then
refresh the page. The tools are available to the agent after the MCP client
connects.
