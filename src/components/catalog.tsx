import Link from "next/link";
import { preload } from "react-dom";
import { MediaSlot } from "./media-slot";
import { GalleryClient } from "./gallery-client";
import { catalogPriceView, formatKm } from "@/lib/domain/money";
import { formatModelYearMonth } from "@/lib/domain/model-year";
import type { Lang, OwnedListing, PublicVehicle, TradeMode, VehiclePhoto, VehicleQuery } from "@/lib/domain/types";
import { copy } from "@/lib/i18n";
import { contentFieldLang, localeTag } from "@/lib/i18n/langs";
import { photoUrl } from "@/lib/domain/photo-url";
import { makerLabel, modelLabel, vehicleTitle } from "@/lib/domain/vehicle-catalog";
import { classLabel, fuelLabel, statusLabel, transferLabel, transmissionLabel } from "@/lib/labels";
import { formatContactPhone } from "@/lib/domain/phone-display";
import { whatsappHref, whatsappMessage } from "@/lib/domain/referral";

export function DemoBanner({ lang }: { lang: Lang }) {
  return (
    <p className="bg-[#e8eef8] px-4 py-2 text-center text-sm text-foreground" role="status">
      {copy(lang).demoBanner}
    </p>
  );
}

export function DataProblem({ lang, code }: { lang: Lang; code: "misconfigured" | "upstream" }) {
  const text = copy(lang);
  return (
    <div className="mx-auto max-w-3xl px-4 py-16" role="alert">
      <h1 className="text-2xl font-bold">{text.loadError}</h1>
      <p className="mt-3 text-muted">{code === "misconfigured" ? text.misconfigured : text.upstream}</p>
    </div>
  );
}

function PhotoFrame({
  vehicle,
  lang,
  transfer,
}: {
  vehicle: PublicVehicle;
  lang: Lang;
  transfer: string | null;
}) {
  const text = copy(lang);
  const cover = vehicle.photos.find((photo) => photo.isCover) ?? vehicle.photos[0];
  const src = cover ? photoUrl(cover, 640) : null;
  const sold = vehicle.status === "sold";
  return (
    <div className={sold ? "vehicle-card__media vehicle-card__media--sold" : "vehicle-card__media"}>
      {src ? (
        // Demo samples are public files; uploaded photos go through the media route.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={contentFieldLang(lang) === "ko" ? cover!.altKo : cover!.altEn}
          className="vehicle-card__image"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <MediaSlot label={text.mediaCover} hint={text.photoNone} />
      )}
      <span className="vehicle-card__media-shade" aria-hidden />
      <div className="vehicle-card__badges">
        {vehicle.status !== "available" && !sold ? (
          <span className="vehicle-card__badge vehicle-card__badge--status">{statusLabel(vehicle.status, lang)}</span>
        ) : null}
        {transfer ? <span className="vehicle-card__badge">{transfer}</span> : null}
      </div>
      {sold ? <span className="vehicle-card__sold">{statusLabel(vehicle.status, lang)}</span> : null}
    </div>
  );
}

export function VehicleCard({
  vehicle,
  lang,
  href,
  listedBy,
}: {
  vehicle: PublicVehicle;
  lang: Lang;
  /** @deprecated Browse mode removed; kept optional for call-site compatibility. */
  mode?: TradeMode;
  href: string;
  listedBy?: string | null;
}) {
  const text = copy(lang);
  const price = catalogPriceView(vehicle, lang, vehicle.listingCompany ?? listedBy);
  const yearLabel = formatModelYearMonth(vehicle.modelYear, vehicle.modelMonth, lang, text.unknown);
  const seatsLabel =
    vehicle.seats != null ? `${vehicle.seats}${lang === "ko" ? text.seatsShort : ` ${text.seatsShort}`}` : null;
  const hpLabel =
    vehicle.horsepowerPs != null
      ? lang === "ko"
        ? `${vehicle.horsepowerPs}마력`
        : `${vehicle.horsepowerPs} PS`
      : null;
  const facts = [yearLabel, formatKm(vehicle.mileageKm, lang), seatsLabel, hpLabel].filter(Boolean) as string[];
  const transfer = vehicle.transferType !== "unknown" ? transferLabel(vehicle.transferType, lang) : null;
  const seller = (vehicle.listingCompany ?? listedBy)?.trim() || null;
  const place = [vehicle.location?.trim() || null, seller].filter(Boolean).join(" · ");
  return (
    <article className="vehicle-card group">
      <Link href={href} className="vehicle-card__link">
        <PhotoFrame vehicle={vehicle} lang={lang} transfer={transfer} />
        <div className="vehicle-card__body">
          <p className="vehicle-card__eyebrow">{classLabel(vehicle.vehicleClass, lang)}</p>
          <h2 className="vehicle-card__title">
            {vehicleTitle(vehicle, lang, { includeTrim: false })}
            {vehicle.trim ? <span className="vehicle-card__trim">{vehicle.trim}</span> : null}
          </h2>
          {facts.length ? (
            <ul className="vehicle-card__facts">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          ) : null}
          <div className="vehicle-card__footer">
            <div>
              <p className="vehicle-card__price">{price.primary}</p>
              {price.basis ? <p className="vehicle-card__note">{price.basis}</p> : null}
              {lang !== "ko" && !price.ask ? <p className="vehicle-card__note">{text.shippingExtraNote}</p> : null}
              {price.exportLine ? (
                <p className="vehicle-card__note">
                  {text.modeExport}: {price.exportLine}
                </p>
              ) : null}
            </div>
            {place ? <p className="vehicle-card__place">{place}</p> : null}
          </div>
        </div>
      </Link>
    </article>
  );
}

