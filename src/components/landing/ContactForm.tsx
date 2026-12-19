"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { CONTACT_TOPICS } from "@/lib/site-pages";

// Contact form (D-091). Posts to /api/contact, which emails the support inbox. The "website" field is a hidden
// spam trap; people never see it.
const CLIENT_HEADER = { "x-sitescribe-client": "sitescribe-web" } as const;

const FIELD =
  "mt-2 block w-full rounded-lg border border-white/15 bg-white/[0.04] px-4 py-3 text-[15px] text-white placeholder:text-[#6f857e] focus:border-mint focus:outline-none";
const BUTTON =
  "inline-flex h-12 items-center justify-center rounded-lg bg-mint px-6 text-[15px] font-semibold text-forest transition-colors hover:bg-[#8fe6d0]";
const LABEL = "block text-sm font-semibold text-[#cfdcd7]";

type Status = "idle" | "sending" | "sent" | "error" | "busy";

export function ContactForm({ email }: { email: string }) {
  const id = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => setStartedAt(Date.now()), []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          email: String(form.get("email") ?? ""),
          topic: String(form.get("topic") ?? ""),
          message: String(form.get("message") ?? ""),
          website: String(form.get("website") ?? ""),
          startedAt: startedAt || Date.now(),
        }),
      });
      setStatus(response.ok ? "sent" : response.status === 429 ? "busy" : "error");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="max-w-[56ch] rounded-lg border border-mint/40 bg-mint/[0.06] p-6 text-[15px] leading-relaxed text-[#cfdcd7]" data-testid="contact-sent">
        Thanks, your message was sent to {email}.
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="max-w-[56ch] space-y-5" data-testid="contact-form">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={LABEL} htmlFor={`${id}-name`}>
          Name
          <input id={`${id}-name`} name="name" required maxLength={100} autoComplete="name" className={FIELD} />
        </label>
        <label className={LABEL} htmlFor={`${id}-email`}>
          Email
          <input id={`${id}-email`} name="email" type="email" required maxLength={200} autoComplete="email" className={FIELD} />
        </label>
      </div>
      <label className={LABEL} htmlFor={`${id}-topic`}>
        Topic
        <select id={`${id}-topic`} name="topic" defaultValue="Support" className={FIELD}>
          {CONTACT_TOPICS.map((t) => <option key={t} value={t} className="bg-[#0b1c1a]">{t}</option>)}
        </select>
      </label>
      <label className={LABEL} htmlFor={`${id}-message`}>
        Message
        <textarea id={`${id}-message`} name="message" required minLength={10} maxLength={5000} rows={6} className={FIELD} />
      </label>
      {/* Spam trap: hidden from people and screen readers, left empty by them. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <button type="submit" disabled={status === "sending"} className={`${BUTTON} disabled:opacity-60`}>
        {status === "sending" ? "Sending…" : "Send message"}
      </button>
      {status === "error" && (
        <p role="alert" className="text-sm text-[#f0b8a8]">
          Your message didn&apos;t send. Please try again, or email <a href={`mailto:${email}`} className="text-mint hover:underline">{email}</a>.
        </p>
      )}
      {status === "busy" && (
        <p role="alert" className="text-sm text-[#f0b8a8]">
          Too many messages from this connection. Please wait a few minutes, or email <a href={`mailto:${email}`} className="text-mint hover:underline">{email}</a>.
        </p>
      )}
    </form>
  );
}
