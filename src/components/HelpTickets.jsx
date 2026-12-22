import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/Icons";
import { StatusBadge, inputClass, secondaryButton } from "@/components/SupportUi";
import { apiGet, apiPost, apiUpload } from "@/lib/api";
import { sendErrorMessage } from "@/lib/supportRequest";
import {
  ATTACHMENTS_API,
  MAX_ATTACHMENTS,
  SLOW_POLL_MS,
  STATUSES,
  STATUS_HELP,
  TICKETS_API,
  buildReplyPayload,
  categoryLabel,
  clock,
  fitFiles,
  isFinished,
  isOwnMessage,
  normalizeAttachment,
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

export const ACCEPTED_IMAGES = "image/png,image/jpeg,image/webp";

// Inline 24px stroke icon matching Tss-helpdesk/src/components/Icon.jsx conventions
export function PaperclipIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M21 12.2 12.4 20.8a5 5 0 0 1-7.1-7.1L14.5 4.5a3.3 3.3 0 0 1 4.7 4.7L10 18.4a1.7 1.7 0 0 1-2.4-2.4l8.5-8.5" />
    </svg>
  );
}

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];

function CloseIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function ImagePreviewModal({ image, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const zoomOut = () => {
    setZoom((z) => [...ZOOM_STEPS].reverse().find((s) => s < z) ?? ZOOM_STEPS[0]);
  };
  const zoomIn = () => {
    setZoom((z) => ZOOM_STEPS.find((s) => s > z) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.name}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col bg-ink/85 backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex shrink-0 items-center justify-between gap-3 border-b border-white/15 bg-ink/80 px-4 py-3 text-white sm:px-6"
      >
        <p className="min-w-0 truncate text-sm font-medium">{image.name}</p>
        <div className="flex shrink-0 items-center gap-2">
          {!failed && (
            <>
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= ZOOM_STEPS[0]}
                onClick={zoomOut}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-white/25 text-sm font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                −
              </button>
              <span className="min-w-[3.25rem] text-center text-xs font-medium tabular-nums text-white/90">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                onClick={zoomIn}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-white/25 text-sm font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                +
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Close image preview"
            title="Close (Esc)"
            onClick={onClose}
            className="ml-2 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-white/40 bg-white/15 px-3 text-sm font-semibold text-white transition hover:bg-white/25"
          >
            <CloseIcon className="h-4 w-4 text-white" />
            <span>Close</span>
          </button>
        </div>
      </div>

      <div
        className={`flex flex-1 overflow-auto p-4 sm:p-8 ${
          zoom > 1 ? "items-start justify-start" : "items-center justify-center"
        }`}
      >
        {failed ? (
          <div
            onClick={(event) => event.stopPropagation()}
            className="rounded-xl border border-white/20 bg-ink/90 px-6 py-5 text-center text-sm text-white/90"
          >
            <p className="font-medium">Image could not be loaded.</p>
            <p className="mt-1 text-xs text-white/70">
              The file may have been removed or its URL is invalid.
            </p>
          </div>
        ) : (
          <img
            src={image.url}
            alt={image.name}
            onError={() => setFailed(true)}
            onClick={(event) => {
              event.stopPropagation();
              setZoom((z) => (z > 1 ? 1 : 2));
            }}
            style={
              zoom > 1
                ? { width: `${zoom * 100}%`, maxWidth: "none", height: "auto" }
                : zoom < 1
                  ? { width: `${zoom * 100}%`, height: "auto" }
                  : undefined
            }
            className={`shrink-0 rounded-md bg-white/5 shadow-2xl transition-[width] duration-150 ${
              zoom > 1
                ? "cursor-zoom-out object-contain"
                : "max-h-full max-w-full cursor-zoom-in object-contain"
            }`}
          />
        )}
      </div>
    </div>
  );
}

export function AttachmentList({ attachments, className = "mt-2" }) {
  const [preview, setPreview] = useState(null);
  const items = (attachments || []).map(normalizeAttachment).filter(Boolean);
  if (items.length === 0) return null;
  return (
    <>
      <ul className={`${className} flex flex-wrap gap-2`}>
        {items.map((file) => (
          <li key={file.id}>
            <button
              type="button"
              onClick={() => setPreview(file)}
              aria-label={`View ${file.name}`}
              title={file.name}
              className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-1"
            >
              <img
                src={file.url}
                alt={file.name}
                className="h-20 w-20 cursor-zoom-in rounded-md object-cover ring-1 ring-slate-900/15 transition hover:opacity-90"
              />
            </button>
          </li>
        ))}
      </ul>
      {preview && (
        <ImagePreviewModal key={preview.id} image={preview} onClose={() => setPreview(null)} />
      )}
    </>
  );
}

export function AttachmentPreviews({ images, onRemove }) {
  if (!images?.length) return null;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-3">
      {images.map((img) => (
        <li key={img.id} className="relative">
          <img
            src={img.url}
            alt={img.name || "Screenshot"}
            className="h-16 w-16 rounded-md object-cover ring-1 ring-slate-300"
          />
          <button
            type="button"
            aria-label={`Remove ${img.name || "image"}`}
            onClick={() => onRemove(img.id)}
            className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-white shadow hover:bg-black"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-3 w-3"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function useImageAttachments({ onError } = {}) {
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);

  const pick = useCallback(
    async (event) => {
      const selected = event.target.files;
      const { accepted, skipped } = fitFiles(selected, images.length, MAX_ATTACHMENTS);
      event.target.value = "";
      if (skipped > 0) {
        onError?.(`Attach at most ${MAX_ATTACHMENTS} images per message.`);
      } else {
        onError?.("");
      }
      if (accepted.length === 0) return;
      setUploading(true);
      let next = images;
      for (const file of accepted) {
        const res = await apiUpload(ATTACHMENTS_API, "image", file);
        if (!res.ok) {
          onError?.(res.error || "Upload failed. Please try again.");
          break;
        }
        if (res.data?.id && !next.some((item) => item.id === res.data.id)) {
          next = [...next, res.data];
          setImages(next);
        }
      }
      setUploading(false);
    },
    [images, onError]
  );

  const remove = useCallback((id) => {
    setImages((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => {
    setImages([]);
  }, []);

  return {
    images,
    ids: images.map((item) => item.id),
    uploading,
    full: images.length >= MAX_ATTACHMENTS,
    pick,
    remove,
    clear,
  };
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
        <AttachmentList attachments={message.attachments} />
      </div>
    </div>
  );
}

export function TicketConversation({ ticketId }) {
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);
  const attach = useImageAttachments({ onError: setError });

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
    if (attach.uploading) return;
    const problem = validateReply(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    const res = await apiPost(
      `${TICKETS_API}${ticketId}/messages/`,
      buildReplyPayload({ message: draft, attachments: attach.ids })
    );
    setBusy(false);
    if (!res.ok) {
      setError(sendErrorMessage(res));
      return;
    }
    setDraft("");
    attach.clear();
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
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0">
        <Link
          to={LIST_PATH}
          className="inline-flex items-center gap-1 text-[13px] text-slate-500 hover:underline"
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" /> Support tickets
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-[22px] font-semibold tracking-tight sm:text-[24px]">
              #{ticket.ticketNumber} · {ticket.subject}
            </h1>
            <p className="mt-0.5 text-[13px] text-slate-500">
              {categoryLabel(ticket.category)} · Opened {when(ticket.createdAt)}
              {ticket.executiveName ? ` · ${ticket.executiveName} is helping` : ""}
            </p>
          </div>
          <div className="text-right">
            <StatusBadge status={ticket.status} />
            <p className="mt-1 text-[12px] text-slate-500">{STATUS_HELP[ticket.status]}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pb-4 pr-1">
        {ticket.summary && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <h2 className="text-[12px] font-semibold text-slate-500">What you told us</h2>
            <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-6 text-ink">
              {ticket.summary}
            </p>
          </div>
        )}

        {ticket.messages.length === 0 ? (
          <p className="text-[13px] text-slate-500">
            No replies yet. Our team will write here once someone picks this up.
          </p>
        ) : (
          ticket.messages.map((message) => <Bubble key={message.id} message={message} />)
        )}
      </div>

      <form onSubmit={send} className="shrink-0 border-t border-slate-200 bg-white pb-4 pt-3">
        <label htmlFor="ticket-reply" className="text-[13px] font-medium">
          {isFinished(ticket.status) ? "Reply to reopen this ticket" : "Your reply"}
        </label>
        <textarea
          id="ticket-reply"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className={`${inputClass} mt-1 max-h-28 w-full resize-y`}
        />
        <AttachmentPreviews images={attach.images} onRemove={attach.remove} />
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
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
            disabled={attach.uploading || busy || attach.full}
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 ${secondaryButton}`}
          >
            <PaperclipIcon className="h-4 w-4 text-slate-600" />
            {attach.uploading ? "Uploading…" : "Attach image"}
          </button>
          <button
            type="submit"
            disabled={busy || attach.uploading}
            className="rounded-full bg-ink px-5 py-2 text-[14px] font-semibold text-white hover:bg-black disabled:opacity-60"
          >
            {busy ? "Sending…" : "Send reply"}
          </button>
        </div>
      </form>
    </div>
  );
}
