"use client";

import { useMemo, useState, useEffect } from "react";

type SearchResult = {
  origin: string;
  destination: string;
  origin_airport?: string;
  destination_airport?: string;
  price: number;
  currency: string;
  airline?: string;
  departure_at?: string;
  transfers?: number;
  duration?: number;
  link?: string;
};

const AIRPORT_NAME_MAP: Record<string, string> = {
  SHA: "上海虹桥",
  PVG: "上海浦东",
  PEK: "北京首都",
  BJS: "北京",
  PKX: "北京大兴",
  CAN: "广州白云",
  SZX: "深圳宝安",
  TFU: "成都天府",
  CTU: "成都双流",
  HGH: "杭州萧山",
  NKG: "南京禄口",
  WUH: "武汉天河",
  XIY: "西安咸阳",
  XMN: "厦门高崎",
  HKG: "香港国际",
  LAX: "洛杉矶",
  SFO: "旧金山",
  SEA: "西雅图",
  SAN: "圣地亚哥",
  LAS: "拉斯维加斯",
  SJC: "圣何塞",
};

const CHINA_MAIN_AIRPORTS = ["SHA", "PVG", "PEK", "BJS", "CAN", "SZX", "HGH", "NKG", "WUH", "XIY", "XMN"];
const US_WEST_COAST = ["LAX", "SFO", "SEA", "SAN", "LAS", "SJC"];

const POPULAR_ORIGIN_FILTERS = ["全部", ...CHINA_MAIN_AIRPORTS] as const;

const cardStyle: React.CSSProperties = {
  background: "var(--card-bg)",
  borderRadius: 16,
  padding: 20,
  boxShadow: "var(--shadow)",
};

