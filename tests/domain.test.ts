import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { containsInternalKey, inquiryViewerRole, publicJson, visibleReferrals } from "../src/lib/domain/access";
import { readSession, signSession } from "../src/lib/domain/auth-token";
import { inquiryTradeModeForCountry, isKoreaCountry } from "../src/lib/domain/country";
import { filterVehicles, parseVehicleQuery, serializeVehicleQuery } from "../src/lib/domain/filters";
import { catalogPriceView, internalProfit, summarizeQuote, usdFromKrw } from "../src/lib/domain/money";
import { parseListingPaste, matchCatalogModel } from "../src/lib/domain/listing-paste";
import { standardForModel } from "../src/lib/domain/model-specs";
import { normalizeReferralCode, referralForInquiry, rememberReferral, whatsappHref, whatsappMessage } from "../src/lib/domain/referral";
import { acceptOrReject, submissionGate } from "../src/lib/domain/submit";
import { checkImage } from "../src/lib/domain/uploads";
import { parseSaleReceipt } from "../src/lib/domain/sale-receipt";
import { parseInquiry, parseQuote, parseScrap, parseSell, parseVehicle } from "../src/lib/domain/validation";
import { readGuidedPhotos } from "../src/lib/domain/guided-photos";
import { clampPhotoWidth, photoUrl } from "../src/lib/domain/photo-url";
import {
  makerLabel,
  makersForClass,
  modelLabel,
  modelsForMaker,
  modelsForSeries,
  seriesForMaker,
  seriesHasVariants,
  seriesLabel,
  vehicleTitle,
} from "../src/lib/domain/vehicle-catalog";
import { buildSeed } from "../src/lib/demo/seed";
import { createDemoStore } from "../src/lib/demo/store";

test("price sort keeps currencies apart and puts ask-price last", () => {
  const seed = buildSeed();
  const domestic = filterVehicles(seed.vehicles, { sort: "price_asc" }, "domestic");
  assert.deepEqual(
    domestic.items.map((item) => item.stockNo),
    ["HB-C-01", "HB-L-02", "HB-C-02", "HB-L-TEST", "HB-M-01", "HB-L-01"],
  );
  assert.equal(domestic.items.some((item) => item.stockNo === "HB-M-02"), false);
  assert.equal(containsInternalKey(domestic.items), false);

  const exported = filterVehicles(seed.vehicles, { sort: "price_asc" }, "export");
  assert.equal(containsInternalKey(exported.items), false);
  const priced = exported.items.filter((item) => item.exportPriceAmount != null).map((item) => item.exportPriceCurrency);
  assert.deepEqual(priced, ["EUR", "USD", "USD"]);
  const usd = exported.items.filter((item) => item.exportPriceCurrency === "USD").map((item) => item.exportPriceAmount);
  assert.deepEqual(usd, [1000, 24000]);
  assert.equal(exported.items.at(-1)?.exportPriceAmount ?? null, null);
});

test("export price filter does not compare different currencies", () => {
  const seed = buildSeed();
  const ignored = filterVehicles(seed.vehicles, { priceMin: 1000, sort: "newest" }, "export");
  assert.equal(ignored.ignoredPriceFilter, true);
  assert.equal(ignored.items.length, 6);

  const usd = filterVehicles(seed.vehicles, { priceMin: 2000, priceCurrency: "USD", sort: "price_asc" }, "export");
  assert.equal(usd.ignoredPriceFilter, false);
  assert.deepEqual(
    usd.items.map((item) => item.stockNo),
    ["HB-C-01"],
  );
});

test("country nationality routes inquiry trade mode", () => {
  assert.equal(isKoreaCountry("한국"), true);
  assert.equal(isKoreaCountry("KR"), true);
  assert.equal(isKoreaCountry("South Korea"), true);
  assert.equal(isKoreaCountry("Cambodia"), false);
  assert.equal(inquiryTradeModeForCountry("한국"), "domestic");
  assert.equal(inquiryTradeModeForCountry("UAE"), "export");
  assert.equal(inquiryTradeModeForCountry(null), "domestic");
});

test("catalog price shows KRW in Korean and USD converted from the domestic price overseas", () => {
  const seed = buildSeed();
  const vehicle = seed.vehicles.find((item) => item.stockNo === "HB-C-01");
  assert.ok(vehicle);
  const korean = catalogPriceView(vehicle, "ko");
  const english = catalogPriceView(vehicle, "en");
  assert.equal(korean.ask, false);
  assert.match(korean.primary, /28,000,000|28000000|원|₩|KRW/i);
  assert.equal(korean.exportLine, null);
  assert.equal(english.ask, false);
  assert.match(english.primary, /20,000|20000/);
  assert.equal(english.exportLine, null);
  assert.doesNotMatch(english.primary, /24,000/);
});

test("model standards fill powertrain and convert 28 million won to 20,000 dollars", () => {
  const county = standardForModel("카운티");
  assert.equal(county?.horsepowerPs, 170);
  assert.equal(county?.displacementCc, 3933);
  assert.equal(county?.fuel, "diesel");
  assert.equal(standardForModel("카운티 롱바디")?.longBody, true);
  assert.equal(standardForModel("유니버스 노블")?.horsepowerPs, 440);
  assert.equal(usdFromKrw(28_000_000), 20_000);
});

test("filters and shareable query round-trip", () => {
  const raw = "class=county&maker=현대&transmission=automatic&status=available&sort=year_desc";
  const query = parseVehicleQuery(new URLSearchParams(raw));
  const seed = buildSeed();
  const result = filterVehicles(seed.vehicles, query, "domestic");
  assert.deepEqual(result.items.map((item) => item.stockNo).sort(), ["HB-C-01", "HB-C-02"]);
  const serialized = serializeVehicleQuery(query, { ref: "DEMOAGT1" });
  const again = parseVehicleQuery(new URLSearchParams(serialized));
  assert.equal(again.vehicleClass, "county");
  assert.equal(again.sort, "year_desc");
  assert.equal(new URLSearchParams(serialized).get("ref"), "DEMOAGT1");
  assert.equal(new URLSearchParams(serialized).get("mode"), null);
});

