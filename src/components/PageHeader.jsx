/**
 * Page title row. The title names the page on its own — the sidebar already
 * says which group it belongs to, so there is no kicker above it.
 */
export default function PageHeader({ title, description, action }) {
  return (
    <div className="mb-8 border-b border-[color:var(--hairline)] pb-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink sm:text-[32px]">
            {title}
          </h1>
          {description && (
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-2">{description}</p>
          )}
        </div>
        {action && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pb-1">{action}</div>
        )}
      </div>
    </div>
  )
}
