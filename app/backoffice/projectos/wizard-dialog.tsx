"use client";

import { useEffect, useId, useRef } from "react";

export default function ProjectWizardDialog({
  step,
  steps,
  title,
  status,
  busy,
  onClose,
  children,
  footer,
  showProgress = true,
  toastMessage,
  onDismissToast,
}: {
  step: number;
  steps: string[];
  title: string;
  status: string;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  showProgress?: boolean;
  toastMessage?: string;
  onDismissToast?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  useEffect(() => { heading.current?.focus(); }, [step]);

  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }} className="relative m-auto max-h-[100dvh] w-full max-w-[760px] overflow-hidden rounded-none border-0 bg-white p-0 text-[#302829] shadow-2xl backdrop:bg-[#241014]/60 sm:max-h-[92dvh] sm:rounded-[24px]">
    {toastMessage ? <div className="absolute inset-x-4 top-20 z-20 mx-auto flex max-w-xl items-start gap-3 rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-800 shadow-lg" role="alert">
      <p className="flex-1">{toastMessage}</p>
      {onDismissToast ? <button aria-label="Fechar aviso" className="text-base leading-none text-red-800" onClick={onDismissToast} type="button">×</button> : null}
    </div> : null}
    <div className="flex max-h-[100dvh] min-h-[min(100dvh,600px)] flex-col sm:max-h-[92dvh]">
      <header className="border-b border-[#eee9e6] px-5 pb-4 pt-5 sm:px-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#a69c98]">
              {showProgress ? `Etapa ${step + 1} de ${steps.length} · ${steps[step]}` : "Novo projecto"}
            </p>
            <h2 id={titleId} ref={heading} tabIndex={-1} className="mt-1 text-xl font-bold outline-none">{title}</h2>
          </div>
          <button type="button" disabled={busy} onClick={onClose} aria-label="Fechar janela" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#eee9e6] text-xl text-[#716a69] disabled:opacity-50">×</button>
        </div>
        {showProgress ? <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#f1ece9]" role="progressbar" aria-label="Progresso do projecto" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>
          <div className="h-full rounded-full bg-[#510f1d] transition-[width]" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div> : null}
        <p className="mt-2 text-[11px] text-[#817773]" role="status">{status}</p>
      </header>
      {children}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eee9e6] bg-white px-5 py-4 sm:px-7">{footer}</footer>
    </div>
  </dialog>;
}