test("transfer filter and export shipping preference", () => {
  const seed = buildSeed();
  const scrap = filterVehicles(seed.vehicles, { transferType: "scrap_replace" }, "domestic");
  assert.ok(scrap.items.every((item) => item.transferType === "scrap_replace"));
  assert.ok(scrap.items.some((item) => item.stockNo === "HB-M-01"));
  const county = seed.vehicles.find((item) => item.stockNo === "HB-C-01");
  assert.equal(county?.horsepowerPs, 150);
  assert.equal(county?.transferType, "transfer");

  const quoteOk = parseInquiry(
    {
      kind: "quote",
      tradeMode: "export",
      name: "Buyer",
      email: "buyer@example.com",
      country: "KH",
      message: "Need quote",
      destinationCountry: "KH",
      destinationPortUndecided: "true",
      shippingMethod: "roro",
      consent: "true",
    },
    "en",
  );
  assert.equal(quoteOk.ok, true);
  if (quoteOk.ok) assert.equal(quoteOk.data.shippingMethod, "roro");

  const quoteMissingShip = parseInquiry(
    {
      kind: "quote",
      tradeMode: "export",
      name: "Buyer",
      email: "buyer@example.com",
      country: "KH",
      message: "Need quote",
      destinationCountry: "KH",
      destinationPortUndecided: "true",
      consent: "true",
    },
    "en",
  );
  assert.equal(quoteMissingShip.ok, false);
});

test("sold listings stay behind vehicles that are still for sale", () => {
  const seed = buildSeed();
  for (const sort of ["newest", "year_desc", "price_desc", "mileage_asc"] as const) {
    const rows = filterVehicles(seed.vehicles, { sort }, "domestic").items;
    const soldAt = rows.findIndex((item) => item.status === "sold");
    assert.ok(soldAt > 0);
    assert.ok(rows.slice(0, soldAt).every((item) => item.status !== "sold"));
    assert.ok(rows.slice(soldAt).every((item) => item.status === "sold"));
  }
});

