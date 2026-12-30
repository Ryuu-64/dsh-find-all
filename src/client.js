/*! dsh-find-all. Copyright (c) 2026 secyborg; Copyright (c) 2026 Ryuu-64. MIT.
 * Forked from secyborg/dsh-find-bar ce7eb75efe94d768127c5977c649ecd950a9356c. See LICENSE and NOTICE.md. */
import { installConversationSearch } from "./conversation-search.js";
import { installClientLocale } from "./locale.js";
import { createHistoryRevisionTracker } from "./history-revision.js";
import { createHistoryReader, historyPageMethod } from "./history.js";
import { createProjector, collectProjectedBlocks, rangeForBlock, mapProjectedDocument } from "./projection.js";
import { createUserProjectionBinding } from "./user-projection-binding.js";
import { createSearchContentService, SEARCH_CONTENT_SERVICE } from "./search-content.js";
import { projectAnchor } from "./search-anchor.js";

var BAR_ID = "dsh-find-all-root";
		var HL_ALL = "dsh-find-all-hit";
		var HL_CUR = "dsh-find-all-cur";
		var HL_CROSS = "dsh-find-all-cross-result";
		var MAX_MATCHES = 5000;
		var CONTENT_TYPES = ["user", "assistant", "assistant-rich", "reasoning", "tool", "subagent", "context"];
		var DEFAULT_CONTENT_TYPES = { user: true, assistant: true, "assistant-rich": true, reasoning: false, tool: false, subagent: false, context: false };
		/** Safety cap on paged-in history: 400 pages x 50 messages. */
		var MAX_PAGES = 400;
		/** How long one page may take before the pager gives up on it. */
		var PAGE_SETTLE_MS = 5000;
		var PAGE_POLL_MS = 150;
		/** How often the open bar notices that the user switched session. */
		var SESSION_POLL_MS = 600;
		var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1 };
		// Structural boundaries, not a computed-style visibility policy. In
		// particular, host message divs and code-content/toolbars stay separate.
		var BLOCK_TAGS = {
			ADDRESS: 1, ARTICLE: 1, ASIDE: 1, BLOCKQUOTE: 1, DD: 1, DETAILS: 1,
			DIALOG: 1, DIV: 1, DL: 1, DT: 1, FIELDSET: 1, FIGCAPTION: 1, FIGURE: 1,
			FOOTER: 1, FORM: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
			HEADER: 1, HR: 1, LI: 1, MAIN: 1, NAV: 1, OL: 1, P: 1, PRE: 1,
			SECTION: 1, SUMMARY: 1, TABLE: 1, TBODY: 1, TD: 1, TFOOT: 1,
			TH: 1, THEAD: 1, TR: 1, UL: 1
		};

		const FIND_LOCALE = "dsh-find-all.find";
		const zh = {
			updateGuideHref: "https://github.com/Ryuu-64/dsh-find-all/blob/main/docs/README.zh-CN.md#更新",
			searchReturn: "返回搜索结果",
			searchConversations: "对话全文搜索",
			notVisible: "已找到结果，但它没有显示在对话正文中。",
			imageDescription: "在图片说明中找到结果，但无法在正文中高亮。",
			partiallyVisible: "已找到结果，但这部分内容未在对话中完整显示。",
			historyUnavailable: "无法读取会话历史。请切换到“已加载内容”。",
			projectionUnavailable: "无法生成完整会话的可搜索文本。请切换到“已加载内容”。",
			liveCount: "当前正在生成的回复中另有 {n} 个匹配。",
			maskedCount: "全文计数使用默认遮挡文字；展开只改变当前消息显示。",
			historyTruncated: "部分内容没有完整保存，搜索结果可能不完整。",
			chooseLoaded: "无法搜索完整对话，请选择“已加载内容”。",
			sourceChanged: "此消息的显示已变化，原高亮已清除；全文计数仍按默认显示计算。",
			crossFinding: "正在此对话内查找。",
			crossNoMatch: "此会话的当前搜索范围内未找到该关键词；跨对话匹配规则可能不同。可返回搜索结果。",
			placeholder: "在此会话中查找…",
			prev: "上一个匹配",
			next: "下一个匹配",
			close: "关闭查找",
			findTitle: "当前对话查找", move: "拖动查找栏空白处移动；方向键移动；Home 恢复默认位置", resetPosition: "恢复默认位置",
			cap: "仅显示前 {n} 处匹配",
			resultCount: "{n} 个结果",
            countReady: "待输入", countSearching: "搜索中", countEmpty: "无结果", countIncomplete: "未完成", countUnavailable: "不可用",
            jumpNumber: "跳转到结果序号", jumpRange: "输入 1–{n} 的整数；Enter 跳转，Esc 取消。", jumpInvalid: "请输入 1–{n} 的整数。",
			contentButton: "搜索选项",
			scopeLegend: "搜索范围",
			refreshHistory: "重新读取最新会话历史",
			copyDiagnostics: "复制诊断信息", copyingDiagnostics: "正在复制…", copiedDiagnostics: "诊断信息已复制，可粘贴到“反馈问题”中", copyDiagnosticsFailed: "复制失败，请重试",
			currentVersion: "当前版本", openPlugin: "在 DSH 中管理插件", updateGuide: "查看更新说明",
            about: "关于", aboutUnavailable: "当前宿主无法显示关于对话框", aboutClose: "关闭关于", aboutDescription: "在 DSH Desktop 中搜索当前会话的已保存历史，并跳转到原聊天位置。",
            aboutAuthor: "作者", aboutSupport: "支持与交流", aboutRepository: "源码与说明", aboutGroup: "QQ 交流群", aboutCopy: "复制群号", aboutCopying: "正在复制…", aboutCopied: "群号已复制", aboutCopyFailed: "复制失败，请手动复制群号", aboutCredits: "致谢与许可", aboutUpstream: "基于 secyborg/dsh-find-bar 开发，感谢 secyborg 提供原始查找功能。", aboutNotices: "完整致谢与第三方许可",
            feedbackIssue: "反馈问题（GitHub）", feedbackPrivacy: "需 GitHub 账号；提交后公开。请粘贴诊断信息并说明复现步骤。",
			refreshUnavailable: "完整会话范围下可重新读取历史",
			contentButtonLabel: "搜索选项；{scope}；已选择 {n} 种内容{changed}",
			optionsChanged: "；已修改默认设置",
			contentLegend: "选择要搜索的内容类型",
			contentReset: "恢复默认内容类型",
			"contentType.user": "用户发送的消息", "contentType.assistant": "助手最终回复", "contentType.assistant-rich": "最终回复中的代码、链接、引用和列表", "contentType.reasoning": "思考过程", "contentType.tool": "工具调用和工具结果", "contentType.subagent": "子代理原始回传", "contentType.context": "注入上下文",
			scopeWhole: "完整会话",
			scopePage: "已加载内容",
			loading: "正在搜索完整对话…",
			available: "部分历史内容无法读取，搜索结果可能不完整。",
			capped: "历史内容较多，搜索结果可能不完整。",
			stopTip: "点击停止加载",
			noService: "暂时无法搜索完整对话，已显示当前找到的结果。",
			noTarget: "当前主会话没有可搜索的聊天正文",
			noRoot: "当前会话的搜索范围不可用",
			incomplete: "搜索未完成，已显示当前找到的结果。",
			find: "查找会话",
			returnPosition: "返回搜索前位置", returning: "正在返回…", returned: "已返回搜索前位置",
			returnAvailable: "已跳到匹配；可返回搜索前位置",
			matchRevealFailed: "已找到匹配，但宿主未能展开并显示它。可手动展开后重试。",
			jumpHint: "找到 {n} 个结果；按 Enter 或向下跳到第一个，按向上跳到最后一个。",
			originUnavailable: "未能记录当前阅读位置；仍可查找，但无法返回",
			returnCancelled: "已取消返回", returnFailed: "未能返回原位置。",
			return_removed: "原内容已不再可用。", return_render: "原内容已加载，但宿主未能显示原段落。可展开原内容后重试。",
			return_unavailable: "宿主无法提供所需内容或定位能力。", return_capped: "已达到历史加载上限，可重试。",
			return_stalled: "等待内容时没有进展，可重试。", return_error: "读取原内容失败，可重试。",
			return_position: "宿主未保持原段落可见。可先在正文内滚动，再重试。"
		};
		const en = {
			updateGuideHref: "https://github.com/Ryuu-64/dsh-find-all#updating",
			searchReturn: "Back to search results",
			searchConversations: "Full-text conversation search",
			notVisible: "A result was found, but it is not shown in the conversation.",
			imageDescription: "A result was found in an image description, but it cannot be highlighted in the conversation.",
			partiallyVisible: "A result was found, but this content is not fully shown in the conversation.",
			historyUnavailable: "Cannot read conversation history. Switch to Loaded content.",
			projectionUnavailable: "Cannot prepare searchable text for the whole conversation. Switch to Loaded content.",
			liveCount: "The reply being generated contains {n} additional matches.",
			maskedCount: "Whole-history counts use default masked text; revealing changes only the displayed message.",
			historyTruncated: "Some content was not saved in full, so results may be incomplete.",
			chooseLoaded: "The whole conversation cannot be searched. Choose “Loaded content”.",
			sourceChanged: "This message display changed; its highlight was cleared. Whole-history counts still use the default display.",
			crossFinding: "Finding in this conversation.",
			crossNoMatch: "No match in this conversation’s current search scope. Cross-conversation matching differs; you can return to the results.",
			placeholder: "Find in this conversation…",
			prev: "Previous match",
			next: "Next match",
			close: "Close find",
			findTitle: "Find in conversation", move: "Drag empty space in the find bar to move it; use arrow keys to move and Home to reset", resetPosition: "Reset position",
			cap: "Showing only the first {n} matches",
			resultCount: "{n} results",
            countReady: "Type to find", countSearching: "Searching", countEmpty: "No results", countIncomplete: "Incomplete", countUnavailable: "Unavailable",
            jumpNumber: "Go to match number", jumpRange: "Enter an integer from 1 to {n}; Enter to jump, Escape to cancel.", jumpInvalid: "Enter an integer from 1 to {n}.",
			contentButton: "Search options",
			scopeLegend: "Search scope",
			refreshHistory: "Refresh saved history",
			copyDiagnostics: "Copy diagnostics", copyingDiagnostics: "Copying…", copiedDiagnostics: "Diagnostics copied. Paste them into Report an issue", copyDiagnosticsFailed: "Copy failed. Try again",
			currentVersion: "Current version", openPlugin: "Manage plugin in DSH", updateGuide: "View update instructions",
            about: "About", aboutUnavailable: "This host cannot display the About dialog", aboutClose: "Close About", aboutDescription: "Search the current conversation’s saved history in DSH Desktop and jump to the original messages.",
            aboutAuthor: "Author", aboutSupport: "Support and community", aboutRepository: "Source and documentation", aboutGroup: "QQ group", aboutCopy: "Copy group number", aboutCopying: "Copying…", aboutCopied: "Group number copied", aboutCopyFailed: "Copy failed. Copy the group number manually", aboutCredits: "Credits and license", aboutUpstream: "Based on secyborg/dsh-find-bar. Thanks to secyborg for the original find functionality.", aboutNotices: "Full credits and third-party licenses",
            feedbackIssue: "Report an issue (GitHub)", feedbackPrivacy: "GitHub account required; submitted issues are public. Paste diagnostics and describe the steps to reproduce.",
			refreshUnavailable: "Refresh is available for Whole conversation",
			contentButtonLabel: "Search options; {scope}; {n} content types selected{changed}",
			optionsChanged: "; defaults changed",
			contentLegend: "Choose content types to search",
			contentReset: "Reset content types",
			"contentType.user": "User messages", "contentType.assistant": "Assistant final replies", "contentType.assistant-rich": "Code, links, quotes, and lists in final replies", "contentType.reasoning": "Reasoning", "contentType.tool": "Tool calls and results", "contentType.subagent": "Raw subagent returns", "contentType.context": "Injected context",
			scopeWhole: "Whole conversation",
			scopePage: "Loaded content",
			loading: "Searching the whole conversation…",
			available: "Some history could not be read, so results may be incomplete.",
			capped: "This conversation is long, so results may be incomplete.",
			stopTip: "Click to stop loading",
			noService: "The whole conversation cannot be searched right now. Showing the results found so far.",
			noTarget: "No searchable chat content in the main conversation",
			noRoot: "Search scope unavailable for this conversation",
			incomplete: "Search did not finish. Showing the results found so far.",
			find: "Find in conversation",
			returnPosition: "Return to reading position", returning: "Returning…", returned: "Returned to reading position",
			returnAvailable: "Moved to a match; return to the reading position is available",
			matchRevealFailed: "A match was found, but the host could not reveal and display it. Expand the section and retry.",
			jumpHint: "{n} matches found; Enter or Next goes to the first, Previous goes to the last.",
			originUnavailable: "The current reading position could not be saved; search remains available, but return is unavailable",
			returnCancelled: "Return cancelled", returnFailed: "Could not return to the reading position.",
			return_removed: "The original content is no longer available.", return_render: "The content is loaded, but the host could not display the original passage. Expand it and retry.",
			return_unavailable: "The host cannot provide the required content or positioning capability.", return_capped: "History page limit reached. You can retry.",
			return_stalled: "No progress while waiting for content. You can retry.", return_error: "Loading the original content failed. You can retry.",
			return_position: "The host did not keep the original passage visible. Try scrolling in the conversation, then retrying."
		};

		//#region pure helpers (exported for tests)

		// Literal, locale-independent Unicode simple folding on the ORIGINAL
		// text. RegExp returns UTF-16 offsets, exactly as DOM Range requires.
		// No normalization, full case folding, or transformed-string offsets.
		function findMatches(text, query) {
			if (!query) return [];
			// This is the entire pattern (not interpolated into another regex).
			// Escape regex syntax only; '-' and '/' are literal in this context.
			// Do not require the newer RegExp.escape() API in supported hosts.
			var literal = String(query).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			if (!literal) return [];
			var haystack = String(text);
			var matcher = new RegExp(literal, "giu");
			var out = [];
			var match;
			while (out.length < MAX_MATCHES && (match = matcher.exec(haystack)) !== null) {
				out.push({ start: match.index, end: match.index + match[0].length });
			}
			return out;
		}

		function findIndices(text, query) {
			return findMatches(text, query).map(function (match) { return match.start; });
		}

		function matchesFindShortcut(event, letter) {
			if (event.ctrlKey === event.metaKey || event.altKey || event.getModifierState?.("AltGraph")) return false;
			if (event.keyCode === 229 || event.key === "Dead" || event.key === "Process") return false;
			// DSH shortcuts use physical positions. Only fall back when the event lacks one.
			var uppercase = letter.toUpperCase();
			if (event.code && event.code !== "Unidentified") return event.code === "Key" + uppercase;
			return event.key === letter || event.key === uppercase;
		}

		// Keyboard routing, isolated so tests can drive it with spies.
		function createHandlers(ops) {
			return function onKeydown(event) {
				// Route the inline match editor before global capture-phase shortcuts.
                if (ops.matchNumberKey && ops.matchNumberKey(event)) return;
				// Let actual modals and editors with their own find UI own their keys.
				if (event.defaultPrevented || event.isComposing || (ops.ownsKeys && !ops.ownsKeys(event))) return;
				var key = event.key;
				if (!event.shiftKey && matchesFindShortcut(event, "f")) {
					event.preventDefault();
					event.stopPropagation();
					ops.open(event.target);
					return;
				}
				if (!ops.isOpen()) return;
				if (key === "Escape") {
					event.preventDefault();
					ops.close();
					return;
				}
				var jumpKey = matchesFindShortcut(event, "g") || key === "F3";
				if (jumpKey) {
					event.preventDefault();
					ops.goTo(event.shiftKey ? -1 : 1);
					return;
				}
				if (key === "Enter" && !event.isComposing && ops.isBarInput(event.target)) {
					event.preventDefault();
					ops.goTo(event.shiftKey ? -1 : 1);
				}
			};
		}

		/** Page only while the public host state is ready; false is not completeness.
		 * Dependencies supply cancellable, bounded readiness/load/DOM waits.
		 * @returns { pages, reason } with done, cancelled, capped, stalled, unknown or error.
		 */
		async function runPageIn(opts) {
			var pages = 0;
			function result(reason) { return { pages: pages, reason: reason }; }
			for (;;) {
				if (opts.isCancelled()) return result("cancelled");
				var ready = await opts.waitReady();
				if (opts.isCancelled()) return result("cancelled");
				if (ready.reason) return result(ready.reason);
				if (ready.hasMore === false) return result("done");
				if (pages >= opts.maxPages) return result("capped");
				var before = opts.signature();
				var loaded;
				try { loaded = await opts.loadOlder(); }
				catch (error) { loaded = { reason: "error" }; }
				if (opts.isCancelled()) return result("cancelled");
				ready = await opts.waitReady(!!(loaded && loaded.reason));
				if (opts.isCancelled()) return result("cancelled");
				if (loaded && loaded.reason) return result(loaded.reason);
				if (ready.reason) return result(ready.reason);
				if (loaded && loaded.deferred) continue;
				if (ready.hasMore !== false) await opts.waitChange(before);
				if (opts.isCancelled()) return result("cancelled");
				ready = await opts.waitReady();
				if (opts.isCancelled()) return result("cancelled");
				if (ready.reason) return result(ready.reason);
				var changed = opts.signature() !== before;
				if (changed) {
					pages += 1;
					if (opts.onProgress) opts.onProgress(pages);
				}
				if (opts.isCancelled()) return result("cancelled");
				if (ready.hasMore === false) return result("done");
				if (!changed) return result("stalled");
			}
		}
		//#endregion

		function cssText() {
			return "" +
				"#" + BAR_ID + "{--dsh-find-all-max-width:480px;container:dsh-find-all / inline-size;position:fixed;top:var(--dsh-find-all-bar-top);right:var(--dsh-find-all-bar-right);z-index:1;visibility:hidden;isolation:isolate;box-sizing:border-box;align-items:stretch;gap:4px;padding:6px 8px;display:flex;flex-direction:column;width:min(var(--dsh-find-all-max-width),var(--dsh-find-all-panel-width));max-width:calc(100vw - 16px);max-height:var(--dsh-find-all-max-height);overflow:auto;background:transparent;--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);border:0;border-radius:var(--dsw-radius-md,8px);box-shadow:var(--dsw-elevation-panel,var(--dsw-shadow-lv2))}" +
				"#" + BAR_ID + "[data-positioned]{visibility:visible}" +
				"#" + BAR_ID + ":before,#" + BAR_ID + "-content-panel:before{content:\"\";position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;background:var(--dsw-menu-surface-fill,var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2)));-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter,blur(40px) saturate(150%));backdrop-filter:var(--dsw-menu-backdrop-filter,blur(40px) saturate(150%))}" +
				"#" + BAR_ID + " .move-header{display:flex;align-items:center;gap:4px;min-width:0;min-height:28px;cursor:move}" +
				"#" + BAR_ID + " .move-header:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px;border-radius:var(--dsw-radius-sm,6px)}" +
				"#" + BAR_ID + " .move-grip{flex:none;width:8px;align-self:stretch;touch-action:none;user-select:none}" +
				"#" + BAR_ID + " .move-actions{display:flex;align-items:center;gap:2px;flex:none}" +
				"#" + BAR_ID + "[data-dragging] .move-header{cursor:grabbing}" +
				"#" + BAR_ID + " .controls{display:flex;flex:1;flex-wrap:nowrap;align-items:center;gap:4px;min-width:0}" +
				"#" + BAR_ID + " input.query{box-sizing:border-box;flex:1 1 0;min-width:64px;max-width:100%;width:auto;height:28px;color:var(--dsw-alias-label-primary);font:13px/1 var(--dsw-font-family);background:var(--dsw-alias-bg-base);border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm,6px);outline:none;padding:0 8px}" +
				"#" + BAR_ID + " input.query:focus-visible{border-color:var(--dsw-alias-state-business-primary)}" +
				"#" + BAR_ID + " .count{box-sizing:border-box;flex:0 1 80px;width:80px;min-width:64px;max-width:96px;height:28px;line-height:28px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font:12px/28px var(--dsw-font-family);font-variant-numeric:tabular-nums;text-align:center}" +
				"#" + BAR_ID + " button.count{width:80px;min-width:64px;padding:0 4px;flex:0 1 80px}#" + BAR_ID + " .count[hidden],#" + BAR_ID + " .count-editor[hidden],#" + BAR_ID + " .count-hint[hidden]{display:none}" +
                "#" + BAR_ID + " .count-editor{display:flex;align-items:center;gap:2px;flex:none;color:var(--dsw-alias-label-tertiary);font:12px/1 var(--dsw-font-family);font-variant-numeric:tabular-nums}#" + BAR_ID + " input.count-input{box-sizing:border-box;width:5.5ch;min-width:0;height:28px;padding:0 3px;text-align:right;font:inherit;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l4);border-radius:4px}#" + BAR_ID + " input.count-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}#" + BAR_ID + " input.count-input[aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary,#c33)}" +
				"#" + BAR_ID + " .count-hint{padding:2px 8px 0;color:var(--dsw-alias-label-secondary);font:12px/1.5 var(--dsw-font-family);overflow-wrap:anywhere}#" + BAR_ID + " .count-hint[data-error]{color:var(--dsw-alias-state-error-primary,#c33)}" +
				"#" + BAR_ID + " .status{box-sizing:border-box;width:100%;padding:2px 8px 4px;color:var(--dsw-alias-label-tertiary);font:12px/1.5 var(--dsw-font-family);text-align:left;white-space:normal;overflow-wrap:anywhere}" +
				"#" + BAR_ID + " .status:empty{display:none}" +
				"#" + BAR_ID + " .status[data-busy]{cursor:pointer;color:var(--dsw-alias-state-business-primary)}" +
				"#" + BAR_ID + " .navigation-controls{display:flex;align-items:center;gap:4px;flex:none}" +
				"#" + BAR_ID + " .content-filter{position:relative;width:28px;padding:0}" +
				"#" + BAR_ID + " .content-filter[aria-expanded=true]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-button-ghost-active-fill,var(--dsw-alias-interactive-bg-hover))}" +
				"#" + BAR_ID + " .content-filter[aria-expanded=true]:hover{background:var(--dsw-alias-button-ghost-active-hover,var(--dsw-alias-interactive-bg-active))}" +
				"#" + BAR_ID + " .content-filter[data-filtered]:after{content:\"\";position:absolute;top:3px;right:3px;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}" +
				"#" + BAR_ID + "-content-panel{position:fixed;z-index:2;isolation:isolate;box-sizing:border-box;display:flex;flex-direction:column;min-width:0;width:320px;max-width:calc(100vw - 16px);margin:0;padding:0;overflow:hidden;--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent,var(--dsw-elevation-panel,var(--dsw-shadow-lv2)));color:var(--dsw-alias-label-primary);font:13px/20px var(--dsw-font-family);border:0;border-radius:var(--dsw-radius-md,8px);background:transparent}" +
				"#" + BAR_ID + "-content-panel[hidden]{display:none}" +
				"#" + BAR_ID + "-content-panel .content-viewport{min-height:0;overflow:auto;padding:4px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}" +
				"#" + BAR_ID + "-content-panel fieldset{min-width:0;margin:0;padding:0;border:0}" +
				"#" + BAR_ID + "-content-panel legend{box-sizing:border-box;width:100%;padding:4px 8px;font:500 11px/16px var(--dsw-font-family);color:var(--dsw-alias-label-tertiary)}" +
				"#" + BAR_ID + "-content-panel .content-options{display:grid;grid-template-columns:minmax(0,1fr)}" +
				"#" + BAR_ID + "-content-panel .content-option{box-sizing:border-box;min-width:0;min-height:28px;padding:4px 8px;align-items:center;gap:6px;display:flex;border-radius:var(--dsw-radius-sm,6px);cursor:pointer}" +
				"#" + BAR_ID + "-content-panel .content-option:hover{background:var(--dsw-alias-interactive-bg-hover)}" +
				"#" + BAR_ID + "-content-panel .content-option span{min-width:0;overflow-wrap:anywhere}" +
				"#" + BAR_ID + "-content-panel .content-option input{appearance:auto;accent-color:var(--dsw-alias-brand-primary,var(--dsw-alias-state-business-primary));flex:none;width:16px;height:16px;margin:0;cursor:inherit}" +
				"#" + BAR_ID + "-content-panel .content-reset{margin-top:4px;padding:0 8px;font:12px/18px var(--dsw-font-family)}" +
				"#" + BAR_ID + "-content-panel .scope-group{padding-bottom:4px;margin-bottom:4px;border-bottom:1px solid var(--dsw-alias-border-l1)}" +
				"#" + BAR_ID + "-content-panel .history-command{margin-top:4px;padding-top:4px;border-top:1px solid var(--dsw-alias-border-l1)}" +
				"#" + BAR_ID + "-content-panel .update-version{margin:0;padding:4px 8px;font:12px/18px var(--dsw-font-family);color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}#" + BAR_ID + "-content-panel .update-command [hidden]{display:none}" +
                "#" + BAR_ID + "-content-panel .diagnostic-command{display:flex;flex-wrap:wrap;align-items:center;gap:4px}" +
                "#" + BAR_ID + "-content-panel .diagnostic-command button{flex:1;width:auto}" +
                "#" + BAR_ID + "-content-panel .diagnostic-feedback{padding:0 8px;font:12px/18px var(--dsw-font-family);color:var(--dsw-alias-label-secondary)}" +
                "#" + BAR_ID + "-content-panel .feedback-issue{display:flex;align-items:center;gap:6px;box-sizing:border-box;min-height:28px;width:100%;padding:4px 8px;color:var(--dsw-alias-label-secondary);text-decoration:none;border-radius:var(--dsw-radius-sm,6px)}#" + BAR_ID + "-content-panel .feedback-issue:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}#" + BAR_ID + "-content-panel .feedback-privacy{margin:0;padding:0 8px 4px;font:12px/18px var(--dsw-font-family);color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}" +
				"#" + BAR_ID + "-content-panel .history-command button{width:100%;height:auto;min-height:28px;justify-content:flex-start;gap:6px;padding:4px 8px;text-align:left;font:13px/20px var(--dsw-font-family)}" +
				"#" + BAR_ID + " button,#" + BAR_ID + "-content-panel button{box-sizing:border-box;flex:none;height:28px;min-width:28px;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;border-radius:var(--dsw-radius-sm,6px);align-items:center;justify-content:center;display:inline-flex}" +
				"#" + BAR_ID + " button[hidden]{display:none}" +
				"#" + BAR_ID + " button:hover,#" + BAR_ID + "-content-panel button:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}" +
				"#" + BAR_ID + " button:focus-visible,#" + BAR_ID + "-content-panel :focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}" +
				"#" + BAR_ID + " button:disabled,#" + BAR_ID + "-content-panel button:disabled,#" + BAR_ID + "-content-panel button[aria-disabled=true]{opacity:.5;cursor:default}" +
				"#" + BAR_ID + " [data-find-all-return][hidden]{display:none}" +
				"#" + BAR_ID + " [data-find-all-return]{gap:4px;padding:0 8px;white-space:nowrap}" +
				"@container dsh-find-all (max-width:550px){#" + BAR_ID + " .return-label{display:none}#" + BAR_ID + " [data-find-all-return]{padding:0 6px}}" +
				"@container dsh-find-all (max-width:360px){#" + BAR_ID + " .controls,#" + BAR_ID + " .navigation-controls{gap:2px}#" + BAR_ID + " .count,#" + BAR_ID + " button.count{width:64px;min-width:64px;max-width:64px}}" +
				"@container dsh-find-all (max-width:330px){#" + BAR_ID + " .controls{flex-wrap:wrap}#" + BAR_ID + " .navigation-controls{margin-left:auto}}" +
				"#" + BAR_ID + " svg{pointer-events:none}" +
				"#" + BAR_ID + "[data-about-open]{pointer-events:none}" +
                // Headless public Modal keeps the native mask/card/focus layer. Only
                // owned card is top-aligned: the search field must not jump as rows arrive.
                ".dsh-find-all-conversations{width:min(680px,100%);align-self:flex-start;max-height:100%;min-width:0;padding:0;gap:0;font-family:var(--dsw-font-family)}" +
                ".dsh-find-all-conversations-layout{display:flex;flex-direction:column;min-width:0;min-height:0;flex:1;width:100%;max-width:100%;overflow-y:auto;overflow-x:hidden}.dsh-find-all-conversations-header{display:flex;align-items:center;gap:8px;flex:none;min-width:0;padding:16px 16px 8px}.dsh-find-all-conversations-input{flex:1;min-width:0;box-sizing:border-box}.dsh-find-all-conversations-close{flex:none;width:28px;padding:0;color:var(--dsw-alias-label-secondary)}" +
                ".dsh-find-all-conversations-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;flex:none;min-width:0;padding:0 16px 8px;border-bottom:.5px solid var(--dsw-alias-border-l1)}.dsh-find-all-conversations-filter{min-width:0;max-width:100%}.dsh-find-all-conversations-filter-button{max-width:100%;gap:4px}.dsh-find-all-conversations-filter-button svg{flex:none}.dsh-find-all-conversations-filter-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dsh-find-all-conversations-filter-native{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);font:inherit;font-size:12px}.dsh-find-all-conversations-title-only{flex:none;font-size:12px;line-height:18px;white-space:nowrap}.dsh-find-all-conversations-title-only-fallback{display:inline-flex;align-items:center;gap:6px}.dsh-find-all-conversations-title-only-fallback input{margin:0;accent-color:var(--dsw-alias-brand-primary)}" +
                ".dsh-find-all-conversations-list{display:flex;flex-direction:column;flex:0 1 auto;min-height:0;min-width:0;max-width:100%;max-height:416px;box-sizing:border-box;padding:4px 8px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain}.dsh-find-all-conversations-empty{padding:16px 8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}" +
                ".dsh-find-all-conversations-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;flex:none;min-height:0;max-height:35%;padding:8px 12px;border-top:.5px solid var(--dsw-alias-border-l1);overflow-y:auto;overflow-x:hidden}.dsh-find-all-conversations-status-actions{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;flex:1;min-width:0}.dsh-find-all-conversations-status{margin:0;min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.dsh-find-all-conversations-status:empty{display:none}.dsh-find-all-conversations-actions{display:flex;gap:4px;flex-wrap:wrap}.dsh-find-all-conversations-help{flex:none;margin-left:auto;color:var(--dsw-alias-label-tertiary)}" +
                ".dsh-find-all-conversations-help-content{flex:0 1 auto;min-height:0;max-height:160px;padding:0 16px 12px;overflow-y:auto;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.dsh-find-all-conversations-help-content[hidden]{display:none}.dsh-find-all-conversations-help-content p{margin:6px 0 0}.dsh-find-all-conversations-match{color:inherit;background:var(--dsw-alias-state-business-tertiary);font-weight:600}" +
                ".dsh-find-all-conversations-row{display:flex;flex-direction:column;align-items:stretch;flex:none;width:100%;min-width:0;max-width:100%;min-height:48px;box-sizing:border-box;border:none;border-radius:var(--dsw-radius-lg);padding:4px 8px;background:transparent;cursor:pointer;text-align:left;color:var(--dsw-alias-label-primary);font-family:inherit}.dsh-find-all-conversations-row:not(.dsh-find-all-conversations-archived-row):hover,.dsh-find-all-conversations-row:not(.dsh-find-all-conversations-archived-row)[aria-current=true]{background:var(--dsw-alias-interactive-bg-hover)}.dsh-find-all-conversations-row:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}" +
                ".dsh-find-all-conversations-archived-row{cursor:default}.dsh-find-all-conversations-row-heading{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;max-width:100%}.dsh-find-all-conversations-row-heading>.dsh-find-all-conversations-title{flex:1;min-width:0}.dsh-find-all-conversations-archive-label{flex:none;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}.dsh-find-all-conversations-restore{flex:none}.dsh-find-all-conversations-row-error{min-width:0;max-width:100%;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}" +
                ".dsh-find-all-conversations-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;line-height:20px;font-weight:400}.dsh-find-all-conversations-meta{display:flex;align-items:center;gap:6px;min-width:0;min-height:17px}.dsh-find-all-conversations-info,.dsh-find-all-conversations-snippet{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:17px}.dsh-find-all-conversations-info{flex:none;max-width:40%;color:var(--dsw-alias-label-tertiary)}.dsh-find-all-conversations-info:only-child{max-width:100%}.dsh-find-all-conversations-snippet{flex:1;min-width:0;color:var(--dsw-alias-label-secondary)}" +
                ".dsh-find-all-about{max-height:100%;font-family:var(--dsw-font-family)}.dsh-find-all-about-content{min-height:0;overflow:auto}.dsh-find-all-about-details{display:flex;flex-direction:column;gap:16px;color:var(--dsw-alias-label-primary);font:13px/20px var(--dsw-font-family);overflow-wrap:anywhere}.dsh-find-all-about-details p{margin:0}.dsh-find-all-about-details h3{margin:0 0 6px;font:500 13px/20px var(--dsw-font-family)}.dsh-find-all-about-details a{color:var(--dsw-alias-state-business-primary);text-underline-offset:3px}.dsh-find-all-about-links{display:flex;flex-wrap:wrap;gap:6px 16px}.dsh-find-all-about-group{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px}.dsh-find-all-about-status{color:var(--dsw-alias-label-secondary)}.dsh-find-all-about-details :focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}" +
                ":root:active-view-transition-type(find-all-result-switch)::view-transition-group(*),:root:active-view-transition-type(find-all-result-switch)::view-transition-old(*),:root:active-view-transition-type(find-all-result-switch)::view-transition-new(*){animation:none}" +
                ":root:active-view-transition-type(find-all-result-switch)::view-transition-old(*){display:none}" +
                ".dsh-find-all-dock{display:flex;height:100%;min-height:0;min-width:0;font-family:var(--dsw-font-family)}" +
                ".dsh-find-all-dock .dsh-find-all-conversations-layout{overflow:hidden}.dsh-find-all-dock .dsh-find-all-conversations-header{padding:8px 10px}.dsh-find-all-dock .dsh-find-all-conversations-toolbar{padding:0 10px 8px}.dsh-find-all-dock .dsh-find-all-conversations-list{flex:1;max-height:none;padding:4px 8px}.dsh-find-all-dock .dsh-find-all-conversations-footer{padding:4px 10px}.dsh-find-all-dock .dsh-find-all-conversations-meta{flex-wrap:wrap}.dsh-find-all-dock .dsh-find-all-conversations-info{max-width:100%}" +
                ".dsh-find-all-dock-result{cursor:default;gap:1px;padding:5px 8px}.dsh-find-all-dock-result[data-selected=true],.dsh-find-all-dock-result:hover{background:var(--dsw-alias-interactive-bg-hover)}.dsh-find-all-dock-result button{background:transparent;border:0;padding:0;min-width:0;text-align:left;color:inherit;font-family:inherit;cursor:pointer;border-radius:var(--dsw-radius-sm)}.dsh-find-all-dock-result button .dsh-find-all-conversations-title{display:block}.dsh-find-all-dock-result button:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}.dsh-find-all-dock-result .dsh-find-all-conversations-snippet{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}.dsh-find-all-dock-result button.dsh-find-all-conversations-snippet:hover{text-decoration:underline}" +
                "::highlight(" + HL_ALL + "){background-color:rgba(245,197,24,.42)}" +
				"::highlight(" + HL_CUR + "),::highlight(" + HL_CROSS + "){background-color:#f5a623;color:#141414}";
		}

		function injectCss() {
			if (typeof document === "undefined") return;
			var tagId = "dsh-find-all/bar.css";
			if (document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
				var tag = document.createElement("style");
				tag.setAttribute("data-plugin-css", tagId);
				tag.textContent = cssText();
				document.head.appendChild(tag);
			}
		}

		function highlightsSupported() {
			return typeof CSS !== "undefined" && CSS.highlights && typeof Highlight === "function";
		}

		// Keep the existing pager signature collector unchanged. Matching below
		// uses separate block snapshots; page-settlement semantics are out of scope.
		function collectTextNodes(root, into) {
			if (!root) return into;
			var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
				acceptNode: function (node) {
					var parent = node.parentElement;
					if (parent === null) return NodeFilter.FILTER_REJECT;
					if (SKIP_TAGS[parent.tagName]) return NodeFilter.FILTER_REJECT;
					if (parent.closest && parent.closest("#" + BAR_ID)) return NodeFilter.FILTER_REJECT;
					return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
				}
			});
			var node;
			while ((node = walker.nextNode()) !== null) {
				into.push(node);
				// descend shadow roots hosted by element siblings of this text
			}
			// shadow roots are not reached by TreeWalker — walk elements separately
			var elems = root.querySelectorAll ? root.querySelectorAll("*") : [];
			for (var i = 0; i < elems.length; i++) {
				if (elems[i].shadowRoot) collectTextNodes(elems[i].shadowRoot, into);
			}
			return into;
		}

		// MessageIconActions is host chrome: copy/branch controls, Turn usage and
		// the local clock. It must never change the conversation result set merely
		// because hover/focus changes its opacity. Current hosts expose data-clock
		// on that row. The structural fallback is limited to the four admitted
		// pre-data-clock hosts, whose official MessageItem/TurnTailNodeView sources
		// render the same icon-only copy action in the verified positions below.
		function legacyMessageActionRows(root) {
			var rows = new Set();
			if (!root) return rows;
			function includeRoot(selector, into) {
				if (root.nodeType === 1 && root.matches && root.matches(selector)) into.push(root);
				var descendants = root.querySelectorAll ? root.querySelectorAll(selector) : [];
				for (var i = 0; i < descendants.length; i++) into.push(descendants[i]);
				return into;
			}
			var markedSelector = '[data-clock="start"],[data-clock="end"]';
			if ((root.nodeType === 1 && root.matches && root.matches(markedSelector)) ||
				(root.querySelector && root.querySelector(markedSelector))) return rows;

			function containsIconOnlyAction(element) {
				if (!element || !element.querySelectorAll) return false;
				var buttons = element.querySelectorAll('button[type="button"][aria-label]');
				for (var j = 0; j < buttons.length; j++) {
					if (buttons[j].querySelector("svg") && !(buttons[j].textContent || "").trim()) return true;
				}
				return false;
			}

			var tails = includeRoot("[data-turn-tail]", []);
			for (var i = 0; i < tails.length; i++) {
				var tailAction = tails[i].lastElementChild;
				if (containsIconOnlyAction(tailAction)) rows.add(tailAction);
			}

			var flows = includeRoot('[data-chat-flow-kind="user"],[data-chat-flow-kind="steering"]', []);
			for (i = 0; i < flows.length; i++) {
				var buttons = flows[i].querySelectorAll('button[type="button"][aria-label]');
				for (var j = 0; j < buttons.length; j++) {
					if (!buttons[j].querySelector("svg") || (buttons[j].textContent || "").trim()) continue;
					var candidate = null;
					for (var node = buttons[j].parentElement; node && node !== flows[i]; node = node.parentElement) {
						var parent = node.parentElement;
						if (parent && parent !== flows[i] && parent.children.length === 2 &&
							node === parent.lastElementChild && node.previousElementSibling) candidate = node;
					}
					if (candidate) { rows.add(candidate); break; }
				}
			}
			return rows;
		}

		function messageActionRow(node, legacyRows) {
			var clock = node.getAttribute && node.getAttribute("data-clock");
			return clock === "start" || clock === "end" || legacyRows.has(node);
		}

		// Join inline Text nodes only within one structural block and DOM root.
		// These snapshots live for one scan. Preserve every original code unit,
		// including whitespace-only nodes and code newlines; never trim or pad.
		function collectTextBlocks(root, classify) {
			var blocks = [];
			var legacyActions = legacyMessageActionRows(root);
			var text = "";
			var segments = [];
			function flush() {
				if (segments.length) blocks.push({ text: text, segments: segments });
				text = "";
				segments = [];
			}
			function visit(node) {
				if (node.nodeType === 3) {
					if (node.data.length) {
						segments.push({ node: node, start: text.length, end: text.length + node.data.length, contentType: classify ? classify(node) : null });
						text += node.data;
					}
					return;
				}
				if (node.nodeType !== 1 && node.nodeType !== 11) return;
				if (SKIP_TAGS[node.tagName] || node.id === BAR_ID || node.hasAttribute?.("data-find-projection-chrome") || messageActionRow(node, legacyActions) || node.tagName === "BR") {
					// Excluded subtrees and br are hard boundaries, not empty text.
					flush();
					return;
				}
				var boundary = BLOCK_TAGS[node.tagName] || node.nodeType === 11 || node.shadowRoot;
				if (boundary) flush();
				for (var child = node.firstChild; child; child = child.nextSibling) visit(child);
				if (boundary) flush();
				// No Range may span a shadow root and its surrounding light DOM.
				if (node.shadowRoot) visit(node.shadowRoot);
			}
			visit(root);
			flush();
			return blocks;
		}

		function collectRanges(query, root, classify, include) {
			var ranges = [];
			if (!query || !root || typeof document === "undefined") return ranges;
			var blocks = collectTextBlocks(root, classify);
			for (var i = 0; i < blocks.length && ranges.length < MAX_MATCHES; i++) {
				var block = blocks[i];
				var matches = findMatches(block.text, query);
				var start = 0, end = 0;
				for (var j = 0; j < matches.length && ranges.length < MAX_MATCHES; j++) {
					var match = matches[j];
					if (include && block.segments.some(function (segment) { return segment.end > match.start && segment.start < match.end && !include(segment.contentType); })) continue;
					// At a node junction, start at the following node and end at
					// the preceding node. Non-overlapping matches move forwards.
					while (match.start >= block.segments[start].end) start++;
					while (match.end > block.segments[end].end) end++;
					var first = block.segments[start], last = block.segments[end];
					var range = document.createRange();
					range.setStart(first.node, match.start - first.start);
					range.setEnd(last.node, match.end - last.start);
					ranges.push(range);
				}
			}
			return ranges;
		}

		function makeHighlight(ranges) {
			if (ranges.length === 0) return new Highlight();
			var highlight = new Highlight(ranges[0]);
			for (var i = 1; i < ranges.length; i++) highlight.add(ranges[i]);
			return highlight;
		}

		function matchBarRect() {
			return isOpen() && state.bar.hasAttribute("data-positioned") ? state.bar.getBoundingClientRect() : null;
		}

		// Match visibility is deliberately independent of reading-origin capture
		// and return. Range geometry alone does not account for floating UI.
		function visibleMatchRect(range, viewport) {
			if (!viewport || !rangeRect(range, viewport)) return null;
			var clip = clippedViewport(range.startContainer.parentElement, viewport), bar = matchBarRect();
			var rects = range.getClientRects();
			for (var i = 0; i < rects.length; i++) {
				var rect = rects[i], left = Math.max(rect.left, clip.left), right = Math.min(rect.right, clip.right);
				var top = Math.max(rect.top, clip.top), bottom = Math.min(rect.bottom, clip.bottom);
				if (right <= left || bottom <= top) continue;
                if(state.scope === "whole" && (rect.top < clip.top - 1 || rect.bottom > clip.bottom + 1))continue;
				if (!bar || right <= bar.left || left >= bar.right || bottom <= bar.top || top >= bar.bottom) return rect;
			}
			return null;
		}

        // Navigation anchors the first painted fragment, never a tall message or
        // the envelope of a multiline match. Reading-origin geometry stays separate.
        function matchAnchorRect(range) {
            if (!range || !range.startContainer.isConnected || !range.endContainer.isConnected || typeof range.getClientRects !== 'function') return null;
            for (var rect of range.getClientRects()) {
                if (rect.width > 0 && rect.height > 0 && [rect.top, rect.bottom, rect.left, rect.right].every(Number.isFinite)) return rect;
            }
            return null;
        }

        function matchLineMargin(range, rect) {
            var lineHeight = window.getComputedStyle(range.startContainer.parentElement).lineHeight;
            var margin = /^\d+(?:\.\d+)?px$/.test(lineHeight) ? parseFloat(lineHeight) : rect.height;
            return Number.isFinite(margin) && margin > 0 ? margin : rect.height;
        }

        function matchScrollPlan(range, scroll, viewport, bar, center) {
            var rect = matchAnchorRect(range);
            if (!rect) return null;
            var current = scroll.scrollTop, maximum = Math.max(0, scroll.scrollHeight - scroll.clientHeight);
            var bands = [[viewport.top, viewport.bottom]], margin = 0;
            if (center) {
                margin = matchLineMargin(range, rect);
            }
            if (bar && rect.right > bar.left && rect.left < bar.right && bar.bottom > viewport.top && bar.top < viewport.bottom) {
                bands = [[viewport.top, Math.min(viewport.bottom, bar.top - 8)],
                    [Math.max(viewport.top, bar.bottom + 8), viewport.bottom]];
            }
            var best = null;
            bands.forEach(function (band) {
                if (band[1] <= band[0]) return;
                var comfortable = rect.top >= band[0] + margin && rect.bottom <= band[1] - margin;
                var delta = center ? (comfortable ? 0 : (rect.top + rect.bottom - band[0] - band[1]) / 2) :
                    rect.top < band[0] ? rect.top - band[0] :
                    rect.bottom > band[1] ? Math.min(rect.top - band[0], rect.bottom - band[1]) : 0;
                delta = Math.max(0, Math.min(maximum, current + delta)) - current;
                var shown = Math.max(0, Math.min(rect.bottom - delta, band[1]) - Math.max(rect.top - delta, band[0]));
                var candidate = { delta: delta, shown: shown, comfortable: comfortable, top: band[0], bottom: band[1] };
                // Keep a comfortable hit still; otherwise prefer the band that
                // actually reveals it after clamping at either history boundary.
                if (!best || (comfortable && !best.comfortable) || (comfortable === best.comfortable &&
                    (shown > best.shown || (shown === best.shown && Math.abs(delta) < Math.abs(best.delta))))) best = candidate;
            });
            if (best) best.x = rect.left < viewport.left ? rect.left - viewport.left :
                rect.right > viewport.right ? Math.min(rect.left - viewport.left, rect.right - viewport.right) : 0;
            return best;
        }

        function scrollRangeWithin(range, scroll, viewport, bar, center) {
            var plan = matchScrollPlan(range, scroll, viewport, bar, center);
            if (plan && (Math.abs(plan.delta) > 1 || Math.abs(plan.x) > 1)) {
                try { scroll.scrollBy({ top: plan.delta, left: plan.x, behavior: "instant" }); } catch (error) {}
            }
        }

        function matchLanding(range, viewport) {
            var rect = matchAnchorRect(range);
            if (!viewport || !rect) return null;
            var clip = clippedViewport(range.startContainer.parentElement, viewport), bar = matchBarRect();
            var plan = matchScrollPlan(range, viewport.scroll, viewport, bar, true);
            var readable = rect.top >= clip.top - 1 && rect.bottom <= clip.bottom + 1 &&
                clip.right > clip.left && Math.min(rect.right, clip.right) - Math.max(rect.left, clip.left) >= Math.min(rect.width, clip.right - clip.left) - 1 &&
                (!bar || rect.right <= bar.left || rect.left >= bar.right || rect.bottom <= bar.top || rect.top >= bar.bottom);
            return { rect: rect, plan: plan, readable: readable,
                settled: readable && plan && (plan.comfortable || Math.abs(plan.delta) <= 1) };
        }

        function scrollToRange(range) {
            var viewport = readingViewport(state.target);
            if (!viewport) return;
            // Inner code/process clips keep nearest alignment and fade safety.
            // Re-measure after each write; only the outer conversation centers.
            for (var node = range.startContainer.parentElement; node && node !== viewport.scroll; node = node.parentElement) {
                var style = window.getComputedStyle(node);
                var clipsY = /^(auto|scroll|hidden)$/.test(style.overflowY) && node.scrollHeight > node.clientHeight;
                var clipsX = /^(auto|scroll|hidden)$/.test(style.overflowX) && node.scrollWidth > node.clientWidth;
                if (!clipsX && !clipsY) continue;
                var box = node.getBoundingClientRect(), left = box.left + node.clientLeft;
                var rect = matchAnchorRect(range);
                if (!rect) return;
                var clip = clippedViewport(node, viewport), local = verticalTextClip(node, style, box);
                var safeTop = Math.max(local.top, clip.top), safeBottom = Math.min(local.bottom, clip.bottom);
                var shown = safeBottom - safeTop >= rect.height - 1;
                scrollRangeWithin(range, node, { top: clipsY ? (shown ? safeTop : local.top) : rect.top,
                    bottom: clipsY ? (shown ? safeBottom : local.bottom) : rect.bottom,
                    left: clipsX ? left : rect.left, right: clipsX ? left + node.clientWidth : rect.right },
                    clipsY && shown ? matchBarRect() : null, false);
            }
            viewport = readingViewport(state.target);
            if (viewport) scrollRangeWithin(range, viewport.scroll, viewport, matchBarRect(), true);
        }

		//#region host adapter
		// Official session-scoped header utility props supply identity. DOM selectors
		// are intentionally isolated here: see docs/development.md for tag sources.
		// No global current-session state and no page-wide search fallback.
		function visible(element) {
			if (!element || !element.isConnected || !element.getClientRects().length) return false;
			for (var node = element; node; node = node.parentElement) {
				if (node.hidden || node.getAttribute("aria-hidden") === "true") return false;
				var css = window.getComputedStyle(node);
				if (css.display === "none" || css.visibility === "hidden" || css.visibility === "collapse" || css.opacity === "0") return false;
			}
			return true;
		}

		function conversationPanel(element) {
			// The host composer has its own unrelated data-phase. A conversation
			// root additionally owns the scrollport (official startup fixture).
			for (var node = element; node && node !== document.body; node = node.parentElement) {
				if (!node.hasAttribute || !node.hasAttribute("data-phase")) continue;
				var phase = node.getAttribute("data-phase");
				// Preserve even a broken declared panel boundary; never walk through
				// it to a different ancestor conversation because its scroll is absent.
				if (phase === "active" || phase === "hero" || phase === "settling" || node.querySelector('[data-conversation-scroll]')) return node;
			}
			return null;
		}

		function nestedProcessFlow(flow, root) {
			return flow.hasAttribute('data-step-process-content') && flow.closest('[data-chat-group-key]') &&
				flow.parentElement.closest('[data-chat-flow]') && (!root || root.contains(flow));
		}

		function resolveScope(anchor, sessionId) {
			if (!anchor || typeof sessionId !== "string" || !sessionId || !visible(anchor)) return null;
			var panel = conversationPanel(anchor);
			if (!panel || panel.getAttribute("data-phase") !== "active" || panel === document.documentElement) return null;
			var anchors = panel.querySelectorAll('[data-find-all-session]');
			if (anchors.length !== 1 || anchors[0] !== anchor) return null;
			var scrolls = panel.querySelectorAll('[data-conversation-scroll]');
			if (scrolls.length !== 1) return null;
			var content = scrolls[0].closest('[data-conversation-content]');
			// 0.1.6-alpha.2 has the content wrapper but no identity attribute.
			// Identity still comes from the unique session-scoped header anchor.
			if (content && content.hasAttribute('data-conversation-session') && content.getAttribute('data-conversation-session') !== sessionId) return null;
			var flows = Array.prototype.filter.call(scrolls[0].querySelectorAll('[data-chat-flow]'), function (flow) {
				return !nestedProcessFlow(flow);
			});
			if (flows.length !== 1 || !visible(flows[0])) return null;
			return { panel: panel, root: flows[0] };
		}

		function createHostAdapter(ctx, changed) {
			var entries = new Map();
			var mainFrame = null;
			var scopeUnavailable = false;
			function shown(entry) {
				return visible(entry.anchor) || visible(conversationPanel(entry.anchor) || entry.anchor.closest('[data-phase], [data-conversation-content]'));
			}
			function choose(entry) {
				if (entry) mainFrame = { anchor: entry.anchor, panel: conversationPanel(entry.anchor) };
				var scope = entry && resolveScope(entry.anchor, entry.id);
				scopeUnavailable = !!entry && !scope;
				return scope ? { id: entry.id, anchor: entry.anchor, panel: scope.panel,
					root: scope.root, registration: entry } : null;
			}
			function current(previous) {
				// Header utilities are mounted by the main conversation frame. Embedded
				// sidebars have no such utility: focus and page-wide container counts
				// cannot turn them into a search target or poison the next shortcut.
				previous = previous || mainFrame;
				var same = previous && entries.get(previous.anchor);
				if (!same && previous && visible(previous.panel)) {
					var replacements = Array.from(entries.values()).filter(function (entry) {
						return conversationPanel(entry.anchor) === previous.panel && shown(entry);
					});
					if (replacements.length === 1) same = replacements[0];
				}
				if (same && shown(same)) return choose(same);
				// A surviving main frame with a missing utility is unavailable, not an
				// invitation to select another frame. A real navigation may replace it.
				if (previous && visible(previous.panel)) { scopeUnavailable = true; return null; }
				var all = Array.from(entries.values()).filter(shown);
				scopeUnavailable = all.length > 0;
				return all.length === 1 ? choose(all[0]) : null;
			}
			return {
				mount: function (anchor, id, nodes) {
					// A new effect/store generation invalidates old async work even when
					// the session id, DOM button and flow happen to be reused.
					var entry = { anchor: anchor, id: id, nodes: nodes || null };
					entries.set(anchor, entry);
					changed();
					return function () {
						if (entries.get(anchor) === entry) entries.delete(anchor);
						changed();
					};
				},
				nodes: function (entry) { return entry && entry.registration.nodes; },
                forSession: function (id) {
                    var matches = Array.from(entries.values()).filter(function (entry) { return entry.id === id && shown(entry) && resolveScope(entry.anchor, id); });
                    return matches.length === 1 ? choose(matches[0]) : null;
                },
				refresh: current,
				select: function (target, previous) {
					// Explicit registered main-frame interaction disambiguates future
					// hosts with multiple main utilities. Unregistered embedded content
					// and unrelated UI never replace the current main frame.
					var direct = Array.from(entries.values()).filter(function (entry) {
						var panel = conversationPanel(entry.anchor);
						return target && (entry.anchor.contains(target) || (panel && conversationPanel(target) === panel));
					});
					return direct.length === 1 ? choose(direct[0]) : current(previous);
				},
				scopeUnavailable: function () { return scopeUnavailable; },
				valid: function (entry) {
					if (!entry || entries.get(entry.anchor) !== entry.registration) return false;
					var scope = resolveScope(entry.anchor, entry.id);
					return !!scope && scope.panel === entry.panel && scope.root === entry.root;
				},
				face: function (entry) {
					try {
						if (!this.valid(entry) || !ctx.sessions || typeof ctx.sessions.binding !== "function") return null;
						var binding = ctx.sessions.binding(entry.id);
						var face = binding && binding.session;
						return face && typeof face.loadOlder === "function" ? face : null;
					} catch (error) { return null; }
				},
				clear: function () { entries.clear(); mainFrame = null; }
			};
		}

		// RC2's rendered Turn controls call its navigation owner, including
		// cancelling a retained paging anchor. Use that actual loaded UI action;
		// never synthesize wheel/beforematch or import a private Chat controller.
		function hostNavigationReady(target, face) {
			var status = face && facePageState(face);
			if (face && (!status || status.reason || pendingLoads.has(face))) return false;
			// DSH 0.2.2 exposes the latest render's loading state here. Its
			// "Start of conversation" control stays disabled after exhaustion.
			var history = target.root.querySelector(':scope > [data-chat-history]');
			if (history) return history.getAttribute('data-chat-history') !== 'loading';
			// Older Chat versions mark their direct control disabled while paging.
			return !target.root.querySelector(':scope > div:not([data-chat-anchor-key]):not([data-chat-group-key]) > button:disabled');
		}

        // Exact navigation distinguishes an absent virtualized control (null)
        // from a present but unusable control or unknown adapter structure (false).
		function activateLoadedTurn(target, store, preferredTurn, exactOnly) {
			if (!store) return false;
			var list = target.root.parentElement, chat = list && list.parentElement, frame = chat && chat.parentElement;
			if (!frame || !target.panel.contains(frame)) return false;
			var navs = Array.prototype.filter.call(frame.querySelectorAll('nav'), function (nav) {
				var label = nav.getAttribute('aria-label');
				return !target.root.contains(nav) && (label === 'Turn navigation' || label === '轮次导航');
			});
			if (!navs.length) return exactOnly ? null : false;
			if (navs.length !== 1) return false;
            // Modern Chat hides the rail in narrow containers before its virtual
            // marks mount. An empty hidden rail has no control to hand off to;
            // preserve the existing one-shot direct-placement fallback. A real
            // but hidden/disabled control is still unusable, never clicked.
            if (!visible(navs[0])) return exactOnly && !navs[0].querySelector('button') ? null : false;
			var loaded = new Set();
			Array.prototype.forEach.call(target.root.querySelectorAll('[data-chat-anchor-key][data-chat-turn]'), function (row) {
				var key = row.getAttribute('data-chat-node-key') || row.getAttribute('data-chat-anchor-key');
				if (store.get(key)) loaded.add(row.getAttribute('data-chat-turn'));
			});
			var candidates = [], exactMounted = false;
			Array.prototype.forEach.call(navs[0].querySelectorAll('button[data-index]'), function (button) {
				// These exact loaded labels are locale-owned by the inspected host.
				// The distinct "Load and jump" labels must never be activated here.
				var match = /^(?:Jump to turn (\d+)|跳转到第 (\d+) 轮)$/.exec(button.getAttribute('aria-label') || '');
				var turn = match && (match[1] || match[2]);
				if (turn === preferredTurn) exactMounted = true;
				if (!turn || (exactOnly && turn !== preferredTurn) || !loaded.has(turn) || button.disabled || button.getAttribute('aria-busy') === 'true' || !visible(button)) return;
				candidates.push({ button: button, rank: turn === preferredTurn ? 0 : button.getAttribute('aria-current') === 'true' ? 1 : 2 });
			});
			candidates.sort(function (a, b) { return a.rank - b.rank; });
			if (!candidates.length) return exactOnly && !exactMounted ? null : false;
			candidates[0].button.click();
			return true;
		}

		function domSignature(root) {
			return root ? collectTextNodes(root, []).length : 0;
		}

		function waitForPage(check, isCancelled) {
			return new Promise(function (resolve) {
				var started = Date.now();
				function finish(value) {
					clearTimeout(state.settleTimer);
					state.settleTimer = 0;
					state.settleCancel = null;
					resolve(value);
				}
				state.settleCancel = function () { finish({ reason: "cancelled" }); };
				(function poll() {
					if (isCancelled()) { finish({ reason: "cancelled" }); return; }
					var value = check();
					if (value) { finish(value); return; }
					if (Date.now() - started >= PAGE_SETTLE_MS) { finish({ reason: "stalled" }); return; }
					state.settleTimer = setTimeout(poll, PAGE_POLL_MS);
				})();
			});
		}

		function facePageState(face) {
			try {
				var snapshot = typeof face.getSnapshot === "function" && face.getSnapshot();
				if (!snapshot) return { reason: "unknown" };
				if (snapshot.openError != null || snapshot.openState === "error") return { reason: "error" };
				if (snapshot.openState === "cold" || snapshot.openState === "loading") return null;
				if (snapshot.openState !== "open" || snapshot.openError !== null) return { reason: "unknown" };
				if (snapshot.loadingOlder === true) return null;
				if (snapshot.loadingOlder !== false) return { reason: "unknown" };
				return { hasMore: typeof snapshot.hasMore === "boolean" ? snapshot.hasMore : null };
			} catch (error) { return { reason: "unknown" }; }
		}

		// A cancelled UI task cannot abort SessionFace.loadOlder(). Keep its record
		// until settlement so a later query/enable never starts a concurrent request.
		var pendingLoads = new WeakMap();
		async function loadPage(face, isCancelled) {
			var status = facePageState(face);
			if (!status || status.reason || status.hasMore === false || pendingLoads.has(face)) return { deferred: true };
			var pending = { done: false, reason: null };
			pendingLoads.set(face, pending);
			var promise;
			try { promise = Promise.resolve(face.loadOlder()); }
			catch (error) { promise = Promise.reject(error); }
			promise.then(function () {
				pending.done = true;
				pendingLoads.delete(face);
			}, function () {
				pending.done = true;
				pending.reason = "error";
				pendingLoads.delete(face);
			});
			await Promise.resolve();
			return waitForPage(function () {
				return pending.done ? { reason: pending.reason } : null;
			}, isCancelled);
		}
		//#endregion

		//#region one find session's reading origin
		function readingViewport(target) {
			var scroll = target && target.root.closest('[data-conversation-scroll]');
			if (!scroll) return null;
			var rect = scroll.getBoundingClientRect();
			var bottom = Math.min(rect.bottom, window.innerHeight);
			var composer = scroll.querySelector('[data-composer-seat]');
			if (composer) {
				var composerTop = composer.getBoundingClientRect().top;
				if (composerTop > rect.top) bottom = Math.min(bottom, composerTop);
			}
			var top = Math.max(0, rect.top);
			return bottom > top && rect.width > 0 ? { scroll: scroll, top: top, bottom: bottom, left: Math.max(0, rect.left), right: Math.min(window.innerWidth, rect.right) } : null;
		}

		function readingText(row) {
			var text = '', segments = [];
			var walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT), node;
			while ((node = walker.nextNode()) !== null) {
				var parent = node.parentElement;
				if (!parent || parent.closest('script, style, noscript, button, input, textarea, select, [data-code-block-banner]')) continue;
				if (parent.closest('[data-chat-anchor-key]') !== row) continue;
				segments.push({ node: node, start: text.length, end: text.length + node.data.length });
				text += node.data;
			}
			return { text: text, segments: segments };
		}

		function readingRange(snapshot, offset) {
			for (var i = 0; i < snapshot.segments.length; i++) {
				var segment = snapshot.segments[i];
				if (offset < segment.start || offset >= segment.end) continue;
				var start = offset - segment.start;
				var range = document.createRange();
				range.setStart(segment.node, start);
				range.setEnd(segment.node, Math.min(segment.node.data.length, start + (segment.node.data.codePointAt(start) > 65535 ? 2 : 1)));
				return range;
			}
			return null;
		}

        function verticalTextClip(element, style, box) {
            var top=box.top+element.clientTop,bottom=top+element.clientHeight;
            // Official RC2 capped process bodies paint 24px edge fades.
            if(state.scope==='whole'&&element.hasAttribute('data-step-process-body')&&style.maskImage&&style.maskImage!=='none'){
                if(element.scrollTop>1)top+=24;
                if(element.scrollTop+element.clientHeight<element.scrollHeight-1)bottom-=24;
            }
            // Never shrink a one-line overflow:hidden text box.
            if(state.scope==='whole'&&element.scrollHeight>element.clientHeight+1){top+=4;bottom-=4;}
            return {top:top,bottom:bottom};
        }
		function clippedViewport(element, viewport) {
			var top = viewport.top, bottom = viewport.bottom, left = viewport.left, right = viewport.right;
			for (var parent = element; parent && parent !== viewport.scroll; parent = parent.parentElement) {
				var style = window.getComputedStyle(parent);
				var clipsY = /^(auto|scroll|hidden|clip)$/.test(style.overflowY), clipsX = /^(auto|scroll|hidden|clip)$/.test(style.overflowX);
				if (!clipsX && !clipsY) continue;
				var box = parent.getBoundingClientRect();
                if(clipsY){var safe=verticalTextClip(parent,style,box);top=Math.max(top,safe.top);bottom=Math.min(bottom,safe.bottom);}
				if (clipsX) { left = Math.max(left, box.left); right = Math.min(right, box.right); }
			}
			return { top: top, bottom: bottom, left: left, right: right };
		}

		function rangeRect(range, viewport) {
			if (!range || !range.startContainer.isConnected || typeof range.getClientRects !== 'function') return null;
			var clip = viewport && clippedViewport(range.startContainer.parentElement, viewport);
			var rects = range.getClientRects();
			for (var i = 0; i < rects.length; i++) {
				var rect = rects[i];
				if (rect.height > 0 && rect.width > 0 && (!viewport || (clip.bottom > clip.top && clip.right > clip.left && rect.bottom > clip.top && rect.top < clip.bottom && rect.right > clip.left && rect.left < clip.right))) return rect;
			}
			return null;
		}

		function hiddenUntilFoundAncestor(node, root) {
			var element = node && (node.nodeType === 1 ? node : node.parentElement);
			for (; element && root && root.contains(element); element = element.parentElement) {
				var hidden = element.getAttribute && element.getAttribute('hidden');
				if (typeof hidden === 'string' && hidden.toLowerCase() === 'until-found') return element;
				if (element === root) break;
			}
			return null;
		}

		function captureReadingOrigin() {
			var target = state.target, viewport = readingViewport(target);
			var store = state.adapter && state.adapter.nodes(target);
			if (!viewport || !store) return null;
			var rows = target.root.querySelectorAll('[data-chat-anchor-key]');
			var best = null;
			for (var i = 0; i < rows.length; i++) {
				var row = rows[i];
				if (!visible(row) || row.hasAttribute('data-chat-group-key')) continue;
				var anchorKey = row.getAttribute('data-chat-anchor-key');
				var nodeKey = row.getAttribute('data-chat-node-key') || anchorKey;
				var node = store.get(nodeKey);
				if (!node || !Number.isFinite(node.anchorSeq)) continue;
				var snapshot = readingText(row);
				for (var j = 0; j < snapshot.segments.length; j++) {
					var segment = snapshot.segments[j];
					var whole = document.createRange(); whole.selectNodeContents(segment.node);
					if (!rangeRect(whole, viewport)) continue;
					// Text order follows the rendered line order inside one text node.
					// The final geometry check rejects unsupported or non-visible runs.
					var clipTop = clippedViewport(segment.node.parentElement, viewport).top;
					var lo = segment.start, hi = segment.end - 1;
					while (lo < hi) {
						var mid = Math.floor((lo + hi) / 2);
						var probe = rangeRect(readingRange(snapshot, mid));
						if (probe && probe.bottom <= clipTop + 1) lo = mid + 1;
						else hi = mid;
					}
					var rect = rangeRect(readingRange(snapshot, lo), viewport);
					if (!rect) continue;
					var distance = Math.abs(rect.top - viewport.top);
					if (best && distance >= best.distance) continue;
					var body = row.closest('[data-step-process-body]');
					var group = body && body.closest('[data-chat-group-key]');
					best = {
						inner: group ? { key: group.getAttribute('data-chat-group-key'), top: rect.top - body.getBoundingClientRect().top } : null,
						target: target, store: store, face: state.adapter.face(target), nodeKey: nodeKey, anchorKey: anchorKey,
						seq: node.anchorSeq, text: snapshot.text, offset: lo, top: rect.top - viewport.top,
						focus: document.activeElement, distance: distance, navigated: false
					};
				}
			}
			return best;
		}

		function originValid(origin) {
			return !!origin && isOpen() && state.origin === origin && state.target === origin.target &&
				state.adapter && state.adapter.valid(origin.target) && state.adapter.nodes(origin.target) === origin.store &&
				state.adapter.face(origin.target) === origin.face;
		}

		function readingRow(origin) {
			var rows = origin.target.root.querySelectorAll('[data-chat-anchor-key]'), found = null;
			for (var i = 0; i < rows.length; i++) {
				if (rows[i].getAttribute('data-chat-anchor-key') !== origin.anchorKey ||
					(rows[i].getAttribute('data-chat-node-key') || origin.anchorKey) !== origin.nodeKey) continue;
				if (found) return null;
				found = rows[i];
			}
			return found;
		}

		function locateReading(origin, row) {
			if (!row || !visible(row)) return null;
			var snapshot = readingText(row), offset = origin.offset;
			if (snapshot.text !== origin.text && !snapshot.text.startsWith(origin.text)) {
				var from = Math.max(0, origin.offset - 64);
				var quote = origin.text.slice(from, origin.offset + 65);
				if (origin.text.indexOf(quote) !== from || origin.text.indexOf(quote, from + 1) >= 0) return null;
				var index = snapshot.text.indexOf(quote);
				if (index < 0 || snapshot.text.indexOf(quote, index + 1) >= 0) return null;
				offset = index + origin.offset - from;
			}
			return readingRange(snapshot, offset);
		}

		function updateReturnButton() {
			if (!state.returnBtn) return;
			var available = originValid(state.origin) && state.origin.navigated;
			state.returnBtn.hidden = !state.restoring && !available;
			state.returnBtn.disabled = !!state.restoring;
			var label = state.restoring ? t('returning') : t('returnPosition');
			state.returnBtn.querySelector('.return-label').textContent = label;
			state.returnBtn.setAttribute('aria-label', label);
			state.returnBtn.title = label;
		}

		function cancelNavigation() {
			clearTimeout(state.navigationTimer);
			state.navigationTimer = 0;
			state.navigationToken += 1;
            state.historyNavigating=false;state.avoidMatchRange=null;
            if (state.exactNavigation) {
                const finish = state.exactNavigation;
                state.exactNavigation = null;
                finish(false);
            }
            if(isOpen())scheduleBarPosition();
		}

		function cancelReturn(message) {
			if (!state.restoring) return;
			state.restoring = null;
			if (state.settleCancel) state.settleCancel();
			if (message) setStatus(message, false);
			updateReturnButton();
		}

		function discardOrigin() {
			cancelReturn();
			cancelNavigation();
			state.origin = null;
			updateReturnButton();
		}

        function navigateToRange(range, external) {
            cancelReturn('returnCancelled');
            cancelNavigation();
            var target = external?.target ?? state.target, face = state.adapter && state.adapter.face(target);
            var origin = state.origin, token = state.navigationToken, queryToken = state.queryToken, query = state.query, started = Date.now();
            var dataHit = external?.hit ?? (state.scope === "whole" ? state.hits[state.index] : null);
            var selection = state.selection, activated = new Set(), announceReturn = false, statusApplied = false;
            var transferred = false, directAttempted = false, corrections = 0, previous = null, stable = 0, navigationPhase="navigation-loading";
            if (external) state.exactNavigation = external.finish;
            function finish(ok) {
                state.exactNavigation = null;
                external.finish(ok);
            }
            function retry() { state.navigationTimer = setTimeout(check, 100); }
            function fail(code) {
                var reason=diagnosticCode(code || navigationPhase);
                recordFailure('jump', reason);
                if (external) { finish(false); return; }
                setStatus('matchRevealFailed', false, reason);
                announce('matchRevealFailed');
            }
            function check() {
                state.navigationTimer = 0;
                if (token !== state.navigationToken) return;
                if (external ? !external.current() || state.adapter.face(target) !== face :
                    queryToken !== state.queryToken || query !== state.query || state.target !== target ||
                    !state.adapter.valid(target) || state.adapter.face(target) !== face || !isOpen() ||
                    (dataHit && state.hits[state.index] !== dataHit)) {
                    if (external) finish(false);
                    return;
                }
                if (Date.now() - started >= 1500) { fail(); return; }
                // Readiness is only permission to try the loaded host action, not
                // evidence of its landing. Unknown/loading hosts never get writes.
                if (!face || !hostNavigationReady(target, face)) { previous = null; stable = 0; retry(); return; }
                if (!external) positionBar();
                var current = state.ranges[state.index], store = state.adapter.nodes(target);
                if (dataHit) {
                    current = null;
                    var semanticNode = sourceNode(dataHit.source, store);
                    if (semanticNode) {
                        var resolved = mapProjectedDocument(dataHit.source, semanticNode, sourceRows(target, semanticNode), dataHit.blockIndex);
                        if (resolved.blocks) current = rangeForBlock(resolved.blocks[dataHit.blockIndex], dataHit.start, dataHit.end);
                        else expandSource(target, semanticNode, dataHit.source, activated);
                        if (current && current.toString() !== dataHit.text) current = null;
                    }
                } else if (selection && selection.position && selection.block && selection.block.isConnected) {
                    // Shiki may replace text nodes while preserving this semantic
                    // block. Remap only unchanged text in that original block.
                    var blocks = collectTextBlocks(selection.block);
                    current = blocks.length === selection.texts.length && blocks.every(function (block, i) { return block.text === selection.texts[i]; }) ?
                        rangeForBlock(blocks[selection.position.run], selection.position.start, selection.position.end) : null;
                }
                var attached = current && target.root.contains(current.startContainer) && target.root.contains(current.endContainer);
                var concealed = attached && hiddenUntilFoundAncestor(current.startContainer, target.root);
                var geometry = attached && !concealed && matchAnchorRect(current);
                if (attached && (!geometry || concealed)) revealMatchRange(target, current, activated);
                if (!geometry) { navigationPhase="navigation-geometry"; previous = null; stable = 0; retry(); return; }
                if (external) CSS.highlights.set(HL_CROSS, makeHighlight([current]));
                else { state.ranges[state.index] = current; paint(); }
                var viewport = readingViewport(target), landing = matchLanding(current, viewport);
                if (!landing) { navigationPhase="navigation-viewport"; retry(); return; }
                if (!transferred && !landing.settled) {
                    var row = current.startContainer.parentElement.closest('[data-chat-turn]');
                    var turn = row && row.getAttribute('data-chat-turn');
                    if (directAttempted) { fail("navigation-reversed"); return; }
                    var handoff = turn ? activateLoadedTurn(target, store, turn, true) : null;
                    if (handoff === false) { navigationPhase="navigation-control"; retry(); return; }
                    if (handoff === true) {
                        transferred = true;
                        // The native click may replace rows or move the viewport.
                        // Resolve the source and geometry again next tick.
                        previous = null; stable = 0; retry(); return;
                    }
                    // RC2 omits the rail for one turn and virtualizes its marks.
                    // A missing exact control cannot prove an ownership handoff.
                    // Try direct placement once; any reversal fails without a fight.
                    directAttempted = true;
                }
                if (!landing.settled) {
                    // One initial placement plus one layout correction. Repeated
                    // host reversals must fail rather than fight its scroll owner.
                    if (corrections >= 2) { fail("navigation-reversed"); return; }
                    corrections++;
                    scrollToRange(current);
                    viewport = readingViewport(target); landing = matchLanding(current, viewport);
                    if (!external && dataHit && landing && !landing.readable) {
                        state.avoidMatchRange = current; positionBar();
                        landing = matchLanding(current, readingViewport(target));
                    }
                    previous = null; stable = 0;
                    retry(); return;
                }
                if (!external && !statusApplied) {
                    statusApplied = true;
                    announceReturn = originValid(origin) && !origin.navigated;
                    if (originValid(origin)) origin.navigated = true;
                    updateReturnButton();
                    if (state.jumpStatus !== null) setStatus(state.jumpStatus, false);
                    else if (dataHit) historyStatus();
                    else if (state.statusMessage === 'matchRevealFailed' || announceReturn) setStatus("", false);
                    // Return/status rows change the overlay. Inspect that layout too.
                    previous = null; stable = 0; retry(); return;
                }
                var sample = [landing.rect.top, landing.rect.bottom, landing.rect.left, landing.rect.right,
                    viewport.scroll.scrollTop, landing.plan.top, landing.plan.bottom];
                stable = previous && sample.every(function (value, i) { return Math.abs(value - previous[i]) <= 1; }) ? stable + 1 : 0;
                previous = sample;
                // This bounded observation verifies actual geometry; it is not a
                // host completion API or a promise that later layout cannot change.
                if (stable < 2) { navigationPhase="navigation-settling"; retry(); return; }
                if (external) finish(true);
                else if (announceReturn) announce('returnAvailable');
            }
            check();
        }

		function focusWithoutScroll(element) {
			if (!element || !element.isConnected || typeof element.focus !== "function") return;
			try { element.focus({ preventScroll: true }); } catch (error) { element.focus(); }
		}

		function activateDisclosure(button, activated) {
			if (!button || button.disabled || !visible(button) || activated.has(button)) return false;
			activated.add(button);
			// DSH's disclosure handlers focus their button. Pre-focus without
			// scrolling, then restore the find control that initiated navigation.
			var previous = document.activeElement;
			focusWithoutScroll(button);
			button.click();
			if (previous !== button) focusWithoutScroll(previous);
			return true;
		}

		function revealMatchRange(target, range, activated) {
			if (!target || !range || !target.root.contains(range.startContainer)) return false;
			var element = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
			if (!element) return false;
			var changed = false;
			// Native details participates in the platform ancestor-revealing
			// algorithm. Opening it does not bypass application-owned state.
			for (var node = element; node && target.root.contains(node); node = node.parentElement) {
				if (node.tagName === "DETAILS" && !node.open) {
					node.open = true;
					changed = true;
				}
			}
			var ancestors = [];
			for (node = element; node && target.root.contains(node); node = node.parentElement) {
				ancestors.push(node);
			}

			// DSH retains folded process content with hidden=until-found. Use its
			// rendered disclosure controls so React and the navigation owner remain
			// synchronized; never edit the hidden attribute or synthesize beforematch.
			var row = element.closest('[data-chat-turn]');
			var turn = row && row.getAttribute('data-chat-turn');
			var buttons = target.root.querySelectorAll('button[data-turn-process][aria-expanded="false"]');
			for (var i = 0; i < buttons.length; i++) {
				var owner = buttons[i].closest('[data-chat-turn]');
				if (turn && owner && owner.getAttribute('data-chat-turn') === turn && activateDisclosure(buttons[i], activated)) return true;
			}
			// Prefer the disclosure's semantic aria-controls relationship for
			// nested groups. Walk outermost first because an inner control can itself
			// still be inside a folded outer Turn.
			buttons = target.root.querySelectorAll('button[aria-controls][aria-expanded="false"]');
			for (var h = ancestors.length - 1; h >= 0; h--) {
				if (!ancestors[h].id) continue;
				for (i = 0; i < buttons.length; i++) {
					if (buttons[i].getAttribute('aria-controls') === ancestors[h].id && activateDisclosure(buttons[i], activated)) return true;
				}
			}
			// Older supported hosts expose the same group disclosure without
			// aria-controls, but keep its stable group/activity markers.
			var group = row && row.closest('[data-chat-group-key]');
			var button = group && group.querySelector('button[data-process-activity][aria-expanded="false"]');
			if (activateDisclosure(button, activated)) return true;
			return changed;
		}

		function returnFailure(reason) {
			const key = 'return_' + reason;
			return () => t('returnFailed') + ' ' + t(Object.hasOwn(en, key) ? key : 'return_unavailable');
		}

		async function returnToOrigin() {
            cancelCountEdit(false);
            cancelNavigation();
			var origin = state.origin;
			if (state.restoring || !originValid(origin) || !origin.navigated) return;
			if (state.paging || state.scanBusy) cancelPageIn(); cancelNavigation();
			var task = { origin: origin };
			state.restoring = task;
			setStatus('returning', false); updateReturnButton();
			function cancelled() { return state.restoring !== task || !originValid(origin); }
			function finishFailure(reason) {
				if (cancelled()) return;
				recordFailure('return', reason);
				state.restoring = null;
				if (reason === 'removed') state.origin = null;
				setStatus(returnFailure(reason), false); updateReturnButton();
			}
			function nodeState() {
				if (origin.face && origin.face.getSnapshot().removed) return 'removed';
				if (origin.store.get(origin.nodeKey)) return 'loaded';
				var nodes = origin.store.values();
				var first = nodes.reduce(function (min, node) { return Math.min(min, node.anchorSeq); }, Infinity);
				// Materialized Chat nodes do not expose the event window's lower bound.
				// Earlier missing content permits a bounded load attempt, not a deletion claim.
				return first > origin.seq ? 'missing' : 'unavailable';
			}
			try {
				var pages = 0;
				while (!cancelled() && nodeState() === 'missing') {
					if (!origin.face) { finishFailure('unavailable'); return; }
					if (pages >= MAX_PAGES) { finishFailure('capped'); return; }
					var ready = await waitForPage(function () {
						if (pendingLoads.has(origin.face)) return null;
						return facePageState(origin.face);
					}, cancelled);
					if (cancelled()) return;
					if (ready.reason) { finishFailure(ready.reason); return; }
					if (nodeState() !== 'missing') break;
					if (ready.hasMore !== true) { finishFailure('unavailable'); return; }
					var before = origin.store.values().map(function (node) { return node.key + ':' + node.anchorSeq; }).join('|');
					var loaded = await loadPage(origin.face, cancelled);
					if (cancelled()) return;
					if (loaded.reason) { finishFailure(loaded.reason); return; }
					var progress = await waitForPage(function () {
						if (nodeState() !== 'missing') return {};
						var after = origin.store.values().map(function (node) { return node.key + ':' + node.anchorSeq; }).join('|');
						return before !== after ? {} : null;
					}, cancelled);
					if (cancelled()) return;
					if (progress.reason) { finishFailure(progress.reason); return; }
					pages += 1;
				}
				if (cancelled()) return;
				if (nodeState() !== 'loaded') { finishFailure(nodeState()); return; }
				var navigationReady = await waitForPage(function () {
					var status = origin.face && facePageState(origin.face);
					if (status && status.reason) return status;
					return hostNavigationReady(origin.target, origin.face) ? {} : null;
				}, cancelled);
				if (cancelled()) return;
				if (navigationReady.reason) { finishFailure(navigationReady.reason); return; }
				var originalRow = readingRow(origin);
				activateLoadedTurn(origin.target, origin.store, originalRow && originalRow.getAttribute('data-chat-turn'));
				if (cancelled()) return;
				var activated = new Set();
				var rendered = await waitForPage(function () {
					var row = readingRow(origin);
					var range = locateReading(origin, row);
					if (range && !rangeRect(range)) revealMatchRange(origin.target, range, activated);
					return range && rangeRect(range) ? { row: row, range: range } : null;
				}, cancelled);
				if (cancelled()) return;
				if (rendered.reason) { finishFailure('render'); return; }
				var inner = rendered.row.closest('[data-step-process-body]');
				if (inner && inner.scrollHeight > inner.clientHeight) {
					var group = inner.closest('[data-chat-group-key]');
					if (!group) { finishFailure('render'); return; }
					var innerRect = rangeRect(rendered.range), innerBox = inner.getBoundingClientRect();
					var sameGroup = origin.inner && group.getAttribute('data-chat-group-key') === origin.inner.key;
					var innerOffset = Math.max(1 - innerRect.height, Math.min(sameGroup ? origin.inner.top : 0, inner.clientHeight - 1));
					if (cancelled()) return;
					inner.scrollTop += innerRect.top - innerBox.top - innerOffset;
				}
				var viewport = readingViewport(origin.target), rect = rangeRect(rendered.range);
				if (!viewport || !rect || cancelled()) { finishFailure('unavailable'); return; }
				var offset = Math.max(1 - rect.height, Math.min(origin.top, viewport.bottom - viewport.top - 1));
				var desired = viewport.scroll.scrollTop + rect.top - viewport.top - offset;
				var top = Math.max(0, Math.min(viewport.scroll.scrollHeight - viewport.scroll.clientHeight, desired));
				var expectedOffset = offset + desired - top;
				var initialHeight = viewport.scroll.scrollHeight, initialWidth = viewport.scroll.getBoundingClientRect().width;
				// One instant landing, then observation. Never fight the host's own
				// retained paging anchor with repeated scroll writes.
				viewport.scroll.scrollTo({ top: top, behavior: 'instant' });
				var started = Date.now(), stable = null;
				var settled = await waitForPage(function () {
					var live = locateReading(origin, readingRow(origin));
					var bounds = readingViewport(origin.target), box = bounds && rangeRect(live, bounds);
					if (!box) { stable = null; return Date.now() - started >= 1000 ? { reason: 'position' } : null; }
					var current = box.top - bounds.top;
					var layoutChanged = bounds.scroll.scrollHeight !== initialHeight || bounds.scroll.getBoundingClientRect().width !== initialWidth;
					if (!layoutChanged && Math.abs(current - expectedOffset) > 3) return Date.now() - started >= 1000 ? { reason: 'position' } : null;
					if (!stable || Math.abs(stable.top - current) > 2) stable = { top: current, since: Date.now() };
					if (Date.now() - stable.since < 600) return null;
					return { row: readingRow(origin), range: live };
				}, cancelled);
				if (cancelled()) return;
				if (settled.reason) { finishFailure(settled.reason); return; }
				if (!rangeRect(settled.range, readingViewport(origin.target))) { finishFailure('position'); return; }
				state.restoring = null;
				origin.navigated = false;
				if (state.input) state.input.focus({ preventScroll: true });
				if (state.scope === "whole") historyStatus(); else setStatus("", false);
				updateReturnButton();
				announce('returned');
			} catch (error) { finishFailure('error'); }
			finally {
				if (state.restoring === task && !originValid(origin)) {
					state.restoring = null; state.origin = null; updateReturnButton();
					if (isOpen()) setStatus(returnFailure('unavailable'), false);
				}
			}
		}
		//#endregion

		//#region bar UI + state

		var state = {
			ctx: null,
            conversationSearch: null, crossSearch: null, crossSearchReturn: null, crossSearchHint: null,
            openPluginBtn: null,
            aboutAvailable: false, aboutViews: new Map(), aboutOwner: null, aboutEpoch: 0,
			mounted: false, writeClipboard: null, diagnosticBtn: null, diagnosticFeedback: null, copyPending: false, copyEpoch: 0, lastFailure: null,
			remote: null, history: null, historySnapshot: null, projector: null, searchContent: null, hits: [], total: 0, queryToken: 0, scanTimer: 0, scanCursor: 0, scanCancelled: false, scanBusy: false, scanComplete: false, scanQuery: null, liveCount: 0, liveCapped: false, sourceNotice: "", refreshBtn: null,
			adapter: null,
			target: null,
			settleTimer: 0,
			settleCancel: null,
			overlay: null,
			bar: null,
			input: null,
			count: null, countState: null, countEditor: null, countInput: null, countTotal: null, countHint: null, countLive: null, countEdit: null, resultsRevision: 0, pageDirty: false,
			status: null,
			scopeInputs: null,
			contentBtn: null,
			contentPanel: null,
			contentInputs: null,
			contentTypes: Object.assign({}, DEFAULT_CONTENT_TYPES),
			query: "",
			ranges: [],
			index: -1,
			selection: null,
			capped: false,
			observer: null,
			debounce: 0,
			scope: "whole",
			paging: false,
			pageTimer: 0,
			pageToken: 0,
			pages: 0,
			sessionId: null,
			sessionTimer: 0,
			origin: null, restoring: null, returnBtn: null, announcement: null, navigationTimer: 0, navigationToken: 0,
			jumpStatus: null,
			positionObserver: null,
			positionFrame: null,
			positionOwner: null, manualPosition: null, drag: null
		};

        // Diagnostic output is built field by field. Never serialize host records,
        // error objects, message text, IDs, paths or DOM, including error.code.
        function diagnosticCode(code) {
            switch (code) {
                case 'unsupported-host': return 'unsupported-host';
                case 'invalid-snapshot': return 'invalid-snapshot';
                case 'wrong-session': return 'wrong-session';
                case 'invalid-cursor': return 'invalid-cursor';
                case 'invalid-page': return 'invalid-page';
                case 'empty-page': return 'empty-page';
                case 'history-gap': return 'history-gap';
                case 'invalid-content': return 'invalid-content';
                case 'invalid-stream': return 'invalid-stream';
                case 'unsupported-stream': return 'unsupported-stream';
                case 'unsupported-event': return 'unsupported-event';
                case 'unsupported-body-event': return 'unsupported-body-event';
                case 'invalid-projection': return 'invalid-projection';
                case 'projection-incomplete': return 'projection-incomplete';
                case 'truncated-tool-output': return 'truncated-tool-output';
                case 'tool-renderer-unavailable': return 'tool-renderer-unavailable';
                case 'tool-projection-empty': return 'tool-projection-empty';
                case 'custom-tool-projection-unverified': return 'custom-tool-projection-unverified';
                case 'user-projection-unavailable': return 'user-projection-unavailable';
                case 'user-session-unavailable': return 'user-session-unavailable';
                case 'user-renderer-unavailable': return 'user-renderer-unavailable';
                case 'user-transform-failed': return 'user-transform-failed';
                case 'invalid-user-facts': return 'invalid-user-facts';
                case 'invalid-user-projection': return 'invalid-user-projection';
                case 'unsupported-user-node': return 'unsupported-user-node';
                case 'user-attachment-unprojected': return 'user-attachment-unprojected';
                case 'search-content-rule-failed': return 'search-content-rule-failed';
                case 'projection-failed': return 'projection-failed';
                case 'navigation-loading': return 'navigation-loading';
                case 'navigation-geometry': return 'navigation-geometry';
                case 'navigation-viewport': return 'navigation-viewport';
                case 'navigation-control': return 'navigation-control';
                case 'navigation-reversed': return 'navigation-reversed';
                case 'navigation-settling': return 'navigation-settling';
                case 'render': return 'render';
                case 'position': return 'position';
                case 'removed': return 'removed';
                case 'unavailable': return 'unavailable';
                case 'capped': return 'capped';
                case 'stalled': return 'stalled';
                case 'unknown': return 'unknown';
                default: return 'operation-failed';
            }
        }
        function diagnosticCount(value) {
            return Number.isSafeInteger(value) && value >= 0 ? value : null;
        }
        function diagnosticState() {
            var snapshot = state.historySnapshot, remote = state.remote && state.remote.session;
            var historyStatus = snapshot && ['idle', 'reading', 'projecting', 'complete', 'partial', 'error', 'cancelled'].includes(snapshot.status) ? snapshot.status : snapshot ? 'unknown' : 'not-started';
            var bound = !!(state.adapter && state.adapter.valid(state.target));
            var face = bound ? state.adapter.face(state.target) : null;
            return {
                scope: state.scope === 'whole' ? 'whole' : 'page',
                contentTypes: CONTENT_TYPES.filter(function (type) { return contentTypeEnabled(type); }),
                capabilities: { target: bound, history: !!historyPageMethod(remote),
                    projector: typeof state.projector === 'function', navigation: !!(face && typeof face.loadThrough === 'function'), clipboard: typeof state.writeClipboard === 'function' },
                history: { status: historyStatus, pages: diagnosticCount(snapshot && snapshot.pages), eventsRead: diagnosticCount(snapshot && snapshot.eventsRead),
                    documents: diagnosticCount(snapshot && snapshot.documents.length), readComplete: snapshot ? snapshot.readComplete === true : null,
                    coverageComplete: snapshot ? snapshot.coverageComplete === true : null,
                    projectionComplete: snapshot ? snapshot.projectionComplete === true : null,
                    selectedProjectionComplete: snapshot ? selectedProjectionComplete(snapshot) : null,
                    projectionCodes: snapshot ? [...new Set(selectedHistoryErrors(snapshot).map(function(error){return diagnosticCode(error.code);}))] : [] },
                scan: { busy: !!state.scanBusy, complete: !!state.scanComplete, cancelled: !!state.scanCancelled,
                    documents: state.scope === 'whole' ? diagnosticCount(state.scanCursor) : null, matches: diagnosticCount(state.scope === 'whole' ? state.total : state.ranges.length),
                    displayed: diagnosticCount(resultLength()), capped: !!state.capped, liveMatches: state.scope === 'whole' ? diagnosticCount(state.liveCount) : null, liveCapped: state.scope === 'whole' ? !!state.liveCapped : null },
                navigation: { pending: !!state.historyNavigating || !!state.navigationTimer, returning: !!state.restoring }
            };
        }
        function recordFailure(phase, code) {
            if (!state.mounted || code === 'cancelled') return;
            state.lastFailure = { phase: phase, code: diagnosticCode(code), state: diagnosticState() };
        }
        function resetDiagnosticCopy() {
            state.copyEpoch++;
            state.copyPending = false;
            if (state.diagnosticBtn) state.diagnosticBtn.removeAttribute('aria-busy');
            setDiagnosticMessage('');
        }
        function clearDiagnostics() {
            resetDiagnosticCopy();
            state.lastFailure = null;
        }
        function setDiagnosticMessage(key) {
            state.diagnosticMessage = key;
            if (state.diagnosticFeedback) state.diagnosticFeedback.textContent = key ? t(key) : '';
        }
        async function copyDiagnostics() {
            if (state.copyPending || !state.mounted) return;
            // A click can arrive before the 600ms session poll. Snapshot only the
            // refreshed owner, even if the refresh closes this options panel.
            syncTarget(null, true);
            var epoch = ++state.copyEpoch, feedback = state.diagnosticFeedback;
            state.copyPending = true;
            state.diagnosticBtn.setAttribute('aria-busy', 'true');
            setDiagnosticMessage('copyingDiagnostics');
            var copied = false;
            try {
                var summary = { schemaVersion: 1, pluginVersion: __DSH_FIND_ALL_VERSION__, current: diagnosticState(), lastFailure: state.lastFailure };
                copied = typeof state.writeClipboard === 'function' && await state.writeClipboard(JSON.stringify(summary, null, 2)) === true;
            } catch (error) { /* Clipboard failures must not expose raw errors. */ }
            if (!state.mounted || epoch !== state.copyEpoch || state.diagnosticFeedback !== feedback || !feedback.isConnected) return;
            state.copyPending = false;
            state.diagnosticBtn.removeAttribute('aria-busy');
            setDiagnosticMessage(copied ? 'copiedDiagnostics' : 'copyDiagnosticsFailed');
        }

		function barAnchor(target) {
			if (!target || !target.anchor || !target.panel || !target.anchor.closest) return null;
			var header = target.anchor.closest('[data-conversation-header], header');
			if (header && target.panel.contains(header)) return header;
			// Older supported hosts may not expose the header data attribute. The
			// registered utility still lives in the header's direct child of the panel.
			var child = target.anchor;
			while (child && child.parentElement && child.parentElement !== target.panel) child = child.parentElement;
			return child && child.parentElement === target.panel ? child : null;
		}

		function positionBar() {
			if (!isOpen() || !state.bar) return false;
			var target = state.target, header = barAnchor(target), viewport = readingViewport(target);
			if (!target || !header || !header.isConnected || !target.panel.isConnected || !viewport) {
				state.bar.removeAttribute("data-positioned");
				closeContentPanel();
				return false;
			}
			var panel = target.panel.getBoundingClientRect(), headerRect = header.getBoundingClientRect();
			var leftEdge = Math.max(panel.left, viewport.left) + 8;
			var rightEdge = Math.min(panel.right, viewport.right) - 8;
			var topEdge = Math.max(panel.top, viewport.top, headerRect.bottom) + 8;
			var bottomEdge = Math.min(panel.bottom, viewport.bottom) - 8;
			if (rightEdge <= leftEdge || bottomEdge <= topEdge) {
				state.bar.removeAttribute("data-positioned");
				closeContentPanel();
				return false;
			}
			var dpr = window.devicePixelRatio || 1;
			function cssPixel(value) { return Math.round(value * dpr) / dpr + "px"; }
			// This is the only position writer, including pointer, resize, scroll
			// and polling updates. Manual placement never falls back to the anchor.
			state.bar.style.setProperty("--dsh-find-all-panel-width", cssPixel(rightEdge - leftEdge));
			state.bar.style.setProperty("--dsh-find-all-max-height", cssPixel(bottomEdge - topEdge));
			var box = state.bar.getBoundingClientRect(), manual = state.manualPosition;
			var left = manual ? manual.left : rightEdge - box.width;
			var top = manual ? manual.top : topEdge;
			left = Math.max(leftEdge, Math.min(left, rightEdge - box.width));
			top = Math.max(topEdge, Math.min(top, bottomEdge - box.height));
			if (manual) { manual.left = left; manual.top = top; }
            var avoid=state.avoidMatchRange&&rangeRect(state.avoidMatchRange);
            if(avoid&&left<avoid.right&&left+box.width>avoid.left&&top<avoid.bottom&&top+box.height>avoid.top){
                var verticalGap=8+matchLineMargin(state.avoidMatchRange,avoid);
                var choices=[{left:left,top:avoid.bottom+verticalGap},{left:left,top:avoid.top-box.height-verticalGap},{left:avoid.left-box.width-8,top:top},{left:avoid.right+8,top:top}].filter(function(p){return p.left>=leftEdge&&p.left+box.width<=rightEdge&&p.top>=topEdge&&p.top+box.height<=bottomEdge;});
                choices.sort(function(a,b){return Math.abs(a.left-left)+Math.abs(a.top-top)-Math.abs(b.left-left)-Math.abs(b.top-top);});
                if(choices.length){left=choices[0].left;top=choices[0].top;}
            }
			state.bar.style.setProperty("--dsh-find-all-bar-top", cssPixel(top));
			state.bar.style.setProperty("--dsh-find-all-bar-right", cssPixel(window.innerWidth - left - box.width));
			state.bar.setAttribute("data-positioned", "");
			positionContentPanel();
			return true;
		}

		function finishBarDrag(event) {
			var drag = state.drag;
			if (!drag || (event && event.pointerId !== drag.id)) return;
			state.drag = null;
			state.bar.removeAttribute("data-dragging");
			try { if (drag.handle.hasPointerCapture(drag.id)) drag.handle.releasePointerCapture(drag.id); } catch (error) {}
		}

		function resetBarPosition() {
			finishBarDrag();
			state.manualPosition = null;state.avoidMatchRange=null;
			scheduleBarPosition();
		}

		function moveBarBy(x, y) {
            state.avoidMatchRange=null;
			if (!positionBar()) return;
			var box = state.bar.getBoundingClientRect();
			state.manualPosition = { left: box.left + x, top: box.top + y };
			scheduleBarPosition();
		}

		function buildMoveHeader(bar, controls, localize) {
			var header = document.createElement("div");
			header.className = "move-header";
			header.tabIndex = 0;
			header.setAttribute("role", "group");
			localize(() => setLabel(header, t('move')));
			var actions = document.createElement("div");
			actions.className = "move-actions";
			var reset = button(localize, 'resetPosition', "M3 10a9 9 0 1 1 2 8M3 4v6h6", resetBarPosition);
			var closeBtn = button(localize, 'close', "M18 6 6 18M6 6l12 12", close);
			[reset, closeBtn].forEach(function (action) {
				action.addEventListener("pointerdown", function (event) { event.stopPropagation(); });
			});
			actions.append(reset, closeBtn);
			var grip = document.createElement("span");
			grip.className = "move-grip";
			grip.setAttribute("aria-hidden", "true");
			header.append(grip, controls, actions);
			header.addEventListener("pointerdown", function (event) {
				if (event.target.closest("input, button, select, textarea, a, [contenteditable]")) return;
				state.avoidMatchRange = null;
				if (!event.isPrimary || event.button !== 0 || state.drag || !positionBar()) return;
				try { header.setPointerCapture(event.pointerId); } catch (error) { return; }
				var box = state.bar.getBoundingClientRect();
				state.drag = { id: event.pointerId, handle: header, x: event.clientX, y: event.clientY, left: box.left, top: box.top, moved: false };
				// Dragging empty chrome must not steal focus or selection from the query.
				event.preventDefault();
			});
			header.addEventListener("pointermove", function (event) {
				var drag = state.drag;
				if (!drag || event.pointerId !== drag.id) return;
				var x = event.clientX - drag.x, y = event.clientY - drag.y;
				if (!drag.moved && Math.abs(x) + Math.abs(y) < 4) return;
				drag.moved = true;
				state.bar.setAttribute("data-dragging", "");
				state.manualPosition = { left: drag.left + x, top: drag.top + y };
				scheduleBarPosition();
			});
			["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) { header.addEventListener(type, finishBarDrag); });
			header.addEventListener("keydown", function (event) {
				if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
				if (event.key === " ") { event.preventDefault(); return; }
				var movement = { ArrowLeft: [-32, 0], ArrowRight: [32, 0], ArrowUp: [0, -32], ArrowDown: [0, 32] }[event.key];
				if (movement) { event.preventDefault(); moveBarBy(movement[0], movement[1]); }
				else if (event.key === "Home") { event.preventDefault(); resetBarPosition(); }
			});
			bar.appendChild(header);
			return closeBtn;
		}

		function scheduleBarPosition() {
			if (!isOpen() || state.positionFrame !== null) return;
			if (typeof requestAnimationFrame !== "function") { positionBar(); return; }
			state.positionFrame = requestAnimationFrame(function () {
				state.positionFrame = null;
				positionBar();
			});
		}

		function stopBarPositioning() {
			finishBarDrag();
			if (state.positionObserver) { state.positionObserver.disconnect(); state.positionObserver = null; }
			if (state.positionFrame !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(state.positionFrame);
			state.positionFrame = null;
		}

		function startBarPositioning() {
			stopBarPositioning();
			positionBar();
			var header = barAnchor(state.target);
			if (!header || typeof ResizeObserver === "undefined") return;
			state.positionObserver = new ResizeObserver(scheduleBarPosition);
			state.positionObserver.observe(header);
			var viewport = readingViewport(state.target);
			if (viewport) {
				state.positionObserver.observe(viewport.scroll);
				var composer = viewport.scroll.querySelector("[data-composer-seat]");
				if (composer) state.positionObserver.observe(composer);
			}
			state.positionObserver.observe(state.bar);
			if (state.contentPanel) state.positionObserver.observe(state.contentPanel);
			if (state.contentBtn) state.positionObserver.observe(state.contentBtn);
			if (state.target.panel !== header) state.positionObserver.observe(state.target.panel);
		}

		function paint() {
			if (!highlightsSupported()) return;
			CSS.highlights.delete(HL_ALL);
			CSS.highlights.delete(HL_CUR);
			if (state.ranges.length > 0) {
				CSS.highlights.set(HL_ALL, makeHighlight(state.ranges.filter(Boolean)));
				if (state.index >= 0 && state.ranges[state.index]) {
					CSS.highlights.set(HL_CUR, makeHighlight([state.ranges[state.index]]));
				}
			}
		}

        function resultLength() { return state.scope === "whole" ? state.hits.length : state.ranges.length; }
        function updateCount() {
            if (!state.count) return;
            var n = resultLength(), whole = state.scope === "whole";
            var total = whole ? state.total : n;
            var suffix = (whole ? !state.scanComplete : state.capped) ? "+" : "";
            var available = !!state.query && n > 0;
            var valid = !!state.adapter?.valid(state.target);
            var remote = state.remote && state.remote.session;
            var wholeAvailable = !!state.projector && !!historyPageMethod(remote);
            var complete = whole ? state.scanComplete : valid;
            var searching = whole && valid && wholeAvailable && !state.scanCancelled &&
                (state.paging || state.scanBusy || !state.historySnapshot ||
                    state.historySnapshot.status === "reading" || state.historySnapshot.status === "projecting");
            var label;
            if (!state.query) label = t('countReady');
            else if (!n) label = complete ? t('countEmpty') : searching ? t('countSearching') :
                (!valid || (whole && !wholeAvailable)) ? t('countUnavailable') : t('countIncomplete');
            else if (state.index < 0) label = t('resultCount', { n: String(total) + suffix });
            else label = (state.index + 1) + "/" + total + suffix;
            var cap = state.capped ? t('cap', { n: String(MAX_MATCHES) }) : "";
            state.count.textContent = label;
            state.count.title = label + (cap ? "; " + cap : "");
            state.count.setAttribute("aria-label", state.count.title + "; " + t('jumpNumber'));
            state.count.setAttribute("aria-disabled", String(!available));
            if (state.countEdit && !available) cancelCountEdit(false);
            state.count.hidden = !available || !!state.countEdit;
            state.countState.hidden = available;
            state.countState.textContent = label;
            state.countState.title = label;
            // The existing status region announces loading/failure details. Do not
            // announce the same progress twice, or turn the ordinary state into a button.
            if (state.crossSearchReturn) {
                var fromSearch = state.crossSearch && state.crossSearch.id === state.target?.id;
                state.crossSearchReturn.hidden = !fromSearch;
                state.crossSearchHint.hidden = !fromSearch;
                state.crossSearchHint.textContent = fromSearch && complete && !n
                    ? (t('crossNoMatch'))
                    : (t('crossFinding'));
            }
            var announcement = !state.query || available || complete ? label : "";
            if (state.countLive && state.countLive.textContent !== announcement) state.countLive.textContent = announcement;
            if (state.countEdit) {
                state.countTotal.textContent = "/" + total + suffix;
                updateCountHint();
            }
        }

        function updateCountHint() {
            if (!state.countEdit) return;
            var invalid = state.countInput.getAttribute("aria-invalid") === "true";
            state.countHint.textContent = t(invalid ? 'jumpInvalid' : 'jumpRange', { n: resultLength() });
            if (state.capped) state.countHint.textContent += " " + t('cap', { n: String(resultLength()) });
        }
        function cancelCountEdit(restoreFocus) {
            if (!state.countEdit) return;
            state.countEdit = null; // Clear before hiding: blur is a cancellation fallback.
            state.countEditor.hidden = true;
            state.countHint.hidden = true;
            state.count.hidden = !state.query || !resultLength();
            if (restoreFocus && state.query && resultLength() && isOpen()) state.count.focus({ preventScroll: true });
        }
        function beginCountEdit() {
            if (state.countEdit || !isOpen() || !state.query || !resultLength()) return;
            if (state.scope === "page" && state.observer?.takeRecords().length) scheduleRescan();
            if (state.scope === "page" && state.pageDirty) runSearch(true);
            if (!resultLength() || !state.adapter?.valid(state.target)) return;
            cancelReturn('returnCancelled'); cancelNavigation(); closeContentPanel();
            state.countEdit = { target: state.target, query: state.query, scope: state.scope, revision: state.resultsRevision, composing: false };
            state.countInput.value = String(state.index < 0 ? 1 : state.index + 1);
            state.countInput.removeAttribute("aria-invalid"); state.countHint.removeAttribute("data-error");
            state.count.hidden = true; state.countEditor.hidden = false; state.countHint.hidden = false;
            updateCount();
            state.countInput.focus({ preventScroll: true }); state.countInput.select();
        }
        function commitCountEdit() {
            var edit = state.countEdit;
            if (!edit) return;
            // A synchronous DOM mutation may precede MutationObserver delivery.
            if (state.scope === "page" && state.observer?.takeRecords().length) scheduleRescan();
            if (!state.countEdit || edit.target !== state.target || edit.query !== state.query || edit.scope !== state.scope || edit.revision !== state.resultsRevision || !state.adapter?.valid(state.target)) { cancelCountEdit(true); return; }
            var value = state.countInput.value.trim(), n = Number(value), length = resultLength();
            if (!/^[0-9]+$/.test(value) || !Number.isSafeInteger(n) || n < 1 || n > length) {
                state.countInput.setAttribute("aria-invalid", "true"); state.countHint.setAttribute("data-error", ""); updateCountHint(); return;
            }
            cancelCountEdit(true);
            activateMatch(n - 1);
        }
        function matchNumberKey(event) {
            if (event.target === state.countInput && state.countEdit) {
                if (event.isComposing || event.keyCode === 229 || state.countEdit.composing) return true;
                if (event.key === "F3" || matchesFindShortcut(event, "g")) { event.preventDefault(); event.stopPropagation(); return true; }
                if (event.key === "Enter" || event.key === "Escape") {
                    event.preventDefault(); event.stopPropagation();
                    if (!event.repeat) { if (event.key === "Enter") commitCountEdit(); else cancelCountEdit(true); }
                }
                return true;
            }
            if (event.target === state.count && (event.key === "Enter" || event.key === " ")) {
                if (event.repeat) event.preventDefault();
                return true; // Native button activation is the only opening path.
            }
            return false;
        }

		function setStatus(message, busy, detail) {
			if (!state.status) return;
			state.jumpStatus = null;
			state.statusMessage = message;
			state.renderStatus = () => {
				const text = typeof message === 'function' ? message() : message ? t(message) : '';
				state.status.textContent = text;
				state.status.title = detail ? text + ' (' + detail + ')' : busy && detail === undefined ? t('stopTip') : text;
			};
			state.renderStatus();
			if (busy) state.status.setAttribute('data-busy', '1');
			else state.status.removeAttribute('data-busy');
			updateCount();
		}

		function setJumpStatus(base) {
			setStatus(() => t('jumpHint', { n: resultLength() }) + (base ? ' ' + t(base) : ''), false);
			state.jumpStatus = base || '';
		}

		function announce(key) {
			state.announcementKey = key;
			if (state.announcement) state.announcement.textContent = key ? t(key) : '';
		}

		function updateScopeButton() {
			if (!state.scopeInputs) return;
			state.scopeInputs.whole.checked = state.scope === "whole";
			state.scopeInputs.page.checked = state.scope === "page";
			if (state.refreshBtn) {
				state.refreshBtn.disabled = state.scope !== "whole";
				state.refreshBtn.title = state.scope === "whole" ? t('refreshHistory') : t('refreshUnavailable');
			}
			updateContentButton();
		}

		function selectedContentCount() {
			return CONTENT_TYPES.filter(function (type) { return state.contentTypes[type] === true; }).length;
		}

		function contentSelectionIsDefault() {
			return CONTENT_TYPES.every(function (type) { return state.contentTypes[type] === DEFAULT_CONTENT_TYPES[type]; });
		}

		function updateContentButton() {
			if (!state.contentBtn) return;
			var count = selectedContentCount();
			var changed = state.scope !== "whole" || !contentSelectionIsDefault();
			var label = t('contentButtonLabel', { n: count, scope: t(state.scope === 'whole' ? 'scopeWhole' : 'scopePage'), changed: changed ? t('optionsChanged') : '' });
			state.contentBtn.setAttribute("aria-label", label);
			state.contentBtn.title = label;
			if (!changed) state.contentBtn.removeAttribute("data-filtered");
			else state.contentBtn.setAttribute("data-filtered", "1");
		}

		// Search options are a body-level floating layer, so expanding it never changes
		// the find bar's geometry or gets clipped by the bar's overflow container.
		function positionContentPanel() {
			var popup = state.contentPanel, trigger = state.contentBtn;
			if (!popup || popup.hidden) return;
			if (!trigger || !state.target) { closeContentPanel(); return; }
			var viewport = readingViewport(state.target), header = barAnchor(state.target);
			if (!viewport || !header || !state.bar.hasAttribute("data-positioned")) {
				closeContentPanel(); return;
			}
			var bounds = state.target.panel.getBoundingClientRect(), anchor = trigger.getBoundingClientRect();
			var barBounds = state.bar.getBoundingClientRect(), gap = 4;
			var leftEdge = Math.max(bounds.left, viewport.left) + 8;
			var rightEdge = Math.min(bounds.right, viewport.right) - 8;
			var topEdge = Math.max(bounds.top, viewport.top, header.getBoundingClientRect().bottom) + 8;
			var bottomEdge = Math.min(bounds.bottom, viewport.bottom) - 8;
			var width = Math.min(320, rightEdge - leftEdge);
			var below = Math.max(0, bottomEdge - barBounds.bottom - gap);
			var above = Math.max(0, barBounds.top - topEdge - gap);
			if (width <= 0 || Math.max(below, above) <= 0) { closeContentPanel(); return; }
			popup.style.width = width + "px";
			// Prefer the whole bar's lower edge. Near the panel's bottom, flip the
			// layer above it and scroll its contents instead of moving the toolbar.
			var desired = popup.querySelector('.content-viewport').scrollHeight + 2;
			var opensAbove = below < Math.min(desired, 160) && above > below;
			popup.style.maxHeight = (opensAbove ? above : below) + "px";
			var box = popup.getBoundingClientRect();
			popup.style.left = Math.max(leftEdge, Math.min(anchor.left, rightEdge - width)) + "px";
			popup.style.top = (opensAbove ? barBounds.top - gap - box.height : barBounds.bottom + gap) + "px";
			popup.setAttribute("data-placement", opensAbove ? "top" : "bottom");
		}

		function closeContentPanel(restoreFocus) {
			if (!state.contentPanel || state.contentPanel.hidden) return false;
			resetDiagnosticCopy();
			state.contentPanel.hidden = true;
			state.contentBtn?.setAttribute("aria-expanded", "false");
			if (restoreFocus && state.contentBtn?.isConnected) state.contentBtn.focus({ preventScroll: true });
			return true;
		}

        function closeAbout() {
            var owner = state.aboutOwner;
            state.aboutOwner = null;
            state.aboutEpoch += 1;
            if (state.bar) { state.bar.removeAttribute('data-about-open'); state.bar.inert = false; }
            if (owner) owner.setOpen(false);
        }

        function openAbout() {
            var owner = state.target && state.aboutViews.get(state.target.anchor);
            if (!state.aboutAvailable || !owner || state.aboutOwner || !state.mounted) return;
            cancelCountEdit(false);
            cancelReturn('returnCancelled');
            cancelNavigation();
            // The host Modal must remember the persistent trigger, not this hidden menu item.
            closeContentPanel(true);
            state.aboutOwner = owner;
            state.aboutEpoch += 1;
            state.bar.setAttribute('data-about-open', '');
            owner.setOpen(true);
        }

		function toggleContentPanel() {
			if (!state.contentPanel) return;
			if (closeContentPanel(true)) return;
			state.openPluginBtn.hidden = typeof state.ctx?.get?.('pluginNavigation')?.openBundle !== 'function';
			state.contentPanel.hidden = false;
			state.contentBtn.setAttribute("aria-expanded", "true");
			// Reopening starts at the scope choices; preventScroll must not leave
			// keyboard focus above a previously scrolled options viewport.
			state.contentPanel.querySelector('.content-viewport').scrollTop = 0;
			positionContentPanel();
			if (!state.contentPanel.hidden) state.scopeInputs[state.scope].focus({ preventScroll: true });
		}

		function contentTypeEnabled(type) {
			return !!type && state.contentTypes[type] === true;
		}

		function sourceContentType(source) {
			if (source.kind === "user") return "user";
			if (source.kind === "assistant") return "assistant";
			if (source.kind === "reasoning" || source.contentType === "reasoning") return "reasoning";
			if (source.kind === "tool-call" || source.kind === "tool-result") return "tool";
			if (source.kind === "context") return source.sourceKind === "agent-message" ? "subagent" : "context";
			return null;
		}

		function contentMatchEnabled(source, block, start, end) {
			var fallback = sourceContentType(source);
			var parts = Array.isArray(block.contentParts) && block.contentParts.length ? block.contentParts : [{ start: 0, end: block.text.length, type: fallback }];
			var cursor = start;
			for (var i = 0; i < parts.length && cursor < end; i++) {
				var part = parts[i];
				if (part.end <= start || part.start >= end) continue;
				if (part.start > cursor && !contentTypeEnabled(fallback)) return false;
				if (!contentTypeEnabled(part.type)) return false;
				cursor = Math.max(cursor, Math.min(end, part.end));
			}
			return cursor >= end || contentTypeEnabled(fallback);
		}

		function selectedHistoryErrors(snapshot) {
			return (snapshot?.errors || []).filter(function (error) {
				if (error.textKind === "assistant") return contentTypeEnabled("assistant") || contentTypeEnabled("assistant-rich");
				return !error.textKind || contentTypeEnabled(sourceContentType({ kind: error.textKind, sourceKind: error.messageSourceKind }));
			});
		}

		function selectedProjectionComplete(snapshot) {
			return !!snapshot && snapshot.readComplete && (snapshot.status === "complete" || snapshot.status === "partial") && selectedHistoryErrors(snapshot).length === 0;
		}

		function assistantDomContentType(node, row) {
			var semantic = node.parentElement?.closest('a,code,blockquote,li,[data-code-block-content],[data-footnotes],sup');
			return semantic && row.contains(semantic) ? "assistant-rich" : "assistant";
		}

		function loadedContentType(node, store) {
			var row = node.parentElement?.closest("[data-chat-node-key]");
			if (!row || !state.target?.root.contains(row)) return null;
			var kind = row.getAttribute("data-chat-flow-kind");
			var part = row.getAttribute("data-chat-group-part");
			if (kind === "user" || kind === "steering") return "user";
			if (kind === "assistant-step") return part === "reasoning" ? "reasoning" : assistantDomContentType(node, row);
			if (kind === "tool-call" || kind === "command") return "tool";
			if (kind === "context" || kind === "turn-trigger") {
				var semantic = store && typeof store.get === "function" ? store.get(row.getAttribute("data-chat-node-key")) : null;
				return semantic?.data?.source?.kind === "agent-message" ? "subagent" : "context";
			}
			if (kind === "system-prompt") return "context";
			return null;
		}

		function contentSelectionChanged() {
            cancelCountEdit(false);
			cancelReturn('returnCancelled'); cancelNavigation();
			state.selection = null; state.ranges = []; state.index = -1;
			updateContentButton(); setStatus("", false); runSearch(false);
			if (state.scope === "whole" && state.query) schedulePageIn();
		}

		function unavailableStatus() {
			return state.target || (state.adapter && state.adapter.scopeUnavailable()) ? 'noRoot' : 'noTarget';
		}

		// The code content wrapper survives the host's plain-pre -> Shiki tree
		// swap (0.2.0-rc.2 CodeBlock). Otherwise use the nearest block boundary.
		function selectionBlock(range, root) {
			var nearest = null;
			for (var node = range.startContainer.parentNode; node; node = node.parentNode) {
				if (node === root || node.nodeType === 11) return nearest || node;
				if (node.hasAttribute && node.hasAttribute("data-code-block-content")) return node;
				if (!nearest && BLOCK_TAGS[node.tagName]) nearest = node;
			}
			return nearest;
		}

		function positionInBlocks(range, blocks) {
			for (var i = 0; i < blocks.length; i++) {
				var start = null, end = null;
				for (var j = 0; j < blocks[i].segments.length; j++) {
					var segment = blocks[i].segments[j];
					if (segment.node === range.startContainer) start = segment.start + range.startOffset;
					if (segment.node === range.endContainer) end = segment.start + range.endOffset;
				}
				if (start !== null && end !== null) return { run: i, start: start, end: end };
			}
			return null;
		}

		function matchNodes(blocks, position) {
			if (!position) return [];
			return blocks[position.run].segments.filter(function (segment) {
				return segment.end > position.start && segment.start < position.end;
			}).map(function (segment) {
				return {
					node: segment.node, text: segment.node.data,
					start: Math.max(position.start, segment.start) - segment.start,
					end: Math.min(position.end, segment.end) - segment.start
				};
			});
		}

		function rememberSelection() {
			var range = state.ranges[state.index];
			state.selection = null;
			if (!range || !state.target) return;
			var block = selectionBlock(range, state.target.root);
			var blocks = block ? collectTextBlocks(block) : [];
			var position = positionInBlocks(range, blocks);
			var nodes = matchNodes(blocks, position);
			state.selection = {
				target: state.target, query: state.query, root: state.target.root,
				startNode: range.startContainer, startOffset: range.startOffset,
				endNode: range.endContainer, endOffset: range.endOffset,
				block: block, position: position, nodes: nodes,
				texts: blocks.map(function (item) { return item.text; })
			};
		}

		function retainedIndex(saved) {
			if (!saved || saved.target !== state.target || saved.query !== state.query || saved.root !== state.target.root) return -1;
			if (!saved.block || !saved.block.isConnected || !saved.position) return -1;
			var blocks = collectTextBlocks(saved.block);
			var i, range;
			for (i = 0; i < state.ranges.length; i++) {
				range = state.ranges[i];
				if (range.startContainer !== saved.startNode || range.startOffset !== saved.startOffset ||
					range.endContainer !== saved.endNode || range.endOffset !== saved.endOffset) continue;
				// Compare the new match's actual ordered participants. Old nodes can
				// remain connected with unchanged text after moving outside this hit.
				var nodes = matchNodes(blocks, positionInBlocks(range, blocks));
				if (nodes.length > 0 && nodes.length === saved.nodes.length && nodes.every(function (item, index) {
					var previous = saved.nodes[index];
					return item.node === previous.node && item.text === previous.text && item.start === previous.start && item.end === previous.end;
				})) return i;
			}
			if (blocks.length !== saved.texts.length || blocks.some(function (item, index) { return item.text !== saved.texts[index]; })) return -1;
			var segments = blocks[saved.position.run].segments;
			var first = null, last = null;
			for (i = 0; i < segments.length; i++) {
				if (saved.position.start >= segments[i].start && saved.position.start < segments[i].end) first = segments[i];
				if (saved.position.end > segments[i].start && saved.position.end <= segments[i].end) last = segments[i];
			}
			if (!first || !last) return -1;
			for (i = 0; i < state.ranges.length; i++) {
				range = state.ranges[i];
				if (range.startContainer === first.node && range.startOffset === saved.position.start - first.start &&
					range.endContainer === last.node && range.endOffset === saved.position.end - last.start) return i;
			}
			return -1;
		}

		function runSearch(keepIndex) {
            if (state.scope === "whole") { searchHistory(!keepIndex); return; }
            cancelCountEdit(false); state.resultsRevision++; state.pageDirty = false; cancelNavigation();
			var valid = state.adapter && state.adapter.valid(state.target);
			var store = valid ? state.adapter.nodes(state.target) : null;
			state.ranges = valid ? collectRanges(state.query, state.target.root, function (node) { return loadedContentType(node, store); }, contentTypeEnabled) : [];
			if (!valid) setStatus(unavailableStatus(), false);
			state.capped = state.ranges.length >= MAX_MATCHES;
			var retained = keepIndex && valid ? retainedIndex(state.selection) : -1;
			if (!state.ranges.length) state.index = -1;
			else if (!keepIndex) state.index = 0;
			else if (state.index < 0) state.index = -1;
			else state.index = retained >= 0 ? retained : Math.max(0, Math.min(state.index, state.ranges.length - 1));
			rememberSelection();
			paint();
			updateCount();

		}

        function goTo(delta) {
            cancelCountEdit(false);
            var n = resultLength();
            if (!n) return;
            activateMatch(state.index < 0 ? (delta < 0 ? n - 1 : 0) : ((state.index + delta) % n + n) % n);
        }
        function activateMatch(index) {
            if (!Number.isInteger(index) || index < 0 || index >= resultLength()) return;
            cancelReturn('returnCancelled'); cancelNavigation();
            if (!state.adapter?.valid(state.target)) { runSearch(false); return; }
            if (state.scope === "whole") { activateHistoryMatch(index); return; }
            var range = state.ranges[index];
            if (!range || !state.target.root.contains(range.startContainer) || !state.target.root.contains(range.endContainer)) { runSearch(true); return; }
            state.index = index;
            rememberSelection(); paint(); updateCount(); navigateToRange(range);
        }

		function scheduleRescan() {
            // Whole-history counts describe the default display policy, not the
            // currently mounted/revealed DOM. Revalidate only live highlights.
            if(state.scope === "whole" && state.ranges.some(Boolean)) {
                var hit=state.hits[state.index],target=state.target,store=state.adapter?.nodes(target);
                var node=hit&&sourceNode(hit.source,store),mapped=node&&mapProjectedDocument(hit.source,node,sourceRows(target,node),hit.blockIndex);
                var range=mapped?.blocks&&rangeForBlock(mapped.blocks[hit.blockIndex],hit.start,hit.end);
                if(!range || range.toString()!==hit.text) {
                    cancelNavigation();state.ranges=[];paint();
                    state.sourceNotice='sourceChanged';
                    historyStatus();
                } else {state.ranges[state.index]=range;paint();}
            }
            if (state.scope === "page") { state.pageDirty = true; cancelCountEdit(false); }
			// While a page-in is running the pager rescans itself after every page;
			// rescanning on each mutation as well would walk the whole DOM per row.
			if (state.paging) return;
			clearTimeout(state.debounce);
			state.debounce = setTimeout(function () {
				if (state.scope === "page" && state.navigationTimer) { scheduleRescan(); return; }
				if (isOpen()) runSearch(true);
			}, 250);
		}

		function startObserver() {
			if (state.observer || !state.target || typeof MutationObserver === "undefined") return;
			state.observer = new MutationObserver(scheduleRescan);
			state.observer.observe(state.target.root, { childList: true, subtree: true, characterData: true });
		}

		function stopObserver() {
			if (state.observer) { state.observer.disconnect(); state.observer = null; }
			clearTimeout(state.debounce);
		}
		//#endregion

		//#region paging the older history in

        function cancelHistoryScan(pause = true) {
            state.scanCancelled=pause;
            state.queryToken++;clearTimeout(state.scanTimer);state.scanTimer=0;state.scanBusy=false;state.scanComplete=false;
        }
        function cancelPageIn() {
            state.pageToken++;
            if(state.history){state.history.cancel();state.historySnapshot=state.history.snapshot();}
            cancelHistoryScan();
            if(state.settleCancel)state.settleCancel();
            clearTimeout(state.settleTimer);clearTimeout(state.pageTimer);state.pageTimer=0;state.paging=false;
        }
        function schedulePageIn() {
            clearTimeout(state.pageTimer);
            state.pageTimer=setTimeout(function(){state.pageTimer=0;startPageIn();},150);
        }
		function searchContentChanged() {
            cancelNavigation();
			cancelPageIn();
			state.historyRevision=null;state.history=null;state.historySnapshot=null;state.scanQuery=null;state.hits=[];state.total=0;state.ranges=[];state.index=-1;state.sourceNotice='';
			paint();updateCount();
			if(isOpen()&&state.scope==='whole'&&state.query)schedulePageIn();
		}
        function historyStatus() {
            if(state.scope!=="whole"||!state.status)return;
            var snapshot=state.historySnapshot;
			var relevantErrors=selectedHistoryErrors(snapshot);
			var projectionComplete=selectedProjectionComplete(snapshot);
            function renderMessage() {
                const parts = [];
                if (!state.projector) parts.push(t('chooseLoaded'));
                else if (!snapshot) {
                    if (state.query) parts.push(t('loading'));
                } else if (snapshot.status === 'reading' || snapshot.status === 'projecting' || state.scanBusy) parts.push(t('loading'));
                else if (snapshot.readComplete && snapshot.status === 'partial' && !state.scanCancelled &&
                    state.scanCursor >= snapshot.documents.length && relevantErrors.length &&
                    relevantErrors.every(error => error.code === 'truncated-tool-output')) parts.push(t('historyTruncated'));
                else if (!snapshot.readComplete || !projectionComplete || !state.scanComplete) parts.push(t('incomplete'));
                if (state.capped) parts.push(t('cap', { n: MAX_MATCHES }));
                if (snapshot?.documents?.some(doc => doc.defaultMasked && contentTypeEnabled(sourceContentType(doc)))) parts.push(t('maskedCount'));
                if (state.sourceNotice) parts.push(t(state.sourceNotice));
                if (state.liveCount) parts.push(t('liveCount', { n: state.liveCount + (state.liveCapped ? '+' : '') }));
                return parts.join(' · ');
            }
            var errorCodes=[...new Set(relevantErrors.map(function(error){return diagnosticCode(error.code);}))].join(', ');
            setStatus(renderMessage, state.paging || state.scanBusy, errorCodes);

        }
        function startPageIn() {
            if(state.scope!=="whole"||!state.query||!isOpen())return;
            var target=state.target;
            if(!state.adapter||!state.adapter.valid(target)){setStatus(unavailableStatus(),false);return;}
            var remote=state.remote&&state.remote.session;
            var canReadHistory=!!historyPageMethod(remote);
            if(!canReadHistory||!state.projector){
                recordFailure('capability', 'unsupported-host');
                setStatus(canReadHistory?'projectionUnavailable':'historyUnavailable',false);return;
            }
            if(state.history&&state.historySnapshot&&state.historySnapshot.sessionId===target.id&& !['cancelled','error'].includes(state.historySnapshot.status)){
                searchHistory(false);return;
            }
            var token=++state.pageToken, errorCount=0;
            var nodeStore=state.adapter.nodes(target);
            var revision=nodeStore?createHistoryRevisionTracker(nodeStore):null;state.historyRevision=revision;
            state.paging=true;state.sourceNotice='';state.historySnapshot=null;searchHistory(true);
			var project=state.searchContent?state.searchContent.createProjector(state.projector):state.projector;
			state.history=createHistoryReader({remote:state.remote,sessionId:target.id,generation:token,project:project,onUpdate:function(snapshot){
                if(token!==state.pageToken||state.target!==target||!isOpen()||state.scope!=="whole"||!state.adapter.valid(target))return;
                if(revision?.check(state.adapter.nodes(target),snapshot)){searchContentChanged();return;}
                state.historySnapshot=snapshot;state.paging=['reading','projecting','idle'].includes(snapshot.status);
                if(snapshot.status!=='cancelled' && snapshot.errors.length>errorCount){
                    recordFailure(snapshot.readComplete?'projection':'history', snapshot.errors[snapshot.errors.length-1].code);
                    errorCount=snapshot.errors.length;
                }
                searchHistory(false);historyStatus();
            }});
            state.history.start();historyStatus();
        }
        function searchHistory(reset) {
            if(state.scope!=="whole")return;
            if(reset||state.scanQuery!==state.query){
                cancelCountEdit(false); state.resultsRevision++; cancelNavigation();
                cancelHistoryScan(false);state.scanQuery=state.query;state.scanCursor=0;state.hits=[];state.total=0;state.ranges=[];state.index=-1;state.capped=false;state.sourceNotice='';state.liveCount=0;paint();
            }
            if(!state.query){setStatus("",false);return;}
            if(!state.historySnapshot||state.scanCancelled){updateCount();return;}
            if(state.scanBusy)return;
            var token=state.queryToken,target=state.target,query=state.query;
            var pattern=query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
            var matcher=new RegExp(pattern,'giu');
            state.scanBusy=true;state.scanComplete=false;
            function cancelled(){return token!==state.queryToken||state.target!==target||!isOpen()||state.scope!=="whole";}
            var source=null,blockIndex=0;
            function pass(){
                state.scanTimer=0;if(cancelled())return;
                var started=Date.now(),matches=0;
                while(Date.now()-started<10){
                    var docs=state.historySnapshot.documents;
                    if(!source){
                        if(state.scanCursor>=docs.length){
							state.scanBusy=false;state.scanComplete=selectedProjectionComplete(state.historySnapshot);state.capped=state.total>MAX_MATCHES;
                            scanLiveCount();updateCount();historyStatus();return;
                        }
                        source=docs[state.scanCursor];blockIndex=0;matcher.lastIndex=0;
                    }
                    if(blockIndex>=source.blocks.length){source=null;state.scanCursor++;continue;}
					var block=source.blocks[blockIndex],match;
					while((match=matcher.exec(block.text))!==null){
						if(contentMatchEnabled(source,block,match.index,match.index+match[0].length)){
							state.total++;
							if(state.hits.length<MAX_MATCHES)state.hits.push({source:source,blockIndex:blockIndex,start:match.index,end:match.index+match[0].length,text:match[0]});
						}
                        if(++matches%256===0&&Date.now()-started>=10)break;
                    }
                    if(match!==null)break;
                    matcher.lastIndex=0;blockIndex++;
                }
                state.capped=state.total>MAX_MATCHES;updateCount();historyStatus();state.scanTimer=setTimeout(pass,0);
            }
            pass();
        }
        function scanLiveCount(){
            state.liveCount=0;state.liveCapped=false;
            var store=state.adapter&&state.adapter.nodes(state.target);
            if(!store||!state.projector||!state.query)return;
            for(var node of store.values()){
                if(node.kind!=='assistant-step'||node.data?.status!=='running')continue;
                var blocks=node.data.blocks||[];
                for(var i=0;i<blocks.length;i++){
                    if(blocks[i].kind!=='text'&&blocks[i].kind!=='reasoning')continue;
                    try{
                        var projected=state.projector({kind:blocks[i].kind==='reasoning'?'reasoning':'assistant',format:'markdown',raw:blocks[i].text,streaming:true});
						for(var block of projected.blocks){
							var liveMatches=findMatches(block.text,state.query).filter(function(match){return contentMatchEnabled({kind:blocks[i].kind==='reasoning'?'reasoning':'assistant'},block,match.start,match.end);}).length;
							state.liveCount+=liveMatches;if(liveMatches>=MAX_MATCHES)state.liveCapped=true;
						}
                    }catch(error){}
                }
            }
        }
        function sourceNode(source,store){
            if(!store)return null;
            var found=store.values().filter(function(node){
                if(source.kind==='user'||source.kind==='context')return node.data?.seq===source.seq;
                if(source.callId)return node.kind==='tool-call'&&node.data?.root?.callId===(source.rootCallId||source.callId);
                return node.kind==='assistant-step'&&node.data?.finalNode?.seq===source.seq&&(!source.messageId||node.data.finalNode.messageId===source.messageId);
            });
            return found.length===1?found[0]:null;
        }
        function sourceRows(target,node){
            return Array.from(target.root.querySelectorAll('[data-chat-node-key]')).filter(function(row){return row.dataset.chatNodeKey===node.key;});
        }
		function clearConversationJump() {
			if (state.exactNavigation) cancelNavigation();
			if (highlightsSupported()) CSS.highlights.delete(HL_CROSS);
		}

		function sourceForAnchor(node, sessionId, anchor) {
			const data = node.data;
			const user = data?.seq === anchor.seq && Array.isArray(data.content);
			if (user && (!data.messageId || data.messageId === anchor.messageId) && anchor.contentIndex === 0) {
				const raw = data.content.filter(part => part?.type === 'text').map(part => part.text).join('');
				return { ...anchor, sessionId, kind: 'user', sourceKind: 'user', raw,
					referenceLabels: data.referenceLabels, skillNames: data.skillNames };
			}
			const block = data?.blocks?.[anchor.contentIndex];
			if (data?.finalNode?.seq === anchor.seq && data.finalNode.messageId === anchor.messageId && block?.kind === 'text') {
				return { ...anchor, sessionId, kind: 'assistant', format: 'markdown', raw: block.text };
			}
			return null;
		}

		async function jumpToSummary(result, signal) {
			if (!state.projector || !highlightsSupported()) return false;
			const { sessionId, anchor } = result;
			const deadline = Date.now() + 10000;
			const expanded = new Set();
			let requestedFace, readFailed = false, hit;
			while (!signal.aborted && state.mounted && Date.now() < deadline) {
				const target = state.adapter?.forSession(sessionId);
				const face = target && state.adapter.face(target);
				const nodes = target && state.adapter.nodes(target);
				if (face && nodes && hostNavigationReady(target, face)) {
					const found = nodes.values().flatMap(node => {
						const source = sourceForAnchor(node, sessionId, anchor);
						return source ? [{ node, source }] : [];
					});
					if (found.length > 1) return false;
					if (found.length === 1) {
						const { node, source } = found[0];
						hit ??= projectAnchor(state.projector, source, result);
						if (!hit) return false;
						const mapped = mapProjectedDocument(hit.source, node, sourceRows(target, node), hit.blockIndex);
						if (mapped.blocks) {
							const range = rangeForBlock(mapped.blocks[hit.blockIndex], hit.start, hit.end);
							if (!range || range.toString() !== hit.text) return false;
							return new Promise(resolve => navigateToRange(range, {
								target, hit,
								current: () => !signal.aborted && state.adapter?.valid(target) && state.adapter.nodes(target) === nodes,
								finish(ok) { if (!ok) CSS.highlights.delete(HL_CROSS); resolve(ok); },
							}));
						}
						if (mapped.reason === 'source-changed') return false;
						expandSource(target, node, hit.source, expanded);
					} else if (requestedFace !== face && typeof face.loadThrough === 'function') {
						requestedFace = face;
						Promise.resolve(face.loadThrough(anchor.seq)).catch(() => { if (requestedFace === face) readFailed = true; });
					} else if (readFailed) return false;
				}
				await new Promise(resolve => setTimeout(resolve, 50));
			}
			return false;
		}

        function expandSource(target,node,source,activated){
            var rows=sourceRows(target,node),buttons=[];
            // Expand only the target Turn, its containing process group and its
            // own tool/reasoning disclosures. Never invoke Inspect/tool actions.
            var turn=rows[0]?.dataset.chatTurn||String(source.turn||'');
            for(var b of target.root.querySelectorAll('button[data-turn-process][aria-expanded="false"]')){
                if(b.closest('[data-chat-turn]')?.dataset.chatTurn===turn)buttons.push(b);
            }
            for(var row of rows){
                for(var group=row.parentElement;group&&group!==target.root;group=group.parentElement){
                    if(group.hasAttribute('data-chat-group-key'))buttons.push(...group.querySelectorAll('button[data-process-activity][aria-expanded="false"],[role="button"][data-process-activity][aria-expanded="false"]'));
                }
                buttons.push(...row.querySelectorAll('button[aria-expanded="false"],[role="button"][aria-expanded="false"]'));
            }
            for(var button of new Set(buttons))if(activateDisclosure(button,activated))return true;
            return false;
        }
        function activateHistoryMatch(index){
            state.index=index;
            state.ranges=[];paint();updateCount();
            var hit=state.hits[state.index],source=hit.source;
			state.sourceNotice='';
            historyStatus();
			if(source.blocks[hit.blockIndex].rendered===false||(source.blocks[hit.blockIndex].visibleChars!==undefined&&hit.end>source.blocks[hit.blockIndex].visibleChars)){state.sourceNotice='partiallyVisible';historyStatus();return;}
			if(source.blocks[hit.blockIndex].imageDescription){state.sourceNotice='imageDescription';historyStatus();return;}
            if(source.transcriptVisible===false||source.mapping==='stored'){
				state.sourceNotice='notVisible';historyStatus();return;
            }
            navigateHistoryHit(hit);
        }
        async function navigateHistoryHit(hit){
            var target=state.target,source=hit.source,token=state.navigationToken,queryToken=state.queryToken;
            var face=state.adapter.face(target),store=state.adapter.nodes(target),activated=new Set();
            function current(){return token===state.navigationToken&&queryToken===state.queryToken&&state.target===target&&state.scope==='whole'&&isOpen()&&state.adapter.valid(target)&&state.adapter.face(target)===face&&state.adapter.nodes(target)===store&&state.hits[state.index]===hit;}
            function pause(){return new Promise(resolve=>setTimeout(resolve,35));}
            if(!face||typeof face.loadThrough!=='function'||!store){if(current())recordFailure('jump','unavailable');setStatus('matchRevealFailed',false);return;}
            state.historyNavigating=true;
            try{
                var started=Date.now(),requested=false,retryAfterPage=false,mapped,node;
                while(current()&&Date.now()-started<PAGE_SETTLE_MS){
                    store=state.adapter.nodes(target);node=sourceNode(source,store);
                    if(node){
                        if(!hostNavigationReady(target,face)){await pause();continue;}
						var rows=sourceRows(target,node);mapped=mapProjectedDocument(source,node,rows,hit.blockIndex);
                        if(mapped.blocks){
                            var range=rangeForBlock(mapped.blocks[hit.blockIndex],hit.start,hit.end);
                            if(!range||range.toString()!==hit.text)break;
                            if(!current())return;
                            state.ranges[state.index]=range;paint();
                            state.historyNavigating=false;navigateToRange(range);return;
                        }
                        if(!expandSource(target,node,source,activated)&&mapped.reason!=='renderer-not-expanded'&&mapped.reason!=='read-card-unavailable'&&mapped.reason!=='read-lines-not-expanded'&&mapped.reason!=='tool-card-not-expanded'&&mapped.reason!=='tool-field-not-expanded'&&mapped.reason!=='context-not-expanded')break;
                    } else if (!requested || retryAfterPage) {
                        var page = facePageState(face);
                        var busy = !page || pendingLoads.has(face);
                        // An active jump accepts an earlier target immediately. An ordinary
                        // read instead returns without queuing the jump, so retry once when idle.
                        if (!requested || (!busy && !page.reason && page.hasMore !== false)) {
                            retryAfterPage = !requested && busy;
                            requested = true;
                            await face.loadThrough(source.seq);
                            started = Date.now();
                            continue;
                        }
                    }
                    await pause();
                }
                if(current()){
                    recordFailure('jump','render');
                    state.historyNavigating=false;
					state.sourceNotice='matchRevealFailed';historyStatus();
                }
			}catch(error){if(current()){recordFailure('jump','error');state.historyNavigating=false;state.sourceNotice='matchRevealFailed';historyStatus();}}
        }

		function syncTarget(target, passive) {
			if (!state.adapter) return;
			var selected = passive ? state.adapter.refresh(state.target) : state.adapter.select(target || document.activeElement, state.target);
			if (selected) {
				var owner = state.positionOwner;
				if (owner && (owner.id !== selected.id || owner.panel !== selected.panel)) {
					resetBarPosition();
				}
				state.positionOwner = { id: selected.id, panel: selected.panel };
			}
			if (selected && state.target && selected.id === state.target.id && selected.anchor === state.target.anchor && selected.root === state.target.root && selected.panel === state.target.panel && selected.registration === state.target.registration) {
				if (state.origin && !originValid(state.origin)) { discardOrigin(); setStatus(returnFailure('unavailable'), false); }
				scheduleBarPosition();
				return;
			}
			if (!selected && !state.target) {
				if (isOpen()) runSearch(false);
				return;
			}
			clearDiagnostics();
            cancelCountEdit(false);
			closeContentPanel();
			discardOrigin();
			cancelPageIn();
			stopObserver();
			state.historyRevision=null;state.history = null; state.historySnapshot = null; // A new registration/store generation cannot reuse an old projection.
            state.target = selected;
			state.sessionId = selected ? selected.id : null;
			if (!isOpen()) return;
			startBarPositioning();
			setStatus(selected ? "" : unavailableStatus(), false);
			runSearch(false);
			startObserver();
			if (selected && state.scope === "whole" && state.query) schedulePageIn();
		}

		function checkHistoryContent() {
            var snapshot=state.historySnapshot,store=state.adapter?.nodes(state.target);
            if(state.scope==='whole'&&snapshot?.readComplete&&state.historyRevision?.check(store,snapshot))searchContentChanged();
        }
        function watchSession() {
			clearInterval(state.sessionTimer);
			state.sessionTimer = setInterval(function () {
				if (isOpen()) {syncTarget(null, true);checkHistoryContent();}
			}, SESSION_POLL_MS);
		}

		function stopWatchingSession() {
			clearInterval(state.sessionTimer);
			state.sessionTimer = 0;
		}
		//#endregion

		function icon(d, size) {
			var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			svg.setAttribute("width", size); svg.setAttribute("height", size);
			svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none");
			svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2");
			svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
			var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
			path.setAttribute("d", d);
			svg.appendChild(path);
			return svg;
		}

        function optionsIcon() {
            // Match the Host's fill-only IconEllipsisOutline artwork without
            // mounting a separate React tree inside this DOM-owned toolbar.
            var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            svg.setAttribute("width", "15"); svg.setAttribute("height", "15");
            svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("fill", "currentColor");
            svg.setAttribute("aria-hidden", "true");
            [3, 8, 13].forEach(function (x) {
                var dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
                dot.setAttribute("cx", String(x)); dot.setAttribute("cy", "8"); dot.setAttribute("r", "1");
                svg.appendChild(dot);
            });
            return svg;
        }

		function setLabel(node, label) {
			node.setAttribute("aria-label", label);
			node.title = label;
		}

		function button(localize, key, d, onClick) {
			var btn = document.createElement("button");
			btn.type = "button";
			localize(() => setLabel(btn, t(key)));
			btn.appendChild(icon(d, 14));
			btn.addEventListener("click", onClick);
			return btn;
		}

        function onQueryInput(input) {
            cancelCountEdit(false);
            cancelReturn('returnCancelled'); cancelNavigation();
            state.query = input.value;
            if (state.scope === "whole") { searchHistory(true); if (state.query) schedulePageIn(); return; }
            setStatus("", false); runSearch(false);
            if (state.ranges.length && highlightsSupported()) navigateToRange(state.ranges[state.index]);
        }
        function setScope(scope) {
            if (state.scope === scope) return;
            cancelCountEdit(false);
            cancelReturn('returnCancelled'); cancelNavigation(); cancelPageIn();
            state.scope = scope;
            state.ranges=[];state.index=-1;state.selection=null;updateScopeButton();setStatus("",false);
            runSearch(false);
            if (state.scope === "whole" && state.query) schedulePageIn();
        }

		function mountFindControls() {
			var container = state.overlay || document.body;
			if (!container || !state.bar || state.bar.parentNode === container) return;
			var focused = document.activeElement;
			container.append(state.bar, state.contentPanel, state.announcement);
			if (state.bar.contains(focused) || state.contentPanel.contains(focused)) focused.focus({ preventScroll: true });
		}

	function buildBar() {
			const copies = [];
			function localize(write) { copies.push(write); write(); }
			var bar = document.createElement("div");
			bar.id = BAR_ID;
			bar.setAttribute("role", "search");
			localize(() => bar.setAttribute("aria-label", t('findTitle')));
			var controls = document.createElement("div");
			controls.className = "controls";
			var closeBtn = buildMoveHeader(bar, controls, localize);
			var navigation = document.createElement("div");
			navigation.className = "navigation-controls";

			var input = document.createElement("input");
			input.type = "text";
			input.className = "query";
			localize(() => { input.placeholder = t('placeholder'); });
			localize(() => input.setAttribute("aria-label", t('placeholder')));
			input.addEventListener("input", function () { onQueryInput(input); });

			var contentBtn = document.createElement("button");
			contentBtn.type = "button";
			contentBtn.className = "content-filter";
			contentBtn.appendChild(optionsIcon());
			contentBtn.setAttribute("aria-expanded", "false");
			contentBtn.setAttribute("aria-controls", BAR_ID + "-content-panel");
			contentBtn.addEventListener("click", toggleContentPanel);

			var contentPanel = document.createElement("div");
			contentPanel.id = BAR_ID + "-content-panel";
			contentPanel.className = "content-panel";
			contentPanel.hidden = true;
			contentPanel.setAttribute("role", "group");
			localize(() => contentPanel.setAttribute("aria-label", t('contentButton')));
			// Keep the menu material on the fixed shell while only its contents scroll.
			var contentViewport = document.createElement("div");
			contentViewport.className = "content-viewport";
			var scopeGroup = document.createElement("fieldset");
			scopeGroup.className = "scope-group";
			var scopeLegend = document.createElement("legend");
			localize(() => { scopeLegend.textContent = t('scopeLegend'); });
			scopeGroup.appendChild(scopeLegend);
			var scopeInputs = {};
			["whole", "page"].forEach(function (scope) {
				var option = document.createElement("label");
				option.className = "content-option";
				var radio = document.createElement("input");
				radio.type = "radio";
				radio.name = BAR_ID + "-scope";
				radio.value = scope;
				radio.checked = state.scope === scope;
				radio.addEventListener("change", function () { if (radio.checked) setScope(scope); });
				var label = document.createElement("span");
				localize(() => { label.textContent = scope === "whole" ? t('scopeWhole') : t('scopePage'); });
				option.appendChild(radio); option.appendChild(label); scopeGroup.appendChild(option);
				scopeInputs[scope] = radio;
			});
			contentViewport.appendChild(scopeGroup);
			var contentGroup = document.createElement("fieldset");
			var legend = document.createElement("legend");
			localize(() => { legend.textContent = t('contentLegend'); });
			contentGroup.appendChild(legend);
			var contentOptions = document.createElement("div");
			contentOptions.className = "content-options";
			var contentInputs = {};
			CONTENT_TYPES.forEach(function (type) {
				var option = document.createElement("label");
				option.className = "content-option";
				var checkbox = document.createElement("input");
				checkbox.type = "checkbox";
				checkbox.id = BAR_ID + "-content-" + type;
				option.htmlFor = checkbox.id;
				checkbox.checked = state.contentTypes[type] === true;
				checkbox.addEventListener("change", function () { state.contentTypes[type] = checkbox.checked; contentSelectionChanged(); });
				var label = document.createElement("span");
				localize(() => { label.textContent = t('contentType.' + type); });
				option.appendChild(checkbox); option.appendChild(label); contentOptions.appendChild(option); contentInputs[type] = checkbox;
			});
			contentGroup.appendChild(contentOptions);
			contentViewport.appendChild(contentGroup);
			var resetContent = document.createElement("button");
			resetContent.type = "button";
			resetContent.className = "content-reset";
			localize(() => { resetContent.textContent = t('contentReset'); });
			resetContent.addEventListener("click", function () {
				CONTENT_TYPES.forEach(function (type) { state.contentTypes[type] = DEFAULT_CONTENT_TYPES[type]; contentInputs[type].checked = DEFAULT_CONTENT_TYPES[type]; });
				contentSelectionChanged();
			});
			contentGroup.appendChild(resetContent);
			contentPanel.appendChild(contentViewport);

			var count = document.createElement("button");
            count.type = "button"; count.className = "count"; count.hidden = true;
            count.setAttribute("aria-disabled", "true");
            var countState = document.createElement("span"); countState.className = "count";
            state.countState = countState;
            count.addEventListener("click", beginCountEdit);
            var countEditor = document.createElement("span");
            countEditor.className = "count-editor"; countEditor.hidden = true;
            var countInput = document.createElement("input");
            countInput.className = "count-input"; countInput.type = "text"; countInput.inputMode = "numeric"; countInput.autocomplete = "off";
            localize(() => countInput.setAttribute("aria-label", t('jumpNumber'))); countInput.setAttribute("aria-describedby", BAR_ID + "-count-hint");
            countInput.addEventListener("input", function () { countInput.removeAttribute("aria-invalid"); state.countHint.removeAttribute("data-error"); updateCountHint(); });
            countInput.addEventListener("blur", function () { cancelCountEdit(false); });
            countInput.addEventListener("compositionstart", function () { if (state.countEdit) state.countEdit.composing = true; });
            countInput.addEventListener("compositionend", function () { if (state.countEdit) state.countEdit.composing = false; });
            var countTotal = document.createElement("span"); countTotal.setAttribute("aria-hidden", "true");
            countEditor.append(countInput, countTotal);
            var countHint = document.createElement("span"); countHint.className = "count-hint"; countHint.id = BAR_ID + "-count-hint"; countHint.hidden = true;
            countHint.setAttribute("role", "status"); countHint.setAttribute("aria-atomic", "true");
            var countLive = document.createElement("span");
            countLive.setAttribute("role", "status"); countLive.setAttribute("aria-live", "polite"); countLive.setAttribute("aria-atomic", "true");
            countLive.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";
            state.countEditor = countEditor; state.countInput = countInput; state.countTotal = countTotal; state.countHint = countHint; state.countLive = countLive;

			var status = document.createElement("span");
			status.className = "status";
			status.setAttribute("role", "status");
			status.setAttribute("aria-live", "polite");
			status.setAttribute("aria-atomic", "true");
			localize(() => { status.title = t('stopTip'); });
			status.addEventListener("click", function () {
				if (!state.paging && !state.scanBusy) return;
				cancelPageIn();
				setStatus('incomplete', false);
			});

			controls.appendChild(input);
			controls.appendChild(countState); controls.appendChild(count); controls.appendChild(countEditor);
			var refreshBtn = button(localize, 'refreshHistory', "M20 7v5h-5M4 17v-5h5M6 8a7 7 0 0 1 12-2l2 3M4 15l2 3a7 7 0 0 0 12-2", function () {
				if (state.scope !== "whole") return;
				closeContentPanel(true);
				cancelPageIn(); cancelNavigation(); state.history = null; state.historySnapshot = null;
				searchHistory(true); startPageIn();
			});
			var refreshLabel = document.createElement("span");
			localize(() => { refreshLabel.textContent = t('refreshHistory'); });
			refreshBtn.appendChild(refreshLabel);
			var historyCommand = document.createElement("div");
			historyCommand.className = "history-command";
			historyCommand.appendChild(refreshBtn);
			contentViewport.appendChild(historyCommand);
            var searchCommand = document.createElement('div'); searchCommand.className = 'history-command';
            var searchConversations = document.createElement('button'); searchConversations.type = 'button';
            localize(() => { searchConversations.textContent = t('searchConversations'); });
            searchConversations.addEventListener('click', function () { state.conversationSearch?.open(state.query); });
            searchCommand.appendChild(searchConversations); contentViewport.appendChild(searchCommand);
			state.refreshBtn = refreshBtn;
            var updateCommand = document.createElement('div');
            updateCommand.className = 'history-command update-command';
            var currentVersion = document.createElement('p');
            currentVersion.className = 'update-version';
            localize(() => { currentVersion.textContent = t('currentVersion') + ' ' + __DSH_FIND_ALL_VERSION__; });
            var openPluginBtn = document.createElement('button');
            openPluginBtn.type = 'button';
            localize(() => { openPluginBtn.textContent = t('openPlugin'); });
            openPluginBtn.hidden = true;
            var updateGuide = document.createElement('a');
            updateGuide.className = 'feedback-issue'; localize(() => { updateGuide.textContent = t('updateGuide'); });
            localize(() => { updateGuide.href = t('updateGuideHref'); });
            updateGuide.target = '_blank'; updateGuide.rel = 'noopener noreferrer';
            openPluginBtn.addEventListener('click', function () {
                var navigation = state.ctx?.get?.('pluginNavigation');
                if (typeof navigation?.openBundle !== 'function') {
                    openPluginBtn.hidden = true;
                    updateGuide.focus({ preventScroll: true });
                    return;
                }
                close();
                navigation.openBundle(__DSH_FIND_ALL_PACKAGE__);
            });
            updateCommand.append(currentVersion, openPluginBtn, updateGuide);
            contentViewport.appendChild(updateCommand);
            state.openPluginBtn = openPluginBtn;
            var diagnosticCommand = document.createElement('div');
            diagnosticCommand.className = 'history-command diagnostic-command';
            var diagnosticBtn = button(localize, 'copyDiagnostics', 'M9 5H5v16h12v-4M9 3h12v12H9z', copyDiagnostics);
            var diagnosticLabel = document.createElement('span');
            localize(() => { diagnosticLabel.textContent = t('copyDiagnostics'); });
            diagnosticBtn.appendChild(diagnosticLabel);
            var diagnosticFeedback = document.createElement('span');
            diagnosticFeedback.className = 'diagnostic-feedback';
            diagnosticFeedback.setAttribute('role', 'status');
            var feedbackIssue = document.createElement('a');
            feedbackIssue.className = 'feedback-issue';
            var feedbackLabel = document.createTextNode('');
            feedbackIssue.appendChild(feedbackLabel);
            localize(() => { feedbackLabel.data = t('feedbackIssue'); });
            feedbackIssue.href = 'https://github.com/Ryuu-64/dsh-find-all/issues/new';
            feedbackIssue.target = '_blank'; feedbackIssue.rel = 'noopener noreferrer';
            feedbackIssue.appendChild(icon('M14 3h7v7M21 3l-9 9M10 5H5v14h14v-5', 14));
            var feedbackPrivacy = document.createElement('p');
            feedbackPrivacy.className = 'feedback-privacy'; localize(() => { feedbackPrivacy.textContent = t('feedbackPrivacy'); });
            feedbackPrivacy.id = BAR_ID + '-feedback-privacy'; feedbackIssue.setAttribute('aria-describedby', feedbackPrivacy.id);
            diagnosticCommand.append(diagnosticBtn, diagnosticFeedback, feedbackIssue, feedbackPrivacy);
            contentViewport.appendChild(diagnosticCommand);
            var aboutCommand = document.createElement('div');
            aboutCommand.className = 'history-command';
            var aboutBtn = document.createElement('button');
            aboutBtn.type = 'button'; localize(() => { aboutBtn.textContent = t('about'); });
            aboutBtn.disabled = !state.aboutAvailable;
            if (!state.aboutAvailable) localize(() => { aboutBtn.title = t('aboutUnavailable'); });
            aboutBtn.setAttribute('aria-haspopup', 'dialog');
            aboutBtn.addEventListener('click', openAbout);
            aboutCommand.appendChild(aboutBtn); contentViewport.appendChild(aboutCommand);
            state.diagnosticBtn = diagnosticBtn;
            state.diagnosticFeedback = diagnosticFeedback;
			navigation.appendChild(button(localize, 'prev', "m18 15-6-6-6 6", function () { goTo(-1); }));
			navigation.appendChild(button(localize, 'next', "m6 9 6 6 6-6", function () { goTo(1); }));
			var returnBtn = document.createElement('button');
			returnBtn.type = 'button'; returnBtn.setAttribute('data-find-all-return', '');
			returnBtn.hidden = true;
			returnBtn.appendChild(icon('M9 10H4l5-5M4 10h10a6 6 0 0 1 0 12h-3', 14));
			var returnLabel = document.createElement('span');
			returnLabel.className = 'return-label';
			returnBtn.appendChild(returnLabel);
			returnBtn.addEventListener('click', returnToOrigin);
			state.returnBtn = returnBtn;
			navigation.appendChild(returnBtn);
			navigation.appendChild(contentBtn);
			// The portal follows its trigger in keyboard order without trapping focus.
			contentPanel.addEventListener("keydown", function (event) {
				if (event.key !== "Tab") return;
				if (event.shiftKey && event.target === scopeInputs[state.scope]) {
					event.preventDefault(); closeContentPanel(true);
				} else if (!event.shiftKey && event.target === (aboutBtn.disabled ? feedbackIssue : aboutBtn)) {
					event.preventDefault(); closeContentPanel(); closeBtn.focus({ preventScroll: true });
				}
			});
			controls.appendChild(navigation);
			bar.appendChild(countHint); bar.appendChild(status); bar.appendChild(countLive);
            var searchReturn = document.createElement('button'); searchReturn.type = 'button'; searchReturn.hidden = true;
            localize(() => { searchReturn.textContent = t('searchReturn'); });
            searchReturn.style.cssText = 'align-self:flex-start;background:transparent;color:inherit;border:0;text-decoration:underline;cursor:pointer;font-size:12px';
            searchReturn.addEventListener('click', function () { state.conversationSearch?.open(); });
            var searchHint = document.createElement('span'); searchHint.hidden = true;
            searchHint.style.cssText = 'font-size:12px;white-space:normal;max-width:420px';
            state.crossSearchReturn = searchReturn; state.crossSearchHint = searchHint;
            bar.append(searchHint, searchReturn);

			state.bar = bar;
			state.input = input;
			state.count = count;
			state.status = status;
			state.scopeInputs = scopeInputs;
			state.contentBtn = contentBtn;
			state.contentPanel = contentPanel;
			state.contentInputs = contentInputs;
			state.refreshCopy = () => {
				for (const write of copies) write();
				updateScopeButton();
				updateReturnButton();
				state.renderStatus?.();
				announce(state.announcementKey);
				setDiagnosticMessage(state.diagnosticMessage);
				updateCount();
			};
			updateScopeButton();
			updateContentButton();
			var announcement = document.createElement('span');
			announcement.setAttribute('role', 'status'); announcement.setAttribute('aria-live', 'polite');
			announcement.setAttribute('aria-atomic', 'true');
			announcement.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
			state.announcement = announcement;
			mountFindControls();
		}

		function open(target, seed) {
			if (typeof document === "undefined" || document.body === null) return;
			state.conversationSearch?.interruptDockJump();
			clearConversationJump();
			var wasOpen = isOpen();
			syncTarget(target || document.activeElement, false);
			if (!wasOpen) state.origin = captureReadingOrigin();
			if (!state.bar) buildBar();
			state.bar.style.display = "flex";
			startBarPositioning();
			updateReturnButton();
			announce('');
			var selection = "";
			try { selection = String(window.getSelection()).trim(); } catch (error) {}
            if (typeof seed === "string") state.query = seed;
			if (typeof seed !== "string" && state.target && selection && selection.length <= 200 && selection !== state.query) {
				state.query = selection;
			}
			state.input.value = state.query;
			state.input.focus();
			state.input.select();
			runSearch(false);
			if (!state.query && state.target && state.adapter && state.adapter.valid(state.target) && !state.origin) {
				setStatus('originUnavailable', false);
			}
			startObserver();
			watchSession();
			if (state.scope === "whole" && state.query) schedulePageIn();
		}

		function close() {
            state.conversationSearch?.cancelHandoff();
            state.crossSearch = null;
            closeAbout();
            cancelCountEdit(false);
            resetDiagnosticCopy();
			closeContentPanel();
			discardOrigin();
			cancelPageIn();
			stopWatchingSession();
			stopBarPositioning();
			state.manualPosition = state.positionOwner = null;
			if (state.bar) { state.bar.style.display = "none"; state.bar.removeAttribute("data-positioned"); }
			state.ranges = [];
            state.hits=[];state.total=0;state.scanQuery=null;
			state.index = -1;
			state.selection = null;
			setStatus("", false);
			paint(); // clears registered highlights
			updateCount();
			stopObserver();
		}

		function isOpen() {
			return !!state.bar && state.bar.style.display !== "none";
		}

		function t(key, params) { return state.translate(key, params); }

		function apply(ctx) {
			var react = require("react");
			var ui = require("@deepseek-ai/dsh-client-ui-primitives");
			state.aboutAvailable = !!ui.Modal;
			var SearchIcon = ui.IconSearchOutlineRegular || ui.IconSearchOutline16;
			state.ctx = ctx;
			state.translate = installClientLocale(ctx, FIND_LOCALE, { zh, en }, () => state.refreshCopy?.());
			state.searchContent=createSearchContentService(searchContentChanged);
			if(typeof ctx.provide==='function')ctx.provide(SEARCH_CONTENT_SERVICE,state.searchContent);
            state.writeClipboard = typeof ui.writeClipboard === "function" ? ui.writeClipboard : null;
            // A child dependency scope may remain pending on an older Host;
            // sessions/slots (and loaded-only search) keep running independently.
            if(typeof ctx.inject==='function')ctx.inject(['remote','remote.session'],function(remoteCtx){
                remoteCtx.effect(function(){
                    state.remote=remoteCtx.remote;
                    if(isOpen()&&state.scope==='whole'&&state.query)schedulePageIn();
                    return function(){cancelCountEdit(false);clearDiagnostics();cancelNavigation();cancelPageIn();state.remote=null;state.history=null;state.historySnapshot=null;state.hits=[];state.total=0;state.scanQuery=null;if(state.scope==='whole'){state.ranges=[];state.index=-1;paint();if(isOpen())setStatus('noService',false);}};
                });
            });
            try {
                var userBinding=typeof ui.projectUserText === "function" ? null : createUserProjectionBinding(ctx,searchContentChanged);
                state.projector=createProjector(ui,react,document,userBinding?.project);
                if(userBinding)ctx.effect(function(){return function(){userBinding.dispose();};});
            } catch(error) { state.projector=null; }
			state.adapter = createHostAdapter(ctx, function () {
				if (isOpen()) {syncTarget(null, true);checkHistoryContent();}
			});
            if (typeof ctx.inject === "function") state.conversationSearch = installConversationSearch(ctx, react, ui, {
                closeFind: close,
                clearJump: clearConversationJump,
                jumpToSummary: jumpToSummary,
                openFind: function (sessionId, query) {
                    if (!state.mounted || !state.adapter) return false;
                    var target = state.adapter.forSession(sessionId);
                    if (!target || !state.adapter.valid(target)) return false;
                    state.crossSearch = { id: sessionId, query: query };
                    open(target.anchor, query);
                    return state.target?.id === sessionId;
                }
            });
            function AboutPanel() {
                var copy = react.useState(''), copyStatus = copy[0], setCopyStatus = copy[1];
                var details = react.useRef(null);
                react.useLayoutEffect(function () {
                    var dialog = details.current && details.current.closest('[role="dialog"]');
                    var trigger = state.contentBtn;
                    // Older admitted Hosts export Modal without useModalLayer. Only those
                    // Hosts need the compatibility focus layer; modern Hosts keep ownership.
                    var legacy = typeof ui.useModalLayer !== 'function';
                    function items() { return Array.from(dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),[tabindex="0"]')).filter(function (item) { return !item.closest('[hidden],[inert]'); }); }
                    function topmost() { return dialog && Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"],[role="menu"]')).pop() === dialog; }
                    function focusFirst() { focusWithoutScroll(items()[0] || dialog); }
                    function keydown(event) {
                        if (!topmost() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
                        if (event.key === 'Escape') {
                            // Old Modal's document listener has no IME/repeat guard.
                            event.stopPropagation();
                            if (event.isComposing || event.keyCode === 229) return;
                            event.preventDefault();
                            if (!event.repeat) closeAbout();
                        } else if (event.key === 'Tab') {
                            var controls = items(), first = controls[0] || dialog, last = controls[controls.length - 1] || dialog;
                            if (!dialog.contains(document.activeElement) || document.activeElement === dialog || document.activeElement === (event.shiftKey ? first : last)) {
                                event.preventDefault(); focusWithoutScroll(event.shiftKey ? last : first);
                            }
                        }
                    }
                    function focusin(event) { if (topmost() && !dialog.contains(event.target)) focusFirst(); }
                    if (legacy && dialog) {
                        if (!dialog.contains(document.activeElement)) focusFirst();
                        window.addEventListener('keydown', keydown, true);
                        window.addEventListener('focusin', focusin, true);
                    }
                    // Modern Modal's child layout effect has already captured the trigger.
                    if (state.bar && state.aboutOwner) state.bar.inert = true;
                    return function () {
                        window.removeEventListener('keydown', keydown, true);
                        window.removeEventListener('focusin', focusin, true);
                        if (state.bar) state.bar.inert = false;
                        if (legacy && state.mounted && isOpen() && trigger && trigger.isConnected) focusWithoutScroll(trigger);
                    };
                }, []);
                function requestClose() {
                    // Older Modal closes on every document Escape. Ignore requests from
                    // behind a newer dialog/menu rather than dismissing two layers at once.
                    var dialog = details.current && details.current.closest('[role="dialog"]');
                    if (dialog && Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"],[role="menu"]')).pop() === dialog) closeAbout();
                }
                async function copyGroup() {
                    if (copyStatus === 'pending') return;
                    var owner = state.aboutOwner, epoch = state.aboutEpoch;
                    setCopyStatus('pending');
                    var copied = false;
                    try { copied = typeof state.writeClipboard === 'function' && await state.writeClipboard('1129212995') === true; } catch (error) {}
                    if (state.mounted && state.aboutOwner === owner && state.aboutEpoch === epoch) setCopyStatus(copied ? 'copied' : 'failed');
                }
                function link(label, href) { return react.createElement('a', { href: href, target: '_blank', rel: 'noopener noreferrer' }, label); }
                var repository = 'https://github.com/Ryuu-64/dsh-find-all';
                return react.createElement(ui.Modal, {
                    open: true, onClose: requestClose, title: 'dsh-find-all',
                    closeLabel: t('aboutClose'), description: t('aboutDescription'),
                    className: 'dsh-find-all-about', contentClassName: 'dsh-find-all-about-content'
                }, react.createElement('div', { ref: details, className: 'dsh-find-all-about-details' },
                    react.createElement('p', null, t('aboutAuthor') + ': ', link('Ryuu-64', 'https://github.com/Ryuu-64')),
                    react.createElement('section', null,
                        react.createElement('h3', null, t('aboutSupport')),
                        react.createElement('div', { className: 'dsh-find-all-about-links' }, link(t('feedbackIssue'), repository + '/issues/new'), link(t('aboutRepository'), repository)),
                        react.createElement('p', { className: 'dsh-find-all-about-status' }, t('feedbackPrivacy')),
                        react.createElement('div', { className: 'dsh-find-all-about-group' },
                            react.createElement('span', null, t('aboutGroup') + ': 1129212995'),
                            react.createElement(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', disabled: copyStatus === 'pending', onClick: copyGroup }, t('aboutCopy'))),
                        react.createElement('p', { role: 'status', className: 'dsh-find-all-about-status' }, copyStatus === 'pending' ? t('aboutCopying') : copyStatus === 'copied' ? t('aboutCopied') : copyStatus === 'failed' ? t('aboutCopyFailed') : '')),
                    react.createElement('section', null,
                        react.createElement('h3', null, t('aboutCredits')),
                        react.createElement('p', null, t('aboutUpstream')),
                        react.createElement('div', { className: 'dsh-find-all-about-links' },
                            link('secyborg/dsh-find-bar', 'https://github.com/secyborg/dsh-find-bar'),
                            link('MIT', repository + '/blob/main/LICENSE'), link(t('aboutNotices'), repository + '/blob/main/NOTICE.md')))));
            }
			function SessionFind(props) {
				var anchor = react.useRef(null);
                var about = react.useState(false);
                react.useEffect(function () {
                    var button = anchor.current && anchor.current.querySelector('button[data-find-all-session]');
                    if (!button) return;
                    var owner = { setOpen: about[1] };
                    state.aboutViews.set(button, owner);
                    return function () {
                        state.aboutViews.delete(button);
                        if (state.aboutOwner === owner) closeAbout();
                    };
                }, [props.sessionId]);
				var nodes = typeof props.useChat === 'function' ? props.useChat(function (snapshot) { return snapshot.nodes; }) : null;
				react.useEffect(function () {
					if (!anchor.current || !props.sessionId) return;
					// Older supported Button exports do not forward refs. Always
					// register the real button rather than the sizing-neutral wrapper.
					var button = anchor.current.querySelector("button[data-find-all-session]");
					if (button) return state.adapter.mount(button, props.sessionId, nodes);
				}, [props.sessionId, nodes]);
				return react.createElement("span", { ref: anchor, style: { display: "inline-flex", flex: "none" } },
					react.createElement(ui.Button, {
					type: "button", size: "sm", variant: "ghost", title: t('find'), "aria-label": t('find'),
					style: { flex: "none", width: 28, padding: 0, color: "var(--dsw-alias-label-secondary)" },
					"data-find-all-session": props.sessionId,
					onClick: function (event) { open(event.currentTarget); }
				}, react.createElement(SearchIcon, { size: 15 })), about[0] ? react.createElement(AboutPanel) : null);
			}
			ctx.slots.inject("conversation.session.header.utilities", function () {
				return ctx.slots.register({ name: "conversation.session.header.utilities", id: "dsh-find-all", locale: FIND_LOCALE }, SessionFind);
			});
			function FindOverlay() {
				var anchor = react.useRef(null);
				react.useLayoutEffect(function () {
					var owner = anchor.current;
					state.overlay = owner;
					mountFindControls();
					return function () {
						if (state.overlay !== owner) return;
						state.overlay = null;
						mountFindControls();
					};
				}, []);
				return react.createElement("div", { ref: anchor, style: { display: "contents" } });
			}
			ctx.slots.inject("shell.overlay", function () {
				return ctx.slots.register({ name: "shell.overlay", id: "dsh-find-all-find-bar" }, FindOverlay);
			});
			ctx.effect(function () {
                state.mounted = true;
				injectCss();
				var handler = createHandlers({
					matchNumberKey: matchNumberKey,
                    open: open, close: function () { if (!closeContentPanel(true)) close(); }, goTo: goTo, isOpen: isOpen,
					ownsKeys: function (event) {
                        if (state.aboutOwner || state.conversationSearch?.isOpen()) return false;
						var path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
						return !path.some(function (node) {
							return node && node.closest && node.closest('dialog[open], [aria-modal="true"], [role="menu"], .monaco-editor, .cm-editor, .CodeMirror');
						});
					},
					isBarInput: function (target) { return target === state.input; }
				});
				function focus(event) {
                    if (state.aboutOwner || state.conversationSearch?.isOpen()) return;
                    if (state.countEdit && !state.countEditor.contains(event.target)) cancelCountEdit(false);
					var inContent = state.contentPanel && state.contentPanel.contains(event.target);
					if (!inContent && !state.contentBtn?.contains(event.target)) closeContentPanel();
					if (!inContent && (!state.bar || !state.bar.contains(event.target))) syncTarget(event.target);
				}
				function readingFocus(event) {
					// Reader activity may refresh the registered main frame, but cannot
					// select an embedded sidebar or change the search scope.
					if (event.isTrusted && event.target && event.target.closest && event.target.closest('[data-conversation-scroll]')) focus(event);
				}
				function interruptReading(event) {
					if (event.isTrusted && event.target.closest?.('[data-conversation-scroll]') &&
						!event.target.closest('input, textarea, [contenteditable="true"]') &&
						(event.type !== 'keydown' || /^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(event.key))) {
						state.conversationSearch?.interruptDockJump();
					}
					if ((!state.restoring && !state.navigationTimer && !state.historyNavigating) || !state.target) return;
					var viewport = readingViewport(state.target);
					if (!viewport || !viewport.scroll.contains(event.target)) return;
					if (event.type === 'keydown' && !/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(event.key)) return;
					if (event.target.closest('input, textarea, [contenteditable="true"]')) return;
					cancelReturn('returnCancelled'); cancelNavigation();
				}
				['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (type) { window.addEventListener(type, interruptReading, true); });
				window.addEventListener("keydown", handler, true);
				window.addEventListener("focusin", focus, true);
				window.addEventListener("pointerdown", focus, true);
				window.addEventListener("wheel", readingFocus, true);
				function blur() { cancelCountEdit(false); finishBarDrag(); }
				window.addEventListener("blur", blur);
				window.addEventListener("resize", scheduleBarPosition);
				window.addEventListener("scroll", scheduleBarPosition, true);
				return function () {
                    state.mounted = false; closeAbout(); state.aboutViews.clear(); clearDiagnostics();
					['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (type) { window.removeEventListener(type, interruptReading, true); });
					window.removeEventListener("keydown", handler, true);
					window.removeEventListener("focusin", focus, true);
					window.removeEventListener("pointerdown", focus, true);
					window.removeEventListener("wheel", readingFocus, true);
					window.removeEventListener("blur", blur);
					window.removeEventListener("resize", scheduleBarPosition);
					window.removeEventListener("scroll", scheduleBarPosition, true);
					close();
					state.query = "";
					if (state.bar) state.bar.remove();
					if (state.contentPanel) state.contentPanel.remove();
					if (state.announcement) state.announcement.remove();
					state.announcement = state.returnBtn = null;
                    state.diagnosticBtn = state.diagnosticFeedback = state.writeClipboard = null;
                    state.openPluginBtn = null;
					var style = document.querySelector('style[data-plugin-css="dsh-find-all/bar.css"]');
					if (style) style.remove();
					state.countState = state.countEditor = state.countInput = state.countTotal = state.countHint = state.countLive = null;
                    state.bar = state.input = state.count = state.status = state.scopeInputs = state.contentBtn = state.contentPanel = state.contentInputs = null;
                    state.conversationSearch = state.crossSearch = state.crossSearchReturn = state.crossSearchHint = null;
					state.adapter.clear();
					state.refreshCopy = state.renderStatus = null;
					state.target = state.ctx = state.remote = state.history = state.historySnapshot = state.projector = state.searchContent = null;
				};
			}, "find-all: browser lifecycle");
		}

export { apply, resolveScope, createHostAdapter, findIndices, findMatches, collectRanges, createHandlers, runPageIn };
export const inject = ["sessions", "slots"];
