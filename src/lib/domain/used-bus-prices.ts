import type { Lang } from "@/lib/domain/types";

/** Reference used-bus prices in 만원, by model year. Null means the sheet had no figure. */
export const PRICE_YEARS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026] as const;

export const PRICE_MAKERS = ["현대", "기아", "GM대우"] as const;

export type PriceMaker = (typeof PRICE_MAKERS)[number];

export type UsedBusPriceRow = {
  maker: PriceMaker;
  model: string;
  /** Aligned with PRICE_YEARS. */
  prices: Array<number | null>;
};

const makerEn: Record<PriceMaker, string> = {
  현대: "Hyundai",
  기아: "Kia",
  GM대우: "GM Daewoo",
};

const modelEn: Record<string, string> = {
  "카운티 (25인승 숏바디)": "County (25 seats, short)",
  "카운티 (25인승 롱바디)": "County (25 seats, long)",
  글로벌: "Global 900",
  에어로타운: "Aero Town",
  "뉴슈퍼 에어로시티": "New Super Aero City",
  유니시티: "Unicity",
  "유니버스 엘레강스": "Universe Elegance",
  "유니버스 럭셔리": "Universe Luxury",
  "유니버스 프라임": "Universe Prime",
  "유니버스 노블": "Universe Noble",
  "유니버스 프라임EX": "Universe Prime EX",
  "유니버스 프라임CNG": "Universe Prime CNG",
  "유니버스 노블EX": "Universe Noble EX",
  쏠라티: "Solati",
  "그랜버드 그린필드": "Granbird Greenfield",
  "그랜버드 파크웨이": "Granbird Parkway",
  "그랜버드 선샤인": "Granbird Sunshine",
  "뉴그랜버드 그린필드": "New Granbird Greenfield",
  "뉴그랜버드 파크웨이": "New Granbird Parkway",
  "뉴그랜버드 블루스카이": "New Granbird Blue Sky",
  "뉴그랜버드 선샤인": "New Granbird Sunshine",
  "뉴그랜버드 실크로드": "New Granbird Silk Road",
  BX212: "BX212",
  레스타: "Resta",
};

export function priceBoardText(lang: Lang) {
  const names = {
    maker: (maker: PriceMaker) => (lang === "ko" ? maker : makerEn[maker]),
    modelName: (model: string) => (lang === "ko" ? model : (modelEn[model] ?? model)),
  };
  const years = `${PRICE_YEARS[0]}–${PRICE_YEARS[PRICE_YEARS.length - 1]}`;
  if (lang === "ko") {
    return {
      button: "중고버스 시세",
      title: "중고버스 시세",
      subtitle: `단위 만원 · ${years} · 빈칸은 시세가 없는 연식입니다.`,
      close: "닫기",
      all: "전체",
      model: "차종",
      note: "참고 시세입니다. 실제 매매가는 차량 상태, 주행거리, 옵션에 따라 달라집니다.",
      ...names,
    };
  }
  if (lang === "ru") {
    return {
      button: "Цены на автобусы",
      title: "Цены на автобусы с пробегом",
      subtitle: `Единица — 10 000 вон · ${years} · Пустой год — цены нет.`,
      close: "Закрыть",
      all: "Все",
      model: "Модель",
      note: "Ориентировочные цены. Фактическая цена зависит от состояния, пробега и комплектации.",
      ...names,
    };
  }
  return {
    button: "Bus prices",
    title: "Used bus prices",
    subtitle: `KRW 10,000 per unit · ${years} · A blank year has no listed price.`,
    close: "Close",
    all: "All",
    model: "Model",
    note: "Reference prices. The actual sale price changes with condition, mileage, and options.",
    ...names,
  };
}