test("sale receipt splits 1200/800 into the sale and the VAT invoice amount", () => {
  assert.deepEqual(parseSaleReceipt("1200/800"), { ok: true, value: { sale: 1200, vat: 800 } });
  assert.deepEqual(parseSaleReceipt("1,200 / 800"), { ok: true, value: { sale: 1200, vat: 800 } });
  assert.deepEqual(parseSaleReceipt("1200"), { ok: true, value: { sale: 1200, vat: null } });
  assert.equal(parseSaleReceipt("1200/").ok, false);
  assert.equal(parseSaleReceipt("1200/800/1").ok, false);

  const saved = parseVehicle({
    stockNo: "KB13-VAT1",
    status: "sold",
    vehicleClass: "large",
    maker: "현대",
    model: "유니버스",
    transmission: "automatic",
    fuel: "diesel",
    steering: "lhd",
    longBody: null,
    internal: {
      actualSaleAmount: "1200/800",
      purchaseCost: "1000",
      purchaseCurrency: "KRW",
      saleCurrency: "KRW",
      extraCosts: "0",
      agentFee: "0",
      feeCurrency: "KRW",
    },
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.data.internal.actualSaleAmount, 1200);
  assert.equal(saved.data.internal.vatReceiptAmount, 800);
  assert.deepEqual(internalProfit(saved.data.internal), { status: "amount", amount: 200, currency: "KRW" });
});

test("domestic and export views share one sale status", () => {
  const seed = buildSeed();
  for (const mode of ["domestic", "export"] as const) {
    const rows = filterVehicles(seed.vehicles, {}, mode).items;
    assert.equal(rows.find((item) => item.stockNo === "HB-L-01")?.status, "sold");
    assert.equal(rows.find((item) => item.stockNo === "HB-M-01")?.status, "reserved");
  }
});

test("public payload excludes internal finance and hidden stock", () => {
  const hidden = buildSeed().vehicles.find((item) => item.stockNo === "HB-M-02");
  assert.ok(hidden);
  assert.equal(publicJson(hidden), null);
  const visible = buildSeed().vehicles.find((item) => item.stockNo === "HB-L-01");
  assert.ok(visible);
  const json = publicJson(visible);
  assert.ok(json);
  const parsed = JSON.parse(json) as unknown;
  assert.equal(containsInternalKey(parsed), false);
  assert.equal(JSON.stringify(parsed).includes("12345678"), false);
  assert.equal(JSON.stringify(parsed).includes("10000000"), false);
});

test("quote total stays unconfirmed when a line is unknown and keeps zero distinct", () => {
  const unknown = summarizeQuote({
    currency: "USD",
    lines: {
      vehiclePrice: { status: "amount", amount: 10000 },
      domesticTransport: { status: "zero", amount: 0 },
      exportCosts: { status: "unknown", amount: null },
      oceanFreight: { status: "amount", amount: 500 },
      otherCosts: { status: "unknown", amount: null },
    },
  });
  assert.equal(unknown.confirmed, false);
  assert.equal(unknown.total, null);
  assert.equal(unknown.knownSubtotal, 10500);
  assert.deepEqual(unknown.zeroKeys, ["domesticTransport"]);

  const confirmed = summarizeQuote({
    currency: "USD",
    lines: {
      vehiclePrice: { status: "amount", amount: 10000 },
      domesticTransport: { status: "zero", amount: 0 },
      exportCosts: { status: "amount", amount: 100 },
      oceanFreight: { status: "amount", amount: 500 },
      otherCosts: { status: "zero", amount: 0 },
    },
  });
  assert.equal(confirmed.confirmed, true);
  assert.equal(confirmed.total, 10600);
});

test("profit is unknown when currencies differ or amounts are missing", () => {
  const seed = buildSeed();
  const sold = seed.vehicles.find((item) => item.stockNo === "HB-L-01");
  const mixed = seed.vehicles.find((item) => item.stockNo === "HB-L-02");
  const open = seed.vehicles.find((item) => item.stockNo === "HB-C-01");
  assert.ok(sold && mixed && open);
  assert.deepEqual(internalProfit(sold.internal), { status: "amount", amount: 4500000, currency: "KRW" });
  assert.deepEqual(internalProfit(mixed.internal), { status: "unknown", reason: "currency" });
  assert.deepEqual(internalProfit(open.internal), { status: "unknown", reason: "missing" });
});

test("referral first touch is kept and whatsapp text includes stock and code", () => {
  const first = rememberReferral(null, "demoagt1");
  assert.deepEqual(first, { first: "DEMOAGT1", latest: "DEMOAGT1" });
  const next = rememberReferral(first.first, "OTHERAGT");
  assert.equal(next.first, "DEMOAGT1");
  assert.equal(next.latest, "OTHERAGT");
  assert.equal(normalizeReferralCode("bad"), null);
  const attached = referralForInquiry(next.first, next.latest);
  assert.equal(attached.firstReferralCode, "DEMOAGT1");
  assert.equal(attached.submitReferralCode, "OTHERAGT");
  const productUrl = "https://www.kbushub.com/en/vehicles/HB-C-01";
  const message = whatsappMessage({ lang: "en", stockNo: "HB-C-01", referralCode: attached.firstReferralCode, productUrl });
  assert.match(message, /HB-C-01/);
  assert.match(message, /DEMOAGT1/);
  assert.match(message, /https:\/\/www\.kbushub\.com\/en\/vehicles\/HB-C-01/);
  const korean = whatsappMessage({ lang: "ko", stockNo: "HB-C-01", referralCode: null, productUrl: "https://www.kbushub.com/ko/vehicles/HB-C-01" });
  assert.match(korean, /매물번호: HB-C-01/);
  assert.match(korean, /https:\/\/www\.kbushub\.com\/ko\/vehicles\/HB-C-01/);
  assert.equal(whatsappHref("", message), null);
  assert.match(whatsappHref("971500000000", message) ?? "", /DEMOAGT1/);
  assert.match(decodeURIComponent(whatsappHref("971500000000", message) ?? ""), /https:\/\/www\.kbushub\.com\/en\/vehicles\/HB-C-01/);
});

test("submission gate never treats a closed live channel as success", async () => {
  assert.deepEqual(submissionGate({ dataSource: "demo", privacyEnabled: false }), { ok: true, demo: true });
  assert.deepEqual(submissionGate({ dataSource: "supabase", privacyEnabled: false }), { ok: false, code: "privacy_disabled" });
  const failed = await acceptOrReject(submissionGate({ dataSource: "supabase", privacyEnabled: true }), async () => {
    throw new Error("db down");
  });
  assert.equal(failed.status, 500);
  assert.equal(failed.body.ok, false);
  let saved = false;
  const blocked = await acceptOrReject(submissionGate({ dataSource: "supabase", privacyEnabled: false }), async () => {
    saved = true;
    return { id: "x" };
  });
  assert.equal(saved, false);
  assert.equal(blocked.body.ok, false);
});

test("demo inquiry save, referral isolation, and quote snapshot", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "kbus-"));
  const store = createDemoStore(dir);
  const inquiry = await store.createInquiry(
    {
      kind: "quote",
      tradeMode: "export",
      name: "테스트",
      email: "buyer@example.com",
      phone: null,
      messenger: null,
      country: "AE",
      stockNo: "HB-C-01",
      message: "견적 요청",
      destinationCountry: "AE",
      destinationPort: null,
      destinationPortUndecided: true,
      shippingMethod: "undecided",
      consent: true,
      companyWebsite: "",
      lang: "ko",
    },
    { firstReferralCode: "DEMOAGT1", submitReferralCode: "OTHERAGT" },
  );
  assert.equal(inquiry.shippingMethod, "undecided");
  assert.equal(inquiry.demo, true);
  assert.equal(inquiry.firstReferralCode, "DEMOAGT1");
  assert.equal(inquiry.submitReferralCode, "OTHERAGT");
  assert.equal(inquiry.assignedAgentId, "agent-demo-1");

  const quote = await store.createQuote({
    inquiryId: inquiry.id,
    currency: "USD",
    lines: {
      vehiclePrice: { status: "amount", amount: 24000 },
      domesticTransport: { status: "unknown", amount: null },
      exportCosts: { status: "zero", amount: 0 },
      oceanFreight: { status: "unknown", amount: null },
      otherCosts: { status: "amount", amount: 100 },
    },
    includedItems: "vehicle",
    excludedItems: "duty",
    tradeTerms: "demo terms",
    validUntil: "2026-12-31",
  });
  const quotedInquiry = await store.getInquiry(inquiry.id);
  assert.equal(quotedInquiry?.status, "quoted");
  const vehicle = await store.getAdminVehicle("veh-c-01");
  assert.ok(vehicle);
  vehicle.domesticPriceKrw = 1;
  await store.updateVehicle(vehicle.id, {
    stockNo: vehicle.stockNo,
    status: vehicle.status,
    vehicleClass: vehicle.vehicleClass,
    maker: vehicle.maker,
    model: vehicle.model,
    trim: vehicle.trim,
    modelYear: vehicle.modelYear,
    firstRegisteredOn: vehicle.firstRegisteredOn,
    mileageKm: vehicle.mileageKm,
    seats: vehicle.seats,
    horsepowerPs: vehicle.horsepowerPs,
    transmission: vehicle.transmission,
    fuel: vehicle.fuel,
    engineModel: vehicle.engineModel,
    displacementCc: vehicle.displacementCc,
    steering: vehicle.steering,
    longBody: vehicle.longBody,
    transferType: vehicle.transferType,
    lengthMm: vehicle.lengthMm,
    widthMm: vehicle.widthMm,
    heightMm: vehicle.heightMm,
    previousUseKo: vehicle.previousUseKo,
    previousUseEn: vehicle.previousUseEn,
    location: vehicle.location,
    maintenanceKo: vehicle.maintenanceKo,
    maintenanceEn: vehicle.maintenanceEn,
    defectsKo: vehicle.defectsKo,
    defectsEn: vehicle.defectsEn,
    descriptionKo: vehicle.descriptionKo,
    descriptionEn: vehicle.descriptionEn,
    photographedOn: vehicle.photographedOn,
    stockCheckedOn: vehicle.stockCheckedOn,
    featured: vehicle.featured,
    domesticPriceKrw: 1,
    exportPriceAmount: 1,
    exportPriceCurrency: "USD",
    exportPriceTermsKo: vehicle.exportPriceTermsKo,
    exportPriceTermsEn: vehicle.exportPriceTermsEn,
    videoUrl: vehicle.videoUrl,
    internal: vehicle.internal,
  });
  const quotes = await store.listQuotes();
  assert.equal(quotes[0]?.lines.vehiclePrice.amount, 24000);
  assert.equal(quotes[0]?.id, quote.id);
  const summary = summarizeQuote(quotes[0]);
  assert.equal(summary.confirmed, false);

  const byEmail = await store.listInquiriesByEmail("buyer@example.com");
  assert.ok(byEmail.some((item) => item.id === inquiry.id));
  assert.ok(byEmail.some((item) => item.id === "inq-demo-1"));
  assert.equal(byEmail.some((item) => item.id === "inq-demo-2"), false);
  const demoReply = byEmail.find((item) => item.id === "inq-demo-1");
  assert.match(demoReply?.staffMemo ?? "", /주중 방문/);

  const own = await store.agentReferrals("DEMOAGT1");
  assert.equal(own.some((item) => item.id === "inq-demo-2"), false);
  assert.equal(JSON.stringify(own).includes("secret@example.com"), false);
  assert.equal(JSON.stringify(own).includes("buyer@example.com"), false);
  assert.equal(JSON.stringify(own).includes("주중 방문"), false);
  const pending = visibleReferrals((await store.listInquiries()), { status: "pending", referralCode: "DEMOPEND" });
  assert.deepEqual(pending, []);

  const reassigned = await store.updateInquiry(
    inquiry.id,
    { status: "negotiating", staffMemo: "내부", closeReason: null, assignedAgentId: null, assignmentReason: "기존 고객으로 확인" },
    "admin-test",
  );
  assert.equal(reassigned.assignedAgentId, null);
  assert.equal(reassigned.firstReferralCode, "DEMOAGT1");
  const history = await store.historyFor(inquiry.id);
  assert.equal(history.at(-1)?.reason, "기존 고객으로 확인");

  await assert.rejects(() => store.updateInquiry(inquiry.id, { status: "closed", staffMemo: null, closeReason: null, assignedAgentId: null, assignmentReason: null }, "admin"));
});

