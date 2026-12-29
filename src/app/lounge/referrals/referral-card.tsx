"use client";
import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { nextReferralTier, REFERRAL_TIERS } from "@/lib/referrals";

export default function ReferralCard({
  code,
  link,
  mobile,
  invites,
  unlocksEarned,
  creditsRemaining,
}: {
  code: string;
  link: string;
  mobile: string | null;
  invites: number;
  unlocksEarned: number;
  creditsRemaining: number;
}) {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);
  const next = nextReferralTier(invites);
  const pct = next ? Math.min(100, Math.round((invites / next.invites) * 100)) : 100;
  const [bar, setBar] = useState(0);
  useEffect(() => {
    const t = requestAnimationFrame(() => setBar(pct));
    return () => cancelAnimationFrame(t);
  }, [pct]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const el = document.createElement("textarea");
      el.value = link;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const message =
    `Assalamu alaikum! I'm on Zoujj, a private matchmaking platform. Join with my link: ${link}` +
    (mobile ? `\nWhen signing up, enter my mobile number ${mobile} in "Referred By".` : "");
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`;

  async function qrPngBlob(): Promise<Blob | null> {
    const svg = qrRef.current?.querySelector("svg");
    if (!svg) return null;
    const xml = new XMLSerializer().serializeToString(svg);
    const svgUrl = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
    try {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = svgUrl; });

      const W = 960, H = 420, QR = 300, pad = 40;
      const canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;

      // card
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      // QR block
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(pad, (H - QR) / 2, QR, QR);
      ctx.drawImage(img, pad, (H - QR) / 2, QR, QR);

      // text block
      const tx = pad + QR + 48;
      const tw = W - tx - pad;
      const wrap = (text: string, font: string): string[] => {
        ctx.font = font;
        const out: string[] = [];
        let line = "";
        for (const word of text.split(" ")) {
          const t = line ? `${line} ${word}` : word;
          if (ctx.measureText(t).width > tw && line) { out.push(line); line = word; }
          else line = t;
        }
        if (line) out.push(line);
        return out;
      };

      let y = (H - QR) / 2 + 10;
      ctx.textBaseline = "top";
      ctx.fillStyle = "#440D10";
      ctx.font = "600 34px system-ui, -apple-system, sans-serif";
      for (const l of wrap("Join me on Zoujj", ctx.font)) { ctx.fillText(l, tx, y); y += 42; }

      y += 8;
      ctx.fillStyle = "#404040";
      ctx.font = "400 22px system-ui, -apple-system, sans-serif";
      for (const l of wrap("Private matchmaking. Scan the QR code or use my invite link to join:", ctx.font)) { ctx.fillText(l, tx, y); y += 30; }

      y += 10;
      ctx.fillStyle = "#440D10";
      ctx.font = "500 20px ui-monospace, monospace";
      for (const l of wrap(link, ctx.font)) { ctx.fillText(l, tx, y); y += 28; }

      if (mobile) {
        y += 10;
        ctx.fillStyle = "#404040";
        ctx.font = "400 20px system-ui, -apple-system, sans-serif";
        for (const l of wrap(`In "Referred By", enter my number: ${mobile}`, ctx.font)) { ctx.fillText(l, tx, y); y += 28; }
      }

      return await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  }

  async function shareWhatsApp() {
    setSharing(true);
    try {
      const blob = await qrPngBlob();
      const file = blob ? new File([blob], "zoujj-invite-qr.png", { type: "image/png" }) : null;
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: message, title: "Zoujj invite" }).catch(() => {});
        return;
      }
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = "zoujj-invite-qr.png";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      window.open(whatsapp, "_blank", "noopener");
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className="grid sm:grid-cols-[1fr_auto] gap-6 items-start">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold">Referral Rewards</h2>
        <p className="text-[13px] text-neutral-500 mt-1">Invite friends, earn contact unlocks.</p>

        <div className="mt-4 flex items-center gap-2">
          <code className="flex-1 min-w-0 truncate bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 text-xs font-mono text-neutral-700">
            {link}
          </code>
          <button onClick={copy} className="shrink-0 border border-neutral-200 rounded-lg px-3 py-2 text-xs font-medium hover:bg-neutral-50">
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs text-neutral-400">
            Your code: <span className="font-mono font-semibold text-neutral-600">{code}</span>
            {mobile && <> · Referral mobile: <span className="font-mono font-semibold text-neutral-600">{mobile}</span></>}
          </p>
          <button onClick={shareWhatsApp} disabled={sharing} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white bg-[#25D366] hover:bg-[#1ebe5b] transition-colors disabled:opacity-60">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.1.1.6-.1 1.2Z"/></svg>
            {sharing ? "Sharing..." : "Share on WhatsApp"}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg py-3">
            <p className="text-xl font-semibold">{invites}</p>
            <p className="text-[11px] text-neutral-500 mt-0.5">invites</p>
          </div>
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg py-3">
            <p className="text-xl font-semibold">{unlocksEarned}</p>
            <p className="text-[11px] text-neutral-500 mt-0.5">unlocks earned</p>
          </div>
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg py-3">
            <p className="text-xl font-semibold">{creditsRemaining}</p>
            <p className="text-[11px] text-neutral-500 mt-0.5">credits left</p>
          </div>
        </div>

        <div className="mt-5">
          <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
            <div className="relative h-full bg-[#440D10] rounded-full transition-[width] duration-1000 ease-out overflow-hidden" style={{ width: `${bar}%` }}>
              <span className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" style={{ animation: "ref-shine 2.4s ease-in-out infinite" }} />
            </div>
          </div>
          <p className="mt-2 text-xs text-neutral-400">
            {next
              ? `${invites}/${next.invites} invites to your next reward · ${REFERRAL_TIERS.map((t) => `${t.invites} invites = ${t.unlocks} unlock${t.unlocks > 1 ? "s" : ""}`).join(" · ")}`
              : "All reward tiers unlocked"}
          </p>
        </div>
      </div>

      <div className="justify-self-center sm:justify-self-end">
        <div ref={qrRef} className="bg-white border border-neutral-200 rounded-xl p-3">
          <QRCodeSVG value={link} size={128} level="M" />
        </div>
        <p className="mt-2 text-[11px] text-neutral-400 text-center">Scan to invite</p>
      </div>

      <div className="sm:col-span-2 border-t border-neutral-100 pt-5">
        <h3 className="text-[13px] font-semibold text-neutral-800">How it works</h3>
        <ol className="mt-3 grid sm:grid-cols-3 gap-3">
          {[
            ["Share your invite", "Send the QR card or link on WhatsApp, or ask friends to enter your mobile number in “Referred By” at signup."],
            ["They join", "Every signup that comes through your link, code, or mobile number counts as 1 invite."],
            ["You earn unlocks", "Reach 3, 5, and 10 invites and contact credits are added to your balance automatically."],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-2.5">
              <span className="shrink-0 w-5 h-5 rounded-full bg-[#440D10] text-white text-[11px] font-semibold flex items-center justify-center mt-0.5">{i + 1}</span>
              <div>
                <p className="text-[13px] font-medium text-neutral-800">{title}</p>
                <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">{body}</p>
              </div>
            </li>
          ))}
        </ol>

        <h3 className="mt-7 text-[13px] font-semibold text-neutral-800">Reward ladder</h3>
        <div className="relative mt-8 h-14 mx-8">
          <div className="absolute top-[5px] inset-x-0 h-1.5 bg-neutral-100 rounded-full" />
          <div className="absolute top-[5px] left-0 h-1.5 bg-[#440D10] rounded-full transition-[width] duration-1000 ease-out" style={{ width: `${Math.min(100, (invites / 10) * 100)}%` }} />
          {invites > 0 && invites < 10 && (
            <span className="absolute -top-1 -translate-x-1/2 text-[10px] font-bold text-[#440D10] whitespace-nowrap" style={{ left: `${Math.min(96, Math.max(4, (invites / 10) * 100))}%` }}>you</span>
          )}
          {REFERRAL_TIERS.map((t) => {
            const done = invites >= t.invites;
            return (
              <div key={t.invites} className="absolute top-0 flex flex-col items-center" style={{ left: `${(t.invites / 10) * 100}%`, transform: "translateX(-50%)" }}>
                <span className={`w-3.5 h-3.5 rounded-full border-2 ${done ? "bg-[#440D10] border-[#440D10]" : "bg-white border-neutral-300"}`} />
                <p className={`mt-1.5 text-[10px] font-semibold whitespace-nowrap ${done ? "text-[#440D10]" : "text-neutral-500"}`}>{t.invites} invites</p>
                <p className="text-[10px] text-neutral-400 whitespace-nowrap">= {t.unlocks} unlock{t.unlocks > 1 ? "s" : ""}</p>
              </div>
            );
          })}
        </div>

        <h3 className="mt-7 text-[13px] font-semibold text-neutral-800">What the numbers mean</h3>
        <div className="mt-3 grid sm:grid-cols-3 gap-2.5">
          {[
            ["Invites", "People who joined Zoujj through your link, QR code, or your mobile number at signup."],
            ["Unlocks earned", "Contact credits won from referral milestones. Each unlock adds 1 credit to your balance."],
            ["Credits left", "Contact requests you can still send. Each request uses 1 credit, earned from referrals or bought with a package."],
          ].map(([title, body]) => (
            <div key={title} className="bg-neutral-50 border border-neutral-200 rounded-lg p-3">
              <p className="text-xs font-semibold text-neutral-800">{title}</p>
              <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
