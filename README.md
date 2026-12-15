# dsh-find-all for DeepSeek Harness

English | [简体中文](https://github.com/Ryuu-64/dsh-find-all/blob/main/docs/README.zh-CN.md)

npm: [@ryuu-64/dsh-find-all](https://www.npmjs.com/package/@ryuu-64/dsh-find-all) · Maintained by [Ryuu-64](https://github.com/Ryuu-64). · [Plugin page](https://www.ryuu64.top/dsh/en/dsh-find-all/)

[![dshq 99 clean](https://raw.githubusercontent.com/Ryuu-64/dsh-find-all/main/.dshq/badge.svg)](https://github.com/Ryuu-64/dsh-find-all/actions/workflows/dshq.yml)

Search saved conversation titles and messages across DeepSeek Harness workspaces from the right sidebar. Select an excerpt to jump to the original message. Use **⌘F / Ctrl+F** to search the current chat.

## Preview

Search for `DOMAIN` across workspaces and browse the matching conversations from the right sidebar.

![DSH showing the conversation beside right-sidebar search results for DOMAIN from two workspaces](https://raw.githubusercontent.com/Ryuu-64/dsh-find-all/main/docs/screenshots/conversation-search.png)

## Install

**Desktop**

```sh
dsh plugin --profile desktop add @ryuu-64/dsh-find-all
```

**Web**

```sh
dsh plugin --profile web add @ryuu-64/dsh-find-all
```

Find All `0.1.26` adds Harness `0.2.2-rc.1` without a version exemption. Click a result excerpt in the right sidebar to jump to the matching message. On `0.2.1-rc.2`, select a result in the search dialog, then press Enter in Find to navigate the conversation. All earlier targets remain supported, including `0.2.2-rc.5`, `0.3.0-rc.1` (DSH NEXT `2.0.27-next`) and `0.3.0-rc.2`. See the [compatibility notes](https://github.com/Ryuu-64/dsh-find-all/blob/main/docs/compatibility.md).

Until `0.1.26` is published, run `npm pack` from this checkout and replace the package name in the install command with `./ryuu-64-dsh-find-all-0.1.26.tgz`.

Remove an installed `dsh-find-bar` first to avoid a shortcut conflict.

## Go from search results to the message

1. Open **Search** from the right sidebar tools, then enter `DOMAIN`. Results show titles, workspaces, and message excerpts.
2. Select a title to open a conversation, or select its excerpt to jump to that match. In the side-by-side layout, Search stays open in place and keeps your query, filters, and list position.
3. In a narrow window, selecting a result collapses the fullscreen sidebar so you can read the conversation. Reopen Search to continue browsing.

When the right sidebar is unavailable, open **Full-text conversation search** from the left sidebar. It opens in a dialog. A result passes its query to in-conversation find, and **Back to search results** restores the list position.

If the conversation is already open, press `⌘F / Ctrl+F`. Use `Enter` or `Shift+Enter` to move between matches and `Esc` to close the find bar.

On Desktop and Web, press **Ctrl+Shift+,** on Windows or Linux, or **⌘+Shift+,** on macOS, to open full-text conversation search and focus the search field. You can change the binding for **Full-text conversation search** in DSH’s **Keyboard shortcuts** settings.

## Search options and limits

- **Across workspaces**, choose a workspace or **Ungrouped** and combine it with an archive status. Use **Titles only** to search conversation titles. Select **Load more results** if the search has more conversations to scan. Use **Unarchive** on an archived result to restore it. Press `Enter` in the search field to rerun the search after conversations change.
- **In the current conversation**, the default search includes user messages and assistant replies. Open `⋯` to choose **Whole conversation** or **Loaded content**, or add content types such as reasoning and tool calls. Use **Loaded content** when whole-conversation search is unavailable.
- To **save search defaults**, open Find All under **Plugins** in the sidebar and select **Configure** on its component row. Set **Search titles only by default** and **Include archived conversations by default** for the current profile. Your choices apply the next time you open full-text search.

![Chinese find bar menu showing Whole conversation, Loaded content, and the available content types](https://raw.githubusercontent.com/Ryuu-64/dsh-find-all/main/docs/screenshots/find-options.png)

<a id="更新" name="更新"></a>

### Updating

In the find bar, open `⋯` and select **Manage plugin in DSH**. If **Versions** appears in the plugin details, select **Check again** to see compatible updates.

### What gets searched and where

- Cross-conversation search covers ordinary conversations on the connected DSH server. It searches saved user messages and completed assistant text as case-insensitive literal text in the original Markdown. Reasoning, tools, subagent conversations, attachments, and text inside images are outside its scope.
- Long histories can take time to scan. The results tell you when a scan is incomplete or some conversations could not be read. In-conversation find shows up to 5,000 matches.
- Search is read-only and keeps queries and messages within DSH. For cross-conversation search, the DSH server scans the messages and sends matching excerpts and conversation details to the browser. Whole-conversation find reads the history of the current conversation in the browser.

## Feedback and documentation

[Report an issue on GitHub](https://github.com/Ryuu-64/dsh-find-all/issues/new) with steps to reproduce the problem and any relevant screenshots. You can use `⋯` → **Copy diagnostics** to include troubleshooting details. Keep API keys and private conversations out of public issues.

The QQ group is **1129212995**. For search behavior, see **Search help** in the results. For supported versions and tested platforms, see the [compatibility notes](https://github.com/Ryuu-64/dsh-find-all/blob/main/docs/compatibility.md).

## Credits

Maintained by [Ryuu-64](https://github.com/Ryuu-64). Based on [secyborg/dsh-find-bar](https://github.com/secyborg/dsh-find-bar), with thanks to secyborg for the original plugin.

[MIT License](https://github.com/Ryuu-64/dsh-find-all/blob/main/LICENSE). Copyright (c) 2026 secyborg / Copyright (c) 2026 Ryuu-64.
See the [upstream README (Chinese)](https://github.com/Ryuu-64/dsh-find-all/blob/main/docs/upstream-readme.md) and [notices and credits](https://github.com/Ryuu-64/dsh-find-all/blob/main/NOTICE.md).