test("invalid inquiry and image checks", () => {
  const parsed = parseInquiry({ kind: "purchase", tradeMode: "domestic", name: "", message: "", country: "", consent: false }, "ko");
  assert.equal(parsed.ok, false);
  const quote = parseQuote({
    inquiryId: "inq",
    currency: "USD",
    lines: {
      vehiclePrice: { status: "amount", amount: 0 },
      domesticTransport: { status: "unknown", amount: null },
      exportCosts: { status: "zero", amount: 0 },
      oceanFreight: { status: "unknown", amount: null },
      otherCosts: { status: "unknown", amount: null },
    },
  });
  assert.equal(quote.ok, false);
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  assert.equal(checkImage(png).ok, true);
  assert.equal(checkImage(Uint8Array.from([1, 2, 3, 4])).ok, false);
});

test("session token rejects tampering", () => {
  const token = signSession({ sub: "demo-admin", role: "admin", email: "admin@demo.kbus", exp: Date.now() + 1000 }, "secret");
  assert.equal(readSession(token, "secret")?.role, "admin");
  assert.equal(readSession(token, "other"), null);
  assert.equal(readSession(`${token}x`, "secret"), null);
});

test("dealer listings publish immediately and customers cannot publish", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "kbus-member-"));
  const store = createDemoStore(dir);
  const dealer = await store.signupMember({
    role: "dealer",
    name: "김판매",
    email: "dealer@example.com",
    password: "password1",
    phone: null,
    company: "데모상사",
    country: "한국",
    consent: true,
    companyWebsite: "",
  });
  const customer = await store.signupMember({
    role: "customer",
    name: "이상담",
    email: "customer@example.com",
    password: "password1",
    phone: null,
    company: null,
    country: "Cambodia",
    consent: true,
    companyWebsite: "",
  });
  assert.equal(dealer.country, "한국");
  assert.equal(customer.country, "Cambodia");
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const input = {
    vehicleClass: "county" as const,
    maker: "현대",
    model: "카운티",
    modelYear: 2018,
    mileageKm: 1000,
    seats: 15,
    transmission: "automatic" as const,
    fuel: "diesel" as const,
    location: "데모",
    domesticPriceKrw: 1000000,
    descriptionKo: null,
    descriptionEn: null,
  };
  const shots = [
    { bytes: png, contentType: "image/png" as const, category: "front" as const, cover: true, label: "정면" },
    { bytes: png, contentType: "image/png" as const, category: "front_side" as const, cover: false, label: "좌측" },
    { bytes: png, contentType: "image/png" as const, category: "exterior" as const, cover: false, label: "우측" },
    { bytes: png, contentType: "image/png" as const, category: "rear" as const, cover: false, label: "후면" },
  ];
  await assert.rejects(
    () => store.createDealerListing(customer, input, shots),
    (error: unknown) => error instanceof Error && "code" in error && error.code === "dealer_only",
  );
  const listing = await store.createDealerListing(dealer, input, shots);
  assert.equal(listing.status, "available");
  assert.equal(listing.listingSource, "dealer");
  assert.equal(JSON.stringify(listing).includes("password"), false);
  assert.equal(JSON.stringify(listing).includes("scrypt"), false);
  assert.equal("internal" in listing, false);
  const listed = await store.listPublic({}, "domestic");
  assert.equal(listed.items.some((item) => item.stockNo === listing.stockNo), true);
  const leaked = publicJson({
    ...listing,
    internal: { purchaseCost: 1, purchaseCurrency: "KRW", actualSaleAmount: 1200, vatReceiptAmount: 800, saleCurrency: null, extraCosts: null, agentFee: null, feeCurrency: null, note: "비밀" },
    ownerId: dealer.id,
    sellerName: dealer.name,
    sellerEmail: dealer.email,
    sellerCompany: dealer.company,
  });
  assert.ok(leaked);
  assert.equal(leaked!.includes("purchaseCost"), false);
  assert.equal(leaked!.includes("vatReceiptAmount"), false);
  assert.equal(leaked!.includes("800"), false);
  assert.equal(leaked!.includes("비밀"), false);
  assert.equal(leaked!.includes("sellerEmail"), false);
  const owned = await store.listOwned(dealer.id);
  assert.equal(owned[0]?.stockNo, listing.stockNo);
  assert.equal((await store.getOwnedByStockNo(listing.stockNo, dealer.id))?.stockNo, listing.stockNo);
  assert.equal(await store.getOwnedByStockNo(listing.stockNo, customer.id), null);
  assert.equal((await store.getPublicByStockNo(listing.stockNo))?.stockNo, listing.stockNo);
  await store.createInquiry(
    {
      kind: "purchase",
      tradeMode: "domestic",
      name: "문의자",
      email: "buyer-on-listing@example.com",
      phone: "01011112222",
      messenger: null,
      country: "한국",
      stockNo: listing.stockNo,
      message: "딜러 매물 문의",
      destinationCountry: null,
      destinationPort: null,
      destinationPortUndecided: false,
      shippingMethod: null,
      consent: true,
      companyWebsite: "",
      lang: "ko",
    },
    { firstReferralCode: null, submitReferralCode: null },
  );
  const inbound = await store.listInquiriesByStockNos([listing.stockNo]);
  assert.equal(inbound.length, 1);
  assert.equal(inbound[0]?.message, "딜러 매물 문의");
  assert.deepEqual(await store.listInquiriesByStockNos([]), []);
  assert.equal(await store.verifyMember(dealer.email, "nope"), null);
  assert.equal((await store.verifyMember(dealer.email, "password1"))?.role, "dealer");
  await assert.rejects(
    () => store.signupMember({ ...dealer, password: "password1", consent: true, companyWebsite: "", phone: null }),
    (error: unknown) => error instanceof Error && "code" in error && error.code === "duplicate_email",
  );
});