export function Gallery({ photos, lang, soldLabel }: { photos: VehiclePhoto[]; lang: Lang; soldLabel?: string | null }) {
  const text = copy(lang);
  if (!photos.length) {
    return (
      <div className="aspect-[19.5/9] overflow-hidden border border-line bg-black">
        <MediaSlot label={text.mediaCover} hint={text.photoNone} />
      </div>
    );
  }
  const warm = [...photos].sort((a, b) => a.sortOrder - b.sortOrder).filter((photo) => photo.path && !photo.placeholder).slice(0, 4);
  warm.forEach((photo, index) => {
    const src = photoUrl(photo, 1200);
    if (src) preload(src, { as: "image", fetchPriority: index === 0 ? "high" : "low" });
  });
  return <GalleryClient photos={photos} lang={lang} soldLabel={soldLabel} />;
}

/** Encar-style compact facts: identity, year/mileage emphasis, quiet secondary rows. */
export function SpecTable({ vehicle, lang }: { vehicle: PublicVehicle | OwnedListing; lang: Lang }) {
  const text = copy(lang);
  const maker = makerLabel(vehicle.maker, lang);
  const model = modelLabel(vehicle.model, lang);
  const trim = vehicle.trim?.trim() || "";
  const year = formatModelYearMonth(vehicle.modelYear, vehicle.modelMonth, lang, text.unknown);
  const mileage = formatKm(vehicle.mileageKm, lang);
  const horsepower =
    vehicle.horsepowerPs != null
      ? lang === "ko"
        ? `${vehicle.horsepowerPs}마력`
        : `${vehicle.horsepowerPs.toLocaleString(localeTag(lang))} PS`
      : null;

  const transferValue = vehicle.transferType === "unknown" ? "" : transferLabel(vehicle.transferType, lang);

  const secondary: Array<{ label: string; value: string }> = [
    { label: text.transferMode, value: transferValue },
    { label: text.classLabel, value: classLabel(vehicle.vehicleClass, lang) },
    vehicle.seats != null ? { label: text.seats, value: String(vehicle.seats) } : null,
    horsepower ? { label: text.horsepower, value: horsepower } : null,
    vehicle.transmission !== "unknown" ? { label: text.transmission, value: transmissionLabel(vehicle.transmission, lang) } : null,
    vehicle.fuel !== "unknown" ? { label: text.fuel, value: fuelLabel(vehicle.fuel, lang) } : null,
    vehicle.location ? { label: text.location, value: vehicle.location } : null,
  ].filter((row): row is { label: string; value: string } => Boolean(row));

  return (
    <div className="spec-board">
      <div className="spec-board__head">
        <p className="spec-board__maker">{maker}</p>
        <p className="spec-board__model">
          {model}
          {trim ? <span className="spec-board__trim"> {trim}</span> : null}
        </p>
      </div>

      <dl className="spec-board__keys" aria-label={text.keyFacts}>
        <div>
          <dt>{text.year}</dt>
          <dd className="tabular-nums">{year}</dd>
        </div>
        <div>
          <dt>{text.mileage}</dt>
          <dd className="tabular-nums">{mileage}</dd>
        </div>
      </dl>

      {secondary.length ? (
        <dl className="spec-board__rows">
          {secondary.map((item) => (
            <div key={item.label} className="spec-board__row">
              <dt>{item.label}</dt>
              <dd>{item.value || "\u00A0"}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

export function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be") return parsed.pathname.split("/").filter(Boolean)[0] ?? null;
    if (parsed.hostname.endsWith("youtube.com") || parsed.hostname.endsWith("youtube-nocookie.com")) {
      return parsed.searchParams.get("v") || parsed.pathname.split("/").filter(Boolean).at(-1) || null;
    }
  } catch {
    return null;
  }
  return null;
}

export function contactActions(input: {
  mode?: TradeMode;
  phone: string | null;
  kakaoUrl: string | null;
  whatsappE164: string | null;
  stockNo: string;
  lang: Lang;
  referralCode: string | null;
  productUrl?: string | null;
}) {
  const message = whatsappMessage({
    lang: input.lang,
    stockNo: input.stockNo,
    referralCode: input.referralCode,
    mode: input.mode,
    productUrl: input.productUrl,
  });
  const phoneDigits = input.phone?.replace(/[^\d+]/g, "") ?? "";
  const phoneHref = phoneDigits.length >= 8 ? `tel:${phoneDigits.startsWith("+") ? phoneDigits : phoneDigits}` : null;
  const whatsappDisplay = input.whatsappE164
    ? formatContactPhone(input.whatsappE164, "international") ?? `+${input.whatsappE164}`
    : null;
  return {
    phone: input.phone,
    phoneHref,
    kakao: input.kakaoUrl,
    whatsapp: input.whatsappE164 ? whatsappHref(input.whatsappE164, message) : null,
    whatsappDisplay,
  };
}

export function sortHref(base: string, query: VehicleQuery, sort: string, ctx: { mode?: TradeMode; ref: string | null }) {
  const params = new URLSearchParams();
  const set = (key: string, value: string | number | null | undefined) => {
    if (value == null || value === "") return;
    params.set(key, String(value));
  };
  set("q", query.q);
  set("maker", query.maker);
  set("model", query.model);
  set("class", query.vehicleClass);
  set("yearMin", query.yearMin);
  set("yearMax", query.yearMax);
  set("priceMin", query.priceMin);
  set("priceMax", query.priceMax);
  set("priceCurrency", query.priceCurrency);
  set("seatsMin", query.seatsMin);
  set("mileageMax", query.mileageMax);
  set("transmission", query.transmission);
  set("fuel", query.fuel);
  set("transferType", query.transferType);
  set("status", query.status);
  if (sort !== "newest") set("sort", sort);
  if (ctx.ref) params.set("ref", ctx.ref);
  return `${base}?${params.toString()}`;
}
