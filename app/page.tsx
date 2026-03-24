"use client";

import { useMemo, useState } from "react";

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

const CHINA_MAIN_AIRPORTS = ["SHA", "PVG", "PEK", "CAN", "SZX", "HGH", "NKG", "WUH", "XIY", "XMN"];
const US_WEST_COAST = ["LAX", "SFO", "SEA", "SAN", "LAS", "SJC"];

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

  const [results, setResults] = useState<SearchResult[]>([]);
  const [totalRoutesChecked, setTotalRoutesChecked] = useState(0);
  const [totalMonthCombosChecked, setTotalMonthCombosChecked] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const overallCheapest = useMemo(() => {
    if (!results.length) return null;
    return [...results].sort((a, b) => a.price - b.price)[0];
  }, [results]);

  async function runSearch() {
    setLoading(true);
    setError("");
    setResults([]);
    setTotalRoutesChecked(0);
    setTotalMonthCombosChecked(0);

    try {
      const origins = parseCodes(originsText);
      const destinations = parseCodes(destinationsText);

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
          direct: false,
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
      setError(e.message || "搜索失败");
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
    <main style={{ minHeight: "100vh", background: "#f8fafc", padding: 32 }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <h1 style={{ fontSize: 36, fontWeight: 700, marginBottom: 8 }}>
          单程最低票价搜索
        </h1>
        <p style={{ color: "#475569", marginBottom: 24 }}>
          给定出发范围、目的地范围和单程时间段，自动排序最便宜航班。
        </p>

        <div
          style={{
            background: "#fff",
            borderRadius: 16,
            padding: 20,
            boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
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
              background: "#0f172a",
              color: "#fff",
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
              background: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#991b1b",
              borderRadius: 12,
              padding: 16,
              marginBottom: 24,
            }}
          >
            {error}
          </div>
        )}

        {overallCheapest && (
          <div
            style={{
              background: "#ecfeff",
              border: "1px solid #a5f3fc",
              borderRadius: 16,
              padding: 20,
              marginBottom: 24,
            }}
          >
            <div style={{ fontSize: 14, color: "#155e75", marginBottom: 8 }}>
              当前最便宜结果
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 6 }}>
              {airportLabel(overallCheapest.origin)} → {airportLabel(overallCheapest.destination)}
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>
              {formatPrice(overallCheapest.price, overallCheapest.currency)}
            </div>
            <div style={{ color: "#334155" }}>
              航司：{overallCheapest.airline || "N/A"} ｜ 出发日期：
              {overallCheapest.departure_at?.slice(0, 10) || "N/A"}
            </div>
          </div>
        )}

        <div
          style={{
            background: "#fff",
            borderRadius: 16,
            padding: 20,
            boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
            marginBottom: 24,
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
            搜索摘要
          </div>
          <div style={{ color: "#334155", marginBottom: 6 }}>
            航线组合数：{totalRoutesChecked}
          </div>
          <div style={{ color: "#334155" }}>
            月份组合数：{totalMonthCombosChecked}
          </div>
        </div>

        <div style={{ marginBottom: 16, fontWeight: 700, fontSize: 20 }}>
          全部结果（按价格升序，{results.length} 条）
        </div>

        <div style={{ display: "grid", gap: 16 }}>
          {results.map((item, index) => (
            <div
              key={index}
              style={{
                background: "#fff",
                borderRadius: 16,
                padding: 20,
                boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 14, color: "#64748b", marginBottom: 6 }}>
                    第 {index + 1} 条
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>
                    {airportLabel(item.origin)} → {airportLabel(item.destination)}
                  </div>
                  <div style={{ color: "#334155", marginBottom: 6 }}>
                    航司：{item.airline || "N/A"}
                  </div>
                  <div style={{ color: "#334155", marginBottom: 6 }}>
                    中转：{item.transfers === 0 ? "直飞" : item.transfers ?? "N/A"}
                  </div>
                  <div style={{ color: "#334155", marginBottom: 6 }}>
                    总时长：{formatDuration(item.duration)}
                  </div>
                  <div style={{ color: "#334155", marginBottom: 6 }}>
                    出发日期：{item.departure_at?.slice(0, 10) || "N/A"}
                  </div>
                  <div style={{ color: "#334155", marginBottom: 6 }}>
                    出发机场：{airportLabel(item.origin_airport || item.origin)}
                  </div>
                  <div style={{ color: "#334155" }}>
                    到达机场：{airportLabel(item.destination_airport || item.destination)}
                  </div>
                </div>

                <div style={{ minWidth: 220, textAlign: "right" }}>
                  <div style={{ fontSize: 14, color: "#64748b", marginBottom: 8 }}>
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
                        background: "#0f172a",
                        color: "#fff",
                        textDecoration: "none",
                        borderRadius: 10,
                        padding: "10px 14px",
                        fontWeight: 600,
                      }}
                    >
                      查看链接
                    </a>
                  ) : (
                    <div style={{ color: "#64748b" }}>无链接</div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: 12,
  border: "1px solid #cbd5e1",
  fontSize: 15,
  outline: "none",
  boxSizing: "border-box",
};

const secondaryButtonStyle: React.CSSProperties = {
  background: "#e2e8f0",
  color: "#0f172a",
  border: "none",
  borderRadius: 12,
  padding: "10px 16px",
  cursor: "pointer",
  fontSize: 14,
  fontWeight: 600,
};