test("migration locks down internal tables and admin role grants", async () => {
  const sql = await readFile(path.join(process.cwd(), "supabase/migrations/0001_init.sql"), "utf8");
  const messagesSql = await readFile(path.join(process.cwd(), "supabase/migrations/0004_inquiry_messages.sql"), "utf8");
  const scrapSql = await readFile(path.join(process.cwd(), "supabase/migrations/0005_scrap_requests.sql"), "utf8");
  assert.match(sql, /revoke all on table public\.vehicle_internal from anon, authenticated/i);
  assert.match(sql, /revoke all on table public\.inquiries from anon, authenticated/i);
  assert.match(sql, /enable row level security/i);
  assert.doesNotMatch(sql, /create policy[^;]+insert[^;]+user_roles/i);
  assert.match(sql, /agent_my_referrals/);
  assert.match(messagesSql, /create table if not exists public\.inquiry_messages/i);
  assert.match(messagesSql, /revoke all on table public\.inquiry_messages from anon, authenticated/i);
  const supabaseRepo = await readFile(path.join(process.cwd(), "src/lib/data/supabase-repository.ts"), "utf8");
  assert.match(supabaseRepo, /isMissingRelation/);
  assert.match(supabaseRepo, /Keep the inquiry row even if chat seeding fails/);
  const adminInquiryPage = await readFile(path.join(process.cwd(), "src/app/admin/(panel)/inquiries/[id]/page.tsx"), "utf8");
  assert.match(adminInquiryPage, /Promise\.allSettled/);
  assert.match(scrapSql, /check \(type in \('wanted', 'sell', 'scrap'\)\)/i);
  assert.match(scrapSql, /add column if not exists plate_no text/i);
  assert.match(scrapSql, /revoke select \(plate_no\) on table public\.vehicle_requests from anon, authenticated/i);
  assert.match(sql, /privacy_collection_enabled boolean not null default false/i);
  const members = await readFile(path.join(process.cwd(), "supabase/migrations/0002_members_and_review.sql"), "utf8");
  assert.match(members, /revoke all on table public\.member_profiles from anon, authenticated/i);
  assert.match(members, /status in \('available', 'reserved', 'sold'\)/i);
  assert.match(members, /owner_id/);
  assert.match(members, /review/);
  assert.doesNotMatch(members, /create policy[^;]+insert[^;]+user_roles/i);
  assert.doesNotMatch(members, /create policy[^;]+insert[^;]+member_profiles/i);
});

test("maker model catalog stays inside the selected vehicle class", () => {
  const mediumHyundai = modelsForMaker("현대", "medium");
  assert.ok(mediumHyundai.includes("에어로타운"));
  assert.equal(mediumHyundai.includes("유니버스"), false);
  assert.equal(mediumHyundai.includes("카운티"), false);

  const largeHyundai = modelsForMaker("현대", "large");
  assert.ok(largeHyundai.includes("유니버스"));
  assert.equal(largeHyundai.includes("에어로타운"), false);

  const mediumMakers = makersForClass("medium");
  assert.ok(mediumMakers.includes("현대"));
  assert.equal(mediumMakers.includes("기아"), false);

  const seed = buildSeed();
  const medium = filterVehicles(seed.vehicles, { vehicleClass: "medium", sort: "newest" }, "domestic");
  assert.ok(medium.items.every((item) => item.vehicleClass === "medium"));
  assert.ok(medium.items.some((item) => item.stockNo === "HB-M-01"));
  assert.equal(medium.items.some((item) => item.model === "유니버스"), false);
});

test("maker series drill-down groups shared model lines", () => {
  const hyundaiSeries = seriesForMaker("현대", "");
  assert.ok(hyundaiSeries.includes("에어로타운"));
  assert.ok(hyundaiSeries.includes("유니버스"));
  assert.equal(hyundaiSeries.includes("에어로타운 롱바디"), false);
  assert.equal(hyundaiSeries.includes("유니버스 노블"), false);

  assert.equal(seriesHasVariants("현대", "에어로타운", "medium"), true);
  assert.deepEqual([...modelsForSeries("현대", "에어로타운", "medium")], ["에어로타운", "에어로타운 롱바디"]);
  assert.equal(seriesHasVariants("현대", "쏠라티", "county"), false);
  assert.deepEqual([...modelsForSeries("현대", "유니버스", "large")], [
    "유니버스",
    "유니버스 엘레강스",
    "유니버스 럭셔리",
    "유니버스 프라임",
    "유니버스 프라임EX",
    "유니버스 노블",
    "유니버스 노블EX",
    "유니버스 프레스티지",
    "유니버스 프레스티지EX",
  ]);
  assert.deepEqual([...modelsForSeries("기아", "그랜버드", "large")], [
    "그랜버드",
    "뉴그랜버드 그린필드",
    "뉴그랜버드 파크웨이",
    "뉴그랜버드 썬샤인",
    "뉴그랜버드 블루스카이",
    "뉴그랜버드 실크로드 캄",
    "뉴그랜버드 실크로드",
  ]);
});

