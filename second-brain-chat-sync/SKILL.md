---
name: second-brain-chat-sync
description: Pull, download, export, archive, or sync new/updated Codex and ChatGPT chat records, conversation history, session transcripts, or AI dialogue logs into a neutral local staging folder, then optionally import confirmed batches into a user-selected second-brain or Karpathy Wiki-style Markdown vault without duplicates. Use when the user says in natural language things like "帮我下载Codex聊天记录", "拉取Codex对话", "导出Codex会话", "同步新增聊天记录", "把AI对话放进第二大脑", weekly/ad-hoc review imports, Codex session export, ChatGPT export zip import, Obsidian-ready Markdown, or any reusable staging-first workflow that avoids pulling or importing previously handled conversations.
---

# Second Brain Chat Sync

## Overview

Use this skill to maintain a repeatable chat archive for weekly or ad-hoc review. The default behavior is staging-first: pull conversations into a neutral folder, then ask the user whether to import a batch into a specific knowledge vault.

## Default Locations

- Default staging root: `~/Documents/Codex-Chat-Sync`.
- Default staging state: `<staging root>/state/chat_sync_state.json`.
- Default staging batches: `<staging root>/batches/`.
- Default Codex source: `${CODEX_HOME:-~/.codex}/sessions`, `${CODEX_HOME:-~/.codex}/archived_sessions`, and `${CODEX_HOME:-~/.codex}/sqlite/state_5.sqlite` when available.

Do not assume the user's vault is named "第二大脑". It may be named "第三大脑", "第四大脑", "第五大脑", or anything else. Only import into a vault path after the user confirms that path.

## Workflow

1. Determine whether the user wants Codex local sessions, ChatGPT exported zip, or both.
2. On each new computer, run `environment-check` before pulling anything.
3. Run `status` to see the staging folder, pulled state, and pending unimported batches.
4. For Codex:
   - Use `scripts/codex_second_brain_sync.mjs`.
   - Generate a staging batch with `pull-codex`.
   - Do not import into a vault during the pull step.
   - Ask the user whether to import the new batch into a knowledge vault.
   - If the user says yes, ask for or confirm the vault path.
   - Use `suggest-target` to inspect whether the vault looks like a Karpathy Wiki-style structure and to propose a target folder.
   - Run `import-batch` only after the user confirms the exact vault path and either the exact target folder or `--use-default-target`.
5. For ChatGPT:
   - The user must provide an official ChatGPT export zip first.
   - If no zip exists, explain that Codex cannot directly download ChatGPT account history without the user's logged-in export flow.
   - Use `references/github-research.md` when recommending external converters such as Convoviz.
6. Report in Chinese with: environment blockers if any, staging batch path, new/updated count, whether it was imported into a vault, target path if imported, and how the user can verify without reading code.

## Commands

Run these from any shell. Pass `--staging-root` if the user wants a non-default neutral staging folder.

Resolve `scripts/codex_second_brain_sync.mjs` relative to this skill folder. If installed in the default Codex skills directory, the script path is usually:

```bash
node ~/.codex/skills/second-brain-chat-sync/scripts/codex_second_brain_sync.mjs environment-check
```

Environment check:

```bash
node scripts/codex_second_brain_sync.mjs environment-check
```

Status:

```bash
node scripts/codex_second_brain_sync.mjs status
```

Pull new or updated Codex chats into the neutral staging folder:

```bash
node scripts/codex_second_brain_sync.mjs pull-codex
```

Inspect a user-confirmed vault and propose a target:

```bash
node scripts/codex_second_brain_sync.mjs suggest-target --vault "/path/to/user/vault"
```

Import the latest pulled batch only after explicit confirmation:

```bash
node scripts/codex_second_brain_sync.mjs import-batch --vault "/path/to/user/vault" --use-default-target
```

## Non-Duplication Rules

- Never rely only on "last week" or a remembered time.
- Use conversation ID plus raw file size, raw file mtime, and extracted message count.
- Treat a known ID with changed signature or message count as an updated old conversation and include it in the next staging batch.
- Pull state and import state are different. A pulled batch is not necessarily imported into the user's vault.
- Do not import a batch into a vault before the user confirms the vault path and target path.
- Default import mode is copy, not move, so the neutral staging batch remains traceable.
- Do not delete old raw logs or prior batches unless the user explicitly asks.
- Do not copy `auth.json`, cookies, API keys, browser profiles, or secrets into staging or the knowledge vault.

## Environment Rules

- Run environment checks on every new computer before pulling conversations.
- Required to run the bundled script: Node 18+.
- Optional but recommended: `sqlite3`. If missing, continue only if the user accepts reduced metadata quality.
- Required Codex data: `${CODEX_HOME:-~/.codex}/sessions` or `${CODEX_HOME:-~/.codex}/archived_sessions`.
- If Codex data is missing, stop and ask whether Codex has been used on that computer or whether `--codex-home` should point somewhere else.
- If Node is missing or too old, stop and ask before installing anything. Do not install Node, package managers, or PATH changes without explicit user confirmation.
- If `sqlite3` is missing, explain that the script can still parse JSONL but may lose title/update/archive metadata.
- For Mac + Windows use, do not assume paths are shared. Use per-computer staging folders and ask for the vault path on each computer.
- If the same knowledge vault syncs across computers, prefer keeping import records with the vault or copying the staging state deliberately; otherwise another computer may not know what was already imported.

## Runtime Confirmation Rules

Ask the user before unstable or user-specific choices:

- First use: where the neutral staging folder should live, unless default `~/Documents/Codex-Chat-Sync` is acceptable.
- First use on a new computer: whether to use the detected Codex home and staging folder.
- Whether this run should only pull Codex or also handle a ChatGPT export zip.
- Whether to include the currently active Codex conversation. If the user is running the sync from an active working thread, that thread may keep changing while the script runs.
- Whether to import the pulled batch into a knowledge vault now.
- The knowledge vault path. Do not infer it from any local example path or from the current user's machine.
- The target folder inside the vault. If it looks like a Karpathy Wiki-style vault, suggest `<vault>/00 Notes/00 Inbox 收件箱/AI聊天记录`, but still ask for confirmation.
- Copy versus move. Default to copy.
- Whether to re-import a batch that is already marked imported.

## Output Policy

For routine syncs, keep the final answer short:

- "本次新增/更新多少条"
- "暂存批次放在哪里"
- "是否已导入知识库；如果导入，导入到了哪里"
- "用户怎么验证"

When GitHub/tool recommendations are relevant, read `references/github-research.md`.
