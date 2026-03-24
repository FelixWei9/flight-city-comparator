import { NextRequest, NextResponse } from "next/server";

type TPItem = {
  origin: string;
  destination: string;
  origin_airport?: string;
  destination_airport?: string;
  price: number;
  airline?: string;
  departure_at?: string;
  return_at?: string;
  transfers?: number;
  return_transfers?: number;
  duration?: number;
  link?: string;
};

type ResultItem = {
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

function monthListBetween(startDate: string, endDate: string) {
  const start = new Date(startDate + "T00:00:00");
  const end = new Date(endDate + "T00:00:00");

  const months: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);

  while (cursor <= end) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    months.push(`${y}-${m}`);
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months;
}

function isDateInRange(dateStr: string | undefined, start: string, end: string) {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  return d >= start && d <= end;
}

async function fetchOneRoute(params: {
  token: string;
  origin: string;
  destination: string;
  departureMonth: string;
  direct: boolean;
  limit: number;
  currency: string;
  market: string;
}): Promise<ResultItem[]> {
  const searchParams = new URLSearchParams({
    origin: params.origin,
    destination: params.destination,
    departure_at: params.departureMonth,
    one_way: "true",
    direct: String(params.direct),
    limit: String(params.limit),
    page: "1",
    sorting: "price",
    currency: params.currency,
    market: params.market,
  });

  const url = `https://api.travelpayouts.com/aviasales/v3/prices_for_dates?${searchParams.toString()}`;

  const response = await fetch(url, {
    headers: {
      "X-Access-Token": params.token,
      "Accept-Encoding": "gzip, deflate",
    },
    cache: "no-store",
  });

  const json = await response.json();

  if (!response.ok || !json.success) {
    return [];
  }

  const rawData = Array.isArray(json.data)
    ? json.data
    : Object.values(json.data || {});

  return (rawData as TPItem[])
    .filter((item) => typeof item.price === "number")
    .map((item) => ({
      origin: item.origin,
      destination: item.destination,
      origin_airport: item.origin_airport,
      destination_airport: item.destination_airport,
      price: item.price,
      currency: params.currency,
      airline: item.airline,
      departure_at: item.departure_at,
      transfers: item.transfers,
      duration: item.duration,
      link: item.link,
    }));
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const token = process.env.TRAVELPAYOUTS_TOKEN;
    if (!token) {
      return NextResponse.json(
        { error: "缺少 TRAVELPAYOUTS_TOKEN，请检查 .env.local" },
        { status: 500 }
      );
    }

    const origins: string[] = Array.isArray(body.origins) ? body.origins : [];
    const destinations: string[] = Array.isArray(body.destinations) ? body.destinations : [];

    const departureStart = body.departureStart;
    const departureEnd = body.departureEnd;

    const direct = body.direct ?? false;
    const limit = body.limit ?? 20;
    const currency = body.currency || "usd";
    const market = body.market || "us";

    if (!origins.length || !destinations.length || !departureStart || !departureEnd) {
      return NextResponse.json(
        { error: "origins、destinations、departureStart、departureEnd 不能为空" },
        { status: 400 }
      );
    }

    const departureMonths = monthListBetween(departureStart, departureEnd);

    const tasks: Promise<ResultItem[]>[] = [];

    for (const origin of origins) {
      for (const destination of destinations) {
        for (const depMonth of departureMonths) {
          tasks.push(
            fetchOneRoute({
              token,
              origin,
              destination,
              departureMonth: depMonth,
              direct,
              limit,
              currency,
              market,
            })
          );
        }
      }
    }

    const allGroups = await Promise.all(tasks);
    const allResults = allGroups.flat();

    const filtered = allResults.filter((item) =>
      isDateInRange(item.departure_at, departureStart, departureEnd)
    );

    const dedupedMap = new Map<string, ResultItem>();

    for (const item of filtered) {
      const key = [
        item.origin,
        item.destination,
        item.price,
        item.airline || "",
        item.departure_at || "",
      ].join("|");

      if (!dedupedMap.has(key)) {
        dedupedMap.set(key, item);
      }
    }

    const results = [...dedupedMap.values()].sort((a, b) => a.price - b.price);

    return NextResponse.json({
      results,
      totalRoutesChecked: origins.length * destinations.length,
      totalMonthCombosChecked: departureMonths.length,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "后端接口异常",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}