import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, CalendarDays, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog } from "@/hooks/useCatalog";
import { useCommemorativeDates } from "@/hooks/useCommemorativeDates";
import { useI18n } from "@/i18n";
import type { MessageKey } from "@/i18n/messages";
import { supabase } from "@/integrations/supabase/client";
import {
  enableSellerPush,
  isSellerPushEnabled,
  pushPermission,
  type SellerPushState,
} from "@/lib/pushNotifications";
import type {
  CommemorativeHolidayKey,
  CustomCommemorativeDate,
  UpcomingCommemorativeEvent,
} from "@/lib/commemorativeDates";

export const Route = createFileRoute("/painel/datas-comemorativas")({
  component: CommemorativeDatesPage,
});

const REMINDER_OPTIONS = [0, 1, 3, 7, 14, 30, 60, 90] as const;

function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function dateForInput(value: string): string {
  return value.slice(0, 10);
}

function eventName(event: UpcomingCommemorativeEvent, t: (key: MessageKey) => string): string {
  if (event.source === "custom") return event.title ?? "";
  return event.key ? t(`dates.holidays.${event.key}` as MessageKey) : "";
}

function whenLabel(
  daysUntil: number,
  t: (key: MessageKey, values?: { count?: number }) => string,
): string {
  if (daysUntil === 0) return t("dates.today");
  if (daysUntil === 1) return t("dates.tomorrow");
  return t("dates.inDays", { count: daysUntil });
}

