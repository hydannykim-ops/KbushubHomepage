import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { contactActions, DataProblem, Gallery, SpecTable } from "@/components/catalog";
import { ContactPhonePanel } from "@/components/contact-phone-panel";
import { SubmitBanner } from "@/components/forms";
import { getSession } from "@/lib/auth/session";
import { inquiryTradeModeForCountry } from "@/lib/domain/country";
import { catalogPriceView, formatKm, showText } from "@/lib/domain/money";
import { vehicleTitle } from "@/lib/domain/vehicle-catalog";
import { copy } from "@/lib/i18n";
import { contentFieldLang } from "@/lib/i18n/langs";
import { fuelLabel, statusLabel, transferLabel, transmissionLabel } from "@/lib/labels";
import { hrefTo, parseLang, requestContext } from "@/lib/request-context";
import { loadSite } from "@/lib/site-load";
import { getDataSource, siteUrl } from "@/lib/config";
import { languageAlternates, vehicleJsonLd } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; stockNo: string }>;
}): Promise<Metadata> {
  const { lang: raw, stockNo } = await params;
  const lang = parseLang(raw) ?? "ko";
  const site = await loadSite();
  if (!site.ok) return { title: stockNo, robots: { index: false, follow: false } };
  const vehicle = await site.repo.getPublicByStockNo(stockNo);
  if (!vehicle) return { title: stockNo, robots: { index: false, follow: false } };
  const labeled = `${vehicleTitle(vehicle, lang)} ${vehicle.modelYear ?? ""} ${vehicle.stockNo}`.replace(/\s+/g, " ").trim();
  const title = lang === "ko" ? `${labeled} 중고버스` : labeled;
  const body = (contentFieldLang(lang) === "ko" ? vehicle.descriptionKo : vehicle.descriptionEn)?.trim();
  const description =
    body ||
    (lang === "ko"
      ? `${labeled} 중고버스 매물입니다. K-BUS HUB에서 중고버스 매매·버스수출 상담을 안내합니다.`
      : labeled);
  const cover = vehicle.photos.find((photo) => photo.isCover && !photo.placeholder);
  const path = `/vehicles/${encodeURIComponent(vehicle.stockNo)}`;
  const url = `${siteUrl()}/${lang}${path}`;
  return {
    title,
    description,
    robots: getDataSource() === "supabase" ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: {
      title,
      description,
      url,
      images: cover ? [`${siteUrl()}/api/media/photo/${cover.id}`] : undefined,
    },
  };
}

