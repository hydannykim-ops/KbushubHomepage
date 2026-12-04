"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { BrandLogo, BrandWordmark } from "@/components/brand-logo";
import { PriceBoardButton } from "@/components/price-board";
import type { Lang, SessionRole } from "@/lib/domain/types";
import { copy } from "@/lib/i18n";
import { langs, langMeta } from "@/lib/i18n/langs";

function GlobeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.5 12h17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9s1.2-6.4 3.6-9Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LanguageMenu({
  lang,
  label,
  switchLang,
  align = "right",
}: {
  lang: Lang;
  label: string;
  switchLang: (next: Lang) => string;
  align?: "left" | "right";
}) {
  const rootRef = useRef<HTMLDetailsElement>(null);
  const listId = useId();
  const current = langMeta[lang];

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      const node = rootRef.current;
      if (!node?.open) return;
      if (!node.contains(event.target as Node)) node.open = false;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && rootRef.current) rootRef.current.open = false;
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details className="relative" ref={rootRef} data-language-menu>
      <summary
        className="inline-flex cursor-pointer list-none items-center gap-1.5 border border-line px-2.5 py-1.5 text-sm text-foreground hover:border-ink [&::-webkit-details-marker]:hidden"
        aria-label={label}
        aria-controls={listId}
      >
        <GlobeIcon className="h-4 w-4 shrink-0" />
        <span className="max-w-[5.5rem] truncate font-medium">{current.native}</span>
      </summary>
      <div
        id={listId}
        role="listbox"
        aria-label={label}
        className={`absolute top-[calc(100%+0.35rem)] z-50 max-h-56 w-56 overflow-y-auto border border-line bg-white py-1 shadow-[0_8px_24px_rgba(16,32,51,0.12)] ${
          align === "right" ? "right-0" : "left-0"
        }`}
      >
        {langs.map((code) => {
          const meta = langMeta[code];
          const active = code === lang;
          return (
            <Link
              key={code}
              role="option"
              aria-selected={active}
              href={switchLang(code)}
              className={`flex items-baseline justify-between gap-3 px-3 py-2 text-sm hover:bg-[#f3f5f8] ${
                active ? "bg-[#f3f5f8] font-semibold text-ink" : "text-foreground"
              }`}
              onClick={() => {
                if (rootRef.current) rootRef.current.open = false;
              }}
            >
              <span>{meta.native}</span>
              <span className="shrink-0 text-[11px] text-muted">{meta.short}</span>
            </Link>
          );
        })}
      </div>
    </details>
  );
}