test("catalog labels localize maker model series for non-Korean UI", () => {
  assert.equal(makerLabel("현대", "ko"), "현대");
  assert.equal(makerLabel("현대", "en"), "Hyundai");
  assert.equal(modelLabel("유니버스 프라임", "ko"), "유니버스 프라임");
  assert.equal(modelLabel("유니버스 프라임", "en"), "Universe Prime");
  assert.equal(seriesLabel("그랜버드", "en"), "Granbird");
  assert.equal(vehicleTitle({ maker: "현대", model: "카운티", trim: "데모" }, "en"), "Hyundai County 데모");
  assert.equal(vehicleTitle({ maker: "현대", model: "카운티", trim: "데모" }, "en", { includeTrim: false }), "Hyundai County");
  assert.equal(vehicleTitle({ maker: "현대", model: "카운티" }, "ko"), "현대 카운티");
});

test("photo urls use width variants for uploads and keep demo paths static", () => {
  assert.equal(clampPhotoWidth("200"), 320);
  assert.equal(clampPhotoWidth("900"), 1200);
  assert.equal(clampPhotoWidth("9999"), 1600);
  const uploaded = {
    id: "p1",
    vehicleId: "v1",
    category: "front" as const,
    placeholder: false,
    storage: "file" as const,
    path: "uploads/p1.jpg",
    contentType: "image/jpeg",
    sortOrder: 0,
    isCover: true,
    altKo: "",
    altEn: "",
  };
  const demo = { ...uploaded, id: "p2", placeholder: true, storage: "placeholder" as const, path: "/demo/county-cover.jpg", contentType: null };
  assert.equal(photoUrl(uploaded, 320), "/api/media/photo/p1?w=320");
  assert.equal(photoUrl(demo, 320), "/demo/county-cover.jpg");
});

test("inquiry chat lets buyer and listing owner reply on the same thread", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "kbus-chat-"));
  const store = createDemoStore(dir);
  const dealer = await store.signupMember({
    role: "dealer",
    name: "딜러",
    email: "dealer-chat@example.com",
    password: "password1",
    phone: null,
    company: "딜러상사",
    country: "한국",
    consent: true,
    companyWebsite: "",
  });
  const buyer = await store.signupMember({
    role: "customer",
    name: "구매자",
    email: "buyer-chat@example.com",
    password: "password1",
    phone: null,
    company: null,
    country: "한국",
    consent: true,
    companyWebsite: "",
  });
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const listing = await store.createDealerListing(
    dealer,
    {
      vehicleClass: "county",
      maker: "현대",
      model: "카운티",
      modelYear: 2019,
      mileageKm: 5000,
      seats: 15,
      transmission: "automatic",
      fuel: "diesel",
      location: "오산",
      domesticPriceKrw: 2000000,
      descriptionKo: null,
      descriptionEn: null,
    },
    [
      { bytes: png, contentType: "image/png", category: "front", cover: true, label: "정면" },
      { bytes: png, contentType: "image/png", category: "front_side", cover: false, label: "좌측" },
      { bytes: png, contentType: "image/png", category: "exterior", cover: false, label: "우측" },
      { bytes: png, contentType: "image/png", category: "rear", cover: false, label: "후면" },
    ],
  );
  // Publish so createInquiry can attach the stock number.
  const adminVehicle = await store.getAdminVehicle(listing.id);
  assert.ok(adminVehicle);
  await store.updateVehicle(listing.id, {
    stockNo: adminVehicle.stockNo,
    status: "available",
    vehicleClass: adminVehicle.vehicleClass,
    maker: adminVehicle.maker,
    model: adminVehicle.model,
    trim: adminVehicle.trim,
    modelYear: adminVehicle.modelYear,
    firstRegisteredOn: adminVehicle.firstRegisteredOn,
    mileageKm: adminVehicle.mileageKm,
    seats: adminVehicle.seats,
    horsepowerPs: adminVehicle.horsepowerPs,
    transmission: adminVehicle.transmission,
    fuel: adminVehicle.fuel,
    engineModel: adminVehicle.engineModel,
    displacementCc: adminVehicle.displacementCc,
    steering: adminVehicle.steering,
    longBody: adminVehicle.longBody,
    transferType: adminVehicle.transferType,
    lengthMm: adminVehicle.lengthMm,
    widthMm: adminVehicle.widthMm,
    heightMm: adminVehicle.heightMm,
    previousUseKo: adminVehicle.previousUseKo,
    previousUseEn: adminVehicle.previousUseEn,
    location: adminVehicle.location,
    maintenanceKo: adminVehicle.maintenanceKo,
    maintenanceEn: adminVehicle.maintenanceEn,
    defectsKo: adminVehicle.defectsKo,
    defectsEn: adminVehicle.defectsEn,
    descriptionKo: adminVehicle.descriptionKo,
    descriptionEn: adminVehicle.descriptionEn,
    photographedOn: adminVehicle.photographedOn,
    stockCheckedOn: adminVehicle.stockCheckedOn,
    featured: adminVehicle.featured,
    domesticPriceKrw: adminVehicle.domesticPriceKrw,
    exportPriceAmount: adminVehicle.exportPriceAmount,
    exportPriceCurrency: adminVehicle.exportPriceCurrency,
    exportPriceTermsKo: adminVehicle.exportPriceTermsKo,
    exportPriceTermsEn: adminVehicle.exportPriceTermsEn,
    videoUrl: adminVehicle.videoUrl,
    internal: adminVehicle.internal,
  });

  const inquiry = await store.createInquiry(
    {
      kind: "purchase",
      tradeMode: "domestic",
      name: buyer.name,
      email: buyer.email,
      phone: null,
      messenger: null,
      country: "KR",
      stockNo: adminVehicle.stockNo,
      message: "이 버스 보고 문의합니다.",
      destinationCountry: null,
      destinationPort: null,
      destinationPortUndecided: false,
      shippingMethod: null,
      consent: true,
      companyWebsite: "",
      lang: "ko",
    },
    { firstReferralCode: null, submitReferralCode: null },
    buyer.id,
  );
  assert.equal(inquiry.memberId, buyer.id);
  const firstMessages = await store.listInquiryMessages(inquiry.id);
  assert.equal(firstMessages.length, 1);
  assert.equal(firstMessages[0]?.authorRole, "buyer");

  const buyerInbox = await store.listMemberInquiries(buyer);
  assert.equal(buyerInbox.some((item) => item.id === inquiry.id), true);
  const ownerInbox = await store.listOwnerInquiries(dealer.id);
  assert.equal(ownerInbox.some((item) => item.id === inquiry.id), true);

  const buyerThread = await store.openInquiryThread(inquiry.id, { memberId: buyer.id, email: buyer.email });
  assert.equal(buyerThread?.viewerRole, "buyer");
  const sellerThread = await store.openInquiryThread(inquiry.id, { memberId: dealer.id, email: dealer.email });
  assert.equal(sellerThread?.viewerRole, "seller");
  assert.equal(await store.openInquiryThread(inquiry.id, { memberId: "other", email: "other@example.com" }), null);

  await store.addInquiryMessage(inquiry.id, { authorRole: "seller", authorId: dealer.id, body: "재고 있습니다. 방문 가능합니다." });
  await store.addInquiryMessage(inquiry.id, { authorRole: "buyer", authorId: buyer.id, body: "내일 오전에 가겠습니다." });
  const thread = await store.openInquiryThread(inquiry.id, { memberId: buyer.id, email: buyer.email });
  assert.equal(thread?.messages.length, 3);
  assert.equal(inquiryViewerRole(inquiry, { memberId: dealer.id, email: dealer.email }, dealer.id), "seller");
  assert.equal(inquiryViewerRole(inquiry, { memberId: null, email: null, admin: true }, dealer.id), "staff");
});

