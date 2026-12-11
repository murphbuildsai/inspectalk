"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { TEMPLATE_LIMIT, TemplateInputSchema, templateInputOf, type InspectionTemplate } from "@/domain/templates";
import { removeTemplate, saveTemplate } from "@/services/template-client";
import { BrandMark } from "./TitleBlock";

const button = "tap min-h-11 rounded-md border border-draft px-3 py-2 text-sm font-medium hover:bg-vellum disabled:opacity-50";
const primary = "tap min-h-11 rounded-md bg-ink px-4 py-2 font-semibold text-white hover:bg-ink/90 disabled:opacity-50";
const inputClass = "tap mt-1 min-h-11 w-full rounded-md border border-draft bg-sheet px-3 py-2 text-base";
type TemplateList = { builtIn: InspectionTemplate[]; mine: InspectionTemplate[] };

export function TemplatesManager({ initialTemplates }: { initialTemplates: TemplateList }) {
  const [mine, setMine] = useState(initialTemplates.mine);
  const [editor, setEditor] = useState<InspectionTemplate | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  function finishEditor() {
    setEditor(null);
    headingRef.current?.focus();
  }

  function saved(template: InspectionTemplate) {
    setMine((items) => [template, ...items.filter((item) => item.id !== template.id)]);
    setError(null);
    setMessage(`Saved ${template.name}.`);
    finishEditor();
  }

  async function copy(template: InspectionTemplate) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      saved(await saveTemplate({ ...templateInputOf(template), name: `${template.name.slice(0, 53)} (copy)` }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't copy the template.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await removeTemplate(id);
      setMine((items) => items.filter((item) => item.id !== id));
      setConfirmDelete(null);
      setMessage("Template deleted. Existing inspections are kept.");
      headingRef.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete the template.");
    } finally {
      setBusy(false);
    }
  }

  function openEditor(value: InspectionTemplate | "new") {
    setError(null);
    setMessage("");
    setConfirmDelete(null);
    setEditor(value);
  }

  function templateCard(template: InspectionTemplate, builtIn: boolean) {
    return (
      <li key={template.id} className="rounded-xl border border-draft bg-sheet p-4 shadow-panel">
        <h3 className="break-words font-drafted text-lg font-bold">{template.name}</h3>
        <p className="mt-1 text-sm text-pencil">{template.rooms.length} rooms · {template.rooms.reduce((n, room) => n + room.checklist.length, 0)} items</p>
        {template.description ? <p className="mt-2 break-words text-sm text-pencil">{template.description}</p> : null}
        <details className="mt-2 text-sm">
          <summary className="tap flex min-h-11 cursor-pointer items-center font-medium text-ink">View rooms and items</summary>
          <ul className="space-y-2 border-t border-draft-soft pt-2">
            {template.rooms.map((room) => <li key={room.id} className="break-words"><strong>{room.name}</strong><p className="text-pencil">{room.checklist.map((item) => item.label).join(" · ")}</p></li>)}
          </ul>
        </details>
        <div className="mt-3 flex flex-wrap gap-2">
          {builtIn ? (
            <button type="button" className={button} disabled={busy || mine.length >= TEMPLATE_LIMIT} onClick={() => void copy(template)} aria-label={`Copy ${template.name} to edit`}>Copy to edit</button>
          ) : (
            <>
              <button type="button" className={button} disabled={busy} onClick={() => openEditor(template)} aria-label={`Edit ${template.name}`}>Edit</button>
              <button type="button" className={`${button} text-redline`} disabled={busy} onClick={() => setConfirmDelete(template.id)} aria-label={`Delete ${template.name}`}>Delete</button>
            </>
          )}
        </div>
        {confirmDelete === template.id ? (
          <div className="mt-3 rounded-lg bg-redline-wash p-3" role="group" aria-label={`Confirm deletion of ${template.name}`}>
            <p className="text-sm">Delete “{template.name}”? Existing inspections keep their rooms and items.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button autoFocus type="button" className={`${button} text-redline`} disabled={busy} onClick={() => void remove(template.id)}>Confirm delete</button>
              <button type="button" className={button} disabled={busy} onClick={() => setConfirmDelete(null)}>Cancel delete</button>
            </div>
          </div>
        ) : null}
      </li>
    );
  }

  return (
    <div className="min-h-screen bg-vellum text-graphite">
      <header className="border-b border-draft bg-sheet">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5"><BrandMark /><span className="font-drafted text-lg font-bold">Inspectalk</span></div>
          <Link href="/" className="tap flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-ink">Back to inspection</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 ref={headingRef} tabIndex={-1} className="font-drafted text-2xl font-bold">Templates</h1>
          <p className="mt-2 text-sm text-pencil">Build a reusable room checklist. Changes apply to future inspections.</p>
        </div>
        {message ? <p role="status" className="rounded-lg bg-stamp-wash p-3 text-sm text-stamp">{message}</p> : null}
        {error ? <p role="alert" className="rounded-lg bg-redline-wash p-3 text-sm text-redline">{error}</p> : null}
        {editor ? (
          <TemplateEditor key={editor === "new" ? "new" : editor.id} template={editor === "new" ? undefined : editor} onSaved={saved} onCancel={finishEditor} />
        ) : (
          <>
            <section aria-labelledby="your-templates">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 id="your-templates" className="font-drafted text-xl font-bold">Your templates <span className="text-sm font-normal text-pencil">{mine.length}/{TEMPLATE_LIMIT}</span></h2>
                <button type="button" className={primary} disabled={busy || mine.length >= TEMPLATE_LIMIT} onClick={() => openEditor("new")}>New template</button>
              </div>
              {mine.length >= TEMPLATE_LIMIT ? <p className="mb-3 text-sm text-pencil">You have 50 templates. Delete one before creating another.</p> : null}
              {mine.length ? <ul className="grid gap-3">{mine.map((template) => templateCard(template, false))}</ul> : <p className="rounded-xl border border-draft bg-sheet p-5 text-sm text-pencil">No custom templates yet. Create one or copy a built-in template below.</p>}
            </section>
            <section aria-labelledby="built-in-templates">
              <h2 id="built-in-templates" className="font-drafted text-xl font-bold">Built-in templates</h2>
              <p className="mb-3 mt-1 text-sm text-pencil">Read-only starting points. Copy one to make it your own.</p>
              <ul className="grid gap-3">{initialTemplates.builtIn.map((template) => templateCard(template, true))}</ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

type DraftItem = { key: number; label: string };
type DraftRoom = { key: number; name: string; items: DraftItem[] };
function moved<T>(items: T[], index: number, direction: number): T[] {
  const next = [...items];
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

function TemplateEditor({ template, onSaved, onCancel }: { template?: InspectionTemplate; onSaved: (template: InspectionTemplate) => void; onCancel: () => void }) {
  const prefix = useId();
  const sequence = useRef(0);
  const key = () => sequence.current++;
  const blankRoom = (): DraftRoom => ({ key: key(), name: "", items: [{ key: key(), label: "" }] });
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [rooms, setRooms] = useState<DraftRoom[]>(() => template ? template.rooms.map((room) => ({ key: key(), name: room.name, items: room.checklist.map((item) => ({ key: key(), label: item.label })) })) : [blankRoom()]);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const validation = TemplateInputSchema.safeParse({ name, description, rooms: rooms.map((room) => ({ name: room.name, items: room.items.map((item) => item.label) })) });
  const errors = new Map(submitted && !validation.success ? validation.error.issues.map((issue) => [issue.path.join("."), issue.message]) : []);

  function fieldError(path: string) {
    const message = errors.get(path);
    return message ? <p id={`${prefix}-${path}-error`} className="mt-1 text-sm text-redline">{message}</p> : null;
  }
  function errorProps(path: string) {
    return { "aria-invalid": errors.has(path), "aria-describedby": errors.has(path) ? `${prefix}-${path}-error` : undefined };
  }
  function editRoom(index: number, update: (room: DraftRoom) => DraftRoom) {
    setRooms((current) => current.map((room, i) => i === index ? update(room) : room));
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setError(null);
    if (!validation.success) {
      const firstPath = validation.error.issues[0]?.path.join(".");
      if (firstPath) document.getElementById(`${prefix}-${firstPath}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      onSaved(await saveTemplate(validation.data, template?.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the template.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} aria-label="Template editor" className="space-y-5">
      <h2 className="font-drafted text-xl font-bold">{template ? "Edit template" : "New template"}</h2>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <div className="space-y-4 rounded-xl border border-draft bg-sheet p-4">
          <div><label htmlFor={`${prefix}-name`} className="text-sm font-medium">Template name</label><input autoFocus id={`${prefix}-name`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className={inputClass} {...errorProps("name")} />{fieldError("name")}</div>
          <div><label htmlFor={`${prefix}-description`} className="text-sm font-medium">Description (optional)</label><textarea id={`${prefix}-description`} value={description} maxLength={200} rows={3} onChange={(e) => setDescription(e.target.value)} className={inputClass} {...errorProps("description")} />{fieldError("description")}</div>
        </div>
        <p className="text-sm text-pencil">Up to 30 rooms and 30 checklist items per room.</p>
        {rooms.map((room, r) => (
          <section key={room.key} aria-label={`Room ${r + 1}`} className="space-y-3 rounded-xl border border-draft bg-sheet p-4">
            <div><label htmlFor={`${prefix}-rooms.${r}.name`} className="text-sm font-medium">Room {r + 1} name</label><input id={`${prefix}-rooms.${r}.name`} value={room.name} maxLength={40} onChange={(e) => editRoom(r, (current) => ({ ...current, name: e.target.value }))} className={inputClass} {...errorProps(`rooms.${r}.name`)} />{fieldError(`rooms.${r}.name`)}</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={r === 0} onClick={() => setRooms((current) => moved(current, r, -1))} aria-label={`Move room ${r + 1} up`}>Move up</button>
              <button type="button" className={button} disabled={r === rooms.length - 1} onClick={() => setRooms((current) => moved(current, r, 1))} aria-label={`Move room ${r + 1} down`}>Move down</button>
              <button type="button" className={`${button} text-redline`} disabled={rooms.length === 1} onClick={() => setRooms((current) => current.filter((value) => value.key !== room.key))} aria-label={`Remove room ${r + 1}`}>Remove room</button>
            </div>
            <ol className="space-y-3">
              {room.items.map((item, i) => (
                <li key={item.key} className="rounded-lg bg-vellum p-3">
                  <label htmlFor={`${prefix}-rooms.${r}.items.${i}`} className="text-sm font-medium">Room {r + 1}, item {i + 1}</label>
                  <input id={`${prefix}-rooms.${r}.items.${i}`} value={item.label} maxLength={80} onChange={(e) => editRoom(r, (current) => ({ ...current, items: current.items.map((value) => value.key === item.key ? { ...value, label: e.target.value } : value) }))} className={inputClass} {...errorProps(`rooms.${r}.items.${i}`)} />
                  {fieldError(`rooms.${r}.items.${i}`)}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={button} disabled={i === 0} onClick={() => editRoom(r, (current) => ({ ...current, items: moved(current.items, i, -1) }))} aria-label={`Move item ${i + 1} in room ${r + 1} up`}>Move up</button>
                    <button type="button" className={button} disabled={i === room.items.length - 1} onClick={() => editRoom(r, (current) => ({ ...current, items: moved(current.items, i, 1) }))} aria-label={`Move item ${i + 1} in room ${r + 1} down`}>Move down</button>
                    <button type="button" className={`${button} text-redline`} disabled={room.items.length === 1} onClick={() => editRoom(r, (current) => ({ ...current, items: current.items.filter((value) => value.key !== item.key) }))} aria-label={`Remove item ${i + 1} in room ${r + 1}`}>Remove</button>
                  </div>
                </li>
              ))}
            </ol>
            {fieldError(`rooms.${r}.items`)}
            <button type="button" className={button} disabled={room.items.length >= 30} onClick={() => { const item = { key: key(), label: "" }; editRoom(r, (current) => ({ ...current, items: [...current.items, item] })); }} aria-label={`Add item to room ${r + 1}`}>Add item</button>
          </section>
        ))}
        {fieldError("rooms")}
        <button type="button" className={button} disabled={rooms.length >= 30} onClick={() => { const room = blankRoom(); setRooms((current) => [...current, room]); }}>Add room</button>
        {submitted && !validation.success ? <p role="alert" className="text-sm text-redline">Check the highlighted fields before saving.</p> : null}
        {error ? <p role="alert" className="text-sm text-redline">{error}</p> : null}
        <div className="flex flex-wrap gap-3 border-t border-draft pt-4">
          <button type="submit" className={primary}>{busy ? "Saving…" : "Save template"}</button>
          <button type="button" className={button} onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  );
}
