export function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">{eyebrow}</p>
      <h2 className="mt-2 text-[28px] font-bold tracking-[-0.03em] text-[#302829] sm:text-[34px]">{title}</h2>
      <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#837a76]">{description}</p>
    </div>
  );
}

export function SimpleStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-[18px] border border-[#eee9e6] bg-white p-5">
      <p className="text-[11px] font-semibold text-[#918783]">{label}</p>
      <p className="mt-3 text-[20px] font-bold tracking-[-0.03em] text-[#342c2d]">{value}</p>
      <p className="mt-1.5 text-[10px] text-[#a09793]">{note}</p>
    </div>
  );
}

export function SectionHeading({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="text-[13px] font-bold text-[#352d2e]">{title}</h3>
        {subtitle ? <p className="mt-1 text-[10px] leading-5 text-[#9b918d]">{subtitle}</p> : null}
      </div>
      {action && onAction ? (
        <button className="shrink-0 text-[10px] font-bold text-[#8a5b38] hover:text-[#510f1d]" onClick={onAction} type="button">
          {action} <span aria-hidden="true">→</span>
        </button>
      ) : null}
    </div>
  );
}
