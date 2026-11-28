"use client";

import { Check, LocateFixed, MapPin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { ErrorNote, SectionLabel, buttonStyles, inputStyles } from "@/components/ui";
import { safeFetch, sendJson } from "@/lib/safe-fetch";
import type { WeatherLocation } from "@/lib/types";
import { cn } from "@/lib/utils";

type Place = { name: string; detail: string; latitude: number; longitude: number };

/** Choose where the Today view's weather is for: this phone's location (once) or a searched place. */
export function WeatherLocationPicker({ current }: { current: WeatherLocation }) {
  const router = useRouter();
  const { messages } = useLanguage();
  const text = messages.weather;
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const term = query.trim();

    if (term.length < 2) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      const response = await safeFetch(`/api/weather/search?q=${encodeURIComponent(term)}`);
      setSearching(false);

      if (!response.ok) {
        setError(response.status === 503 ? messages.common.networkError : text.searchError);
        return;
      }

      setError("");
      setPlaces(((await response.json()) as { places: Place[] }).places);
    }, 400);

    return () => window.clearTimeout(timer);
  }, [query, messages.common.networkError, text.searchError]);

  async function choose(place: { name: string; latitude: number; longitude: number }) {
    setError("");
    const ok = await sendJson("/api/weather/location", "PUT", place);

    if (!ok) {
      setError(text.saveError);
      return;
    }

    router.push("/mine");
    router.refresh();
  }

  function useCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setError(text.locateUnavailable);
      return;
    }

    setError("");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        void choose({
          name: text.myLocation,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (failure) => {
        setLocating(false);
        setError(failure.code === failure.PERMISSION_DENIED ? text.locateDenied : text.locateUnavailable);
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 },
    );
  }

  return (
    <div>
      <div className="mt-4 flex items-center gap-3 rounded-3xl border border-line bg-surface px-4 py-3.5">
        <MapPin className="h-5 w-5 shrink-0 text-ink-2" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{current.name}</p>
          <p className="text-xs text-ink-2 tabular-nums">
            {current.isDefault ? text.defaultPlace : `${current.latitude.toFixed(2)}, ${current.longitude.toFixed(2)}`}
          </p>
        </div>
      </div>

      <button type="button" onClick={useCurrentLocation} disabled={locating} className={cn(buttonStyles.primary, "mt-4 w-full")}>
        <LocateFixed className="h-4 w-4" />
        {locating ? text.locating : text.useCurrent}
      </button>
      <p className="mt-2 px-1 text-xs leading-5 text-ink-2">{text.privacy}</p>

      <SectionLabel>{text.searchLabel}</SectionLabel>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            if (event.target.value.trim().length < 2) setPlaces([]);
          }}
          placeholder={text.searchPlaceholder}
          aria-label={text.searchLabel}
          className={cn(inputStyles, "pl-10")}
          type="search"
          enterKeyHint="search"
        />
      </label>

      {error ? (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}

      {query.trim().length >= 2 ? (
        <div className="mt-3 rounded-3xl border border-line bg-surface">
          {places.length === 0 ? (
            <p className="px-4 py-4 text-sm text-ink-2">{searching ? text.searching : text.noResults}</p>
          ) : (
            places.map((place, index) => {
              const selected =
                !current.isDefault && place.latitude === current.latitude && place.longitude === current.longitude;

              return (
                <button
                  key={`${place.latitude},${place.longitude},${index}`}
                  type="button"
                  onClick={() => choose(place)}
                  className={cn("flex w-full items-center gap-3 px-4 py-3 text-left", index > 0 && "border-t border-line")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{place.name}</span>
                    <span className="block truncate text-xs text-ink-2">{place.detail}</span>
                  </span>
                  {selected ? <Check className="h-4 w-4 text-accent" /> : null}
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
