"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "@/lib/domain/types";
import { formatManWon, priceBoardText, PRICE_MAKERS, PRICE_YEARS, USED_BUS_PRICES, type PriceMaker, type UsedBusPriceRow } from "@/lib/domain/used-bus-prices";

const LATEST_YEAR = PRICE_YEARS[PRICE_YEARS.length - 1];

export function PriceBoardButton({ lang }: { lang: Lang }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const text = priceBoardText(lang);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex shrink-0 items-center bg-ink px-2.5 py-2 text-sm font-semibold text-white hover:bg-primary sm:px-3"
      >
        {text.button}
      </button>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-stretch justify-center overflow-hidden bg-[#0e1c2f]/55 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="flex h-full min-h-0 w-full max-h-full flex-col overflow-hidden bg-white shadow-[0_24px_80px_rgba(14,28,47,0.28)] sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-6xl"
            onClick={(event) => event.stopPropagation()}
          >
            <PriceBoard lang={lang} titleId={titleId} onClose={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
    </>
  );
}

function PriceBoard({ lang, titleId, onClose }: { lang: Lang; titleId: string; onClose: () => void }) {
  const text = priceBoardText(lang);
  const [maker, setMaker] = useState<PriceMaker | "all">("all");
  const rows = useMemo(() => (maker === "all" ? USED_BUS_PRICES : USED_BUS_PRICES.filter((row) => row.maker === maker)), [maker]);
  const groups = PRICE_MAKERS.map((name) => ({ name, rows: rows.filter((row) => row.maker === name) })).filter((group) => group.rows.length > 0);

  return (
    <>
      <header className="flex items-start justify-between gap-4 border-b border-line bg-[#f7f8fb] px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-primary">K-BUS HUB</p>
          <h2 id={titleId} className="mt-1 text-xl font-bold tracking-tight text-ink sm:text-2xl">
            {text.title}
          </h2>
          <p className="mt-1 text-sm text-muted">{text.subtitle}</p>
        </div>
        <button type="button" onClick={onClose} className="shrink-0 border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:border-ink">
          {text.close}
        </button>
      </header>
      <div className="flex gap-2 overflow-x-auto border-b border-line px-4 py-3 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
        <FilterChip active={maker === "all"} onClick={() => setMaker("all")}>
          {text.all} {USED_BUS_PRICES.length}
        </FilterChip>
        {PRICE_MAKERS.map((name) => (
          <FilterChip key={name} active={maker === name} onClick={() => setMaker(name)}>
            {text.maker(name)} {USED_BUS_PRICES.filter((row) => row.maker === name).length}
          </FilterChip>
        ))}
      </div>
      <div className="price-board-scroll min-h-0 flex-1 overscroll-contain">
        <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-20">
            <tr>
              <th className="sticky left-0 z-30 min-w-48 border-b border-ink bg-ink px-4 py-3 text-left text-xs font-semibold text-white shadow-[6px_0_8px_-6px_rgba(14,28,47,0.45)]">{text.model}</th>
              {PRICE_YEARS.map((year) => (
                <th
                  key={year}
                  className={`min-w-[4.6rem] border-b border-ink py-3 text-right text-xs font-semibold tabular-nums ${
                    year === LATEST_YEAR ? "bg-primary pl-3 pr-4 text-white" : "bg-ink px-3 text-white/90"
                  }`}
                >
                  {year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Group key={group.name} name={text.maker(group.name)} rows={group.rows} modelName={text.modelName} />
            ))}
          </tbody>
        </table>
      </div>
      <footer className="shrink-0 border-t border-line bg-[#f7f8fb] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs leading-5 text-muted sm:px-6">
        {text.note}
      </footer>
    </>
  );
}

function Group({ name, rows, modelName }: { name: string; rows: UsedBusPriceRow[]; modelName: (model: string) => string }) {
  return (
    <>
      <tr>
        <th colSpan={PRICE_YEARS.length + 1} className="border-b border-line bg-[#eef3fb] px-4 py-2 text-left text-xs font-bold tracking-wide text-primary">
          {name}
        </th>
      </tr>
      {rows.map((row) => (
        <tr key={`${row.maker}-${row.model}`} className="hover:bg-[#f4f7fb]">
          <th className="sticky left-0 z-10 border-b border-r border-line bg-white px-4 py-2.5 text-left text-[13px] font-semibold text-ink shadow-[6px_0_8px_-6px_rgba(14,28,47,0.28)]">{modelName(row.model)}</th>
          {row.prices.map((price, index) => {
            const year = PRICE_YEARS[index];
            return (
              <td
                key={year}
                className={`border-b border-line py-2.5 text-right text-[13px] tabular-nums ${
                  year === LATEST_YEAR ? "pl-3 pr-4" : "px-3"
                } ${price == null ? "text-muted/50" : year === LATEST_YEAR ? "bg-[#f3f7ff] font-semibold text-ink" : "text-foreground"}`}
              >
                {formatManWon(price)}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 border px-3 py-1.5 text-sm font-semibold ${active ? "border-ink bg-ink text-white" : "border-line bg-white text-foreground hover:border-ink"}`}
    >
      {children}
    </button>
  );
}
