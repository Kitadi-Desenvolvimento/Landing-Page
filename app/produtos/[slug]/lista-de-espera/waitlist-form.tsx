"use client";

import { useState, type FormEvent } from "react";

export default function WaitlistForm({ productSlug }: { productSlug: string }) {
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productSlug, name: form.get("name"), phone: form.get("phone"), email: form.get("email") }),
      });
      if (!response.ok) {
        const result: { error?: string } = await response.json();
        const message = result.error === "waitlist_duplicate"
          ? "Este e-mail já está inscrito na lista de espera deste produto."
          : result.error === "waitlist_closed"
            ? "A lista de espera deste produto já não está disponível."
            : result.error === "invalid_waitlist"
              ? "Verifique o nome, o telefone e o e-mail."
              : "Não foi possível guardar a inscrição. Tente novamente.";
        throw new Error(message);
      }
      setSuccess(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível guardar a inscrição. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  if (success) return <p className="mt-8 rounded-2xl bg-[#edf4ee] p-5 text-[#375a40]" role="status">Inscrição registada. A nossa equipa entrará em contacto consigo.</p>;

  return (
    <form className="mt-8 space-y-4 rounded-2xl bg-white p-6 shadow-sm" onSubmit={submit}>
      {([
        ["name", "Nome", "text", 120],
        ["phone", "Telefone", "tel", 30],
        ["email", "E-mail", "email", 254],
      ] as const).map(([name, label, type, maxLength]) => (
        <label className="block text-sm font-semibold" key={name}>
          {label}
          <input autoComplete={name === "phone" ? "tel" : name} className="mt-2 block w-full rounded-xl border border-[#e9e3e0] px-4 py-3 font-normal" maxLength={maxLength} name={name} required type={type} />
        </label>
      ))}
      <p className="text-xs text-[#716a69]">Usaremos estes dados para entrar em contacto sobre este produto.</p>
      {error ? <p className="text-sm text-[#a43832]" role="alert">{error}</p> : null}
      <button className="min-h-12 w-full rounded-full bg-[#510f1d] px-6 font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">
        {saving ? "A guardar…" : "Entrar na lista de espera"}
      </button>
    </form>
  );
}
