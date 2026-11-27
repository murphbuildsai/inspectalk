"use client";

import { photoPath } from "@/domain/operations";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { inspectionService } from "./inspection-service";

/**
 * Photo evidence in the browser (D-058).
 *  1. preparePhoto: decode, scale to at most 1600 px, re-encode as JPEG. Re-encoding through a canvas
 *     drops EXIF, so location data never leaves the phone.
 *  2. upload to private storage at <inspection id>/<photo id>.jpg (cloud) or keep in memory (local mode).
 *  3. record it through the engine (attachPhoto). If recording fails, the uploaded file is deleted again.
 */

export const PHOTO_BUCKET = "finding-photos";
export const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;
const MAX_BYTES = 1_000_000;

export type PreparedPhoto = { blob: Blob; width: number; height: number };

export function newPhotoId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `pho-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Scale so the longer edge is at most maxEdge. Pure, for tests. */
export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/")) throw new PhotoError("NOT_AN_IMAGE", "That file isn't an image.");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new PhotoError("UNREADABLE", "Couldn't read that image. Try a JPEG or PNG photo.");
  });
  let quality = JPEG_QUALITY;
  let { width, height } = fitWithin(bitmap.width, bitmap.height);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= MAX_BYTES) {
      bitmap.close?.();
      return { blob, width, height };
    }
    quality -= 0.12;
    ({ width, height } = fitWithin(width, height, Math.round(Math.max(width, height) * 0.8)));
  }
  bitmap.close?.();
  throw new PhotoError("TOO_LARGE", "That photo is too large even after shrinking it.");
}

export class PhotoError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

// --- storage -----------------------------------------------------------------------------------------

/** Local mode keeps photos in this tab only (like the rest of local-mode state). */
const localPhotos = new Map<string, string>();

function cloud() {
  return inspectionService.getState().mode === "cloud" ? getSupabaseBrowserClient() : null;
}

async function uploadFile(path: string, blob: Blob): Promise<void> {
  const supabase = cloud();
  if (!supabase) {
    localPhotos.set(path, URL.createObjectURL(blob));
    return;
  }
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new PhotoError("UPLOAD_FAILED", "The photo couldn't be uploaded. Check your connection and try again.");
}

export async function deleteFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const supabase = cloud();
  if (!supabase) {
    for (const p of paths) {
      const url = localPhotos.get(p);
      if (url) URL.revokeObjectURL(url);
      localPhotos.delete(p);
    }
    return;
  }
  await supabase.storage.from(PHOTO_BUCKET).remove(paths);
}

/** Short-lived links for private photos. Missing (expired demo) photos come back as null. */
export async function photoUrls(paths: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  if (paths.length === 0) return out;
  const supabase = cloud();
  if (!supabase) {
    for (const p of paths) out[p] = localPhotos.get(p) ?? null;
    return out;
  }
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  for (const p of paths) out[p] = null;
  for (const row of data ?? []) if (row.path && !row.error && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}

// --- flows -------------------------------------------------------------------------------------------

export async function addPhotoToFinding(findingId: string, file: Blob): Promise<{ ok: boolean; message: string }> {
  try {
    const prepared = await preparePhoto(file);
    const inspectionId = inspectionService.getState().inspection.id;
    const photoId = newPhotoId();
    const path = photoPath(inspectionId, photoId);
    await uploadFile(path, prepared.blob);
    const result = await inspectionService.attachPhoto({ findingId, photoId, width: prepared.width, height: prepared.height });
    if (!result.ok) {
      await deleteFiles([path]).catch(() => undefined);
      return { ok: false, message: result.message };
    }
    return { ok: true, message: result.message };
  } catch (error) {
    return { ok: false, message: error instanceof PhotoError ? error.message : "The photo couldn't be added." };
  }
}

export async function removePhotoFromFinding(findingId: string, photoId: string): Promise<{ ok: boolean; message: string }> {
  const result = await inspectionService.removePhoto({ findingId, photoId });
  if (!result.ok) return { ok: false, message: result.message };
  await deleteFiles([result.value.path]).catch(() => undefined);
  return { ok: true, message: result.message };
}

/** Shared demo account: delete its photos older than 24 hours (D-059). Records keep the entry as "expired". */
export async function purgeExpiredDemoPhotos(hours = 24): Promise<number> {
  const supabase = cloud();
  if (!supabase) return 0;
  const { data, error } = await supabase.rpc("expired_demo_photo_paths", { p_hours: hours });
  if (error || !Array.isArray(data) || data.length === 0) return 0;
  const paths = (data as unknown[]).filter((p): p is string => typeof p === "string");
  await supabase.storage.from(PHOTO_BUCKET).remove(paths);
  return paths.length;
}
