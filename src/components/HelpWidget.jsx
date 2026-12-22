import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AssistantMarkdown from "@/components/AssistantMarkdown";
import { BrandMark } from "@/components/Brand";
import Icon from "@/components/Icons";
import { ChatComposer, ChatError, chatFocusRing, useScrollToEnd } from "@/components/ChatParts";
import {
  ACCEPTED_IMAGES,
  AttachmentList,
  AttachmentPreviews,
  PaperclipIcon,
  useImageAttachments,
} from "@/components/HelpTickets";
import { apiGet, apiPost } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { useFlag } from "@/lib/featureFlags";
import {
  ESCALATED_NOTICE,
  HELP_FLAG,
  listConversations,
  loadConversation,
  sendHelpMessage,
  talkToAHuman,
} from "@/lib/helpAssistantApi";
import { onOpenHelpChat } from "@/lib/helpChat";
import { CATEGORIES, helpPath } from "@/lib/helpCenter";
import { sendErrorMessage } from "@/lib/supportRequest";
import {
  SLOW_POLL_MS,
  TICKETS_API,
  buildReplyPayload,
  usePoll,
  useTicketLive,
  validateReply,
} from "@/lib/supportTickets";

/*
 * The floating Help chat. Shown across the admin to any signed-in member while the help_assistant feature flag is on
 * for the store (the backend refuses everything else). It answers from the help articles and can raise a support
 * ticket; "Talk to a human" is always visible and creates one without involving the model.
 *
 * The conversation id is kept in sessionStorage (per store), because every admin page mounts its own widget; the chat
 * is read back from the server when a page opens.
 */

const EXAMPLES = [
  "How do I connect a custom domain?",
  "How do I set up shipping rates?",
  "How do I add a product?",
  "How do I create a discount code?",
];

export function useHelpAssistantAccess() {
  const flagOn = useFlag(HELP_FLAG);
  const session = useSession();
  return flagOn && Boolean(session?.token);
}

const storageKey = (storeId) => `tss-help-chat:${storeId || "none"}`;

function readSaved(storeId) {
  try {
    return window.sessionStorage.getItem(storageKey(storeId)) || null;
  } catch {
    return null;
  }
}

function writeSaved(storeId, id) {
  try {
    if (id) window.sessionStorage.setItem(storageKey(storeId), id);
    else window.sessionStorage.removeItem(storageKey(storeId));
  } catch {
    // storage unavailable: the chat just starts again on the next page
  }
}

// The floating button + popup, on every admin page except the Help Center, which is the chat itself
export default function HelpWidget() {
  const access = useHelpAssistantAccess();
  const { pathname } = useLocation();
  if (!access || pathname.replace(/\/+$/, "") === HELP_HOME) return null;
  return <Widget />;
}

export const HELP_HOME = "/admin/help";

// The Help Center page: the same chat, filling the page
export function HelpChatPage() {
  const access = useHelpAssistantAccess();
  return access ? <Widget inline /> : <p className="p-8 text-slate-600">Chat is unavailable.</p>;
}