function formatPrice(price: number, currency = "USD") {
  try {
    return new Intl.NumberFormat("zh-CN", {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

function formatDuration(minutes?: number) {
  if (typeof minutes !== "number") return "N/A";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}小时${m}分钟`;
}

function parseCodes(input: string) {
  return input
    .split(",")
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
}

function airportLabel(code?: string) {
  if (!code) return "N/A";
  return AIRPORT_NAME_MAP[code] ? `${AIRPORT_NAME_MAP[code]}（${code}）` : code;
}

export default function Page() {
  const [originsText, setOriginsText] = useState(CHINA_MAIN_AIRPORTS.join(","));
  const [destinationsText, setDestinationsText] = useState(US_WEST_COAST.join(","));

  const [departureStart, setDepartureStart] = useState("2026-04-01");
  const [departureEnd, setDepartureEnd] = useState("2026-04-30");

  const [directOnly, setDirectOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState("");
  const [originFilter, setOriginFilter] = useState<(typeof POPULAR_ORIGIN_FILTERS)[number]>("全部");

  const [results, setResults] = useState<SearchResult[]>([]);
  const [totalRoutesChecked, setTotalRoutesChecked] = useState(0);
  const [totalMonthCombosChecked, setTotalMonthCombosChecked] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorHint, setErrorHint] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const filteredResults = useMemo(() => {
    let next = [...results];

    if (originFilter !== "全部") {
      next = next.filter((item) => item.origin === originFilter);
    }

    if (maxPrice.trim()) {
      const limit = Number(maxPrice);
      if (!Number.isNaN(limit) && limit > 0) {
        next = next.filter((item) => item.price <= limit);
      }
    }

    return next;
  }, [results, originFilter, maxPrice]);

  const overallCheapest = useMemo(() => {
    if (!filteredResults.length) return null;
    return [...filteredResults].sort((a, b) => a.price - b.price)[0];
  }, [filteredResults]);

  const recommendedOrigin = useMemo(() => {
    if (!filteredResults.length) return null;

    const cheapestByOrigin = new Map<string, SearchResult>();
    for (const item of filteredResults) {
      const current = cheapestByOrigin.get(item.origin);
      if (!current || item.price < current.price) {
        cheapestByOrigin.set(item.origin, item);
      }
    }

    const ranked = [...cheapestByOrigin.values()].sort((a, b) => a.price - b.price);
    return ranked[0] || null;
  }, [filteredResults]);

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runSearch() {

    setLoading(true);
    setError("");
    setErrorHint("");
    setResults([]);
    setTotalRoutesChecked(0);
    setTotalMonthCombosChecked(0);
    setHasSearched(true);

    try {
      const origins = parseCodes(originsText);
      const destinations = parseCodes(destinationsText);

      if (!origins.length || !destinations.length) {
        throw new Error("请输入至少一个出发机场和一个目的地机场代码");
      }

      const invalidCodes = [...origins, ...destinations].filter(
        (code) => !/^[A-Z]{3}$/.test(code)
      );

      if (invalidCodes.length > 0) {
        throw new Error(`机场代码必须是 3 位大写字母：${invalidCodes.join(", ")}`);
      }

      if (departureStart > departureEnd) {
        throw new Error("去程开始日期不能晚于结束日期");
      }

      if (maxPrice.trim()) {
        const limit = Number(maxPrice);
        if (Number.isNaN(limit) || limit <= 0) {
          throw new Error("价格上限必须是大于 0 的数字");
        }
      }

      const res = await fetch("/api/search-flights", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          origins,
          destinations,
          departureStart,
          departureEnd,
          direct: directOnly,
          limit: 20,
          currency: "usd",
          market: "us",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "搜索失败");
      }

      setResults(data.results || []);
      setTotalRoutesChecked(data.totalRoutesChecked || 0);
      setTotalMonthCombosChecked(data.totalMonthCombosChecked || 0);
    } catch (e: any) {
      const message = e.message || "搜索失败";
      setError(message);

      if (message.includes("机场代码")) {
        setErrorHint("请确认输入的是 3 位 IATA 机场代码，例如 SHA、PVG、LAX。多个代码请用英文逗号分隔。");
      } else if (message.includes("日期")) {
        setErrorHint("请检查开始日期和结束日期的先后顺序。建议先用 30 天内的范围测试。");
      } else if (message.includes("搜索失败")) {
        setErrorHint("可能是当前日期范围没有缓存价格，或者路线过冷门。可以先试 SHA,PVG,PEK → LAX,SFO,SEA。");
      }
    } finally {
      setLoading(false);
    }
  }

  function fillChinaMainAirports() {
    setOriginsText(CHINA_MAIN_AIRPORTS.join(","));
  }

  function fillWestCoast() {
    setDestinationsText(US_WEST_COAST.join(","));
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--page-bg)",
        padding: 32,
        color: "var(--text)",
        transition: "background 0.2s ease, color 0.2s ease",
      }}
    >
      <style>{globalSpinStyle + themeCss}</style>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <h1 style={{ fontSize: 36, fontWeight: 700, marginBottom: 8 }}>
          单程最低票价搜索
        </h1>
        <p style={{ color: "var(--text-muted)", marginBottom: 24 }}>
          给定出发范围、目的地范围和单程时间段，自动排序最便宜航班。
        </p>

        <div
          style={{
            background: "var(--card-bg)",
            borderRadius: 16,
            padding: 20,
            boxShadow: "var(--shadow)",
            marginBottom: 24,
          }}
        >
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
            <button onClick={fillChinaMainAirports} style={secondaryButtonStyle}>
              一键填入中国主要机场
            </button>
            <button onClick={fillWestCoast} style={secondaryButtonStyle}>
              一键填入美国西海岸
            </button>
          </div>

          <div
            style={{
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
              alignItems: "center",
              marginBottom: 16,
              padding: 14,
              borderRadius: 12,
              background: "var(--card-bg-soft)",
              border: "1px solid var(--border)",
            }}
          >
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={directOnly}
                onChange={(e) => setDirectOnly(e.target.checked)}
                style={{ width: 18, height: 18 }}
              />
              只看直飞
            </label>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontWeight: 600 }}>价格上限</span>
              <input
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="例如 800"
                style={{ ...inputStyle, width: 140 }}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 16,
              marginBottom: 16,
            }}
          >
            <div>
              <div style={{ marginBottom: 8, fontWeight: 600 }}>
                出发范围（IATA，多个用逗号分隔）
              </div>
              <input
                value={originsText}
                onChange={(e) => setOriginsText(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <div style={{ marginBottom: 8, fontWeight: 600 }}>
                目的地范围（IATA，多个用逗号分隔）
              </div>
              <input
                value={destinationsText}
                onChange={(e) => setDestinationsText(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <div style={{ marginBottom: 8, fontWeight: 600 }}>去程开始日期</div>
              <input
                type="date"
                value={departureStart}
                onChange={(e) => setDepartureStart(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <div style={{ marginBottom: 8, fontWeight: 600 }}>去程结束日期</div>
              <input
                type="date"
                value={departureEnd}
                onChange={(e) => setDepartureEnd(e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          <button
            onClick={runSearch}
            disabled={loading}
            style={{
              background: "var(--button-bg)",
              color: "var(--button-text)",
              border: "none",
              borderRadius: 12,
              padding: "12px 20px",
              cursor: "pointer",
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            {loading ? "正在搜索..." : "搜索最便宜单程航班"}
          </button>
        </div>

        {error && (
          <div
            style={{
              background: "var(--error-bg)",
              border: "1px solid var(--error-border)",
              color: "var(--error-text)",
              borderRadius: 12,
              padding: 16,
              marginBottom: 24,
              lineHeight: 1.8,
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 6 }}>搜索失败</div>
            <div>{error}</div>
            {errorHint && <div style={{ marginTop: 8, color: "var(--error-text-soft)" }}>{errorHint}</div>}
          </div>
        )}

        {(loading || hasSearched) && (
          <div
            style={{
              background: "var(--card-bg)",
              borderRadius: 16,
              padding: 20,
              boxShadow: "var(--shadow)",
              marginBottom: 24,
            }}
          >
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
              搜索摘要
            </div>
            <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
              航线组合数：{totalRoutesChecked}
            </div>
            <div style={{ color: "var(--text-muted)" }}>
              月份组合数：{totalMonthCombosChecked}
            </div>
          </div>
        )}

        {(loading || hasSearched) && (
          <div style={{ marginBottom: 16, fontWeight: 700, fontSize: 20 }}>
            全部结果（按价格升序，{filteredResults.length} 条）
          </div>
        )}

        {loading && (
          <div
            style={{
              background: "var(--loading-bg)",
              border: "1px solid var(--loading-border)",
              color: "var(--loading-text)",
              borderRadius: 16,
              padding: 20,
              marginBottom: 24,
              display: "flex",
              alignItems: "center",
              gap: 14,
            }}
          >
            <div
              style={{
                width: 18,
                height: 18,
                borderRadius: "50%",
                border: "3px solid var(--loading-border)",
                borderTopColor: "var(--loading-text)",
                animation: "spin 1s linear infinite",
              }}
            />
            <div>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>正在搜索，请稍等……</div>
              <div style={{ fontSize: 14 }}>正在比较多个出发地和目的地的价格组合。</div>
            </div>
          </div>
        )}

        {!loading && hasSearched && results.length === 0 && !error && (
          <div
            style={{
              background: "var(--warning-bg)",
              border: "1px solid var(--warning-border)",
              color: "var(--warning-text)",
              borderRadius: 16,
              padding: 20,
              marginBottom: 24,
              lineHeight: 1.8,
            }}
          >
            没有找到符合条件的航班。<br />
            你可以尝试：缩小机场范围、放宽日期范围，或者改成更热门的目的地（例如 LAX / SFO / SEA）。
          </div>
        )}

        {recommendedOrigin && !loading && (
          <div
            style={{
              ...cardStyle,
              marginBottom: 24,
              background: "var(--recommend-bg)",
              border: "1px solid var(--recommend-border)",
            }}
          >
            <div style={{ fontSize: 14, color: "var(--recommend-label)", marginBottom: 8 }}>自动推荐</div>
            <div style={{ fontSize: 26, fontWeight: 800, marginBottom: 8 }}>
              推荐从 {airportLabel(recommendedOrigin.origin)} 出发
            </div>
            <div style={{ color: "var(--recommend-text)", lineHeight: 1.8 }}>
              当前筛选条件下，这个出发机场的最低价最好：
              <strong> {formatPrice(recommendedOrigin.price, recommendedOrigin.currency)}</strong>
              ，目的地为 {airportLabel(recommendedOrigin.destination)}，
              出发日期为 {recommendedOrigin.departure_at?.slice(0, 10) || "N/A"}。
            </div>
          </div>
        )}

        {results.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>出发城市筛选</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {POPULAR_ORIGIN_FILTERS.map((code) => (
                <button
                  key={code}
                  onClick={() => setOriginFilter(code)}
                  style={{
                    border: "none",
                    borderRadius: 999,
                    padding: "10px 14px",
                    cursor: "pointer",
                    fontWeight: 600,
                    background: originFilter === code ? "var(--button-bg)" : "var(--chip-bg)",
                    color: originFilter === code ? "var(--button-text)" : "var(--chip-text)",
                  }}
                >
                  {code === "全部" ? code : airportLabel(code)}
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredResults.length > 0 && <div style={{ display: "grid", gap: 16 }}>
          {filteredResults.map((item, index) => (
            <div
              key={index}
              style={{
                background: "var(--card-bg)",
                borderRadius: 16,
                padding: 20,
                boxShadow: "var(--shadow)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 6 }}>
                    第 {index + 1} 条
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>
                    {airportLabel(item.origin)} → {airportLabel(item.destination)}
                  </div>
                  <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
                    航司：{item.airline || "N/A"}
                  </div>
                  <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
                    中转：{item.transfers === 0 ? "直飞" : item.transfers ?? "N/A"}
                  </div>
                  <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
                    总时长：{formatDuration(item.duration)}
                  </div>
                  <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
                    出发日期：{item.departure_at?.slice(0, 10) || "N/A"}
                  </div>
                  <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
                    出发机场：{airportLabel(item.origin_airport || item.origin)}
                  </div>
                  <div style={{ color: "var(--text-muted)" }}>
                    到达机场：{airportLabel(item.destination_airport || item.destination)}
                  </div>
                </div>

                <div style={{ minWidth: 220, textAlign: "right" }}>
                  <div style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 8 }}>
                    价格
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 800, marginBottom: 10 }}>
                    {formatPrice(item.price, item.currency)}
                  </div>

                  {item.link ? (
                    <a
                      href={`https://www.aviasales.com${item.link}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: "inline-block",
                        background: "var(--button-bg)",
                        color: "var(--button-text)",
                        textDecoration: "none",
                        borderRadius: 10,
                        padding: "10px 14px",
                        fontWeight: 600,
                      }}
                    >
                      查看链接
                    </a>
                  ) : (
                    <div style={{ color: "var(--text-muted)" }}>无链接</div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>}
      </div>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: 12,
  border: "1px solid var(--border)",
  background: "var(--card-bg)",
  color: "var(--text)",
  fontSize: 15,
  outline: "none",
  caretColor: "var(--text)",
  boxSizing: "border-box",
};

