"use client";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import { createClient } from "@/lib/supabase/client";
import { unblockMember, type ActionState } from "@/app/lounge/requests/actions";
import Spinner from "@/components/spinner";

const PHOTO_OPTIONS = [
  { value: "Visible to all members", label: "Visible to all members", desc: "Your clear photos show in the directory and on your profile." },
  { value: "Blurred until I accept a request", label: "Blurred until request accepted", desc: "Members see a blurred photo. It clears once a request is accepted." },
  { value: "Visible only after I accept a request", label: "Hidden until request accepted", desc: "No photo is shown at all until you're connected." },
] as const;

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateRecoveryCodes(): string[] {
  const buf = new Uint32Array(8 * 8);
  crypto.getRandomValues(buf);
  const codes: string[] = [];
  for (let i = 0; i < 8; i++) {
    let raw = "";
    for (let j = 0; j < 8; j++) raw += CODE_ALPHABET[buf[i * 8 + j] % CODE_ALPHABET.length];
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

/* ---------- shared UI bits ---------- */

function Card({ title, desc, children, right }: { title: string; desc?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {right}
      </div>
      {desc && <p className="text-[13px] text-neutral-500 mt-1">{desc}</p>}
      {children}
    </section>
  );
}

function Switch({ on, busy, onToggle, label }: { on: boolean; busy: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label}
      disabled={busy} onClick={() => { navigator.vibrate?.(8); onToggle(); }}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-[#440D10]" : "bg-neutral-300"}`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Pill({ on, onText = "On", offText = "Off" }: { on: boolean; onText?: string; offText?: string }) {
  return (
    <span className={`text-[10px] font-semibold rounded-full px-2.5 py-1 ${on ? "bg-[#440D10] text-white" : "bg-neutral-100 text-neutral-400"}`}>
      {on ? onText : offText}
    </span>
  );
}

function UnblockButton({ blockedId }: { blockedId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(unblockMember, {});
  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name="blocked" value={blockedId} />
      <button
        disabled={pending} onClick={() => navigator.vibrate?.(8)}
        className="min-h-11 inline-flex items-center gap-2 border border-neutral-300 text-neutral-600 hover:bg-neutral-50 active:scale-[0.97] rounded-lg px-4 py-2 text-[13px] font-medium transition-all disabled:opacity-50"
      >
        {pending && <Spinner className="border-neutral-300 border-t-neutral-600" />}
        {pending ? "Unblocking…" : "Unblock"}
      </button>
      {state.error && <p className="text-xs text-red-600 mt-1">{state.error}</p>}
    </form>
  );
}

/* ---------- main ---------- */

type BlockRow = { blocked_id: string; display_name: string; created_at: string };

export default function SecurityClient({ email2fa, recoveryEmail, isVisible, photoPrivacy, blocked }: {
  email2fa: boolean; recoveryEmail: string; isVisible: boolean; photoPrivacy: string; blocked: BlockRow[];
}) {
  const supabase = createClient();

  const [totpLoading, setTotpLoading] = useState(true);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enroll, setEnroll] = useState<{ id: string; uri: string; secret: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [totpError, setTotpError] = useState("");
  const [totpBusy, setTotpBusy] = useState(false);

  const [email2faOn, setEmail2faOn] = useState(email2fa);
  const [email2faBusy, setEmail2faBusy] = useState(false);
  const [email2faError, setEmail2faError] = useState("");
  const [email2faConfirm, setEmail2faConfirm] = useState(false);

  const [recEmail, setRecEmail] = useState(recoveryEmail);
  const [recEmailBusy, setRecEmailBusy] = useState(false);
  const [recEmailMsg, setRecEmailMsg] = useState("");

  const [visible, setVisible] = useState(isVisible);
  const [visBusy, setVisBusy] = useState(false);
  const [visError, setVisError] = useState("");

  const [privacy, setPrivacy] = useState(photoPrivacy || PHOTO_OPTIONS[1].value);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [privacyMsg, setPrivacyMsg] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.mfa.listFactors();
      setFactorId(data?.totp?.[0]?.id ?? null);
      setTotpLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startEnroll() {
    setTotpBusy(true); setTotpError("");
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const f of factors?.all ?? []) {
      if (f.factor_type === "totp" && f.status !== "verified") {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "Zoujj", friendlyName: "Zoujj" });
    if (error || !data) { setTotpError(error?.message ?? "Could not start setup"); setTotpBusy(false); return; }
    setEnroll({ id: data.id, uri: data.totp.uri, secret: data.totp.secret });
    setTotpBusy(false);
  }

  async function verifyEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!enroll) return;
    setTotpBusy(true); setTotpError("");
    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId: enroll.id });
    if (chErr || !challenge) { setTotpError(chErr?.message ?? "Could not start verification"); setTotpBusy(false); return; }
    const { error } = await supabase.auth.mfa.verify({ factorId: enroll.id, challengeId: challenge.id, code: totpCode });
    if (error) { setTotpError(error.message); setTotpBusy(false); return; }
    const codes = generateRecoveryCodes();
    const { error: storeErr } = await supabase.rpc("store_recovery_codes", { p_codes: codes });
    if (storeErr) { setTotpError(storeErr.message); setTotpBusy(false); return; }
    setRecoveryCodes(codes);
    setEnroll(null);
    setTotpCode("");
    setFactorId(enroll.id);
    setTotpBusy(false);
  }

  async function cancelEnroll() {
    if (enroll) await supabase.auth.mfa.unenroll({ factorId: enroll.id });
    setEnroll(null);
    setTotpCode("");
    setTotpError("");
  }

  async function disableTotp() {
    if (!factorId) return;
    setTotpBusy(true); setTotpError("");
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) { setTotpError(error.message); setTotpBusy(false); return; }
    setFactorId(null);
    setTotpBusy(false);
  }

  function copyCodes() {
    if (!recoveryCodes) return;
    navigator.clipboard.writeText(recoveryCodes.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadCodes() {
    if (!recoveryCodes) return;
    const blob = new Blob([`Zoujj recovery codes\n\nKeep these somewhere safe. Each code can be used once.\n\n${recoveryCodes.join("\n")}\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zoujj-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function toggleEmail2fa() {
    setEmail2faBusy(true); setEmail2faError("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setEmail2faError("Not signed in"); setEmail2faBusy(false); return; }
    const { error } = await supabase.from("profiles").update({ email_2fa: !email2faOn }).eq("id", user.id);
    if (error) { setEmail2faError(error.message); setEmail2faBusy(false); return; }
    setEmail2faOn(!email2faOn);
    setEmail2faConfirm(false);
    setEmail2faBusy(false);
  }

  async function saveRecoveryEmail(e: React.FormEvent) {
    e.preventDefault();
    setRecEmailBusy(true); setRecEmailMsg("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setRecEmailMsg("Not signed in"); setRecEmailBusy(false); return; }
    const { error } = await supabase.from("profiles").update({ recovery_email: recEmail.trim() || null }).eq("id", user.id);
    setRecEmailMsg(error ? error.message : "Saved.");
    setRecEmailBusy(false);
  }

  async function toggleVisible() {
    setVisBusy(true); setVisError("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setVisError("Not signed in"); setVisBusy(false); return; }
    const { error } = await supabase.from("profiles").update({ is_visible: !visible }).eq("id", user.id);
    if (error) { setVisError(error.message); setVisBusy(false); return; }
    setVisible(!visible);
    setVisBusy(false);
  }

  async function savePrivacy(value: string) {
    setPrivacy(value); setPrivacyBusy(true); setPrivacyMsg("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setPrivacyMsg("Not signed in"); setPrivacyBusy(false); return; }
    const { error } = await supabase.from("profiles").update({ photo_privacy: value }).eq("id", user.id);
    setPrivacyMsg(error ? error.message : "Saved.");
    setPrivacyBusy(false);
    if (!error) setTimeout(() => setPrivacyMsg(""), 2500);
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 8) {
      setPwMsg({ ok: false, text: "Password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ ok: false, text: "Passwords do not match." });
      return;
    }
    setPwBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setPwMsg({ ok: false, text: error.message });
    } else {
      setPwMsg({ ok: true, text: "Password saved. You can now sign in with your email and password." });
      setNewPassword("");
      setConfirmPassword("");
    }
    setPwBusy(false);
  }

  return (
    <div className="space-y-4">

      {/* ---------- Privacy ---------- */}
      <p className="px-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">Privacy</p>

      <Card title="Profile visibility" desc="When off, your profile is removed from the directory and members can't send you requests. Existing connections can still see you."
        right={<Switch on={visible} busy={visBusy} onToggle={toggleVisible} label="Profile visibility" />}>
        <div className="mt-3 flex items-center gap-2">
          <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 ${visible ? "bg-[#440D10]/10 text-[#440D10]" : "bg-neutral-100 text-neutral-500"}`}>
            {visible ? "Visible in directory" : "Hidden from directory"}
          </span>
          {visBusy && <Spinner className="border-neutral-300 border-t-neutral-600" />}
        </div>
        {visError && <p className="text-xs text-red-600 mt-2">{visError}</p>}
      </Card>

      <Card title="Photo privacy" desc="Choose who can see your clear photos in the directory and on your profile."
        right={privacyBusy ? <Spinner className="border-neutral-300 border-t-neutral-600" /> : undefined}>
        <div className="mt-3 space-y-2" role="radiogroup" aria-label="Photo privacy">
          {PHOTO_OPTIONS.map((o) => {
            const sel = privacy === o.value;
            return (
              <button
                key={o.value} type="button" role="radio" aria-checked={sel}
                disabled={privacyBusy}
                onClick={() => { if (!sel) { navigator.vibrate?.(8); savePrivacy(o.value); } }}
                className={`w-full min-h-11 text-left rounded-xl border px-4 py-3 flex items-start gap-3 transition-all active:scale-[0.99] disabled:opacity-60 ${
                  sel ? "border-[#440D10] bg-[#440D10]/5 ring-1 ring-[#440D10]/30" : "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50"
                }`}
              >
                <span className={`mt-0.5 grid place-items-center h-5 w-5 shrink-0 rounded-full border-2 transition-colors ${sel ? "border-[#440D10]" : "border-neutral-300"}`}>
                  {sel && <span className="h-2.5 w-2.5 rounded-full bg-[#440D10]" />}
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${sel ? "text-[#440D10]" : "text-neutral-800"}`}>{o.label}</span>
                  <span className="block text-xs text-neutral-500 mt-0.5">{o.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
        {privacyMsg && <p className={`text-xs mt-2 ${privacyMsg === "Saved." ? "text-[#440D10]" : "text-red-600"}`}>{privacyMsg}</p>}
      </Card>

      <Card title="Blocked members" desc="Blocked members can't see your profile or send you requests - and you can't see theirs.">
        {blocked.length === 0 ? (
          <p className="text-sm text-neutral-400 mt-3">You haven&apos;t blocked anyone.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-100">
            {blocked.map((b) => (
              <li key={b.blocked_id} className="py-3 flex items-center gap-3">
                <span className="grid place-items-center h-10 w-10 rounded-full bg-neutral-100 text-neutral-500 text-sm font-semibold shrink-0">
                  {(b.display_name[0] || "M").toUpperCase()}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{b.display_name}</p>
                  <p className="text-xs text-neutral-400">{new Date(b.created_at).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
                <UnblockButton blockedId={b.blocked_id} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ---------- Sign-in security ---------- */}
      <p className="px-1 pt-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">Sign-in security</p>

      <Card
        title="Account password"
        desc="Set or change your password. If you signed up with Google, setting a password lets you also sign in manually with your email and password."
      >
        <form onSubmit={savePassword} className="mt-3 space-y-2.5">
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="New password (min 8 characters)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50"
          />
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50"
          />
          <button
            disabled={pwBusy}
            className="min-h-11 inline-flex items-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-50"
          >
            {pwBusy && <Spinner />}{pwBusy ? "Saving…" : "Save password"}
          </button>
        </form>
        {pwMsg && <p className={`text-xs mt-2 ${pwMsg.ok ? "text-[#440D10]" : "text-red-600"}`}>{pwMsg.text}</p>}
      </Card>

      <Card title="Two-factor authentication" desc="Require a 6-digit code from an authenticator app (such as Google Authenticator) when signing in."
        right={!totpLoading && <Pill on={!!factorId} onText="Enabled" />}>
        {totpLoading ? (
          <div className="mt-4 flex items-center gap-2 text-sm text-neutral-400"><Spinner className="border-neutral-300 border-t-neutral-600" /> Loading…</div>
        ) : recoveryCodes ? (
          <div className="mt-4">
            <div className="bg-[#440D10]/5 border border-dashed border-[#440D10]/30 rounded-xl p-4">
              <p className="text-sm font-semibold">Save your recovery codes</p>
              <p className="text-xs text-neutral-500 mt-1">These are shown once. Each code can disable MFA if you lose your authenticator. Store them somewhere safe.</p>
              <div className="grid grid-cols-2 gap-2 mt-3 font-mono text-sm">
                {recoveryCodes.map((c) => <span key={c} className="bg-white border border-neutral-200 rounded px-2 py-1 text-center">{c}</span>)}
              </div>
              <div className="flex gap-2 mt-3">
                <button onClick={copyCodes} className="flex-1 min-h-11 border border-neutral-300 rounded-lg py-2 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all">{copied ? "Copied!" : "Copy all"}</button>
                <button onClick={downloadCodes} className="flex-1 min-h-11 border border-neutral-300 rounded-lg py-2 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all">Download .txt</button>
              </div>
            </div>
            <button onClick={() => setRecoveryCodes(null)} className="w-full min-h-11 mt-3 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg py-2.5 text-sm font-semibold transition-all">I&apos;ve saved my codes</button>
          </div>
        ) : enroll ? (
          <div className="mt-4">
            <div className="flex flex-col items-center bg-neutral-50 border border-neutral-200 rounded-xl p-4">
              <QRCodeSVG value={enroll.uri} size={160} />
              <p className="text-xs text-neutral-500 mt-3 text-center">Install Google Authenticator (or any authenticator app), scan this QR code or enter the setup key below, then enter the 6-digit code shown in the app:</p>
              <p className="font-mono text-sm mt-1 break-all text-center">{enroll.secret}</p>
            </div>
            <form onSubmit={verifyEnroll} className="space-y-3 mt-4">
              <input required inputMode="numeric" placeholder="6-digit code from authenticator app" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} className="w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2.5 text-sm text-center tracking-widest focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50" />
              {totpError && <p className="text-xs text-red-600">{totpError}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={cancelEnroll} className="flex-1 min-h-11 border border-neutral-300 rounded-lg py-2.5 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all">Cancel</button>
                <button disabled={totpBusy} className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg py-2.5 text-sm font-semibold transition-all disabled:opacity-50">
                  {totpBusy && <Spinner />}{totpBusy ? "Verifying…" : "Verify & enable"}
                </button>
              </div>
            </form>
          </div>
        ) : factorId ? (
          <div className="mt-4">
            {totpError && <p className="text-xs text-red-600 mb-2">{totpError}</p>}
            <button onClick={disableTotp} disabled={totpBusy} className="min-h-11 inline-flex items-center gap-2 border border-neutral-300 rounded-lg px-4 py-2 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all disabled:opacity-50">
              {totpBusy && <Spinner className="border-neutral-300 border-t-neutral-600" />}{totpBusy ? "Disabling…" : "Disable"}
            </button>
          </div>
        ) : (
          <div className="mt-4">
            {totpError && <p className="text-xs text-red-600 mb-2">{totpError}</p>}
            <button onClick={startEnroll} disabled={totpBusy} className="min-h-11 inline-flex items-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg px-4 py-2 text-sm font-semibold transition-all disabled:opacity-50">
              {totpBusy && <Spinner />}{totpBusy ? "Starting…" : "Enable"}
            </button>
          </div>
        )}
      </Card>

      <Card title="Email two-factor sign-in" desc="After entering your password, we email you a one-time sign-in link. Applies to email & password sign-ins (Sign in with Google uses Google's own security)."
        right={<Pill on={email2faOn} onText="Enabled" />}>
        {email2faError && <p className="text-xs text-red-600 mt-2">{email2faError}</p>}
        {email2faConfirm ? (
          <div className="mt-4 rounded-xl border border-[#440D10]/30 bg-[#440D10]/5 p-4">
            <p className="text-sm font-medium text-neutral-800">
              {email2faOn ? "Turn off email sign-in codes?" : "Turn on email sign-in codes?"}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              {email2faOn
                ? "You'll sign in with just your password after this."
                : "Every sign-in will need the one-time link we email you - on top of your password."}
            </p>
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => setEmail2faConfirm(false)} disabled={email2faBusy}
                className="flex-1 min-h-11 border border-neutral-300 rounded-lg py-2 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all disabled:opacity-50"
              >Cancel</button>
              <button
                onClick={() => { navigator.vibrate?.(8); toggleEmail2fa(); }} disabled={email2faBusy}
                className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg py-2 text-sm font-semibold transition-all disabled:opacity-50"
              >
                {email2faBusy && <Spinner />}{email2faBusy ? "Saving…" : "Confirm"}
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => { navigator.vibrate?.(8); setEmail2faConfirm(true); }} disabled={email2faBusy}
            className={`mt-4 min-h-11 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all active:scale-[0.97] disabled:opacity-50 ${email2faOn ? "border border-neutral-300 text-neutral-700 hover:bg-neutral-50" : "bg-[#440D10] hover:bg-[#5a1419] text-white"}`}
          >
            {email2faOn ? "Disable" : "Enable"}
          </button>
        )}
      </Card>

      <Card title="Recovery email" desc="A backup email address we can use if you lose access to your account.">
        <form onSubmit={saveRecoveryEmail} className="mt-3 flex gap-2">
          <input type="email" placeholder="backup@example.com" value={recEmail} onChange={(e) => setRecEmail(e.target.value)} className="flex-1 min-h-11 border border-neutral-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50" />
          <button disabled={recEmailBusy} className="min-h-11 inline-flex items-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-50">
            {recEmailBusy && <Spinner />}{recEmailBusy ? "Saving…" : "Save"}
          </button>
        </form>
        {recEmailMsg && <p className={`text-xs mt-2 ${recEmailMsg === "Saved." ? "text-[#440D10]" : "text-red-600"}`}>{recEmailMsg}</p>}
      </Card>
    </div>
  );
}
