# Second Brain Chat Sync Skill

A Codex skill for pulling new or updated AI chat records into a neutral staging folder before optionally importing confirmed batches into a Markdown knowledge vault.

It is designed for weekly or ad-hoc reviews where you want to reuse AI conversations without duplicating previously handled chats.

## What It Does

- Pulls local Codex session records from `~/.codex/sessions` and `~/.codex/archived_sessions`.
- Converts pulled Codex conversations into Markdown.
- Stores batches first in a neutral staging folder, defaulting to `~/Documents/Codex-Chat-Sync`.
- Keeps pull/import state so repeated runs only include new or updated conversations.
- Detects Karpathy Wiki-style vault folders and suggests a target such as `00 Notes/00 Inbox 收件箱/AI聊天记录`.
- Requires explicit user confirmation before importing a batch into any knowledge vault.

## What It Does Not Do

- It does not directly download ChatGPT account history. ChatGPT history still requires the official export zip from the user's account.
- It does not import into a vault automatically.
- It does not copy auth files, cookies, API keys, browser profiles, or secrets.
- It does not install Node, sqlite3, or other dependencies without user confirmation.

## Install

Clone this repository and copy the skill folder into your Codex skills directory:

```bash
mkdir -p ~/.codex/skills
cp -R second-brain-chat-sync ~/.codex/skills/
```

Then start a new Codex thread and ask:

```text
用 $second-brain-chat-sync 帮我下载 Codex 的聊天记录，先放暂存区。
```

## Commands

Run environment check first on every computer:

```bash
node ~/.codex/skills/second-brain-chat-sync/scripts/codex_second_brain_sync.mjs environment-check
```

Pull new or updated Codex conversations into staging:

```bash
node ~/.codex/skills/second-brain-chat-sync/scripts/codex_second_brain_sync.mjs pull-codex
```

Inspect a confirmed vault path:

```bash
node ~/.codex/skills/second-brain-chat-sync/scripts/codex_second_brain_sync.mjs suggest-target --vault "/path/to/vault"
```

Import the latest pulled batch after user confirmation:

```bash
node ~/.codex/skills/second-brain-chat-sync/scripts/codex_second_brain_sync.mjs import-batch --vault "/path/to/vault" --use-default-target
```

## Requirements

- Node 18+ is required.
- `sqlite3` is optional but recommended. Without it, the script can still parse JSONL logs, but metadata may be less complete.
- Local Codex records must exist under the detected Codex home.

## Status

Alpha. Tested on macOS with local Codex records. Windows/WSL support is designed into the environment check and path handling, but should be verified on the target machine before relying on it for a vault workflow.
