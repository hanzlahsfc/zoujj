"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { preparePhoto, uploadPhoto } from "@/lib/photo-upload";

type Item = { id: string; isPrimary: boolean; moderation?: string; webp: string | null; jpg: string | null };

export default function PhotoManager({ photos, max, allowUpload = true }: { photos: Item[]; max: number; allowUpload?: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<File[]>([]);

  async function uploadList(files: File[]) {
    if (!allowUpload || !files.length) return;

    const room = Math.max(0, max - photos.length);
    if (!room) {
      setError(`You already have the maximum of ${max} photos.`);
      return;
    }
    const queue = files.slice(0, room);

    setBusy(true);
    setPct(0);
    setError("");
    setRetry([]);

    try {
      for (let i = 0; i < queue.length; i += 1) {
        const prepared = await preparePhoto(queue[i]);
        if ("error" in prepared) {
          setError(prepared.error);
          setRetry(queue.slice(i));
          return;
        }

        const result = await uploadPhoto(
          "/api/photos",
          prepared.blob,
          {},
          (filePct) => setPct(Math.round(((i + filePct / 100) / queue.length) * 100)),
        );

        if (!result.ok) {
          setError(result.error);
          setRetry(queue.slice(i));
          return;
        }
      }

      setPct(100);
      router.refresh();
    } catch {
      setError("Upload failed. Please check your connection and try again.");
      setRetry(queue);
    } finally {
      setBusy(false);
    }
  }

  async function upload(files: FileList | null) {
    if (!allowUpload || !files?.length) return;
    await uploadList(Array.from(files));
    if (ref.current) ref.current.value = "";
  }

  async function act(id: string, method: "PATCH" | "DELETE") {
    if (method === "DELETE" && !confirm("Delete this photo?")) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/photos/${id}`, { method });
      if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "Failed");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
    router.refresh();
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {[...photos].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((p) => (
          <div key={p.id} className="relative aspect-square rounded-xl overflow-hidden border bg-neutral-100">
            <picture>
              {p.webp && <source srcSet={p.webp} type="image/webp" />}
              <img src={p.jpg ?? p.webp ?? ""} alt="" className="w-full h-full object-cover" />
            </picture>
            {p.isPrimary && <span className="absolute top-2 left-2 text-[10px] font-medium bg-neutral-900 text-white rounded-full px-2 py-0.5">Primary</span>}
            {p.moderation === "pending" && <span className="absolute top-2 right-2 text-[10px] font-medium bg-amber-500 text-white rounded-full px-2 py-0.5">Under review</span>}
            <div className="absolute inset-x-0 bottom-0 flex gap-1 p-1.5 bg-gradient-to-t from-black/60">
              {!p.isPrimary && <button type="button" disabled={busy} onClick={() => act(p.id, "PATCH")} className="flex-1 text-[11px] bg-white/90 rounded-md py-1">Make primary</button>}
              <button type="button" disabled={busy} onClick={() => act(p.id, "DELETE")} className="flex-1 text-[11px] bg-white/90 rounded-md py-1 text-red-600">Delete</button>
            </div>
          </div>
        ))}
        {allowUpload && photos.length < max && (
          <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="aspect-square rounded-xl border-2 border-dashed border-neutral-200 text-sm text-neutral-400 hover:bg-neutral-50 disabled:opacity-50">
            {busy ? `Uploading… ${pct}%` : "+ Add photo"}
          </button>
        )}
      </div>

      {busy && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-neutral-800 transition-[width] duration-200" style={{ width: `${pct}%` }} />
        </div>
      )}

      {allowUpload && (
        <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden onChange={(e) => upload(e.target.files)} />
      )}
      {allowUpload ? (
        <p className="mt-3 text-xs text-neutral-400">Up to {max} photos. Photos are private: other members see a blurred preview until you accept their contact request.</p>
      ) : photos.length > 0 ? (
        <p className="mt-3 text-xs text-neutral-400">These photos are hidden from other members. You can delete them here.</p>
      ) : null}

      {error && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-sm text-red-600">{error}</p>
          {retry.length > 0 && (
            <button
              type="button"
              onClick={() => void uploadList(retry)}
              className="rounded-md border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
