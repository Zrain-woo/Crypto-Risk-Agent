"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { streamRiskAssistant } from "@/lib/api";

type ChatRole = "user" | "assistant";

type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

type SelectionAskState = {
  text: string;
  context: Record<string, unknown>;
  position: {
    x: number;
    y: number;
  };
};

const quickQuestions = [
  "解释这段话是什么意思",
  "这段内容反映了什么风险？",
  "这可能影响哪些币种？",
  "普通用户需要注意什么？",
];

const initialMessages: ChatMessage[] = [
  {
    id: "selection-assistant-welcome",
    role: "assistant",
    content: "选中页面上的新闻、报告、币种说明或模拟盘事件后，我可以先引用它，再等你输入问题后一起分析。",
  },
];

export default function AskAIOnSelection() {
  const [selectionAsk, setSelectionAsk] = useState<SelectionAskState | null>(null);
  const [quotedSelection, setQuotedSelection] = useState<SelectionAskState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    if (!drawerOpen) return;
    window.setTimeout(() => inputRef.current?.focus(), 80);
  }, [drawerOpen, quotedSelection]);

  useEffect(() => {
    const handleSelectionEnd = () => {
      window.setTimeout(() => {
        const nextSelection = readCurrentSelection();
        if (!nextSelection) {
          setSelectionAsk(null);
          return;
        }
        setSelectionAsk(nextSelection);
      }, 0);
    };

    const hideSelectionButton = () => setSelectionAsk(null);

    document.addEventListener("mouseup", handleSelectionEnd);
    document.addEventListener("touchend", handleSelectionEnd);
    document.addEventListener("keyup", handleSelectionEnd);
    window.addEventListener("scroll", hideSelectionButton, true);

    return () => {
      document.removeEventListener("mouseup", handleSelectionEnd);
      document.removeEventListener("touchend", handleSelectionEnd);
      document.removeEventListener("keyup", handleSelectionEnd);
      window.removeEventListener("scroll", hideSelectionButton, true);
    };
  }, []);

  function openQuoteComposer(selection: SelectionAskState) {
    setQuotedSelection(selection);
    setSelectionAsk(null);
    setDrawerOpen(true);
    setError("");
    clearBrowserSelection();
  }

  async function sendAssistantMessage(userQuestion: string, selection: SelectionAskState | null) {
    if (loading) return;
    const normalizedQuestion = userQuestion.trim() || (selection ? "请解释这段内容" : "");
    if (!normalizedQuestion) return;

    setError("");
    setQuestion("");

    const context = selection
      ? buildSelectionContext(selection, normalizedQuestion)
      : buildPlainAssistantContext(normalizedQuestion);
    const displayQuestion = selection
      ? `${normalizedQuestion}\n\n引用内容：${truncateText(selection.text, 180)}`
      : normalizedQuestion;
    const replyId = `selection-reply-${Date.now()}`;

    setMessages((items) => [
      ...items,
      { id: `selection-user-${Date.now()}`, role: "user", content: displayQuestion },
      { id: replyId, role: "assistant", content: "" },
    ]);
    if (selection) setQuotedSelection(null);
    setLoading(true);

    try {
      await streamRiskAssistant(
        normalizedQuestion,
        context,
        (chunk) => {
          setMessages((items) =>
            items.map((item) =>
              item.id === replyId ? { ...item, content: item.content + chunk } : item
            )
          );
        },
        {
          selectedText: selection?.text,
          userQuestion: normalizedQuestion,
        }
      );
    } catch (assistantError) {
      console.error(assistantError);
      setMessages((items) => items.filter((item) => item.id !== replyId));
      setError("助手暂时无法回答，请检查后端服务或稍后重试。");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendAssistantMessage(question, quotedSelection);
  }

  return (
    <>
      {selectionAsk && !drawerOpen && (
        <button
          data-selection-assistant="true"
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => openQuoteComposer(selectionAsk)}
          className="fixed z-[80] inline-flex h-10 -translate-x-1/2 items-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-bold text-white shadow-2xl shadow-slate-900/25 transition-colors duration-200 hover:bg-blue-700"
          style={{ left: selectionAsk.position.x, top: selectionAsk.position.y }}
        >
          <BotIcon />
          询问 AI
        </button>
      )}

      {!selectionAsk && !drawerOpen && (
        <button
          data-selection-assistant="true"
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="fixed bottom-6 right-6 z-[80] flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-2xl shadow-blue-200 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700"
          aria-label="打开 AI 风控助手"
        >
          <BotIcon />
        </button>
      )}

      {drawerOpen && (
        <button
          data-selection-assistant="true"
          type="button"
          className="fixed inset-0 z-[85] bg-slate-950/20 backdrop-blur-[1px] xl:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="关闭选中问答遮罩"
        />
      )}

      <aside
        data-selection-assistant="true"
        className={`fixed inset-y-0 right-0 z-[90] w-full max-w-[430px] transform border-l border-blue-100 bg-white shadow-2xl shadow-slate-900/20 transition-transform duration-300 sm:right-4 sm:top-[108px] sm:bottom-6 sm:h-[calc(100vh-132px)] sm:rounded-lg sm:border ${
          drawerOpen ? "translate-x-0" : "translate-x-full sm:translate-x-[calc(100%+2rem)]"
        }`}
        aria-hidden={!drawerOpen}
      >
        <section className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-blue-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <BotIcon />
              </div>
              <div>
                <p className="font-bold text-slate-950">AI风控助手</p>
                <p className="text-xs text-slate-500">金融与加密风险问答</p>
              </div>
            </div>
            <button
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors duration-200 hover:bg-blue-50 hover:text-slate-900"
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="关闭 AI 风控助手"
            >
              ×
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-4 p-5">
            <div className="risk-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              {messages.map((message) => (
                <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap rounded-lg px-4 py-3 text-sm leading-7 ${
                      message.role === "user"
                        ? "bg-blue-600 font-semibold text-white"
                        : "border border-blue-100 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {message.role === "assistant" ? <MarkdownMessage content={message.content || "正在整理回答..."} /> : message.content}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            {quotedSelection && (
              <section className="rounded-lg border border-blue-100 bg-blue-50/80 p-3 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">已引用选中内容</p>
                    <p className="mt-2 max-h-20 overflow-y-auto whitespace-pre-wrap rounded-md bg-white px-3 py-2 text-xs leading-5 text-slate-700">
                      {quotedSelection.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuotedSelection(null)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-blue-500 transition-colors duration-200 hover:bg-white hover:text-slate-950"
                    aria-label="移除引用内容"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {quickQuestions.map((quickQuestion) => (
                    <button
                      key={quickQuestion}
                      type="button"
                      disabled={loading}
                      onClick={() => setQuestion(quickQuestion)}
                      className="rounded-md border border-blue-100 bg-white px-2 py-1.5 text-left text-xs font-semibold text-blue-700 transition-colors duration-200 hover:bg-blue-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {quickQuestion}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <form onSubmit={handleSubmit} className="flex h-12 items-center gap-3 rounded-lg border border-blue-100 bg-slate-50 px-3 text-sm">
              <input
                ref={inputRef}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-slate-700 outline-none placeholder:text-slate-400"
                placeholder={quotedSelection ? "输入你的问题，留空则默认解释这段内容..." : "直接向 AI 风控助手提问..."}
              />
              <button
                type="submit"
                disabled={loading || (!quotedSelection && !question.trim())}
                className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white transition-colors duration-200 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="发送问题"
              >
                <SendIcon />
              </button>
            </form>
            <p className="text-xs text-slate-400">内容由 AI 生成，仅供风险理解参考</p>
          </div>
        </section>
      </aside>
    </>
  );
}

function readCurrentSelection(): SelectionAskState | null {
  const fromEditable = readEditableSelection();
  if (fromEditable) return fromEditable;

  const selection = window.getSelection();
  const rawText = selection?.toString().trim() || "";
  const text = normalizeSelectionText(rawText);
  if (!selection || text.length < 2 || selection.rangeCount === 0) return null;

  const anchorElement = getElementFromSelectionNode(selection.anchorNode);
  const focusElement = getElementFromSelectionNode(selection.focusNode);
  if (anchorElement?.closest("[data-selection-assistant]") || focusElement?.closest("[data-selection-assistant]")) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const rect = getSelectionRect(range);
  if (!rect) return null;

  return {
    text,
    context: readSelectionAiContext(selection),
    position: {
      x: clampNumber(rect.left + rect.width / 2, 72, window.innerWidth - 72),
      y: clampNumber(rect.top - 44, 12, window.innerHeight - 56),
    },
  };
}

function readEditableSelection(): SelectionAskState | null {
  const element = document.activeElement;
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) return null;
  if (element.closest("[data-selection-assistant]")) return null;
  const start = element.selectionStart ?? 0;
  const end = element.selectionEnd ?? 0;
  if (end <= start) return null;
  const text = normalizeSelectionText(element.value.slice(start, end));
  if (text.length < 2) return null;
  const rect = element.getBoundingClientRect();
  return {
    text,
    context: {},
    position: {
      x: clampNumber(rect.left + rect.width / 2, 72, window.innerWidth - 72),
      y: clampNumber(rect.top - 44, 12, window.innerHeight - 56),
    },
  };
}

function getSelectionRect(range: Range): DOMRect | null {
  const rect = range.getBoundingClientRect();
  if (rect && (rect.width > 0 || rect.height > 0)) return rect;
  const clientRect = Array.from(range.getClientRects()).find((item) => item.width > 0 || item.height > 0);
  return clientRect || null;
}

function normalizeSelectionText(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 3000);
}

function truncateText(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 3))}...`;
}

function clampNumber(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function getElementFromSelectionNode(node: Node | null) {
  if (!node) return null;
  if (node.nodeType === Node.ELEMENT_NODE) return node as Element;
  return node.parentElement;
}

function readSelectionAiContext(selection: Selection): Record<string, unknown> {
  const anchorElement = getElementFromSelectionNode(selection.anchorNode);
  const focusElement = getElementFromSelectionNode(selection.focusNode);
  const container =
    anchorElement?.closest("[data-ai-context]") ||
    focusElement?.closest("[data-ai-context]");
  const rawContext = container?.getAttribute("data-ai-context");
  if (!rawContext) return {};

  try {
    const parsed = JSON.parse(rawContext) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function pickContextString(context: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = context[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value) && value.length) return value.map(String).join(" / ");
    if (typeof value === "number") return String(value);
  }
  return "";
}

function buildSelectionContext(selection: SelectionAskState, userQuestion: string) {
  const selectedContext = selection.context || {};
  const coin = pickContextString(selectedContext, ["coin", "symbol", "coins", "affected_symbols", "affected_assets"]);
  const newsTitle = pickContextString(selectedContext, ["news_title", "title", "top_news_title"]);
  const pageType = pickContextString(selectedContext, ["page_type", "type"]) || inferPageType();

  return {
    source: "global_text_selection",
    selected_text: selection.text,
    user_question: userQuestion,
    page_type: pageType,
    page_title: document.title,
    page_path: window.location.pathname,
    page_context: "用户在 CryptoRisk 网站界面中引用了一段文字，希望理解其加密货币风控含义。",
    coin,
    news_title: newsTitle,
    selected_context: selectedContext,
  };
}

function buildPlainAssistantContext(userQuestion: string) {
  return {
    source: "global_assistant_chat",
    user_question: userQuestion,
    page_type: inferPageType(),
    page_title: document.title,
    page_path: window.location.pathname,
    page_context: "用户正在 CryptoRisk 网站界面中直接向 AI 风控助手提问。",
  };
}

function inferPageType() {
  const path = window.location.pathname;
  if (path.startsWith("/sim")) return "sim_trading";
  if (path.startsWith("/news/")) return "news_detail";
  if (path.startsWith("/news")) return "news_ranking";
  if (path.startsWith("/coins/")) return "coin_detail";
  if (path.startsWith("/coins")) return "coin_ranking";
  if (path.startsWith("/reports")) return "reports";
  if (path.startsWith("/analysis") || path.startsWith("/analysize")) return "risk_analysis";
  return "dashboard";
}

function clearBrowserSelection() {
  try {
    window.getSelection()?.removeAllRanges();
  } catch {
    // Ignore browser selection edge cases.
  }
}

function MarkdownMessage({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const elements: ReactNode[] = [];
  let listItems: string[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(" ");
    elements.push(
      <p key={`p-${elements.length}`} className="my-2 first:mt-0 last:mb-0">
        {renderInlineMarkdown(text)}
      </p>
    );
    paragraph = [];
  };

  const flushList = () => {
    if (!listItems.length) return;
    elements.push(
      <ul key={`ul-${elements.length}`} className="my-2 list-disc space-y-1 pl-5">
        {listItems.map((item, index) => (
          <li key={`${index}-${item}`}>{renderInlineMarkdown(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      elements.push(
        <p key={`h-${elements.length}`} className={heading[1].length === 1 ? "mt-1 text-base font-bold" : "mt-2 text-sm font-bold"}>
          {renderInlineMarkdown(heading[2])}
        </p>
      );
      return;
    }

    const listMatch = line.match(/^[-*]\s+(.+)$/) || line.match(/^\d+\.\s+(.+)$/);
    if (listMatch) {
      flushParagraph();
      listItems.push(listMatch[1]);
      return;
    }

    flushList();
    paragraph.push(line);
  });

  flushParagraph();
  flushList();

  return <div className="break-words">{elements}</div>;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push(
        <code key={`code-${match.index}`} className="rounded bg-blue-50 px-1 py-0.5 text-[0.92em] text-blue-700">
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(
        <strong key={`strong-${match.index}`} className="font-bold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function IconSvg({ children }: { children: ReactNode }) {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function SendIcon() { return <IconSvg><path d="M22 2 11 13" /><path d="m22 2-7 20-4-9-9-4z" /></IconSvg>; }
function BotIcon() { return <IconSvg><rect x="5" y="8" width="14" height="11" rx="4" /><path d="M12 4v4" /><path d="M9 13h.01" /><path d="M15 13h.01" /><path d="M10 17h4" /></IconSvg>; }
