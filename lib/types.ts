export type FlightSearchRequest = {
  departDate: string;
  returnDate?: string;
  tripType: "oneway" | "roundtrip";
  searchMode: "cheapest" | "balanced" | "fastest";
  allowStops: boolean;
  baggageOnly: boolean;
  maxBudget?: number;
  selectedOrigins: string[];
  selectedDests: string[];
};

export type SearchResult = {
  origin: string;
  destination: string;
  price?: number;
  currency: string;
  airline?: string;
  duration_minutes?: number;
  stops?: number;
  raw_text: string;
};