export function Widget({
  send = sendHelpMessage,
  escalate = talkToAHuman,
  load = loadConversation,
  list = listConversations,
  inline = false,
}) {
  const session = useSession();
  const storeId = session?.storeId;
  const [openState, setOpen] = useState(false);
  const open = inline || openState;
  const [messages, setMessages] = useState([]); // { role: "user" | "assistant", text, sources? }
  const [conversationId, setConversationId] = useState(() => readSaved(storeId));
  const [ticket, setTicket] = useState(null);
  const [escalated, setEscalated] = useState(false);
  const [ticketMessages, setTicketMessages] = useState([]); // the live conversation with support, once escalated
  const [executiveJoined, setExecutiveJoined] = useState(false);
  const [executiveName, setExecutiveName] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);
  const attach = useImageAttachments({ onError: setError });
  const restored = useRef(false);
  const [history, setHistory] = useState([]); // earlier chats, shown beside the chat on the Help page
  const refreshHistory = useCallback(() => {
    if (inline) list().then((res) => res.ok && setHistory(res.conversations));
  }, [inline, list]);
  useEffect(refreshHistory, [refreshHistory]);
  // The assistant gets the first go: "Talk to a human" appears once it has answered (or something went wrong)
  const triedAssistant = messages.some((m) => m.role === "assistant");
  const endRef = useScrollToEnd([messages, busy, open]);

  // "Contact support" buttons elsewhere open this chat first
  useEffect(() => onOpenHelpChat(() => setOpen(true)), []);

  // Opening the widget on a new page: bring back the chat in progress
  useEffect(() => {
    if (!open || restored.current || !conversationId || messages.length) return;
    restored.current = true;
    let alive = true;
    load(conversationId).then((res) => {
      if (!alive) return;
      if (!res.ok) {
        writeSaved(storeId, null);
        setConversationId(null);
        return;
      }
      setMessages(res.messages);
      setTicket(res.ticket);
      setEscalated(res.escalated);
    });
    return () => {
      alive = false;
    };
  }, [open, conversationId, messages.length, load, storeId]);

  // After "Talk to a human" the chat continues here: new support replies are polled from the ticket
  const ticketId = escalated ? ticket?.id : null;
  const loadTicket = useCallback(async () => {
    if (!ticketId) return;
    const res = await apiGet(`${TICKETS_API}${ticketId}/`);
    if (res.ok && Array.isArray(res.data?.messages)) {
      setTicketMessages(res.data.messages);
      setExecutiveJoined(Boolean(res.data.executiveJoined));
      setExecutiveName(res.data.executiveName || "");
    }
  }, [ticketId]);

  // Fetch once when the chat opens; the poll below only fires on its interval
  useEffect(() => {
    if (!open || !ticketId) return undefined;
    let alive = true;
    apiGet(`${TICKETS_API}${ticketId}/`).then((res) => {
      if (alive && res.ok && Array.isArray(res.data?.messages)) {
        setTicketMessages(res.data.messages);
        setExecutiveJoined(Boolean(res.data.executiveJoined));
        setExecutiveName(res.data.executiveName || "");
      }
    });
    return () => {
      alive = false;
    };
  }, [open, ticketId]);

  // New replies arrive the moment support sends them; the slow poll is only a safety net
  useTicketLive(
    ticketId ? `${TICKETS_API}${ticketId}/events/` : "",
    loadTicket,
    open && Boolean(ticketId)
  );
  usePoll(loadTicket, SLOW_POLL_MS, open && Boolean(ticketId));

  async function sendToSupport(message) {
    if (attach.uploading) return;
    const problem = validateReply(message);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setBusy(true);
    const res = await apiPost(
      `${TICKETS_API}${ticketId}/messages/`,
      buildReplyPayload({ message, attachments: attach.ids })
    );
    setBusy(false);
    if (!res.ok) {
      setError(sendErrorMessage(res));
      return;
    }
    setDraft("");
    attach.clear();
    if (Array.isArray(res.data?.messages)) setTicketMessages(res.data.messages);
  }

  const remember = useCallback(
    (id) => {
      if (!id) return;
      setConversationId(id);
      writeSaved(storeId, id);
    },
    [storeId]
  );

  async function submit(text) {
    const message = text.trim();
    if (!message || busy || attach.uploading) return;
    if (escalated) {
      if (ticketId) await sendToSupport(message);
      return;
    }
    setError("");
    setDraft("");
    setMessages((m) => [...m, { role: "user", text: message }]);
    setBusy(true);
    const res = await send(message, conversationId);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    remember(res.conversationId);
    refreshHistory();
    setMessages((m) => [...m, { role: "assistant", text: res.reply, sources: res.sources }]);
    if (res.ticket) setTicket(res.ticket);
    if (res.escalated) setEscalated(true);
  }

  async function humanPlease() {
    if (busy || attach.uploading) return;
    setError("");
    setBusy(true);
    const lastQuestion =
      [...messages].reverse().find((m) => m.role === "user")?.text || draft.trim();
    const note = conversationId ? "" : lastQuestion;
    const res = attach.ids.length
      ? await escalate(conversationId, note, attach.ids)
      : await escalate(conversationId, note);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    remember(res.conversationId);
    setTicket(res.ticket);
    setEscalated(true);
    setDraft("");
    attach.clear();
    setMessages((m) => [
      ...m,
      {
        role: "assistant",
        text: "I've passed this chat to our team. One of our executives will contact you.",
      },
    ]);
  }

  async function openConversation(id) {
    if (busy || id === conversationId) return;
    setError("");
    setBusy(true);
    const res = await load(id);
    setBusy(false);
    if (!res.ok) {
      setError("Couldn't open that chat.");
      return;
    }
    restored.current = true;
    remember(id);
    setMessages(res.messages);
    setTicket(res.ticket);
    setEscalated(res.escalated);
    setTicketMessages([]);
    setExecutiveJoined(false);
    setExecutiveName("");
    attach.clear();
  }

  function startNewChat() {
    if (busy) return;
    writeSaved(storeId, null);
    restored.current = true;
    setConversationId(null);
    setMessages([]);
    setTicket(null);
    setEscalated(false);
    setTicketMessages([]);
    setExecutiveJoined(false);
    setExecutiveName("");
    attach.clear();
    setError("");
  }

  const firstName = session?.name ? String(session.name).split(" ")[0] : "";
  const empty = messages.length === 0 && ticketMessages.length === 0;
  const closeIfPopup = () => {
    if (!inline) setOpen(false);
  };

  const card = (
    <aside
      aria-label="Help assistant"
      className={
        inline
          ? "relative flex h-full min-h-0 w-full flex-col bg-white"
          : "relative flex h-[min(820px,calc(100vh-3rem))] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-[0_32px_64px_-16px_rgba(17,24,39,0.22)] ring-1 ring-slate-900/10"
      }
    >
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5">
        <div className="flex items-center gap-3">
          <BrandMark size={30} />
          <div className="leading-tight">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-ink">
              Support assistant
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-500">Answers from our help articles</p>
          </div>
        </div>
        {!inline && (
          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button type="button" onClick={startNewChat} className={outlineButton}>
                <Icon name="plus" className="h-3.5 w-3.5" />
                New chat
              </button>
            )}
            <button
              type="button"
              aria-label="Close help"
              onClick={() => setOpen(false)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-ink ${chatFocusRing}`}
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>
        )}
      </header>

      <div className="help-scroll flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-5 py-8 sm:px-8">
          {empty && (
            <div className="help-rise pt-2 sm:pt-[6vh]">
              <h1 className="text-2xl font-semibold leading-[1.15] tracking-[-0.02em] text-ink text-balance">
                {firstName ? `Hi ${firstName}.` : "Hi there."}
                <br />
                <span className="text-slate-500">What can I help you with?</span>
              </h1>
              <p className="mt-3 max-w-[46ch] text-[14px] leading-relaxed text-slate-600">
                I can answer questions about running your store. If I can't solve it, one of our
                executives will contact you.
              </p>

              <h2 className="mt-9 text-[13px] font-semibold text-ink">Common questions</h2>
              <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
                {EXAMPLES.map((example, i) => (
                  <li key={example} className="help-rise" style={{ "--i": i + 1 }}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => submit(example)}
                      className={`group flex w-full items-center justify-between gap-4 px-1 py-3 text-left text-[14px] text-ink transition hover:bg-slate-50 disabled:opacity-50 ${chatFocusRing}`}
                    >
                      {example}
                      <Icon
                        name="arrow-right"
                        className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-orange-600"
                      />
                    </button>
                  </li>
                ))}
              </ul>

              {inline && (
                <>
                  <h2 className="mt-9 text-[13px] font-semibold text-ink">Browse help articles</h2>
                  <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {CATEGORIES.map((c) => (
                      <li key={c.slug} className="min-w-0">
                        <Link
                          to={helpPath(c.slug)}
                          className={`group flex h-full items-start gap-3.5 rounded-xl border border-slate-200 bg-brand-cream-50/60 p-3.5 transition hover:border-orange-600/45 hover:bg-orange-50/60 ${chatFocusRing}`}
                        >
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-gold-200 bg-white text-ink transition group-hover:border-orange-600/50 group-hover:bg-orange-50 group-hover:text-orange-600">
                            <CategoryIcon slug={c.slug} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14px] font-semibold text-ink transition-colors group-hover:text-orange-600">
                              {c.title}
                            </span>
                            <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-500">
                              {c.summary}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {messages.map((m, i) => (
            <Bubble key={i} role={m.role} text={m.text}>
              {m.sources?.length > 0 && (
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <h3 className="text-[12px] font-semibold text-slate-500">Related articles</h3>
                  <ul className="mt-1.5 space-y-1">
                    {m.sources.map((source) => (
                      <li key={source.slug}>
                        <Link
                          to={source.url}
                          onClick={closeIfPopup}
                          className={`inline-flex items-center gap-2 rounded-md text-[13px] font-medium text-orange-600 underline-offset-4 hover:underline ${chatFocusRing}`}
                        >
                          <Icon name="file" className="h-3.5 w-3.5 shrink-0" />
                          {source.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Bubble>
          ))}

          {ticketMessages.map((m) => (
            <Bubble key={m.id} role={m.senderType === "owner" ? "user" : "assistant"} text={m.body}>
              <AttachmentList attachments={m.attachments} />
            </Bubble>
          ))}

          {busy && !escalated && (
            <div className="flex items-center gap-3 pl-9" role="status">
              <span className="sr-only">Thinking…</span>
              <span className="flex gap-1" aria-hidden="true">
                {[0, 150, 300].map((d) => (
                  <span
                    key={d}
                    className="h-1.5 w-1.5 rounded-full bg-slate-400 motion-safe:animate-pulse"
                    style={{ animationDelay: `${d}ms` }}
                  />
                ))}
              </span>
            </div>
          )}
          <ChatError>{error}</ChatError>
          {escalated && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[13px] text-ink"
            >
              <span
                className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-600 text-white"
                aria-hidden="true"
              >
                <Icon name="check" className="h-3 w-3" strokeWidth="2.5" />
              </span>
              <p className="font-medium leading-snug">
                {executiveJoined
                  ? `${executiveName || "An executive"} has joined the chat.`
                  : ESCALATED_NOTICE}
              </p>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {!escalated && (triedAssistant || error) && (
        /* Always visible, also while the assistant is answering or after a ticket exists */
        <div className="mx-auto w-full max-w-[720px] shrink-0 px-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink">Need a person?</p>
              <p className="text-[12px] text-slate-600">
                An executive will contact you. We'll pass on this chat.
              </p>
            </div>
            <button
              type="button"
              onClick={humanPlease}
              disabled={busy || attach.uploading}
              className={outlineButton}
            >
              Talk to a human
            </button>
          </div>
        </div>
      )}

      <ChatComposer
        variant="soft"
        id="help-assistant-message"
        value={draft}
        onChange={setDraft}
        onSubmit={submit}
        busy={busy || attach.uploading}
        disabled={escalated && !ticketId}
        label={escalated ? "Message to support" : "Your question"}
        placeholder={escalated ? "Write to our support team…" : "Ask anything about your store…"}
        above={
          escalated && ticketId && attach.images.length > 0 ? (
            <AttachmentPreviews images={attach.images} onRemove={attach.remove} />
          ) : null
        }
        leading={
          escalated && ticketId ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                hidden
                multiple
                accept={ACCEPTED_IMAGES}
                onChange={attach.pick}
                aria-label="Attach images"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy || attach.uploading || attach.full}
                aria-label={attach.uploading ? "Uploading image" : "Attach image"}
                title={
                  attach.full
                    ? "Maximum 3 images attached"
                    : attach.uploading
                      ? "Uploading image…"
                      : "Attach image (PNG, JPG, WEBP)"
                }
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45 ${chatFocusRing}`}
              >
                <PaperclipIcon className="h-4 w-4" />
              </button>
            </>
          ) : null
        }
      />
    </aside>
  );

  if (inline) {
    return (
      <div className="flex h-[calc(100dvh-4rem-56px)] min-h-[520px] flex-col md:h-[calc(100dvh-4rem)] md:flex-row">
        <HistoryRail
          history={history}
          activeId={conversationId}
          busy={busy}
          onOpen={openConversation}
          onNew={startNewChat}
        />
        <div className="min-h-0 min-w-0 flex-1">{card}</div>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="Help"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`fixed bottom-4 right-4 z-40 flex h-11 w-11 items-center justify-center gap-2 rounded-full bg-ink text-sm font-semibold text-white shadow-[0_12px_28px_-8px_rgba(17,24,39,0.12),0_2px_4px_rgba(17,24,39,0.04)] transition hover:-translate-y-0.5 hover:bg-black lg:bottom-5 lg:right-5 lg:h-12 lg:w-auto lg:justify-start lg:px-5 ${chatFocusRing}`}
      >
        <Icon name="chat" className="h-5 w-5" />
        <span className="hidden lg:inline">Help</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 sm:items-center sm:p-6">
          <button
            type="button"
            aria-label="Dismiss help"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default"
          />
          {card}
        </div>
      )}
    </>
  );
}

