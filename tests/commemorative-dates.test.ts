import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  commemorativeNotificationKey,
  getUpcomingCommemorativeEvents,
  type CustomCommemorativeDate,
} from "../src/lib/commemorativeDates.ts";

const migration = readFileSync(
  new URL(
    "../supabase/migrations/20261222110000_commemorative_date_reminders.sql",
    import.meta.url,
  ),
  "utf8",
);
const dashboard = readFileSync(new URL("../src/routes/painel.index.tsx", import.meta.url), "utf8");
const datesRoute = readFileSync(
  new URL("../src/routes/painel.datas-comemorativas.tsx", import.meta.url),
  "utf8",
);
const pushNotifications = readFileSync(
  new URL("../src/lib/pushNotifications.ts", import.meta.url),
  "utf8",
);

function byHoliday(events: ReturnType<typeof getUpcomingCommemorativeEvents>, key: string) {
  return events.find((event) => event.key === key);
}

test("Brazilian special dates calculate movable dates and annual commercial dates correctly", () => {
  const events = getUpcomingCommemorativeEvents([], new Date("2026-01-01T12:00:00"));
  assert.equal(byHoliday(events, "carnival")?.occurrenceDate, "2026-02-17");
  assert.equal(byHoliday(events, "goodFriday")?.occurrenceDate, "2026-04-03");
  assert.equal(byHoliday(events, "easter")?.occurrenceDate, "2026-04-05");
  assert.equal(byHoliday(events, "mothersDay")?.occurrenceDate, "2026-05-10");
  assert.equal(byHoliday(events, "fathersDay")?.occurrenceDate, "2026-08-09");
  assert.equal(byHoliday(events, "blackFriday")?.occurrenceDate, "2026-11-27");
  assert.equal(byHoliday(events, "christmas")?.occurrenceDate, "2026-12-25");
});

test("custom one-time and annual dates notify only inside their configured lead time", () => {
  const customDates: CustomCommemorativeDate[] = [
    {
      id: "birthday",
      title: "Aniversário da loja",
      event_date: "2026-05-10",
      repeat_yearly: true,
      remind_days_before: 14,
    },
    {
      id: "holiday",
      title: "Feriado local",
      event_date: "2026-04-05",
      repeat_yearly: false,
      remind_days_before: 2,
    },
    {
      id: "past",
      title: "Evento passado",
      event_date: "2025-01-01",
      repeat_yearly: false,
      remind_days_before: 30,
    },
  ];
  const events = getUpcomingCommemorativeEvents(customDates, new Date("2026-04-03T12:00:00"));
  const birthday = events.find((event) => event.id === "custom-birthday");
  const holiday = events.find((event) => event.id === "custom-holiday");

  assert.equal(birthday?.occurrenceDate, "2026-05-10");
  assert.equal(birthday?.reminderDue, false);
  assert.equal(holiday?.daysUntil, 2);
  assert.equal(holiday?.reminderDue, true);
  assert.equal(
    events.some((event) => event.id === "custom-past"),
    false,
  );
});

test("leap-day annual reminders remain valid in non-leap years and notification keys are occurrence-specific", () => {
  const [birthday] = getUpcomingCommemorativeEvents(
    [
      {
        id: "leap",
        title: "Aniversário",
        event_date: "2000-02-29",
        repeat_yearly: true,
        remind_days_before: 7,
      },
    ],
    new Date("2026-01-01T12:00:00"),
  ).filter((event) => event.id === "custom-leap");

  assert.equal(birthday?.occurrenceDate, "2026-02-28");
  assert.equal(
    commemorativeNotificationKey("catalog-1", birthday!),
    "vc_commemorative_notice:catalog-1:custom-leap:2026-02-28",
  );
});

test("date reminders persist per catalog with owner-only RLS and no email path", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.catalog_date_reminders/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.equal((migration.match(/c\.user_id = auth\.uid\(\)/g) ?? []).length, 5);
  assert.match(migration, /REVOKE ALL ON public\.catalog_date_reminders FROM anon/);
  assert.match(datesRoute, /enableSellerPush\(catalog\.id, user\.id\)/);
  assert.match(datesRoute, /repeat_yearly/);
  assert.match(dashboard, /showSystemNotification\(/);
  assert.match(pushNotifications, /tag: input\.tag/);
  assert.doesNotMatch(datesRoute, /Brevo|sendEmail|email/);
});

test("commemorative date toast can be dismissed", () => {
  assert.match(
    dashboard,
    /toast\(title,\s*\{\s*description:\s*body,\s*duration:\s*12_000,\s*closeButton:\s*true/,
  );
});
