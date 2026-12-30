# Changelog

## 0.1.27

- Restore whole-conversation search on Harness `0.4.0-rc.1` and `0.4.0-rc.2`. Find All reads older messages through `session/events` and keeps `session/page` for earlier hosts. [#45](https://github.com/Ryuu-64/dsh-find-all/issues/45)
- Support Harness `0.3.0-rc.3`, `0.3.0-rc.4` and `0.3.0-rc.5`.
- Show separate messages when conversation history cannot be read or searchable text cannot be prepared.

## 0.1.26

- Add official Harness `0.2.2-rc.1` to the four host peer ranges. Retain all earlier targets, including `0.2.1-rc.2` and both supported `0.3.0` release candidates.
- Exercise cross-workspace filtering, result navigation and Ctrl+F in long histories on both the `0.2.1-rc.2` dialog and the `0.2.2-rc.1` right sidebar.

## 0.1.25

- Support Harness `0.3.0-rc.2` and `0.3.0-rc.1` (included in DSH NEXT `2.0.27-next`) without a version exemption. Keep all previous host targets.
- Restore whole-conversation find on React 19.3.1 and keep the React 18 renderer for earlier hosts.
- Locate file and folder labels even when Chat shows the original mention while checking the path or when the path is missing.
- Read cross-workspace titles and excerpts at the same observation cursor with the new SessionData API.

## 0.1.24

- Filter full-text search by workspace and archive status. Combine a specific workspace or Ungrouped with unarchived, archived-only, or all conversations, and use Titles only when needed.
- Match the DSH workspace view’s archive menu, with its native menu styling, icons, and selected-state checkmarks.
- Open full-text search with `⌘⇧,` on macOS or `Ctrl+Shift+,` on Windows and Linux.

## 0.1.23

- Fix in-conversation Find shortcuts on non-Latin keyboard layouts by matching physical key positions. [#42](https://github.com/Ryuu-64/dsh-find-all/issues/42)

## 0.1.22

- Keep Search open and in place when switching conversations from the results. The selection updates as soon as the destination sidebar is ready.
- Show a single full-text search entry wherever the right sidebar is available, with the search dialog available elsewhere.
- Keep DSH's More actions menu above the in-conversation find bar and its options.
- Improve the English and Chinese installation guides and package listing.

## 0.1.21

- Open full-text conversation search in the DSH right sidebar. The query, filters, loaded results, and list position stay available while switching conversations.
- Select a result title to open a conversation or its excerpt to jump to the exact saved match, including matches in older history.
- Keep the dialog available on hosts and pages without a compatible right sidebar.

## 0.1.20

- Support DSH `0.2.2-rc.5` while retaining the existing supported releases.

## 0.1.19

- Follow the DSH interface language in the in-conversation find bar, search options, and full-text search. Switching languages preserves the query and results.
- Add an optional full-text search binding in DSH’s Keyboard shortcuts settings.

## 0.1.18

- Fix whole-conversation searches that reported incomplete results after reading job registration or settlement records. [#39](https://github.com/Ryuu-64/dsh-find-all/issues/39)
- Add a setting to hide the sidebar search button. When hidden, open full-text conversation search from the plugin details or the conversation find menu. [#40](https://github.com/Ryuu-64/dsh-find-all/issues/40)

## 0.1.17

- Use the English README as the default npm description; retain the Chinese guide in `docs/` and update the DSH Chinese detail path.
- Add the full npm package identity and unversioned package link to both guides, and refresh the package description.
- Correct current compatibility documentation to reflect the already published DSH `0.2.2-rc.3` support.

## 0.1.16

- Support DSH `0.2.2-rc.3` and native plugin updates.
- Add full-text search defaults in the native plugin configuration form.
- Preserve history jumps during DSH pagination.
- Refresh English and Simplified Chinese usage guides and keep development artifacts outside the repository.

## 0.1.15

- Based on `0.1.14`, with unchanged search logic; the generated bundle only updates its embedded version metadata.
- Add exact DSH `0.2.1-rc.3` to all four existing peer requirements, retaining previous versions and excluding future releases. Search logic is unchanged; the generated bundle only updates its embedded version metadata.
- Verify 0.1.15 installation and HTTP on exact rc.3. Native dot Linux Web search/highlighting, history paging, archive/restore, masked projections, lifecycle, and light/dark theme smoke passed on the patched 0.1.14 candidate with equivalent search logic. All 198 checks and release-artifact checks pass. Electron/Tauri and other host versions were not rerun.
- Add declaration checks and a modern real-host acceptance harness; see `docs/rc3-review.md` for actual results and unverified boundaries.

## 0.1.14

- Fix modern whole-conversation user-text projection using official evaluator semantics and historical facts, with default secret masks and explicit partial coverage for unsupported content.
- Invalidate stale projections and revalidate actual message ranges before navigation/highlighting; preserve the legacy projection path.
- Add official DSH `0.2.1-rc.2` to all four DSH peer ranges so normal installation succeeds without a version exemption, while retaining every previously admitted host version.
- Record isolated Web verification on `0.2.0-rc.2` and `0.2.1-rc.2`, plus packaged Windows Desktop `0.2.1-rc.2` acceptance reported in PR #36. Installer/registry integration and older Desktop hosts were not tested.

## 0.1.13

- Match DSH floating-panel chrome with a compact, title-free move surface instead of a separate six-dot button. Drag empty chrome without intercepting the search field or actions; keep arrow-key movement, Home reset, focus-ring tokens, and aligned status text.
- Refresh the README with clearer installation, usage, troubleshooting, and real UI screenshots for both current-conversation and cross-conversation search.

## 0.1.12

- Add opt-in archived conversation search with explicit Unarchive and open actions, current-state verification, and cancelled navigation when the search changes.

- Name the independent entry “对话全文搜索” / “Full-text conversation search”, and clarify title/body matching in the input while retaining the title-only filter.

- Keep conversation search compact with the native headless Modal, an input-first header, stable search controls, independently scrolling two-line results, and a quiet completed-result count.

- Search ordinary unarchived conversations by title and saved user/assistant body text by default, using public immutable Host reads even with the official default FTS provider disabled.
- Match Chinese short substrings, English and literal code with the same Unicode case-insensitive rule as in-conversation find; return real snippets and original-text highlight ranges.
- Add title-only mode, bounded conversation batches, explicit continuation and progress, cancellation, and partial/read-failure states without allowing title matches to displace body results.
- Preserve query and results when opening a conversation and returning. Keep the current-conversation find handoff without claiming an exact snippet-to-message jump.
- Keep compaction-era append transcript text, exclude model-only replacements and superseded assistant retries, and avoid a persistent second index or body-bearing diagnostics.

## 0.1.11

- Match the Host’s filled three-dot options icon and show readable idle, searching, empty, and incomplete count states; only available results open match-number navigation.

- Show the running plugin version and a manual public-npm latest check in search options, with bounded requests, explicit failure states, and update instructions. No automatic installation or restart.

- Add a localized About dialog using the Host Modal, with the author, explicit QQ-group copying, project links, upstream credits, and license notices.

- Add a fixed GitHub feedback link next to diagnostic copying, with public-submission guidance and no automatic data transfer.
- Let the result count temporarily edit a match number, with strict bounds, Enter-only navigation, accessible keyboard controls, and cancellation when result identities change.

- Search the current session through a fixed durable cursor, checking continuous event coverage instead of loading the entire Chat DOM.
- Keep query scans separate from history reads, show cutoff and partial states, and retain loaded-only search when the full-history capability is unavailable.
- Project text with the Host renderer and resolve matches to exact original-Chat message blocks on demand. Keep saved-but-unrendered fields explicit, and isolate image descriptions and live-tail counts.
- Preserve keyboard navigation, movable find controls and return-to-reading-position behavior.

## 0.1.10

- Keep the find bar below the conversation header and allow moving it within the conversation body with a drag handle or directional buttons.
- Preserve its manual position while the same conversation stays open, with a control to restore the default position; reset it when the bar reopens or the conversation changes.
- Constrain the bar to the available conversation area as the window, sidebar or input area changes, and reduce unused space in its default layout.
- Keep the current search match clear of the find bar, including matches in nested scrolling areas and when navigation feedback expands the bar.

The supported host-version list and return-to-reading-position behavior are unchanged.

## 0.1.9

- Reveal host-owned `hidden="until-found"` content before scrolling to a search match, instead of treating its layout geometry as proof that the match is visible.
- Wait for concealed matches to become visible before marking navigation as successful.

The supported host-version list is unchanged.

## 0.1.8

- Keep Ctrl+F and the header search button bound to the current main conversation across sidebar focus changes and main-view navigation.
- Add a return-to-reading-position control that restores a saved passage after navigating search results, with visible feedback when the host cannot restore it.
- Improve match navigation feedback and align the find bar with the conversation's layout and theme.
- Reveal retained, collapsed result content through the host's disclosure controls when navigating to a match; explain when it cannot be displayed.
- Exclude message-action controls from conversation search results.

The supported host-version list is unchanged. Returning to a saved passage depends on the host retaining and displaying that content; if restoration fails, the find bar remains available for retry.

## 0.1.7

- Use the host-native icon button for the conversation search entry, including theme, hover and keyboard-focus styles.
- Clarify that search covers loaded conversation content and can continue loading available earlier history; status text no longer implies complete history when the host cannot provide it.
- Retain the current match during history loading when its identity can still be verified.

The runtime code is unchanged from the accepted PR #17 merge (`f945fb9ccd581c808bc7f50128c3a7d7d2fca6da`). The existing 195 checks, release-artifact verification and RC2 Web acceptance passed; the user also confirmed their real-device test passed before this release. The exact supported host-version list is unchanged.

## 0.1.6

Fix text matching, history feedback and search state after the 0.1.5 compatibility release.

- Match phrases across inline text and syntax-highlighting spans within one text block, while keeping separate messages, block elements, `<br>` elements and excluded content apart.
- Preserve original UTF-16 offsets during case-insensitive Unicode matching, so characters such as `İ` no longer shift later highlights. Matching remains literal, without locale-specific folding or normalization.
- Report “已搜索当前可用历史” when the host stops offering earlier pages. Recheck readiness and the final results before showing that status; it does not guarantee that the host's history is complete.
- Keep the last query in the active plugin instance so reopening the bar can restore it. A valid new text selection takes priority; disabling the plugin, refreshing or restarting clears the query.
- Preserve a verifiable current match when history is prepended or the page rescans, without scrolling automatically. Restore it across replaced text nodes only when the original block text is unchanged; otherwise clamp the previous result index. A new query or conversation selects the first result.
- Add regression coverage for observer cleanup, conversation and embedded-panel isolation, cross-node text matching, history feedback, query retention and stable selection.

The supported host-version list is unchanged. This patch does not add new Web or Desktop host-matrix acceptance evidence; the 0.1.5 compatibility notes and their documented limits still apply.

## 0.1.5

Fix compatibility with newer DSH hosts while preserving the existing find controls and matching behavior.

- Use the official session header slot and session identity instead of the removed global current-session field. Ambiguous, unsupported or stale conversation targets fail closed; highlights, paging and listeners stay scoped and are cleaned up with the host lifecycle.
- Retain all previously admitted published runtimes and include the two tested 0.2 release candidates through an exact ten-version peer list. No version exemption or future-version guarantee is added.
- Document the legacy Desktop plugin-manager UI installation route, alongside the current bundled CLI route.

[Acceptance run 36998700597](https://github.com/Ryuu-64/dsh-find-all/actions/runs/36998700597) completed the plugin business checks on ten Web runtimes and three official Windows Desktop builds. The unavailable historical Desktop builds remain unverified. Host startup and shutdown errors also occurred without the plugin and remain recorded as an overall CI failure; this release does not claim to fix those host errors. See the README for the accepted version and installation boundaries.


## 0.1.4

Documentation only: no code, no bundle, no behavior changed — `lib/` is untouched, so 0.1.4
behaves exactly like 0.1.3.

0.1.3 fixed the README but sent it with a link to `CONTRIBUTING.md`, a file that same release had
just added. That file has now been deleted (see below), which would have left the published README
pointing at nothing. npm serves the README carried by the latest release, so correcting the link
on the package page means publishing again — that is the only reason this version exists.

### Removed

- **`CONTRIBUTING.md` deleted, in the repository and in the published package.** It was written as
  a chronological account of what changed rather than a document with a point of view: the
  registration-id section worked through the 0.1.0 post-mortem before saying what to do about it,
  and the structure, commands, and version-number sections restated the commit history. Nothing in
  it was needed to use the plugin.
- One item in it was not recoverable from anywhere else and is gone with the file: that a
  `failed to import loader entry <id> … loaded without registering` banner means the client
  bundle registered under the wrong id, and is not a DSH version incompatibility. It stays
  reachable in git history, and `scripts/check-client-registration.mjs` still fails the build on
  the underlying defect.

### Fixed

- `README.md` no longer links to the deleted file.

## 0.1.3

Documentation only: no code, no bundle, no behavior changed. Published so the README on the npm
package page is the user-facing one — npm serves the README carried by the latest release.

### Changed

- **`README.md` is now written for users.** It had been carrying maintainer material: internal
  session-service calls, the tarball install for when publishing is blocked, the 0.1.0
  registration post-mortem, the derived-literal warning for future forkers, and the test
  commands. A user opening the page had to work out which parts applied to them. The README now
  answers what the plugin does, how to install it, the keyboard reference, known limitations, and
  how to uninstall.

### Added

- **`CONTRIBUTING.md`** takes that material rather than dropping it, plus a note on why release
  coordinates cannot be reused (the reason 0.1.1 became 0.1.2). It is not in `package.json`'s
  `files` whitelist, so npm users do not receive it.

### Fixed

- `scripts/install-local.mjs` told the operator to move to the registry "once 0.1.1 is published",
  a version that can never exist. It now refers to the installed version generically.

## 0.1.2

Nothing about the code changed — this release exists only because **0.1.1 can never be
published**. The publish that produced `+ @ryuu-64/dsh-find-all@0.1.1` left the version in npm's
staging area rather than on the registry, and the registry refuses to reuse the coordinate:

```text
409 Cannot publish over previously staged version "0.1.1"
409 Cannot stage previously published version "0.1.1"
```

That is expected, not a bug: registry data is immutable, and *"if you've ever published a package
called bob at version 1.1.0, no other package can ever be published with that name at that
version. This is true even if that package is unpublished"* ([npm Unpublish
Policy](https://docs.npmjs.com/policies/unpublish)). The 0.1.1 tarball never became reachable
(`/0.1.1` → 404, its tarball → 404), so the fix is republished unchanged as 0.1.2.

The 0.1.1 section below still describes this release's content: same bundle, same fix, byte for
byte.

## 0.1.1

### Fixed

- **The client bundle now registers under the package name.** `lib/client.js` called
  `window.__ModuleLoader__.load({ id: "dsh-find-all", ... })` — the unscoped name — while the
  package is `@ryuu-64/dsh-find-all`. The host composes the boot-graph row id from the package
  name (`ClientModuleRegistry.reconcilePackage`), and `ClientModuleSystem.arrive()` rejects the
  row when the executed bundle did not register a factory under exactly that key, so the plugin
  loaded and then failed with:

  ```text
  failed to import loader entry <id>: client-modules: bundle /plugins/??...&rev=... 
  loaded without registering "@ryuu-64/dsh-find-all" via __ModuleLoader__.load
  ```

  The GUI surfaced this as "Failed to load plugins / 部分插件加载失败", which reads like a DSH
  version incompatibility; it was not.

  Introduced by the 0.1.0 fork, which renamed every other `dsh-find-bar` identifier to
  `dsh-find-all` but left the registration id unscoped. `id` is now `"@ryuu-64/dsh-find-all"`.

### Added

- `scripts/check-client-registration.mjs` (wired into `npm run check`): reads the expected id from
  `package.json` and fails with a `file:line` diagnostic when the bundle registers anything else,
  so the drift cannot come back unnoticed. It takes an optional package root, so it can inspect a
  registry tarball or an installed profile instead of only this checkout.
- `npm run verify:release`: packs the artifact `npm publish` would upload and checks the id inside
  that tarball. This is the check that would have caught 0.1.0 before it reached the registry.
- `npm run deploy:profile`: installs a published release into a DSH profile and refuses to finish
  until the installed bundle is byte-identical to the registry artifact and registers correctly.
  Rolls the profile manifests back on any failure.
- Tests for the registration check itself (`test/client-registration-check.test.mjs`): they run it
  against a mutated copy, which is how the check was caught silently falling back to the checkout
  and reporting the defective registry 0.1.0 as clean.
- `test/bundle-registration.test.mjs`: the invariant as a test, with the expected value read
  from `package.json` rather than hardcoded.
- README section on the "Failed to load plugins" symptom, why it is not a DSH version problem, and
  the fork re-scope hazard behind it.

## 0.1.0

Initial release: a Ctrl+F find bar that searches the whole conversation, forked from
[`secyborg/dsh-find-bar`](https://github.com/secyborg/dsh-find-bar) (MIT).