const outlineButton = `inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-ink shadow-xs transition hover:border-orange-600/55 hover:shadow-sm disabled:opacity-50 ${chatFocusRing}`;

// Earlier chats, newest first, grouped by day so two chats with the same opening question can still be told apart
const BUCKETS = ["Today", "Yesterday", "Previous 7 days", "Earlier"];
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (iso) => Math.round((dayStart(new Date()) - dayStart(new Date(iso))) / 864e5);

function bucketOf(iso) {
  if (!iso) return "Earlier";
  const days = daysAgo(iso);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return days < 8 ? "Previous 7 days" : "Earlier";
}

function whenLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return daysAgo(iso) <= 0
    ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "numeric", month: "short" });
}

function HistoryRail({ history, activeId, busy, onOpen, onNew }) {
  const [showList, setShowList] = useState(false);
  const groups = BUCKETS.map((name) => ({
    name,
    items: history.filter((c) => bucketOf(c.updatedAt) === name),
  })).filter((g) => g.items.length);

  return (
    <nav
      aria-label="Your earlier questions"
      className="flex max-h-[45%] shrink-0 flex-col border-b border-slate-200 bg-slate-50 md:max-h-none md:w-[280px] md:border-b-0 md:border-r"
    >
      <div className="flex items-center gap-2 p-3">
        <button
          type="button"
          onClick={onNew}
          disabled={busy}
          className={`${outlineButton} flex-1 justify-center py-2`}
        >
          <Icon name="plus" className="h-3.5 w-3.5" />
          New chat
        </button>
        <button
          type="button"
          aria-expanded={showList}
          onClick={() => setShowList((v) => !v)}
          className={`${outlineButton} md:hidden`}
        >
          History
          <Icon name={showList ? "chevron-up" : "chevron-down"} className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        className={`help-scroll min-h-0 flex-1 overflow-y-auto pb-3 ${showList ? "" : "hidden md:block"}`}
      >
        <h2 className="px-4 pb-1 pt-1 text-[13px] font-semibold text-ink">Your questions</h2>
        {history.length === 0 ? (
          <p className="px-4 pt-1 text-[13px] leading-snug text-slate-500">
            Nothing yet. Your questions will show up here.
          </p>
        ) : (
          groups.map((g) => (
            <section key={g.name} aria-label={g.name} className="px-2 pt-3">
              <h3 className="px-2 pb-1 text-[12px] font-medium text-slate-500">{g.name}</h3>
              <ul className="space-y-0.5">
                {g.items.map((c) => {
                  const active = c.id === activeId;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(c.id)}
                        aria-current={active ? "true" : undefined}
                        className={`block w-full rounded-lg border px-2.5 py-2 text-left transition ${chatFocusRing} ${
                          active
                            ? "border-slate-200 bg-white shadow-xs"
                            : "border-transparent hover:bg-white/70"
                        }`}
                      >
                        <span
                          className={`line-clamp-2 text-[13px] leading-snug text-ink ${active ? "font-semibold" : "font-medium"}`}
                        >
                          {c.title}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-[12px] text-slate-500 tabular-nums">
                          {whenLabel(c.updatedAt)}
                          {c.escalated && (
                            <span className="flex items-center gap-1.5 font-bold text-ink">
                              <span
                                aria-hidden="true"
                                className="h-[7px] w-[7px] rounded-full bg-orange-400"
                              />
                              With our team
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </nav>
  );
}

// Inline stroke icons matching the Tss-helpdesk 24px grid convention (fill="none", strokeWidth=1.75)
const CATEGORY_ICON_PATHS = {
  "online-store": (
    <>
      <path d="M4 9.5 5.5 4h13L20 9.5" />
      <path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
      <path d="M5 12.5V20h14v-7.5" />
    </>
  ),
  products: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m12 12 8-4.5M12 12v9M12 12 4 7.5M16 5.25l-8 4.5" />
    </>
  ),
  discounts: (
    <>
      <path d="M12.59 3.59A2 2 0 0 0 11.17 3H5a2 2 0 0 0-2 2v6.17a2 2 0 0 0 .59 1.42l7.83 7.82a2 2 0 0 0 2.82 0l6.17-6.17a2 2 0 0 0 0-2.82l-7.82-7.83Z" />
      <circle cx="7.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  menus: <path d="M4 7h16M4 12h16M4 17h10" />,
  pages: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
};

function CategoryIcon({ slug }) {
  const paths = CATEGORY_ICON_PATHS[slug];
  if (!paths) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
    >
      {paths}
    </svg>
  );
}

function Bubble({ role, text, children }) {
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-xl rounded-br-sm bg-slate-100 px-3.5 py-2.5 text-[14px] leading-[1.6] text-ink">
          {text}
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3">
      <BrandMark size={24} className="mt-0.5" />
      <div className="min-w-0 max-w-[92%] text-[14px] leading-[1.7] text-ink">
        {text ? <AssistantMarkdown text={text} /> : null}
        {children}
      </div>
    </div>
  );
}
