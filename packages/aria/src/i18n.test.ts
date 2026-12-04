import { expect, test } from "bun:test";
import { createMemo, createRoot, createSignal, flush, runWithOwner } from "@barqjs/core";
import {
  NumberParser,
  filter,
  numberFormatter,
  provideDirection,
  provideLocale,
  relativeTimeFormatter,
  relativeUnit,
  StringDictionary,
  stringFormatter,
  useDirection,
  useLocale,
} from "./i18n.ts";

test("a filter matches without diacritics", () => {
  createRoot((dispose) => {
    const match = filter({ sensitivity: "base" });
    expect(match.contains("résumé", "resume")).toBe(true);
    expect(match.contains("Apple", "PP")).toBe(true);
    expect(match.contains("Apple", "z")).toBe(false);
    expect(match.startsWith("Apple", "app")).toBe(true);
    dispose();
  });
});

test("a filter says where it matched, folding case and diacritics", () => {
  createRoot((dispose) => {
    const match = filter({ sensitivity: "base" });
    expect(match.matches("Résumé and resume", "resume")).toEqual([
      [0, 6],
      [11, 17],
    ]);
    expect(match.matches("aaaa", "aa")).toEqual([
      [0, 2],
      [2, 4],
    ]);
    expect(match.matches("Apple", "z")).toEqual([]);
    expect(match.matches("Apple", "")).toEqual([]);
    dispose();
  });
});

test("parses plain numbers", () => {
  const p = new NumberParser("en-US");
  expect(p.parse("10")).toBe(10);
  expect(p.parse("-10.5")).toBe(-10.5);
  expect(p.parse("1,234")).toBe(1234);
  expect(p.parse("abc")).toBeNaN();
});

test("parses in a locale that groups with a dot", () => {
  const p = new NumberParser("de-DE");
  expect(p.parse("1.234,5")).toBe(1234.5);
});

test("parses currency", () => {
  const p = new NumberParser("en-US", { style: "currency", currency: "USD" });
  expect(p.parse("$1,234.50")).toBe(1234.5);
  expect(p.parse("1234.50")).toBe(1234.5);
});

test("parses percent without floating point noise", () => {
  const p = new NumberParser("en-US", { style: "percent" });
  expect(p.parse("30%")).toBe(0.3);
  expect(p.parse("10%")).toBe(0.1);
});

test("accounting negatives", () => {
  const p = new NumberParser("en-US", {
    style: "currency",
    currency: "USD",
    currencySign: "accounting",
  });
  expect(p.parse("($1,234.50)")).toBe(-1234.5);
});

test("partial input stays valid", () => {
  const p = new NumberParser("en-US");
  expect(p.isValidPartialNumber("-")).toBe(true);
  expect(p.isValidPartialNumber("-1.")).toBe(true);
  expect(p.isValidPartialNumber("1.2.3")).toBe(false);
  expect(p.isValidPartialNumber("x")).toBe(false);
});

test("integers reject a decimal point", () => {
  const p = new NumberParser("en-US", { maximumFractionDigits: 0 });
  expect(p.isValidPartialNumber("1.")).toBe(false);
  expect(p.isValidPartialNumber("12")).toBe(true);
});

test("detects another numbering system", () => {
  const p = new NumberParser("en-US");
  expect(p.parse("١٢٣")).toBe(123);
});

test("a declared direction is read by the subtree, apart from the locale", () => {
  createRoot((dispose) => {
    provideLocale("en-US");
    createRoot(() => {
      provideDirection("rtl");
      createRoot(() => {
        expect(useDirection()()).toBe("rtl");
        expect(useLocale()()).toEqual({ locale: "en-US", direction: "rtl" });
      });
    });
    dispose();
  });
});

test("without a declared direction it follows the locale", () => {
  createRoot((dispose) => {
    provideLocale("ar-EG");
    createRoot(() => {
      expect(useDirection()()).toBe("rtl");
    });
    dispose();
  });
});

test("the nearest declaration wins, whichever kind it is", () => {
  createRoot((dispose) => {
    provideDirection("rtl");
    createRoot(() => {
      provideLocale("en-US");
      createRoot(() => {
        expect(useDirection()()).toBe("ltr");
      });
    });
    dispose();
  });
});

test("a direction signal moves every reader", () => {
  const [direction, setDirection] = createSignal<"ltr" | "rtl">("ltr");
  let read: () => "ltr" | "rtl" = direction;
  const dispose = createRoot((done) => {
    provideDirection(direction);
    createRoot(() => {
      read = useDirection();
    });
    return done;
  });
  expect(read()).toBe("ltr");
  setDirection("rtl");
  flush();
  expect(read()).toBe("rtl");
  dispose();
});

