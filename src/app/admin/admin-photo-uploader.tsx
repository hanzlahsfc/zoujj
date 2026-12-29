"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isPhotoExemptProfession } from "@/lib/options";
import { preparePhoto, uploadPhoto } from "@/lib/photo-upload";

const MAX_PHOTOS = 3;

type Item = { id: string; isPrimary: boolean; moderation?: string; webp: string | null; jpg: string | null };

export default function AdminPhotoUploader({
  userId,
  photos = [],
  profession,
  initialFiles = [],
}: {
  userId: string;
  photos?: Item[];
  profession?: string | null;
  initialFiles?: File[];
}) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<File[]>([]);
  const exempt = isPhotoExemptProfession(profession);
  const booted = useRef(false);
  const photoCount = photos.length;

  useEffect(() => {
    if (booted.current || exempt || !initialFiles.length) return;
    booted.current = true;
    void uploadList(initialFiles, photoCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot after create
  }, [initialFiles, exempt, userId]);

  async function uploadList(files: File[], already = photoCount) {
    if (exempt || !files.length) return;

    const room = Math.max(0, MAX_PHOTOS - already);
    if (!room) {
      setError(`This profile already has the maximum of ${MAX_PHOTOS} photos.`);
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
          "/api/admin/photos",
          prepared.blob,
          { user_id: userId },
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
    if (!files?.length) return;
    await uploadList(Array.from(files));
    if (ref.current) ref.current.value = "";
  }

  async function act(id: string, method: "PATCH" | "DELETE") {
    if (method === "DELETE" && !confirm("Delete this photo?")) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/photos/${id}?user_id=${encodeURIComponent(userId)}`, { method });
      if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "Failed");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
    router.refresh();
  }

  if (exempt) {
    return (
      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
        Photos not shared for this profession / اس پیشے کے لیے تصاویر شیئر نہیں کی جاتیں۔
        Admins also cannot upload photos for Armed Forces / Law Enforcement or Aviation Professional.
      </p>
    );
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
            {p.isPrimary && (
              <span className="absolute top-2 left-2 text-[10px] font-medium bg-neutral-900 text-white rounded-full px-2 py-0.5">
                Primary
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex gap-1 p-1.5 bg-gradient-to-t from-black/60">
              {!p.isPrimary && (
                <button type="button" disabled={busy} onClick={() => act(p.id, "PATCH")} className="flex-1 text-[11px] bg-white/90 rounded-md py-1">
                  Make primary
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => act(p.id, "DELETE")} className="flex-1 text-[11px] bg-white/90 rounded-md py-1 text-red-600">
                Delete
              </button>
            </div>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            disabled={busy}
            onClick={() => ref.current?.click()}
            className="aspect-square rounded-xl border-2 border-dashed border-neutral-200 text-sm text-neutral-400 hover:bg-neutral-50 disabled:opacity-50"
          >
            {busy ? `Uploading… ${pct}%` : "+ Add photo"}
          </button>
        )}
      </div>

      {busy && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-neutral-800 transition-[width] duration-200" style={{ width: `${pct}%` }} />
        </div>
      )}

      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        multiple
        hidden
        onChange={(e) => upload(e.target.files)}
      />
      <p className="mt-3 text-xs text-neutral-400">Up to {MAX_PHOTOS} photos. Same pipeline as member uploads.</p>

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