function CommemorativeDatesPage() {
  const { user } = useAuth();
  const { t, formatDate } = useI18n();
  const queryClient = useQueryClient();
  const { data: catalog } = useMyCatalog(user?.id);
  const { customDates, events, isLoading, error } = useCommemorativeDates(catalog?.id);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [repeatYearly, setRepeatYearly] = useState(true);
  const [remindDaysBefore, setRemindDaysBefore] = useState(7);
  const [saving, setSaving] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationState, setNotificationState] = useState<SellerPushState>("loading");
  const [enablingNotifications, setEnablingNotifications] = useState(false);

  useEffect(() => {
    if (!catalog?.id) return;
    let active = true;
    void isSellerPushEnabled().then((enabled) => {
      if (active) {
        const permission = pushPermission();
        setNotificationsEnabled(enabled);
        setNotificationState(
          enabled
            ? "on"
            : permission === "unsupported"
              ? "unsupported"
              : permission === "denied"
                ? "denied"
                : "off",
        );
      }
    });
    return () => {
      active = false;
    };
  }, [catalog?.id]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setEventDate("");
    setRepeatYearly(true);
    setRemindDaysBefore(7);
  }

  function editDate(reminder: CustomCommemorativeDate) {
    setEditingId(reminder.id);
    setTitle(reminder.title);
    setEventDate(dateForInput(reminder.event_date));
    setRepeatYearly(reminder.repeat_yearly);
    setRemindDaysBefore(reminder.remind_days_before);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!catalog || saving) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error(t("dates.titleRequired"));
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      toast.error(t("dates.dateRequired"));
      return;
    }
    if (!repeatYearly && eventDate < todayIso()) {
      toast.error(t("dates.pastDateError"));
      return;
    }

    setSaving(true);
    const payload = {
      title: cleanTitle,
      event_date: eventDate,
      repeat_yearly: repeatYearly,
      remind_days_before: remindDaysBefore,
    };
    try {
      const result = editingId
        ? await supabase
            .from("catalog_date_reminders" as any)
            .update(payload)
            .eq("id", editingId)
            .eq("catalog_id", catalog.id)
            .select("id")
        : await supabase
            .from("catalog_date_reminders" as any)
            .insert({ ...payload, catalog_id: catalog.id })
            .select("id");
      if (result.error) throw result.error;
      if (!result.data?.length) throw new Error("reminder_not_saved");
      await queryClient.invalidateQueries({
        queryKey: ["catalog-date-reminders", catalog.id],
      });
      toast.success(t("dates.saved"));
      resetForm();
    } catch (saveError) {
      console.warn("[commemorative-dates] falha ao salvar:", saveError);
      toast.error(t("dates.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function deleteDate(reminder: CustomCommemorativeDate) {
    if (!catalog || !window.confirm(t("dates.deleteConfirm"))) return;
    const { data, error: deleteError } = await supabase
      .from("catalog_date_reminders" as any)
      .delete()
      .eq("id", reminder.id)
      .eq("catalog_id", catalog.id)
      .select("id");
    if (deleteError || !data?.length) {
      toast.error(t("dates.saveError"));
      return;
    }
    if (editingId === reminder.id) resetForm();
    await queryClient.invalidateQueries({
      queryKey: ["catalog-date-reminders", catalog.id],
    });
    toast.success(t("dates.deleted"));
  }

  async function activateNotifications() {
    if (!catalog || !user || enablingNotifications) return;
    setEnablingNotifications(true);
    try {
      const state = await enableSellerPush(catalog.id, user.id);
      setNotificationState(state);
      setNotificationsEnabled(state === "on");
      if (state === "on") toast.success(t("dates.notificationsOn"));
      else if (state === "denied") toast.error(t("dates.notificationsDenied"));
      else if (state === "unsupported") toast.error(t("dates.notificationsUnsupported"));
      else toast.error(t("dates.notificationError"));
    } catch (notificationError) {
      console.warn("[commemorative-dates] falha ao ativar notificações:", notificationError);
      setNotificationState("error");
      toast.error(t("dates.notificationError"));
    } finally {
      setEnablingNotifications(false);
    }
  }

  const customEventById = new Map(
    events
      .filter((item) => item.source === "custom")
      .map((item) => [item.id.replace(/^custom-/, ""), item]),
  );
  const builtInEvents = events.filter((item) => item.source === "builtin");
  const dueEvents = events.filter((item) => item.reminderDue);
  const showNotificationButton = !notificationsEnabled;

  return (
    <main className="px-4 pb-10 pt-6 sm:px-5 sm:pt-10">
      <header className="mb-5 flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
          <CalendarDays className="size-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-foreground">{t("dates.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("dates.subtitle")}</p>
        </div>
      </header>

      <section className="mb-5 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/30">
        <div className="flex items-start gap-3">
          <BellRing className="mt-0.5 size-5 shrink-0 text-sky-700 dark:text-sky-300" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">{t("dates.upcomingHeading")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("dates.notificationHint")}</p>
            {showNotificationButton && (
              <button
                type="button"
                onClick={() => void activateNotifications()}
                disabled={
                  enablingNotifications ||
                  notificationState === "unsupported" ||
                  notificationState === "denied"
                }
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
              >
                {enablingNotifications ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <BellRing className="size-4" />
                )}
                {notificationState === "denied"
                  ? t("dates.notificationsDenied")
                  : t("dates.enableNotifications")}
              </button>
            )}
            {notificationsEnabled && (
              <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {t("dates.notificationsOn")}
              </p>
            )}
          </div>
        </div>
      </section>

      {dueEvents.length > 0 && (
        <section className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
          <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
            {t("dates.upcomingHeading")}
          </h2>
          <ul className="mt-2 space-y-2">
            {dueEvents.slice(0, 5).map((item) => (
              <li key={`${item.id}-${item.occurrenceDate}`} className="text-sm text-foreground">
                <span className="font-semibold">{eventName(item, t)}</span>
                <span className="text-muted-foreground">
                  {" · "}
                  {whenLabel(item.daysUntil, t)}
                  {" · "}
                  {formatDate(new Date(`${item.occurrenceDate}T12:00:00`))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form
        onSubmit={saveDate}
        className="mb-6 space-y-3 rounded-2xl border border-border bg-card p-4"
      >
        <h2 className="text-base font-bold text-foreground">
          {editingId ? t("dates.save") : t("dates.customHeading")}
        </h2>
        <label className="block text-sm font-semibold text-foreground">
          {t("dates.customTitle")}
          <input
            value={title}
            onChange={(input) => setTitle(input.target.value)}
            maxLength={80}
            placeholder={t("dates.titlePlaceholder")}
            className="input-base mt-1.5 w-full"
          />
        </label>
        <label className="block text-sm font-semibold text-foreground">
          {t("dates.eventDate")}
          <input
            type="date"
            value={eventDate}
            onChange={(input) => setEventDate(input.target.value)}
            className="input-base mt-1.5 w-full"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={repeatYearly}
            onChange={(input) => setRepeatYearly(input.target.checked)}
            className="size-4 accent-primary"
          />
          {t("dates.repeatYearly")}
        </label>
        <label className="block text-sm font-semibold text-foreground">
          {t("dates.remindDays")}
          <select
            value={remindDaysBefore}
            onChange={(input) => setRemindDaysBefore(Number(input.target.value))}
            className="input-base mt-1.5 w-full"
          >
            {REMINDER_OPTIONS.map((days) => (
              <option key={days} value={days}>
                {days === 0 ? t("dates.sameDay") : t("dates.daysBefore", { count: days })}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : editingId ? (
              <Pencil className="size-4" />
            ) : (
              <Plus className="size-4" />
            )}
            {editingId ? t("dates.save") : t("dates.add")}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold"
            >
              {t("dates.cancel")}
            </button>
          )}
        </div>
      </form>

      <section className="mb-6">
        <h2 className="mb-3 text-base font-bold text-foreground">{t("dates.builtInHeading")}</h2>
        {isLoading ? (
          <div className="grid place-items-center py-8">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : error ? (
          <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {t("dates.loadError")}
          </p>
        ) : builtInEvents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {t("dates.noUpcoming")}
          </p>
        ) : (
          <div className="space-y-2">
            {builtInEvents.map((item) => (
              <EventCard
                key={`${item.id}-${item.occurrenceDate}`}
                event={item}
                title={eventName(item, t)}
                formatDate={formatDate}
                t={t}
              />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-base font-bold text-foreground">{t("dates.customHeading")}</h2>
        {customDates.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {t("dates.noCustomDates")}
          </p>
        ) : (
          <div className="space-y-2">
            {customDates.map((reminder) => {
              const upcoming = customEventById.get(reminder.id);
              return (
                <article
                  key={reminder.id}
                  className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4"
                >
                  <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-foreground">
                      {reminder.title}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(
                        new Date(
                          `${upcoming?.occurrenceDate ?? dateForInput(reminder.event_date)}T12:00:00`,
                        ),
                      )}
                      {reminder.repeat_yearly ? ` · ${t("dates.repeatYearly")}` : ""}
                      {upcoming ? ` · ${whenLabel(upcoming.daysUntil, t)}` : ""}
                    </p>
                    <span className="mt-2 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      {reminder.remind_days_before === 0
                        ? t("dates.sameDay")
                        : t("dates.daysBefore", { count: reminder.remind_days_before })}
                    </span>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => editDate(reminder)}
                      aria-label={t("dates.edit")}
                      className="grid size-9 place-items-center rounded-lg border border-border"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteDate(reminder)}
                      aria-label={t("dates.delete")}
                      className="grid size-9 place-items-center rounded-lg border border-border text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function EventCard({
  event,
  title,
  formatDate,
  t,
}: {
  event: UpcomingCommemorativeEvent;
  title: string;
  formatDate: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  t: (key: MessageKey, values?: { count?: number }) => string;
}) {
  return (
    <article className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
        <CalendarDays className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatDate(new Date(`${event.occurrenceDate}T12:00:00`))}
          {" · "}
          {whenLabel(event.daysUntil, t)}
        </p>
      </div>
      {event.reminderDue ? (
        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {t("dates.reminderBadge")}
        </span>
      ) : (
        <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground">
          {t("dates.daysBefore", { count: event.remindDaysBefore })}
        </span>
      )}
    </article>
  );
}