test("a span of time is written in the one unit a person would say", () => {
  expect(relativeUnit(-30 * 1000)).toEqual({ value: -30, unit: "second" });
  expect(relativeUnit(-90 * 60 * 1000)).toEqual({ value: -2, unit: "hour" });
  expect(relativeUnit(36 * 60 * 60 * 1000)).toEqual({ value: 2, unit: "day" });
  expect(relativeUnit(-400 * 24 * 60 * 60 * 1000)).toEqual({ value: -1, unit: "year" });
  expect(relativeUnit(-200)).toEqual({ value: 0, unit: "second" });
});

test("a relative time is formatted in the locale in scope", () => {
  createRoot((dispose) => {
    provideLocale("de-DE");
    const format = relativeTimeFormatter({ numeric: "auto" });
    expect(format().format(-1, "day")).toBe("gestern");
    expect(format().resolvedOptions().locale).toBe("de-DE");
    dispose();
  });
});

test("useLocale called without an owner does not attach a global languagechange listener", () => {
  const originalAdd = window.addEventListener;
  const added: string[] = [];
  window.addEventListener = function (
    this: Window,
    ...args: Parameters<typeof window.addEventListener>
  ) {
    added.push(args[0]);
    return originalAdd.apply(this, args);
  } as typeof window.addEventListener;

  try {
    const locale = runWithOwner(null, () => useLocale());
    expect(locale().locale.length).toBeGreaterThan(0);
    expect(added).not.toContain("languagechange");
  } finally {
    window.addEventListener = originalAdd;
  }
});

test("formatter caches evict past 256 entries while keeping hot entries cached", () => {
  const realNumberFormat = Intl.NumberFormat;
  let constructed = 0;
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Intl.NumberFormat = new Proxy(realNumberFormat, {
    construct(target, args) {
      constructed++;
      return Reflect.construct(target, args);
    },
  });

  try {
    constructed = 0;
    createRoot((dispose) => {
      provideLocale("en-US");
      const pairs: [number, number][] = [];
      for (let minInt = 1; minInt <= 15; minInt++) {
        for (let minFrac = 0; minFrac < 18; minFrac++) {
          pairs.push([minInt, minFrac]);
        }
      }
      // 270 distinct option combinations (15 * 18 = 270) exceed the 256-entry cap.
      for (const [minimumIntegerDigits, minimumFractionDigits] of pairs) {
        numberFormatter({ minimumIntegerDigits, minimumFractionDigits })();
      }
      const afterFill = constructed;
      // Accessing the most recent entry hits the cache with zero new allocations.
      const [lastInt, lastFrac] = pairs[269]!;
      numberFormatter({ minimumIntegerDigits: lastInt, minimumFractionDigits: lastFrac })();
      expect(constructed).toBe(afterFill);
      // Accessing the oldest entry triggers re-creation because it was evicted.
      const [firstInt, firstFrac] = pairs[0]!;
      numberFormatter({ minimumIntegerDigits: firstInt, minimumFractionDigits: firstFrac })();
      expect(constructed).toBe(afterFill + 1);
      dispose();
    });
  } finally {
    Intl.NumberFormat = realNumberFormat;
  }
});

test("a locale loaded on demand reads the fallback until it arrives, then its own", async () => {
  let arrive: (() => void) | undefined;
  let fetched = 0;
  const strings = new StringDictionary({ "en-US": { close: "Close" } }, "en-US", {
    "de-DE": () => {
      fetched++;
      return new Promise((resolve) => {
        arrive = () => resolve({ close: "Schließen" });
      });
    },
  });

  await createRoot(async (dispose) => {
    provideLocale("de-AT");
    const message = stringFormatter(strings);
    const close = createMemo(() => message().format("close"));
    expect(close()).toBe("Close");
    expect(strings.forLocale("de-CH").close).toBe("Close");
    expect(fetched).toBe(1);

    arrive?.();
    await strings.load("de-AT");
    flush();
    expect(close()).toBe("Schließen");
    expect(strings.get("close", "de-CH")).toBe("Schließen");
    expect(fetched).toBe(1);
    dispose();
  });
});

test("a locale with no strings of its own reads the fallback and fetches nothing", async () => {
  let fetched = 0;
  const strings = new StringDictionary({ "en-US": { close: "Close" } }, "en-US", {
    "de-DE": () => {
      fetched++;
      return Promise.resolve({ close: "Schließen" });
    },
  });
  await strings.load("ja-JP");
  expect(strings.get("close", "ja-JP")).toBe("Close");
  expect(fetched).toBe(0);
});
