'use client';

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { getSupabaseClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const { configured } = useAuth();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMessage("Supabase 설정을 확인해 주세요. .env.local의 URL과 Publishable key가 필요합니다.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "sign-up") {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (data.session) router.replace("/");
        else setMessage("가입 확인 이메일을 보냈습니다. 이메일 인증을 마친 뒤 로그인해 주세요.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        router.replace("/");
      }
    } catch (error) {
      const providerMessage = error instanceof Error ? error.message.toLowerCase() : "";
      if (providerMessage.includes("invalid login") || providerMessage.includes("invalid credentials")) {
        setErrorMessage("이메일 또는 비밀번호를 확인해 주세요.");
      } else if (providerMessage.includes("already registered")) {
        setErrorMessage("이미 가입된 이메일입니다. 로그인해 주세요.");
      } else if (providerMessage.includes("password")) {
        setErrorMessage("비밀번호를 확인해 주세요. Supabase의 비밀번호 정책을 충족해야 합니다.");
      } else {
        setErrorMessage("요청을 완료하지 못했습니다. 입력 내용을 확인하고 다시 시도해 주세요.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-card">
      <span className="brand-mark auth-brand-mark"><BrandIcon /></span>
      <p className="eyebrow">AI WORK ASSISTANT</p>
      <h1>{mode === "sign-in" ? "로그인" : "계정 만들기"}</h1>
      <p className="muted">로그인하면 본인의 회의와 업무만 확인할 수 있습니다.</p>
      {!configured && <p className="field-error auth-message" role="alert">Supabase URL과 Publishable key를 .env.local에 설정해 주세요.</p>}
      <form className="auth-form" onSubmit={onSubmit}>
        <label className="field">이메일
          <input className="text-input" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
        </label>
        <label className="field">비밀번호
          <input className="text-input" type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8자 이상" />
        </label>
        {errorMessage && <p className="field-error auth-message" role="alert">{errorMessage}</p>}
        {message && <p className="auth-success" role="status">{message}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={!configured || submitting}>{submitting ? "처리 중…" : mode === "sign-in" ? "로그인" : "계정 만들기"}</button>
      </form>
      <button className="auth-mode-toggle" type="button" onClick={() => { setMode(mode === "sign-in" ? "sign-up" : "sign-in"); setMessage(""); setErrorMessage(""); }}>
        {mode === "sign-in" ? "계정이 없으신가요? 계정 만들기" : "이미 계정이 있으신가요? 로그인"}
      </button>
    </section>
  );
}

function BrandIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10" /></svg>;
}
