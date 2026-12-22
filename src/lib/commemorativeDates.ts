export type CommemorativeHolidayKey =
  | "newYear"
  | "carnival"
  | "goodFriday"
  | "womensDay"
  | "consumerDay"
  | "easter"
  | "mothersDay"
  | "valentinesDay"
  | "saoJoao"
  | "fathersDay"
  | "independenceDay"
  | "clientDay"
  | "childrensDay"
  | "teachersDay"
  | "blackFriday"
  | "christmas";

export type CustomCommemorativeDate = {
  id: string;
  title: string;
  event_date: string;
  repeat_yearly: boolean;
  remind_days_before: number;
};

export type UpcomingCommemorativeEvent = {
  id: string;
  source: "builtin" | "custom";
  key?: CommemorativeHolidayKey;
  title?: string;
  occurrenceDate: string;
  daysUntil: number;
  remindDaysBefore: number;
  reminderDue: boolean;
  repeatYearly: boolean;
};

type DateParts = { year: number; month: number; day: number };
type HolidayDefinition = {
  key: CommemorativeHolidayKey;
  dateForYear: (year: number) => DateParts;
};

function isoDate(parts: DateParts): string {
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function fromUtcDate(date: Date): DateParts {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function fixedDate(month: number, day: number) {
  return (year: number): DateParts => ({ year, month, day });
}

function addDays(parts: DateParts, amount: number): DateParts {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + amount));
  return fromUtcDate(date);
}

/** Meeus/Jones/Butcher Gregorian Easter algorithm. */
function easterSunday(year: number): DateParts {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

function easterRelative(days: number) {
  return (year: number) => addDays(easterSunday(year), days);
}

function nthWeekdayOfMonth(year: number, month: number, weekday: number, nth: number): DateParts {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const day = 1 + ((weekday - firstWeekday + 7) % 7) + (nth - 1) * 7;
  return { year, month, day };
}

function blackFriday(year: number): DateParts {
  const thanksgiving = nthWeekdayOfMonth(year, 11, 4, 4);
  return addDays(thanksgiving, 1);
}

const BRAZILIAN_HOLIDAYS: HolidayDefinition[] = [
  { key: "newYear", dateForYear: fixedDate(1, 1) },
  { key: "carnival", dateForYear: easterRelative(-47) },
  { key: "goodFriday", dateForYear: easterRelative(-2) },
  { key: "womensDay", dateForYear: fixedDate(3, 8) },
  { key: "consumerDay", dateForYear: fixedDate(3, 15) },
  { key: "easter", dateForYear: easterSunday },
  { key: "mothersDay", dateForYear: (year) => nthWeekdayOfMonth(year, 5, 0, 2) },
  { key: "valentinesDay", dateForYear: fixedDate(6, 12) },
  { key: "saoJoao", dateForYear: fixedDate(6, 24) },
  { key: "independenceDay", dateForYear: fixedDate(9, 7) },
  { key: "fathersDay", dateForYear: (year) => nthWeekdayOfMonth(year, 8, 0, 2) },
  { key: "clientDay", dateForYear: fixedDate(9, 15) },
  { key: "childrensDay", dateForYear: fixedDate(10, 12) },
  { key: "teachersDay", dateForYear: fixedDate(10, 15) },
  { key: "blackFriday", dateForYear: blackFriday },
  { key: "christmas", dateForYear: fixedDate(12, 25) },
];

function utcDayNumber(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const value = new Date(Date.UTC(year, month - 1, day));
  if (
    value.getUTCFullYear() !== year ||
    value.getUTCMonth() !== month - 1 ||
    value.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function dateString(date: Date): string {
  return isoDate({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });
}

function nextOccurrence(eventDate: string, repeatYearly: boolean, today: string): string | null {
  const eventDayNumber = utcDayNumber(eventDate);
  const todayDayNumber = utcDayNumber(today);
  if (eventDayNumber === null || todayDayNumber === null) return null;
  if (!repeatYearly) return eventDayNumber >= todayDayNumber ? eventDate : null;

  const [, , monthText, dayText] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(eventDate) ?? [];
  if (!monthText || !dayText) return null;
  const month = Number(monthText);
  const day = Number(dayText);
  const currentYear = Number(today.slice(0, 4));
  for (const year of [currentYear, currentYear + 1]) {
    // In non-leap years, observe a Feb 29 birthday on Feb 28.
    const adjustedDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
    const candidate = isoDate({ year, month, day: adjustedDay });
    if ((utcDayNumber(candidate) ?? -1) >= todayDayNumber) return candidate;
  }
  return null;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function toUpcomingEvent(input: {
  id: string;
  source: "builtin" | "custom";
  key?: CommemorativeHolidayKey;
  title?: string;
  occurrenceDate: string;
  today: string;
  remindDaysBefore: number;
  repeatYearly: boolean;
}): UpcomingCommemorativeEvent | null {
  const occurrenceDay = utcDayNumber(input.occurrenceDate);
  const todayDay = utcDayNumber(input.today);
  if (occurrenceDay === null || todayDay === null) return null;
  const daysUntil = occurrenceDay - todayDay;
  return {
    id: input.id,
    source: input.source,
    ...(input.key ? { key: input.key } : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    occurrenceDate: input.occurrenceDate,
    daysUntil,
    remindDaysBefore: input.remindDaysBefore,
    reminderDue: daysUntil <= input.remindDaysBefore,
    repeatYearly: input.repeatYearly,
  };
}

export function getUpcomingCommemorativeEvents(
  customDates: CustomCommemorativeDate[],
  today = new Date(),
  horizonDays = 366,
): UpcomingCommemorativeEvent[] {
  const todayIso = dateString(today);
  const todayDay = utcDayNumber(todayIso);
  if (todayDay === null) return [];

  const events: UpcomingCommemorativeEvent[] = [];
  for (const holiday of BRAZILIAN_HOLIDAYS) {
    const firstYear = Number(todayIso.slice(0, 4));
    const current = holiday.dateForYear(firstYear);
    const next = isoDate(current) >= todayIso ? current : holiday.dateForYear(firstYear + 1);
    const event = toUpcomingEvent({
      id: `br-${holiday.key}`,
      source: "builtin",
      key: holiday.key,
      occurrenceDate: isoDate(next),
      today: todayIso,
      remindDaysBefore: 30,
      repeatYearly: true,
    });
    if (event && event.daysUntil <= horizonDays) events.push(event);
  }

  for (const customDate of customDates) {
    const occurrenceDate = nextOccurrence(
      customDate.event_date,
      customDate.repeat_yearly,
      todayIso,
    );
    if (!occurrenceDate) continue;
    const event = toUpcomingEvent({
      id: `custom-${customDate.id}`,
      source: "custom",
      title: customDate.title,
      occurrenceDate,
      today: todayIso,
      remindDaysBefore: Math.max(0, Math.min(365, Number(customDate.remind_days_before) || 0)),
      repeatYearly: customDate.repeat_yearly,
    });
    if (event && event.daysUntil <= horizonDays) events.push(event);
  }

  return events.sort(
    (left, right) =>
      left.daysUntil - right.daysUntil ||
      (left.title ?? left.key ?? "").localeCompare(right.title ?? right.key ?? ""),
  );
}

export function commemorativeNotificationKey(
  catalogId: string,
  event: Pick<UpcomingCommemorativeEvent, "id" | "occurrenceDate">,
): string {
  return `vc_commemorative_notice:${catalogId}:${event.id}:${event.occurrenceDate}`;
}
