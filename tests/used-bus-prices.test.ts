import assert from "node:assert/strict";
import test from "node:test";
import { formatManWon, priceBoardText, PRICE_YEARS, USED_BUS_PRICES } from "../src/lib/domain/used-bus-prices";

test("used bus price sheet keeps the published noble figure and year columns", () => {
  assert.deepEqual(PRICE_YEARS, [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  const noble = USED_BUS_PRICES.find((row) => row.maker === "현대" && row.model === "유니버스 노블");
  assert.ok(noble);
  assert.equal(noble.prices[0], 9111);
  assert.equal(noble.prices[PRICE_YEARS.indexOf(2026)], 26652);
  assert.equal(formatManWon(15212), "15,212");
  assert.equal(formatManWon(null), "–");
  assert.equal(priceBoardText("ko").button, "중고버스 시세");
  assert.equal(priceBoardText("en").button, "Bus prices");
  assert.equal(priceBoardText("ru").button, "Цены на автобусы");
  assert.equal(priceBoardText("ru").modelName("유니버스 노블"), "Universe Noble");
  assert.equal(priceBoardText("en").modelName("유니버스 노블"), "Universe Noble");
  assert.equal(priceBoardText("es").maker("현대"), "Hyundai");
  assert.equal(
    USED_BUS_PRICES.every((row) => row.prices.length === PRICE_YEARS.length),
    true,
  );
});