test("admin can delete vehicles inquiries quotes and requests", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "kbus-admin-delete-"));
  const store = createDemoStore(dir);
  const before = await store.listAdminVehicles();
  const target = before[0];
  assert.ok(target);
  await store.setVehicleStatuses([target.id], "hidden");
  assert.equal((await store.getAdminVehicle(target.id))?.status, "hidden");
  const deletedCount = await store.deleteVehicles([target.id]);
  assert.equal(deletedCount, 1);
  assert.equal(await store.getAdminVehicle(target.id), null);

  const inquiries = await store.listInquiries();
  assert.ok(inquiries[0]);
  await store.deleteInquiry(inquiries[0].id);
  assert.equal(await store.getInquiry(inquiries[0].id), null);

  const quotes = await store.listQuotes();
  if (quotes[0]) {
    await store.deleteQuote(quotes[0].id);
    assert.equal((await store.listQuotes()).some((item) => item.id === quotes[0].id), false);
  }

  const requests = await store.listRequests();
  if (requests[0]) {
    await store.deleteRequest(requests[0].id);
    assert.equal((await store.listRequests()).some((item) => item.id === requests[0].id), false);
  }
});

test("parseScrap accepts plate region and stores scrap requests", async () => {
  const invalid = parseScrap({ plateNo: "12", model: "카운티", location: "서울", name: "홍길동", phone: "01012345678", consent: "on" }, "ko");
  assert.equal(invalid.ok, false);
  const badRegion = parseScrap(
    { plateNo: "12가3456", model: "카운티", location: "도쿄", name: "홍길동", phone: "01012345678", consent: "on" },
    "ko",
  );
  assert.equal(badRegion.ok, false);
  const parsed = parseScrap(
    {
      plateNo: "12가 3456",
      model: "현대 유니버스",
      modelYear: "2015",
      location: "경기",
      name: "김폐차",
      phone: "010-1111-2222",
      email: "scrap@example.com",
      message: "견적만",
      consent: "on",
      companyWebsite: "",
    },
    "ko",
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.plateNo, "12가3456");
  assert.equal(parsed.data.location, "경기");
  assert.equal(parsed.data.modelYear, 2015);

  const dir = await mkdtemp(path.join(tmpdir(), "kbus-scrap-"));
  const store = createDemoStore(dir);
  const created = await store.createScrap(parsed.data, null);
  assert.equal(created.type, "scrap");
  assert.equal(created.plateNo, "12가3456");
  assert.equal(created.location, "경기");
  const listed = await store.listRequests();
  assert.ok(listed.some((item) => item.id === created.id && item.type === "scrap"));
});

