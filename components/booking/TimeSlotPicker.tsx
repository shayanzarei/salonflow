"use client";

import type { BookingSection } from "@/lib/i18n/catalog/booking";
import {
  addMonthsYmd,
  compareYmd,
  formatYmd,
  monthGridYmd,
  parseYmd,
  wallClockToUtc,
} from "@/lib/timezone";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface TimeSlot {
  value: string;
  label: string;
  period: "morning" | "afternoon" | "evening";
  available: boolean;
  reason?: "booked" | "past";
}

export default function TimeSlotPicker({
  service,
  staff,
  brand,
  picker,
  localeTag,
  salonZone,
  salonTodayYmd,
  conflictNotice,
}: {
  service: string;
  staff: string;
  brand: string;
  picker: BookingSection["timePicker"];
  localeTag: string;
  /** Salon IANA zone — all calendar math / labels use this, never the browser. */
  salonZone: string;
  /** YYYY-MM-DD for "today" in the salon zone (from the server). */
  salonTodayYmd: string;
  /** Optional banner when redirected here after a 409 conflict. */
  conflictNotice?: string | null;
}) {
  const router = useRouter();
  const todayParts = parseYmd(salonTodayYmd);
  const initialMonth = formatYmd(todayParts.year, todayParts.month, 1);

  const [currentMonthYmd, setCurrentMonthYmd] = useState(initialMonth);
  const [selectedDateYmd, setSelectedDateYmd] = useState(salonTodayYmd);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchSlots() {
      setLoadingSlots(true);
      setSlotsError(false);
      setSelectedTime(null);
      setSlots([]);

      try {
        const res = await fetch(
          `/api/availability?serviceId=${service}&staffId=${staff}&date=${selectedDateYmd}`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (!res.ok) throw new Error("Request failed");
        const data = (await res.json()) as {
          slots: {
            isoTime: string;
            label: string;
            period: string;
            available: boolean;
            reason?: "booked" | "past";
          }[];
        };
        setSlots(
          data.slots.map((s) => ({
            value: s.isoTime,
            label: s.label,
            period: s.period as TimeSlot["period"],
            available: s.available,
            reason: s.reason,
          }))
        );
      } catch (e) {
        if ((e as Error).name !== "AbortError") setSlotsError(true);
      } finally {
        setLoadingSlots(false);
      }
    }

    fetchSlots();
    return () => controller.abort();
  }, [selectedDateYmd, service, staff]);

  const calendarDays = monthGridYmd(currentMonthYmd, salonZone);
  const { year, month } = parseYmd(currentMonthYmd);

  const morning = slots.filter((s) => s.period === "morning");
  const afternoon = slots.filter((s) => s.period === "afternoon");
  const evening = slots.filter((s) => s.period === "evening");

  const monthLabel = new Intl.DateTimeFormat(localeTag, {
    timeZone: salonZone,
    month: "long",
    year: "numeric",
  }).format(wallClockToUtc(formatYmd(year, month, 15), "12:00", salonZone));

  const selectedDateLabel = new Intl.DateTimeFormat(localeTag, {
    timeZone: salonZone,
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(wallClockToUtc(selectedDateYmd, "12:00", salonZone));

  function isToday(ymd: string) {
    return ymd === salonTodayYmd;
  }
  function isSelected(ymd: string) {
    return ymd === selectedDateYmd;
  }
  function isPast(ymd: string) {
    return compareYmd(ymd, salonTodayYmd) < 0;
  }

  function selectDate(ymd: string) {
    setSelectedDateYmd(ymd);
    setSelectedTime(null);
  }

  function handleContinue() {
    if (!selectedTime) return;
    router.push(
      `/book/confirm?service=${service}&staff=${staff}&time=${selectedTime}`
    );
  }

  return (
    <div className="min-w-0">
      {conflictNotice ? (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
        >
          {conflictNotice}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start lg:gap-6">
        {/* Calendar */}
        <div className="rounded-[20px] border border-ink-100 bg-white p-4 sm:p-6 md:p-7">
          <h3
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: "#111",
              margin: "0 0 20px",
            }}
          >
            {picker.selectDate}
          </h3>

          {/* Month nav */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 20,
            }}
          >
            <button
              type="button"
              onClick={() =>
                setCurrentMonthYmd(addMonthsYmd(currentMonthYmd, -1))
              }
              style={{
                width: 32,
                height: 32,
                borderRadius: "50%",
                border: "1px solid #e5e7eb",
                background: "white",
                cursor: "pointer",
                fontSize: 16,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ‹
            </button>
            <span style={{ fontSize: 15, fontWeight: 600, color: "#111" }}>
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() =>
                setCurrentMonthYmd(addMonthsYmd(currentMonthYmd, 1))
              }
              style={{
                width: 32,
                height: 32,
                borderRadius: "50%",
                border: "1px solid #e5e7eb",
                background: "white",
                cursor: "pointer",
                fontSize: 16,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ›
            </button>
          </div>

          {/* Day labels */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              marginBottom: 8,
            }}
          >
            {picker.weekdayShort.map((d) => (
              <div
                key={d}
                style={{
                  textAlign: "center",
                  fontSize: 12,
                  color: "#aaa",
                  fontWeight: 500,
                  padding: "4px 0",
                }}
              >
                {d}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 4,
            }}
          >
            {calendarDays.map((ymd, i) => (
              <div key={i} style={{ textAlign: "center" }}>
                {ymd ? (
                  <button
                    type="button"
                    onClick={() => !isPast(ymd) && selectDate(ymd)}
                    style={{
                      width: "100%",
                      aspectRatio: "1",
                      borderRadius: "50%",
                      border: "none",
                      background: isSelected(ymd)
                        ? brand
                        : isToday(ymd)
                          ? `${brand}15`
                          : "transparent",
                      color: isSelected(ymd)
                        ? "white"
                        : isPast(ymd)
                          ? "#ddd"
                          : isToday(ymd)
                            ? brand
                            : "#333",
                      fontSize: 13,
                      fontWeight: isSelected(ymd) || isToday(ymd) ? 600 : 400,
                      cursor: isPast(ymd) ? "not-allowed" : "pointer",
                      padding: "6px 0",
                    }}
                  >
                    {parseYmd(ymd).day}
                  </button>
                ) : (
                  <div />
                )}
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-ink-100 pt-4">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: brand,
                }}
              />
              <span style={{ fontSize: 12, color: "#888" }}>
                {picker.legendSelected}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: `${brand}15`,
                  border: `1px solid ${brand}`,
                }}
              />
              <span style={{ fontSize: 12, color: "#888" }}>
                {picker.legendToday}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: "#FAFAFA",
                  border: "1px solid #F3F4F6",
                }}
              />
              <span style={{ fontSize: 12, color: "#888" }}>
                {picker.legendUnavailable}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: "#FEF3C7",
                  border: "1px solid #FDE68A",
                }}
              />
              <span style={{ fontSize: 12, color: "#888" }}>
                {picker.legendBooked}
              </span>
            </div>
          </div>
        </div>

        {/* Time slots */}
        <div className="rounded-[20px] border border-ink-100 bg-white p-4 sm:p-6 md:p-7">
          <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h3
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: "#111",
                margin: 0,
              }}
            >
              {picker.availableTimes}
            </h3>
            <span
              className="text-sm font-medium sm:text-[13px]"
              style={{ color: brand }}
            >
              {selectedDateLabel}
            </span>
          </div>

          {loadingSlots && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                padding: "40px 0",
                gap: 12,
              }}
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                style={{ animation: "spin 0.8s linear infinite" }}
              >
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="#e5e7eb"
                  strokeWidth="3"
                />
                <path
                  d="M12 2a10 10 0 0 1 10 10"
                  stroke={brand}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
              <p style={{ fontSize: 13, color: "#aaa", margin: 0 }}>
                {picker.loadingAvailability}
              </p>
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          )}

          {!loadingSlots && slotsError && (
            <div
              style={{
                textAlign: "center",
                padding: "40px 0",
                color: "#EF4444",
                fontSize: 14,
              }}
            >
              {picker.loadError}
            </div>
          )}

          {!loadingSlots && !slotsError && slots.length === 0 && (
            <div
              style={{
                textAlign: "center",
                padding: "40px 0",
                color: "#aaa",
                fontSize: 14,
              }}
            >
              {picker.noSlots}
            </div>
          )}

          {!loadingSlots && !slotsError && slots.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {[
                { label: picker.morning, slots: morning },
                { label: picker.afternoon, slots: afternoon },
                { label: picker.evening, slots: evening },
              ]
                .filter((g) => g.slots.length > 0)
                .map((group) => (
                  <div key={group.label}>
                    <p
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#aaa",
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                        margin: "0 0 10px",
                      }}
                    >
                      {group.label}
                    </p>
                    <div className="grid grid-cols-3 gap-2 md:grid-cols-4">
                      {group.slots.map((slot) => {
                        const isSlotSelected = selectedTime === slot.value;
                        const isBooked =
                          !slot.available && slot.reason === "booked";
                        const isPastSlot =
                          !slot.available && slot.reason === "past";
                        const isDisabled = !slot.available;

                        return (
                          <button
                            type="button"
                            key={slot.value}
                            disabled={isDisabled}
                            onClick={() =>
                              slot.available && setSelectedTime(slot.value)
                            }
                            title={
                              isBooked
                                ? picker.titleBooked
                                : isPastSlot
                                  ? picker.titlePast
                                  : undefined
                            }
                            className="relative min-h-11 rounded-[10px] px-1 py-2.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current sm:text-[13px]"
                            style={{
                              border: isSlotSelected
                                ? `2px solid ${brand}`
                                : isDisabled
                                  ? "1px solid #F3F4F6"
                                  : "1px solid #e5e7eb",
                              background: isSlotSelected
                                ? `${brand}10`
                                : isDisabled
                                  ? "#FAFAFA"
                                  : "white",
                              color: isSlotSelected
                                ? brand
                                : isDisabled
                                  ? "#C4C4C4"
                                  : "#333",
                              cursor: isDisabled ? "not-allowed" : "pointer",
                              fontWeight: isSlotSelected ? 600 : 400,
                              transition: "all 0.1s",
                              textDecoration: isDisabled
                                ? "line-through"
                                : "none",
                            }}
                          >
                            {slot.label}
                            {isBooked && (
                              <span
                                style={{
                                  display: "block",
                                  fontSize: 9,
                                  fontWeight: 600,
                                  color: "#E5A300",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.04em",
                                  textDecoration: "none",
                                  lineHeight: 1,
                                  marginTop: 2,
                                }}
                              >
                                {picker.bookedBadge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 px-1 text-center sm:mt-10">
        <button
          type="button"
          onClick={handleContinue}
          disabled={!selectedTime}
          className="w-full max-w-md rounded-full px-6 py-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed sm:inline-block sm:w-auto sm:min-w-[280px] sm:px-10 sm:text-[15px]"
          style={{
            background: selectedTime ? brand : "#e5e7eb",
            color: selectedTime ? "white" : "#aaa",
            border: "none",
            cursor: selectedTime ? "pointer" : "not-allowed",
          }}
        >
          {picker.continueCta}
        </button>
      </div>
    </div>
  );
}
