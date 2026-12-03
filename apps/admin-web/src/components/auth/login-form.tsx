"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardBrand } from "@/components/layouts/dashboard-brand";

type ApiError = { message?: string };

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [clock, setClock] = useState(0);
  useEffect(() => { if (step !== "otp") return; const timer = window.setInterval(() => setClock(Date.now()), 1000); return () => window.clearInterval(timer); }, [step]);

  async function requestCode(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await fetch("/api/auth/request-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, applicationType: "admin" }) });
      const result = await res.json() as ApiError;
      if (!res.ok) throw new Error(result.message || "Unable to request a code");
      setStep("otp"); setNotice("If this admin account is eligible, a verification code has been sent."); setClock(Date.now()); setResendAt(Date.now() + 60_000);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to request a code"); }
    finally { setBusy(false); }
  }
  async function verifyCode(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/verify-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, applicationType: "admin", otp }) });
      const result = await res.json() as ApiError;
      if (!res.ok) throw new Error(result.message || "Unable to verify the code");
      router.replace("/admin/dashboard"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to verify the code"); }
    finally { setBusy(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
    <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
      <DashboardBrand />
      <h1 className="mt-8 text-2xl font-bold tracking-tight text-foreground">Admin sign in</h1>
      <p className="mt-2 text-sm text-muted-foreground">{step === "email" ? "Enter your work email to receive a verification code." : `Enter the six-digit code sent to ${email}.`}</p>
      <form className="mt-7 space-y-5" onSubmit={step === "email" ? requestCode : verifyCode}>
        {step === "email" ? <label className="block text-sm font-medium">Email address<input className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-2.5 outline-none focus:ring-2 focus:ring-ring" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></label> : <label className="block text-sm font-medium">Verification code<input className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-2.5 text-center text-xl tracking-[0.3em] outline-none focus:ring-2 focus:ring-ring" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        <button className="w-full rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60" disabled={busy} type="submit">{busy ? "Please wait…" : step === "email" ? "Send verification code" : "Verify and sign in"}</button>
      </form>
      {step === "otp" && <div className="mt-5 flex items-center justify-between text-sm"><button className="text-primary hover:underline" type="button" onClick={() => { setStep("email"); setOtp(""); setError(""); }}>Change email</button><button className="text-primary hover:underline disabled:text-muted-foreground" type="button" disabled={busy || clock < resendAt} onClick={() => void requestCode()}>Resend code</button></div>}
    </div>
  </main>;
}