test("export sell reuses sell requests with optional photos", async () => {
  const parsed = parseSell(
    {
      model: "universe",
      modelYear: "2018",
      mileageKm: "450000",
      location: "경기 오산",
      askingPriceAmount: "35000000",
      askingPriceCurrency: "KRW",
      name: "김수출",
      phone: "010-3333-4444",
      message: "유니버스 수출 상담",
      consent: "on",
      companyWebsite: "",
    },
    "ko",
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const emptyForm = new FormData();
  const photos = await readGuidedPhotos(emptyForm, "ko", 20, { requireRequiredSlots: false });
  assert.equal(photos.ok, true);
  if (!photos.ok) return;
  assert.equal(photos.shots.length, 0);

  const message = ["[수출 매입]", "목적국: 몽골", "선적: RoRo", parsed.data.message].join("\n");
  const dir = await mkdtemp(path.join(tmpdir(), "kbus-export-sell-"));
  const store = createDemoStore(dir);
  const created = await store.createSell({ ...parsed.data, message }, [], null);
  assert.equal(created.type, "sell");
  assert.equal(created.message, message);
  assert.match(created.message ?? "", /\[수출 매입\]/);
});

test("listing paste fills universe noble year mileage and catalog specs", () => {
  assert.deepEqual(matchCatalogModel("현대 유니버스 노블"), { maker: "현대", model: "유니버스 노블" });
  assert.deepEqual(matchCatalogModel("유니버스노블"), { maker: "현대", model: "유니버스 노블" });
  assert.deepEqual(matchCatalogModel("유니버스 엘레강스"), { maker: "현대", model: "유니버스 엘레강스" });
  assert.deepEqual(matchCatalogModel("그랜버드 그린필드"), { maker: "기아", model: "뉴그랜버드 그린필드" });
  assert.deepEqual(matchCatalogModel("뉴그랜버드 실크로드 캄"), { maker: "기아", model: "뉴그랜버드 실크로드 캄" });
  assert.equal(standardForModel("유니버스 엘레강스")?.horsepowerPs, 440);
  assert.equal(standardForModel("뉴그랜버드 그린필드")?.horsepowerPs, 440);
  assert.equal(standardForModel("유니버스 프레스티지"), null);

  const draft = parseListingPaste(`● 차명 :유니버스 노블
● 년식 :13년식
● 거리 : 670,000KM
● 기타 :자가용/수출용
● 전화문의 바랍니다.010-1234-5678`);
  assert.equal(draft.maker, "현대");
  assert.equal(draft.model, "유니버스 노블");
  assert.equal(draft.vehicleClass, "large");
  assert.equal(draft.modelYear, 2013);
  assert.equal(draft.mileageKm, 670000);
  assert.equal(draft.previousUseKo, "자가용/수출용");
  assert.equal(draft.phone, "010-1234-5678");
  assert.equal(draft.fuel, "diesel");
  assert.ok(draft.horsepowerPs != null);
  assert.equal(standardForModel("유니버스 노블")?.displacementCc, draft.displacementCc);
  assert.ok((draft.descriptionKo ?? "").includes("전화문의"));
  assert.equal(draft.warnings.length, 0);
});

test("siteUrl prefers www.kbushub.com over vercel.app hosts", async () => {
  const { siteUrl, CANONICAL_SITE_URL } = await import("../src/lib/config");
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://kbushubhomepage.vercel.app";
  assert.equal(siteUrl(), CANONICAL_SITE_URL);
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.kbushub.com/";
  assert.equal(siteUrl(), "https://www.kbushub.com");
  if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = previous;
});

test("each public page keeps its own canonical and Korean is the default language", async () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.kbushub.com";
  const { buildPageMetadata, languageAlternates, INDEXNOW_KEY } = await import("../src/lib/seo");
  const scrap = buildPageMetadata("ko", "scrap", "/scrap");
  assert.equal(scrap.alternates && "canonical" in scrap.alternates ? scrap.alternates.canonical : null, "https://www.kbushub.com/ko/scrap");
  const languages = languageAlternates("/vehicles/GB15-010884");
  assert.equal(languages.ko, "https://www.kbushub.com/ko/vehicles/GB15-010884");
  assert.equal(languages["x-default"], languages.ko);
  assert.equal(languages.en, "https://www.kbushub.com/en/vehicles/GB15-010884");
  assert.equal(languages.ru, "https://www.kbushub.com/ru/vehicles/GB15-010884");
  assert.equal(INDEXNOW_KEY, "kbushub7f3a1c9e4b27");
  if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = previous;
});

test("Korean SEO titles include target search phrases", async () => {
  const { pageSeo } = await import("../src/lib/seo");
  const home = pageSeo("ko", "home");
  assert.match(home.title, /케이버스허브/);
  assert.match(home.title, /중고버스/);
  assert.match(home.description, /버스수출/);
  assert.match(pageSeo("ko", "vehicles").h1 ?? "", /중고버스/);
  assert.match(pageSeo("ko", "sell").title, /매매/);
  assert.match(pageSeo("ko", "export-sell").title, /버스수출/);
});

test("seoul date time shows the Korea clock", async () => {
  const { seoulDateTime } = await import("../src/lib/domain/seoul-time");
  assert.equal(seoulDateTime("2026-11-24T15:30:00.000Z"), "2026-11-25 00:30");
  assert.equal(seoulDateTime("not-a-date"), "-");
});

test("admin photo batches keep category order and chunk offsets", async () => {
  const { adminPhotoBatches } = await import("../src/lib/domain/admin-photo-batches");
  const batches = adminPhotoBatches(
    {
      exterior: ["e1", "e2"],
      interior: ["i1"],
      other: Array.from({ length: 9 }, (_, index) => `o${index}`),
      registration: ["r1"],
    },
    8,
    3,
  );
  assert.deepEqual(
    batches.map((batch) => ({ category: batch.category, sortBase: batch.sortBase, count: batch.items.length })),
    [
      { category: "exterior", sortBase: 3, count: 2 },
      { category: "interior", sortBase: 5, count: 1 },
      { category: "other", sortBase: 6, count: 8 },
      { category: "other", sortBase: 14, count: 1 },
      { category: "registration", sortBase: 15, count: 1 },
    ],
  );
});

test("photo tabs map legacy categories onto gallery groups", async () => {
  const { photoTabForCategory, photoMatchesTab } = await import("../src/lib/domain/photo-categories");
  assert.equal(photoTabForCategory("front"), "exterior");
  assert.equal(photoTabForCategory("dashboard"), "interior");
  assert.equal(photoTabForCategory("defect"), "other");
  assert.equal(photoTabForCategory("registration"), "registration");
  assert.equal(photoMatchesTab("tires", "exterior"), true);
  assert.equal(photoMatchesTab("tires", "interior"), false);

  const { persistPhotoCategory, formPhotoCategory, REGISTRATION_MARK } = await import("../src/lib/domain/photo-categories");
  const other = persistPhotoCategory("other", "Vehicle photo 3");
  assert.equal(other.category, "other");
  assert.equal(other.altEn, "Vehicle photo 3");
  assert.equal(photoTabForCategory(other.category, other.altEn), "other");
  const card = persistPhotoCategory("registration", `Vehicle photo 4 ${REGISTRATION_MARK}`);
  assert.equal(card.category, "registration");
  assert.equal(card.altEn.includes(REGISTRATION_MARK), false);
  assert.equal(photoTabForCategory(card.category, card.altEn), "registration");
  assert.equal(photoTabForCategory("defect", `${REGISTRATION_MARK} card`), "registration");
  assert.equal(formPhotoCategory("defect", `${REGISTRATION_MARK} card`), "registration");
  assert.equal(formPhotoCategory("defect", "Underbody rust"), "defect");
  assert.equal(formPhotoCategory(other.category, other.altEn), "other");

  const none = await readGuidedPhotos(new FormData(), "ko", 20, { requireRequiredSlots: false });
  assert.equal(none.ok, true);
  if (none.ok) assert.equal(none.shots.length, 0);
});