export const USED_BUS_PRICES: UsedBusPriceRow[] = [
  { maker: "현대", model: "카운티 (25인승 숏바디)", prices: [3941, 4112, 5035, 7372, 7699, 8006, 8344, 8725, 9239, 9668, 10295] },
  { maker: "현대", model: "카운티 (25인승 롱바디)", prices: [4774, 5045, 5525, 8166, 8516, 8870, 9226, 9666, 9951, 10352, 10961] },
  { maker: "현대", model: "글로벌", prices: [3971, 4818, 5647, 8238, 8696, 9628, 10608, 11535, 12167, null, null] },
  { maker: "현대", model: "에어로타운", prices: [3889, 4758, 5767, 8686, 9163, 10106, 11053, 11527, 11888, null, null] },
  { maker: "현대", model: "뉴슈퍼 에어로시티", prices: [3983, 4972, 5776, 8698, 9660, 11080, 12477, 13928, 14547, 15376, 16061] },
  { maker: "현대", model: "유니시티", prices: [4862, 5837, 7227, 10115, 11055, 12024, 12970, 13927, 14525, 15082, 16085] },
  { maker: "현대", model: "유니버스 엘레강스", prices: [7020, 8164, 9593, 13247, 15074, 16325, 17700, 18207, 19127, 20223, null] },
  { maker: "현대", model: "유니버스 럭셔리", prices: [8001, 9127, 10575, 13937, 15375, 15825, 16773, 17728, 18761, 19954, 21599] },
  { maker: "현대", model: "유니버스 프라임", prices: [7685, 9096, 10981, 14211, 16197, 18206, 19411, 20121, 21401, 22163, 23856] },
  { maker: "현대", model: "유니버스 노블", prices: [9111, 11000, 12925, 16316, 17706, 18970, 21883, 22456, 24779, 25856, 26652] },
  { maker: "현대", model: "유니버스 프라임EX", prices: [null, null, null, null, 17749, 18692, 20103, 21067, 22342, 23690, 25862] },
  { maker: "현대", model: "유니버스 프라임CNG", prices: [6702, 8175, 10048, 13272, 15445, 17259, 18471, 19157, 20031, 21072, 23090] },
  { maker: "현대", model: "유니버스 노블EX", prices: [null, null, null, null, 18668, 19606, 21044, 22965, 23966, 25082, 27900] },
  { maker: "현대", model: "쏠라티", prices: [null, null, 3702, 5585, 6066, 6746, 7222, 7664, 7977, 8752, 9557] },
  { maker: "기아", model: "그랜버드 그린필드", prices: [4640, 5678, 7006, 10110, 10560, 11020, null, null, null, null, null] },
  { maker: "기아", model: "그랜버드 파크웨이", prices: [7683, 8644, 10033, 13939, 14620, 15308, null, null, null, null, null] },
  { maker: "기아", model: "그랜버드 선샤인", prices: [8624, 10044, 12433, 14532, 15167, 15862, null, null, null, null, null] },
  { maker: "기아", model: "뉴그랜버드 그린필드", prices: [6461, 7799, 8691, 11549, 13915, 15805, 17262, 18194, 19077, null, null] },
  { maker: "기아", model: "뉴그랜버드 파크웨이", prices: [7682, 8641, 10012, 13908, 15363, 16757, 18201, 19610, 20483, 21556, 23069] },
  { maker: "기아", model: "뉴그랜버드 블루스카이", prices: [8137, 9813, 11782, 15325, 17345, 18177, 19138, 20562, 22367, 23379, 24572] },
  { maker: "기아", model: "뉴그랜버드 선샤인", prices: [8639, 10035, 12444, 16779, 18208, 19236, 20209, 21540, 23050, 24093, 26078] },
  { maker: "기아", model: "뉴그랜버드 실크로드", prices: [9558, 11375, 13826, 17745, 18677, 19742, 20786, 22928, 24045, 25061, 28097] },
  { maker: "GM대우", model: "BX212", prices: [8889, 9862, 10978, 13616, 15331, null, null, null, null, null, null] },
  { maker: "GM대우", model: "레스타", prices: [3254, 3836, 4402, 6324, 6785, null, null, null, null, null, null] },
];

export function formatManWon(value: number | null): string {
  if (value == null) return "–";
  return value.toLocaleString("ko-KR");
}
