# GitHub Research Notes

Use this reference when the user asks whether an existing GitHub project can solve recurring chat sync into a second brain.

## Findings checked on 2026-06-29

### ChatGPT export zip to Markdown

- `mohamed-chs/convoviz`: https://github.com/mohamed-chs/convoviz
  - Converts official ChatGPT export zip into Markdown and can generate visualizations.
  - README mentions additive/smart merging for combined runs.
  - Good candidate for ChatGPT zip conversion after the user obtains the official export.
  - Does not directly solve Codex local session sync.

- `gavi/chatgpt-markdown`: https://github.com/gavi/chatgpt-markdown
  - Converts ChatGPT exported data to Markdown for Obsidian.
  - Smaller and narrower converter.

- `blakejwc/chatgpt-as-obsidian-vault`: https://github.com/blakejwc/chatgpt-as-obsidian-vault
  - Parses OpenAI ChatGPT exports into Markdown for an Obsidian vault.
  - Older and less active in the observed search result.

### Codex local sessions to Markdown

- `MeXenon/codex-session-export`: https://github.com/MeXenon/codex-session-export
  - Interactive terminal tool for exporting local Codex sessions from JSONL into Markdown.
  - Useful for manual selective exports and deep filtering.
  - Not designed as a weekly second-brain incremental sync ledger.

- `linfanxxxx/codex-session-exporter`: https://github.com/linfanxxxx/codex-session-exporter
  - CLI for listing/exporting/importing local Codex sessions as Markdown, HTML, and bundles.
  - Includes optional skill installation in its README.
  - Good for one-off session export or migration.
  - Not enough by itself for the user's specific "weekly review, only new/updated since last vault import" workflow.

- `ericjuta/codex-chat-export-to-md-skill`: https://github.com/ericjuta/codex-chat-export-to-md-skill
  - Described as a Codex skill for exporting one local session transcript to Markdown.
  - Narrower than the user's required sync workflow.

## Recommendation

For this user's actual need, prefer a local skill with a neutral staging folder and persistent state:

1. Codex local sessions: use bundled `scripts/codex_second_brain_sync.mjs`.
2. ChatGPT account history: use official ChatGPT export zip first; optionally use Convoviz for richer conversion after reviewing privacy and installation tradeoffs.
3. Pull first into a neutral staging folder such as `~/Documents/Codex-Chat-Sync`, not directly into the user's knowledge vault.
4. Ask the user to confirm the vault path because different users may name it "第二大脑", "第三大脑", "第四大脑", or something else.
5. For Karpathy Wiki-style vaults, suggest `00 Notes/00 Inbox 收件箱/AI聊天记录`, but do not import until confirmed.
6. Keep separate state for pulled batches and imported batches.
7. On every new computer, run the skill's environment check first. Existing GitHub converters usually assume dependencies and paths are ready; this user's workflow must verify them.
