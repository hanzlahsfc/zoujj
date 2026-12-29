"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DeleteAccount() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function del() {
    setBusy(true); setError("");
    const r = await fetch("/api/account/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: text }) });
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? "Failed"); setBusy(false); return; }
    router.push("/login");
    router.refresh();
  }
  return (
    <div className="bg-white border border-red-100 rounded-2xl p-5 sm:p-6 shadow-sm">
      <h2 className="text-sm font-semibold text-red-700">Delete account</h2>
      <p className="mt-1.5 text-[13px] text-neutral-500">This permanently deletes your profile, photos, requests and history. It cannot be undone.</p>
      <div className="mt-3 flex gap-2 flex-wrap">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type DELETE" className="border border-neutral-300 rounded-lg px-3 py-2 text-sm w-40 focus:outline-none focus:ring-2 focus:ring-red-200" />
        <button disabled={text !== "DELETE" || busy} onClick={del} className="bg-red-600 text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-40">
          {busy ? "Deleting…" : "Delete my account"}
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