export default async function VehicleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; stockNo: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { lang: raw, stockNo } = await params;
  const lang = parseLang(raw);
  if (!lang) notFound();
  const rawParams = await searchParams;
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(rawParams)) if (typeof value === "string") sp.set(key, value);
  const ctx = await requestContext(lang, sp);
  const text = copy(lang);
  const site = await loadSite();
  if (!site.ok) return <DataProblem lang={lang} code={site.code} />;
  const publicVehicle = await site.repo.getPublicByStockNo(stockNo);
  const session = await getSession();
  const ownedVehicle =
    !publicVehicle && session && (session.role === "dealer" || session.role === "customer")
      ? await site.repo.getOwnedByStockNo(stockNo, session.sub)
      : null;
  const vehicle = publicVehicle ?? ownedVehicle;
  const ownerPreview = Boolean(ownedVehicle && !publicVehicle);
  if (!vehicle) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-2xl font-bold">{text.notFound}</h1>
        <Link href={hrefTo(lang, "/vehicles", ctx)} className="mt-4 inline-block text-primary">
          {text.backToList}
        </Link>
      </div>
    );
  }
  const listedBy = vehicle.listingCompany ?? site.settings.companyName;
  const price = catalogPriceView(vehicle, lang, listedBy);
  const signedIn = Boolean(session && (session.role === "customer" || session.role === "dealer"));
  const member = signedIn && session ? await site.repo.getMember(session.sub) : null;
  const inquiryMode = inquiryTradeModeForCountry(member?.country);
  const contacts = contactActions({
    mode: inquiryMode,
    phone: site.settings.phone,
    kakaoUrl: site.settings.kakaoUrl,
    whatsappE164: site.settings.whatsappE164,
    stockNo: vehicle.stockNo,
    lang,
    referralCode: ctx.ref,
    productUrl: `${siteUrl()}/${lang}/vehicles/${encodeURIComponent(vehicle.stockNo)}`,
  });
  const sold = vehicle.status === "sold";
  const showConsult = !sold && !ownerPreview && vehicle.status !== "review" && vehicle.status !== "hidden";
  const field = contentFieldLang(lang);
  const description = field === "ko" ? vehicle.descriptionKo : vehicle.descriptionEn;
  const contactPhone = site.settings.phone ?? site.settings.whatsappE164;
  const ctaLabel = inquiryMode === "export" ? text.quote : text.purchase;
  const openConsult = sp.get("consult") === "1" || typeof rawParams.submitted === "string";
  const yearLabel = vehicle.modelYear ? (lang === "ko" ? `${vehicle.modelYear}년` : String(vehicle.modelYear)) : text.unknown;
  const factLine = [
    yearLabel,
    formatKm(vehicle.mileageKm, lang),
    vehicle.fuel !== "unknown" ? fuelLabel(vehicle.fuel, lang) : null,
    vehicle.transmission !== "unknown" ? transmissionLabel(vehicle.transmission, lang) : null,
    vehicle.seats != null ? `${vehicle.seats}${lang === "ko" ? text.seatsShort : ` ${text.seatsShort}`}` : null,
    vehicle.location || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const sellerName = listedBy?.trim() || site.settings.companyName;
  const sellerKind = vehicle.listingCompany ? text.dealerListing : text.companyListing;
  const showTransfer = vehicle.transferType !== "unknown";

  return (
    <div className={`mx-auto grid max-w-6xl gap-7 px-4 py-7 ${showConsult || sold ? "pb-28 md:pb-10" : "pb-10"}`}>
      {publicVehicle && lang === "ko" ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(vehicleJsonLd(publicVehicle)) }} />
      ) : null}
      <SubmitBanner lang={lang} submitted={typeof rawParams.submitted === "string" ? rawParams.submitted : undefined} error={typeof rawParams.error === "string" ? rawParams.error : undefined} />
      {ownerPreview ? (
        <p className="rounded-md border border-line bg-[#e8eef8] px-4 py-3 text-sm text-ink" role="status">
          {text.reviewNote}
        </p>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.78fr)] lg:gap-6">
        <Gallery photos={vehicle.photos} lang={lang} soldLabel={sold ? statusLabel(vehicle.status, lang) : null} />

        <aside className="vehicle-summary lg:sticky lg:top-24">
          <div className="vehicle-summary__block">
            <p className="text-xs text-muted">
              {text.stockNo} {vehicle.stockNo}
            </p>
            <p className="mt-2 inline-flex bg-[#e8eef8] px-2 py-1 text-xs font-semibold text-ink">{statusLabel(vehicle.status, lang)}</p>
            <h1 className="mt-2.5 text-[1.35rem] font-bold leading-snug tracking-tight text-ink">{vehicleTitle(vehicle, lang)}</h1>
            <p className="mt-2 text-sm leading-6 text-muted">{factLine}</p>
            {showTransfer ? (
              <div className="mt-3">
                <p className="vehicle-summary__label">{text.transferMode}</p>
                <span className="vehicle-summary__transfer">{transferLabel(vehicle.transferType, lang)}</span>
              </div>
            ) : null}
          </div>

          <div className="vehicle-summary__block">
            <p className="vehicle-summary__label">{text.priceSection}</p>
            <p className="vehicle-summary__price tabular-nums">{price.primary}</p>
            {price.basis ? <p className="mt-1 text-xs text-muted">{price.basis}</p> : null}
            {lang !== "ko" && !price.ask ? <p className="mt-2 text-xs leading-5 text-muted">{text.shippingExtraNote}</p> : null}
            {price.exportLine ? <p className="mt-2 text-xs leading-5 text-muted">{text.modeExport}: {price.exportLine}</p> : null}
            {inquiryMode === "export" ? <p className="mt-2 text-xs leading-5 text-muted">{text.exportQuoteNote}</p> : null}
            {sold ? <p className="mt-2 text-sm text-ink">{text.soldNote}</p> : null}
            {vehicle.status === "reserved" ? <p className="mt-2 text-sm text-ink">{text.reservedNote}</p> : null}
          </div>

          <div className="vehicle-summary__block">
            <p className="vehicle-summary__label">{text.sellerSection}</p>
            <p className="vehicle-summary__seller-name">{sellerName}</p>
            <p className="mt-1 text-xs text-muted">{sellerKind}</p>
            {vehicle.location ? <p className="mt-1 text-sm text-muted">{vehicle.location}</p> : null}
            <div className="mt-3 grid gap-2 text-sm">
              {contacts.phone && contacts.phoneHref ? (
                <a className="border border-line px-3 py-2 hover:border-ink" href={contacts.phoneHref}>
                  {text.phone} {contacts.phone}
                </a>
              ) : null}
              {contacts.kakao ? (
                <a className="border border-line px-3 py-2 hover:border-ink" href={contacts.kakao} rel="noreferrer">
                  {text.kakao}
                </a>
              ) : null}
              {contacts.whatsapp ? (
                <a className="border border-line px-3 py-2 hover:border-ink" href={contacts.whatsapp} rel="noreferrer">
                  {text.whatsapp} {contacts.whatsappDisplay ?? ""}
                </a>
              ) : null}
              {contacts.whatsapp ? <p className="text-xs text-muted">{text.whatsappNote}</p> : null}
              {!contacts.phone && !contacts.kakao && !contacts.whatsapp ? <p className="text-muted">{text.contactMissing}</p> : null}
            </div>
          </div>

          <div className="vehicle-summary__block">
            {showConsult ? (
              <ContactPhonePanel
                lang={lang}
                phone={contactPhone}
                ctaLabel={ctaLabel}
                autoOpen={openConsult}
                stockNo={vehicle.stockNo}
                signedIn={signedIn}
              />
            ) : sold ? (
              <Link href={hrefTo(lang, "/wanted", ctx, { model: vehicle.model })} className="inline-flex w-full justify-center bg-primary px-4 py-3 text-sm font-semibold text-white">
                {text.similar}
              </Link>
            ) : ownerPreview ? (
              <Link href={hrefTo(lang, "/account", ctx, { tab: "listings" })} className="inline-flex w-full justify-center border border-line px-4 py-3 text-center text-sm font-semibold">
                {text.myListings}
              </Link>
            ) : null}
          </div>
        </aside>
      </div>

      <section className="border border-line bg-white px-4 py-5 sm:px-5">
        <h2 className="text-base font-semibold text-ink">{text.specs}</h2>
        <div className="mt-4">
          <SpecTable vehicle={vehicle} lang={lang} />
        </div>
      </section>

      <section className="border border-line bg-white px-4 py-5 sm:px-5">
        <h2 className="text-base font-semibold text-ink">{text.description}</h2>
        <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-muted">{showText(description, lang)}</p>
      </section>

      {showConsult ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white p-3 md:hidden">
          <div className="mx-auto max-w-6xl">
            <a href="#inquiry" className="block bg-primary px-3 py-3 text-center text-sm font-semibold text-white">
              {ctaLabel}
            </a>
          </div>
        </div>
      ) : sold ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white p-3 md:hidden">
          <Link href={hrefTo(lang, "/wanted", ctx, { model: vehicle.model })} className="block bg-primary px-3 py-3 text-center text-sm font-semibold text-white">
            {text.similar}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