export function Header({
  lang,
  refCode,
  member,
}: {
  lang: Lang;
  refCode: string | null;
  member: { role: SessionRole; name?: string } | null;
}) {
  const text = copy(lang);
  const pathname = usePathname() || `/${lang}`;
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref") || refCode || "";
  const signedIn = member?.role === "customer" || member?.role === "dealer";

  function href(path: string, extra?: Record<string, string>) {
    const query = new URLSearchParams();
    if (ref) query.set("ref", ref);
    if (extra) {
      for (const [key, value] of Object.entries(extra)) {
        if (key === "mode") continue;
        if (value) query.set(key, value);
      }
    }
    const qs = query.toString();
    return qs ? `/${lang}${path}?${qs}` : `/${lang}${path}`;
  }

  function switchLang(next: Lang) {
    const parts = pathname.split("/");
    parts[1] = next;
    const query = new URLSearchParams();
    if (ref) query.set("ref", ref);
    const qs = query.toString();
    return `${parts.join("/") || `/${next}`}${qs ? `?${qs}` : ""}`;
  }

  // Overseas visitors focus on inventory + vehicle requests.
  // Domestic sell / export-my-bus stay Korean-only.
  const links =
    lang === "ko"
      ? ([
          [text.navVehicles, href("/vehicles"), "/vehicles"],
          [text.navSell, href("/sell"), "/sell"],
          [text.navExportSell, href("/export-sell"), "/export-sell"],
          [text.navScrap, href("/scrap"), "/scrap"],
          [text.navWanted, href("/wanted"), "/wanted"],
        ] as const)
      : ([
          [text.navVehicles, href("/vehicles"), "/vehicles"],
          [text.navWanted, href("/wanted"), "/wanted"],
          [text.navScrap, href("/scrap"), "/scrap"],
        ] as const);

  const accountLinks = signedIn
    ? ([[text.navAccount, href("/account")]] as const)
    : ([
        [text.navLogin, href("/account/login")],
        [text.navSignup, href("/account/signup")],
      ] as const);

  return (
    <header className="sticky top-0 z-[60] overflow-visible border-b border-line bg-white">
      <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:py-4">
        <div className="flex min-w-0 flex-1 items-center gap-6 lg:gap-8">
          <Link href={href("")} className="flex min-w-0 shrink-0 items-center gap-3 text-foreground sm:gap-3.5" aria-label={lang === "ko" ? "케이버스허브" : "K-BUS HUB"}>
            <BrandLogo size="lg" priority />
            <span className="grid gap-0.5">
              <BrandWordmark size="lg" />
              {lang === "ko" ? <span className="text-[11px] font-medium leading-none text-muted">케이버스허브</span> : null}
            </span>
          </Link>
          <nav className="hidden items-center gap-4 text-sm font-medium lg:gap-5 md:flex" aria-label="main">
            {links.map(([label, hrefValue, match]) => {
              const active = pathname === `/${lang}${match}` || pathname.startsWith(`/${lang}${match}/`);
              return (
                <Link
                  key={label}
                  href={hrefValue}
                  prefetch
                  className={active ? "font-semibold text-primary" : "text-foreground hover:text-primary"}
                  aria-current={active ? "page" : undefined}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="hidden shrink-0 items-center gap-3 md:flex">
          <PriceBoardButton lang={lang} />
          {accountLinks.map(([label, hrefValue]) => (
            <Link key={`desk-${label}`} href={hrefValue} prefetch className="text-sm font-semibold text-foreground hover:text-primary">
              {label}
            </Link>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <LanguageMenu lang={lang} label={text.language} switchLang={switchLang} />
          </div>
        </div>
        <div className="md:hidden">
          <PriceBoardButton lang={lang} />
        </div>
        <details className="md:hidden">
          <summary className="cursor-pointer border border-line px-3 py-2 text-sm">{text.menu}</summary>
          <div className="absolute inset-x-0 top-full z-50 border-b border-line bg-white px-4 py-4">
            <nav className="grid gap-3 text-sm" aria-label="main mobile">
              {links.map(([label, hrefValue, match]) => {
                const active = pathname === `/${lang}${match}` || pathname.startsWith(`/${lang}${match}/`);
                return (
                  <Link key={label} href={hrefValue} className={active ? "font-semibold text-primary" : undefined} aria-current={active ? "page" : undefined}>
                    {label}
                  </Link>
                );
              })}
              {accountLinks.map(([label, hrefValue]) => (
                <Link key={`mobile-${label}`} href={hrefValue} prefetch className="font-semibold">
                  {label}
                </Link>
              ))}
            </nav>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <LanguageMenu lang={lang} label={text.language} switchLang={switchLang} align="left" />
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}

export function Footer({
  lang,
  refCode,
  company,
}: {
  lang: Lang;
  refCode: string | null;
  company: { name: string; phone: string | null; email: string | null; address: string | null };
}) {
  const text = copy(lang);
  const searchParams = useSearchParams();
  const liveRef = searchParams.get("ref") || refCode;
  const query = new URLSearchParams();
  if (liveRef) query.set("ref", liveRef);
  const href = (path: string) => {
    const qs = query.toString();
    return qs ? `/${lang}${path}?${qs}` : `/${lang}${path}`;
  };
  return (
    <footer className="mt-20 bg-ink text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm md:grid-cols-3">
        <div>
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" />
            <BrandWordmark className="text-white" />
          </div>
          {lang === "ko" ? <p className="mt-3 font-medium text-white">케이버스허브</p> : null}
          <p className={`${lang === "ko" ? "mt-1" : "mt-3"} max-w-xs leading-6 text-white/70`}>{text.footerNote}</p>
        </div>
        <div className="grid content-start gap-2">
          <Link href={href("/vehicles")}>{text.navVehicles}</Link>
          {lang === "ko" ? (
            <>
              <Link href={href("/sell")}>{text.navSell}</Link>
              <Link href={href("/export-sell")}>{text.navExportSell}</Link>
              <Link href={href("/scrap")}>{text.navScrap}</Link>
              <Link href={href("/wanted")}>{text.navWanted}</Link>
            </>
          ) : (
            <>
              <Link href={href("/wanted")}>{text.navWanted}</Link>
              <Link href={href("/scrap")}>{text.navScrap}</Link>
            </>
          )}
          <Link href={href("/privacy")}>{text.privacyTitle}</Link>
          <Link href={href("/account/login")}>{text.navLogin}</Link>
          <Link href={href("/agent/login")}>{text.navAgent}</Link>
        </div>
        <div className="leading-6 text-white/70">
          <p className="font-medium text-white">{company.name}</p>
          <p className="text-white/70">{lang === "ko" ? "사업자등록번호 445-08-03206" : "Business Reg. No. 445-08-03206"}</p>
          {company.address ? <p>{company.address}</p> : null}
          {company.phone ? <p>{company.phone}</p> : null}
          {company.email ? <p>{company.email}</p> : null}
          {!company.address && !company.phone && !company.email ? <p>{text.companyMissing}</p> : null}
        </div>
      </div>
    </footer>
  );
}
