import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/Icons";
import { StatusBadge, inputClass, secondaryButton } from "@/components/SupportUi";
import { apiGet, apiPost } from "@/lib/api";
import { sendErrorMessage } from "@/lib/supportRequest";
import {
  SLOW_POLL_MS,
  STATUSES,
  STATUS_HELP,
  TICKETS_API,
  buildReplyPayload,
  categoryLabel,
  clock,
  isFinished,
  isOwnMessage,
  splitDetails,
  statusLabel,
  usePoll,
  useTicketLive,
  validateReply,
  when,
} from "@/lib/supportTickets";

// "My support tickets" inside the Help Center: history of the merchant's queries and our replies. /admin/help/tickets
// (list) and /admin/help/tickets/:ticketId (conversation). Server side: Tss-backend/apps/helpdesk (support/tickets/...).

export const TICKETS_PATH = "/admin/help/tickets";
const LIST_PATH = TICKETS_PATH;

export function TicketList() {
  const [status, setStatus] = useState("");
  const [state, setState] = useState({ loading: true, error: "", tickets: [] });

  const load = useCallback(async () => {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = await apiGet(`${TICKETS_API}${query}`);
    setState(
      res.ok
        ? { loading: false, error: "", tickets: res.data?.results || [] }
        : (prev) => ({
            ...prev,
            loading: false,
            error: res.error || "Could not load your tickets.",
          })
    );
  }, [status]);

  useEffect(() => {
    // load() only sets state after an awaited request, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  usePoll(load, SLOW_POLL_MS);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">My support tickets</h1>
          <p className="mt-1 text-[14px] text-slate-600">
            Your requests to our support team and their replies.
          </p>
        </div>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className={inputClass}
        >
          <option value="">All statuses</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {statusLabel(value)}
            </option>
          ))}
        </select>
      </div>

      {state.error && (
        <p role="alert" className="mt-6 text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state.loading ? (
        <p className="mt-8 text-sm text-slate-500">Loading…</p>
      ) : state.tickets.length === 0 && !state.error ? (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-[15px] font-medium">
            No tickets{status ? " with this status" : " yet"}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Need a hand? Ask in the Help chat and choose “Talk to a human”.
          </p>
          <Link to="/admin/help" className={`mt-4 inline-block ${secondaryButton}`}>
            Open Help
          </Link>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
          {state.tickets.map((ticket) => (
            <li key={ticket.id}>
              <Link
                to={`${LIST_PATH}/${ticket.id}`}
                className="flex items-start justify-between gap-4 px-2 py-4 hover:bg-slate-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">
                    #{ticket.ticketNumber} · {ticket.subject}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-slate-500">
                    {categoryLabel(ticket.category)} · Updated{" "}
                    {when(ticket.lastMessageAt || ticket.updatedAt)}
                    {ticket.lastSender === "staff" && !isFinished(ticket.status)
                      ? " · New reply"
                      : ""}
                  </span>
                </span>
                <StatusBadge status={ticket.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Bubble({ message }) {
  const own = isOwnMessage(message);
  const { text } = splitDetails(message.body);
  return (
    <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[14px] leading-6 ${
          own ? "bg-ink text-white" : "bg-slate-100 text-ink"
        }`}
      >
        <p className="mb-0.5 text-[11px] font-semibold opacity-70">
          {own ? "You" : message.senderName || "Support"} · {clock(message.createdAt)}
        </p>
        <p className="whitespace-pre-wrap break-words">{text}</p>
        {(message.attachments || []).map((file, index) => (
          <a
            key={file.url || index}
            href={file.url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block text-[12px] underline"
          >
            {file.name || file.filename || "Attachment"}
          </a>
        ))}
      </div>
    </div>
  );
}

export function TicketConversation({ ticketId }) {
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await apiGet(`${TICKETS_API}${ticketId}/`);
    if (res.ok) {
      setTicket(res.data);
      setError("");
    } else {
      setError((prev) => prev || res.error || "Could not load this ticket.");
    }
  }, [ticketId]);

  useEffect(() => {
    // load() only sets state after an awaited request, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  useTicketLive(`${TICKETS_API}${ticketId}/events/`, load);
  usePoll(load, SLOW_POLL_MS);

  async function send(event) {
    event.preventDefault();
    const problem = validateReply(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    const res = await apiPost(
      `${TICKETS_API}${ticketId}/messages/`,
      buildReplyPayload({ message: draft })
    );
    setBusy(false);
    if (!res.ok) {
      setError(sendErrorMessage(res));
      return;
    }
    setDraft("");
    setError("");
    setTicket(res.data);
  }

  if (!ticket) {
    return (
      <>
        <Link
          to={LIST_PATH}
          className="inline-flex items-center gap-1 text-[13px] text-slate-500 hover:underline"
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" /> Support tickets
        </Link>
        <p className={`mt-6 text-sm ${error ? "text-red-600" : "text-slate-500"}`}>
          {error || "Loading…"}
        </p>
      </>
    );
  }

  return (
    <>
      <Link
        to={LIST_PATH}
        className="inline-flex items-center gap-1 text-[13px] text-slate-500 hover:underline"
      >
        <Icon name="arrow-left" className="h-3.5 w-3.5" /> Support tickets
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold tracking-tight">
            #{ticket.ticketNumber} · {ticket.subject}
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">
            {categoryLabel(ticket.category)} · Opened {when(ticket.createdAt)}
            {ticket.executiveName ? ` · ${ticket.executiveName} is helping` : ""}
          </p>
        </div>
        <div className="text-right">
          <StatusBadge status={ticket.status} />
          <p className="mt-1 text-[12px] text-slate-500">{STATUS_HELP[ticket.status]}</p>
        </div>
      </div>

      {ticket.summary && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <h2 className="text-[12px] font-semibold text-slate-500">What you told us</h2>
          <p className="mt-1 whitespace-pre-wrap text-[14px] leading-6 text-ink">
            {ticket.summary}
          </p>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {ticket.messages.length === 0 ? (
          <p className="text-[13px] text-slate-500">
            No replies yet. Our team will write here once someone picks this up.
          </p>
        ) : (
          ticket.messages.map((message) => <Bubble key={message.id} message={message} />)
        )}
      </div>

      <form onSubmit={send} className="mt-6 border-t border-slate-200 pt-4">
        <label htmlFor="ticket-reply" className="text-[13px] font-medium">
          {isFinished(ticket.status) ? "Reply to reopen this ticket" : "Your reply"}
        </label>
        <textarea
          id="ticket-reply"
          rows={3}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className={`${inputClass} mt-1 w-full`}
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="mt-3 rounded-full bg-ink px-5 py-2 text-[14px] font-semibold text-white hover:bg-black disabled:opacity-60"
        >
          {busy ? "Sending…" : "Send reply"}
        </button>
      </form>
    </>
  );
}
