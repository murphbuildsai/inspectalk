"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_PHOTOS_PER_FINDING } from "@/domain/operations";
import type { Finding } from "@/domain/types";
import { inspectionService } from "@/services/inspection-service";
import { addPhotoToFinding, photoUrls, removePhotoFromFinding } from "@/services/photos";

/** Short-lived links for a set of private photos; refreshed when the set changes. */
export function usePhotoUrls(paths: string[]): Record<string, string | null> {
  const key = paths.join("|");
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  useEffect(() => {
    let cancelled = false;
    if (!key) {
      setUrls({});
      return;
    }
    void photoUrls(key.split("|")).then((u) => !cancelled && setUrls(u));
    return () => {
      cancelled = true;
    };
  }, [key]);
  return urls;
}

/** Photo evidence on one finding (D-058): thumbnails, captions, add (camera on phones), remove, full view. */
export function FindingPhotos({
  finding: f,
  locked,
  onResult,
}: {
  finding: Finding;
  locked: boolean;
  onResult: (r: { ok: boolean; message: string }) => void;
}) {
  const urls = usePhotoUrls(f.photos.map((p) => p.path));
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const editable = !locked && f.status === "active";
  const canAdd = editable && f.photos.length < MAX_PHOTOS_PER_FINDING;

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    onResult(await addPhotoToFinding(f.id, file));
    setBusy(false);
  }

  async function saveCaption(photoId: string) {
    const r = await inspectionService.captionPhoto({ findingId: f.id, photoId, caption: draft }, "inspector", "manual-ui");
    onResult({ ok: r.ok, message: r.message });
    if (r.ok) setEditing(null);
  }

  if (f.photos.length === 0 && !canAdd) return null;
  const shown = f.photos.find((p) => p.id === viewing);

  return (
    <div className="mt-2" data-testid={`photos-${f.id}`}>
      {f.photos.length ? (
        <ul className="flex flex-wrap gap-2">
          {f.photos.map((p) => {
            const url = urls[p.path];
            return (
              <li key={p.id} className="w-28" data-testid="photo">
                <button
                  type="button"
                  onClick={() => url && setViewing(p.id)}
                  className="block h-20 w-28 overflow-hidden rounded-md border border-draft bg-draft-soft"
                  aria-label={`View photo: ${p.caption}`}
                >
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={p.caption} className="h-full w-full object-cover" />
                  ) : (
                    <span className="grid h-full place-items-center px-1 text-center text-[11px] text-pencil">
                      {p.path in urls ? "Photo expired" : "Loading…"}
                    </span>
                  )}
                </button>
                {editing === p.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveCaption(p.id);
                    }}
                    className="mt-1 flex gap-1"
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={140}
                      autoFocus
                      aria-label="Photo caption"
                      className="tap min-w-0 flex-1 rounded border border-draft bg-sheet px-1 text-xs"
                      data-testid={`caption-input-${p.id}`}
                    />
                    <button type="submit" className="tap rounded bg-graphite px-1.5 text-xs text-white lg:min-h-0">
                      Save
                    </button>
                  </form>
                ) : (
                  <p className="mt-1 line-clamp-2 text-[11px] text-pencil" data-testid={`caption-${p.id}`}>
                    {p.caption}
                  </p>
                )}
                {editable && editing !== p.id ? (
                  <span className="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(p.id);
                        setDraft(p.caption);
                      }}
                      className="tap text-ink underline lg:min-h-0"
                    >
                      Caption
                    </button>
                    <button
                      type="button"
                      onClick={() => void removePhotoFromFinding(f.id, p.id).then(onResult)}
                      className="tap text-pencil underline hover:text-redline lg:min-h-0"
                      data-testid={`remove-photo-${p.id}`}
                    >
                      Remove
                    </button>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {canAdd ? (
        <>
          {/* capture="environment" opens the rear camera on phones; desktops get a file picker. */}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => void onFile(e)}
            data-testid={`photo-input-${f.id}`}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="tap mt-1 inline-flex items-center gap-1.5 rounded-md border border-ink px-2.5 py-1 text-xs font-semibold text-ink hover:bg-ink-wash disabled:opacity-50"
            data-testid={`add-photo-${f.id}`}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5">
              <path d="M2 5h2.5l1.2-1.8h4.6L11.5 5H14v8H2z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              <circle cx="8" cy="9" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            {busy ? "Adding photo…" : "Add photo"}
          </button>
        </>
      ) : null}

      {shown && urls[shown.path] ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={shown.caption}
          className="fixed inset-0 z-50 grid place-items-center bg-graphite/85 p-4"
          onClick={() => setViewing(null)}
          onKeyDown={(e) => e.key === "Escape" && setViewing(null)}
          tabIndex={-1}
        >
          <figure className="max-h-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[shown.path]!} alt={shown.caption} className="max-h-[80vh] w-auto rounded-md" />
            <figcaption className="mt-2 flex items-start justify-between gap-4 text-sm text-vellum">
              <span>{shown.caption}</span>
              <button type="button" onClick={() => setViewing(null)} className="tap shrink-0 rounded border border-vellum/60 px-3 py-1" autoFocus>
                Close
              </button>
            </figcaption>
          </figure>
        </div>
      ) : null}
    </div>
  );
}