const secondaryButtonStyle: React.CSSProperties = {
  background: "var(--chip-bg)",
  color: "var(--chip-text)",
  border: "none",
  borderRadius: 12,
  padding: "10px 16px",
  cursor: "pointer",
  fontSize: 14,
  fontWeight: 600,
};

const globalSpinStyle = `
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
`;

const themeCss = `
:root {
  color-scheme: light;
  --page-bg: #f8fafc;
  --text: #0f172a;
  --text-muted: #475569;
  --card-bg: #ffffff;
  --card-bg-soft: #f8fafc;
  --border: #cbd5e1;
  --button-bg: #0f172a;
  --button-text: #ffffff;
  --chip-bg: #e2e8f0;
  --chip-text: #0f172a;
  --summary-bg: #ffffff;
  --shadow: 0 2px 12px rgba(0,0,0,0.06);
  --loading-bg: #eff6ff;
  --loading-border: #93c5fd;
  --loading-text: #1d4ed8;
  --error-bg: #fef2f2;
  --error-border: #fecaca;
  --error-text: #991b1b;
  --error-text-soft: #7f1d1d;
  --warning-bg: #fff7ed;
  --warning-border: #fdba74;
  --warning-text: #9a3412;
  --recommend-bg: linear-gradient(135deg, #f0fdf4 0%, #ecfeff 100%);
  --recommend-border: #a7f3d0;
  --recommend-label: #065f46;
  --recommend-text: #134e4a;
}

@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --page-bg: #020617;
    --text: #e5e7eb;
    --text-muted: #cbd5e1;
    --card-bg: #0f172a;
    --card-bg-soft: #111827;
    --border: #334155;
    --button-bg: #e2e8f0;
    --button-text: #0f172a;
    --chip-bg: #1e293b;
    --chip-text: #e5e7eb;
    --summary-bg: #0f172a;
    --shadow: 0 2px 18px rgba(0,0,0,0.35);
    --loading-bg: #082f49;
    --loading-border: #0369a1;
    --loading-text: #e0f2fe;
    --error-bg: #450a0a;
    --error-border: #7f1d1d;
    --error-text: #fecaca;
    --error-text-soft: #fecaca;
    --warning-bg: #451a03;
    --warning-border: #92400e;
    --warning-text: #fdba74;
    --recommend-bg: linear-gradient(135deg, #052e16 0%, #083344 100%);
    --recommend-border: #14532d;
    --recommend-label: #86efac;
    --recommend-text: #ccfbf1;
  }
}


input,
select,
textarea,
button {
  font: inherit;
}

input::placeholder {
  color: var(--text-muted);
  opacity: 0.7;
}

input[type="checkbox"] {
  accent-color: var(--button-bg);
}

input:focus,
select:focus,
textarea:focus {
  border-color: var(--button-bg);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--button-bg) 18%, transparent);
}

@media (prefers-color-scheme: dark) {
  input::placeholder {
    color: #94a3b8;
    opacity: 0.9;
  }
}
`;