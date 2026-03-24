import asyncio
import json
import re
import sys
from dataclasses import dataclass, asdict
from typing import List, Optional
from urllib.parse import quote

from playwright.async_api import async_playwright


@dataclass
class FlightRow:
    origin: str
    destination: str
    depart_date: str
    return_date: Optional[str]
    trip_type: str
    price: Optional[int]
    currency: str
    airline: Optional[str]
    duration_minutes: Optional[int]
    stops: Optional[int]
    raw_text: str


def parse_price(text: str):
    patterns = [
        (r"CNY\s*([\d,]+)", "CNY"),
        (r"¥\s*([\d,]+)", "CNY"),
        (r"\$\s*([\d,]+)", "USD"),
    ]
    for pattern, currency in patterns:
        m = re.search(pattern, text)
        if m:
            return int(m.group(1).replace(",", "")), currency
    return None, "CNY"


def parse_stops(text: str):
    low = text.lower()
    if "nonstop" in low or "non-stop" in low:
        return 0
    m = re.search(r"(\d+)\s+stop", low)
    if m:
        return int(m.group(1))
    return None


def parse_duration_minutes(text: str):
    m = re.search(r"(\d+)\s*h(?:\s*(\d+)\s*m)?", text.lower())
    if not m:
        return None
    hours = int(m.group(1))
    minutes = int(m.group(2) or 0)
    return hours * 60 + minutes


def extract_airline(text: str):
    airlines = [
        "United",
        "Delta",
        "American",
        "Air China",
        "China Eastern",
        "China Southern",
        "EVA Air",
        "ANA",
        "Korean Air",
        "Asiana",
        "Cathay Pacific",
        "Japan Airlines",
        "Alaska",
        "Air Canada",
        "Hainan",
    ]
    for name in airlines:
        if name.lower() in text.lower():
            return name
    return None


def build_google_flights_url(origin: str, destination: str, depart_date: str, return_date: Optional[str]):
    base = "https://www.google.com/travel/flights"
    q = f"Flights from {origin} to {destination} on {depart_date}"
    if return_date:
        q += f" returning {return_date}"
    return f"{base}?hl=en&gl=US&q={quote(q)}"


async def scrape_one(origin: str, destination: str, depart_date: str, return_date: Optional[str]):
    url = build_google_flights_url(origin, destination, depart_date, return_date)

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            headless=True
        )
        page = await browser.new_page()

        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=60000)
            await page.wait_for_timeout(5000)

            text = await page.inner_text("body")
            lines = [line.strip() for line in text.splitlines() if line.strip()]

            # 把文本合并成较大的块，再从里面找价格片段
            whole_text = " ".join(lines)
            chunks = re.split(r"(?=(?:CNY\s*[\d,]+|¥\s*[\d,]+|\$\s*[\d,]+))", whole_text)

            rows: List[FlightRow] = []
            seen = set()

            for chunk in chunks:
                chunk = " ".join(chunk.split())
                if len(chunk) < 40:
                    continue

                price, currency = parse_price(chunk)
                if price is None:
                    continue

                airline = extract_airline(chunk)
                stops = parse_stops(chunk)
                duration_minutes = parse_duration_minutes(chunk)

                key = (price, airline, stops, duration_minutes)
                if key in seen:
                    continue
                seen.add(key)

                rows.append(
                    FlightRow(
                        origin=origin,
                        destination=destination,
                        depart_date=depart_date,
                        return_date=return_date,
                        trip_type="roundtrip" if return_date else "oneway",
                        price=price,
                        currency=currency,
                        airline=airline,
                        duration_minutes=duration_minutes,
                        stops=stops,
                        raw_text=chunk[:800],
                    )
                )

            rows.sort(key=lambda r: (r.price is None, r.price or 10**9))
            return rows[:12]

        finally:
            await browser.close()


async def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing payload"}))
        return

    payload = json.loads(sys.argv[1])

    origin = payload.get("origin", "Shanghai")
    destination = payload.get("destination", "Los Angeles")
    depart_date = payload.get("departDate", "")
    return_date = payload.get("returnDate")

    rows = await scrape_one(origin, destination, depart_date, return_date)
    print(json.dumps({"results": [asdict(r) for r in rows]}, ensure_ascii=False))


if __name__ == "__main__":
    asyncio.run(main())