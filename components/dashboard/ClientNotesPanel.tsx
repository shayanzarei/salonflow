"use client";

import { Button } from "@/components/ds/Button";
import { fillTemplate } from "@/lib/i18n/interpolate";
import { useLocale } from "@/lib/i18n/context";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type ClientNoteItem = {
  id: string;
  body: string;
  createdLabel: string;
  relativeLabel: string;
  edited: boolean;
  pinned: boolean;
  authorName: string;
  authorStaffId: string | null;
  bookingId: string | null;
  serviceId: string | null;
  serviceName: string | null;
  visitLabel: string | null;
};

export type NoteOption = { id: string; label: string };

export default function ClientNotesPanel({
  clientId,
  notes,
  bookings,
  services,
  defaultBookingId = "",
  defaultServiceId = "",
  canModerate,
  currentStaffId,
  initialLimit,
}: {
  clientId: string;
  notes: ClientNoteItem[];
  bookings: NoteOption[];
  services: NoteOption[];
  defaultBookingId?: string;
  defaultServiceId?: string;
  canModerate: boolean;
  currentStaffId: string | null;
  initialLimit?: number;
}) {
  const { t } = useLocale();
  const copy = t.dashboard.customers;
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [body, setBody] = useState("");
  const [bookingId, setBookingId] = useState(defaultBookingId);
  const [serviceId, setServiceId] = useState(defaultServiceId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const visible =
    initialLimit && !expanded ? notes.slice(0, initialLimit) : notes;
  const hidden = notes.length - visible.length;

  function canChange(note: ClientNoteItem) {
    if (canModerate) return true;
    return currentStaffId != null && note.authorStaffId === currentStaffId;
  }

  async function saveNote() {
    const text = body.trim();
    if (!text) return;
    setPending(true);
    setError("");
    const res = await fetch("/api/client-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId,
        body: text,
        bookingId: bookingId || null,
        serviceId: serviceId || null,
      }),
    });
    setPending(false);
    if (!res.ok) {
      setError(copy.noteBody);
      return;
    }
    setBody("");
    router.refresh();
  }

  async function saveEdit(id: string) {
    setPending(true);
    setError("");
    const res = await fetch(`/api/client-notes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: editBody }),
    });
    setPending(false);
    if (!res.ok) {
      setError(copy.noteBody);
      return;
    }
    setEditingId(null);
    router.refresh();
  }

  async function togglePin(note: ClientNoteItem) {
    setPending(true);
    const res = await fetch(`/api/client-notes/${note.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pinned: !note.pinned }),
    });
    setPending(false);
    if (res.ok) router.refresh();
  }

  async function remove(id: string) {
    setPending(true);
    const res = await fetch(`/api/client-notes/${id}`, { method: "DELETE" });
    setPending(false);
    if (res.ok) {
      setConfirmDeleteId(null);
      router.refresh();
    }
  }

  function onComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void saveNote();
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <label htmlFor="client-note-body" className="mb-1 block text-caption font-semibold text-ink-700">
          {defaultBookingId ? copy.addNoteForVisit : copy.addNote}
        </label>
        <textarea
          id="client-note-body"
          value={body}
          maxLength={5000}
          rows={4}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={onComposerKeyDown}
          className="min-h-24 w-full rounded-sm border border-ink-200 bg-ink-0 px-3 py-2 text-body-sm text-ink-900 focus-visible:border-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        />
        {body.length >= 4500 ? (
          <p className="mt-1 text-right text-caption text-ink-500">
            {fillTemplate(copy.noteCounterTemplate, { n: body.length })}
          </p>
        ) : null}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-caption text-ink-600">
            {copy.noteForVisit}
            <span className="ml-1 text-ink-400">({copy.optional})</span>
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 bg-ink-0 px-2 text-body-sm"
            >
              <option value="">{copy.noteNone}</option>
              {bookings.map((booking) => (
                <option key={booking.id} value={booking.id}>
                  {booking.label}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 text-caption text-ink-600">
            {copy.noteForService}
            <span className="ml-1 text-ink-400">({copy.optional})</span>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-sm border border-ink-200 bg-ink-0 px-2 text-body-sm"
            >
              <option value="">{copy.noteNone}</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="mt-3"
          disabled={pending || body.trim().length === 0}
          onClick={() => void saveNote()}
        >
          {copy.saveNote}
        </Button>
        {error ? <p className="mt-2 text-caption text-danger-600">{error}</p> : null}
      </div>

      {visible.length === 0 ? (
        <p className="text-body-sm text-ink-500">{copy.noNotes}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((note) => (
            <li key={note.id} className="min-w-0 rounded-sm border border-ink-100 px-3 py-3">
              <p className="mb-1 text-caption text-ink-500">
                {note.authorName}
                {note.relativeLabel ? ` · ${note.relativeLabel}` : ""}
                {note.createdLabel ? ` · ${note.createdLabel}` : ""}
                {note.edited ? ` · ${copy.edited}` : ""}
              </p>
              {editingId === note.id ? (
                <textarea
                  value={editBody}
                  maxLength={5000}
                  rows={3}
                  onChange={(e) => setEditBody(e.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                      event.preventDefault();
                      void saveEdit(note.id);
                    }
                  }}
                  className="w-full rounded-sm border border-ink-200 px-2 py-1 text-body-sm"
                />
              ) : (
                <p className="whitespace-pre-wrap break-words text-body-sm text-ink-900">{note.body}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {note.pinned ? (
                  <span className="rounded-full bg-warning-50 px-2 py-0.5 text-caption text-ink-700">
                    {copy.pinned}
                  </span>
                ) : null}
                {note.visitLabel ? (
                  <span className="rounded-full bg-ink-50 px-2 py-0.5 text-caption text-ink-600">
                    {note.visitLabel}
                  </span>
                ) : null}
                {note.serviceName ? (
                  <span className="rounded-full bg-ink-50 px-2 py-0.5 text-caption text-ink-600">
                    {note.serviceName}
                  </span>
                ) : null}
              </div>
              {canChange(note) ? (
                <div className="mt-2 flex flex-wrap gap-3">
                  {editingId === note.id ? (
                    <button
                      type="button"
                      className="text-caption font-semibold text-brand-700"
                      onClick={() => void saveEdit(note.id)}
                    >
                      {copy.saveNote}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="text-caption font-semibold text-brand-700"
                      onClick={() => {
                        setEditingId(note.id);
                        setEditBody(note.body);
                      }}
                    >
                      {copy.editNote}
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-caption font-semibold text-ink-700"
                    onClick={() => void togglePin(note)}
                  >
                    {note.pinned ? copy.unpinNote : copy.pinNote}
                  </button>
                  {confirmDeleteId === note.id ? (
                    <>
                      <span className="text-caption text-ink-600">{copy.deleteNoteConfirm}</span>
                      <button
                        type="button"
                        className="text-caption font-semibold text-danger-600"
                        onClick={() => void remove(note.id)}
                      >
                        {copy.deleteNote}
                      </button>
                      <button
                        type="button"
                        className="text-caption text-ink-600"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        {copy.cancel}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="text-caption font-semibold text-danger-600"
                      onClick={() => setConfirmDeleteId(note.id)}
                    >
                      {copy.deleteNote}
                    </button>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {initialLimit && notes.length > initialLimit ? (
        <button
          type="button"
          className="self-start text-caption font-semibold text-brand-700"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? copy.showLess : copy.showAll}
          {!expanded && hidden > 0 ? ` (${hidden})` : ""}
        </button>
      ) : null}
    </div>
  );
}
