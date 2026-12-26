import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyCatalog } from "@/hooks/useCatalog";
import { useI18n } from "@/i18n";
import { DailyVisitsTooltip, type DailyVisitPoint } from "@/components/DailyVisitsTooltip";
import { getPlatformCustomerDailyVisits, type DailyVisitCount } from "@/lib/catalogAnalytics";
import { EmptyCatalog } from "./painel.categorias";

export const Route = createFileRoute("/painel/estatisticas")({
  component: EstatisticasPage,
});

function startOfDay(d: Date) {
  const t = new Date(d);
  t.setHours(0, 0, 0, 0);
  return t;
}

function toISODate(d: Date) {
  return d.toISOString().slice(0, 10);
}

type VisitRow = { visited_at: string };

function EstatisticasPage() {
  const { t, formatDate } = useI18n();
  const { user } = useAuth();
  const { data: catalog } = useMyCatalog(user?.id);

  const thirtyDaysAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString();
  }, []);

  const isPlatformAdmin = catalog?.slug === "meell-criativa";
  const ownVisitsQuery = useQuery<VisitRow[]>({
    queryKey: ["visits", catalog?.id],
    enabled: !!catalog && !isPlatformAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalog_visits")
        .select("visited_at")
        .eq("catalog_id", catalog!.id)
        .gte("visited_at", thirtyDaysAgo);
      if (error) throw error;
      return (data ?? []) as VisitRow[];
    },
  });
  const platformVisitsQuery = useQuery<DailyVisitCount[]>({
    queryKey: ["platform-catalog-daily-visits", catalog?.id],
    enabled: isPlatformAdmin,
    staleTime: 5 * 60_000,
    queryFn: () => getPlatformCustomerDailyVisits(30),
  });
  const visits = ownVisitsQuery.data;
  const platformDaily = useMemo(() => platformVisitsQuery.data ?? [], [platformVisitsQuery.data]);
  const isLoading = isPlatformAdmin ? platformVisitsQuery.isLoading : ownVisitsQuery.isLoading;

  const now = useMemo(() => new Date(), []);
  const platformCounts = useMemo(
    () => new Map(platformDaily.map((point) => [point.date, point.count])),
    [platformDaily],
  );

  const todayCount = useMemo(() => {
    if (isPlatformAdmin) return platformCounts.get(toISODate(now)) ?? 0;
    if (!visits) return 0;
    const todayStr = toISODate(now);
    return visits.filter((v) => v.visited_at.slice(0, 10) === todayStr).length;
  }, [isPlatformAdmin, platformCounts, visits, now]);

  const sevenDaysCount = useMemo(() => {
    if (isPlatformAdmin)
      return platformDaily.slice(-7).reduce((sum, point) => sum + point.count, 0);
    if (!visits) return 0;
    const cutoff = startOfDay(now);
    cutoff.setDate(cutoff.getDate() - 6);
    const cutoffStr = toISODate(cutoff);
    return visits.filter((v) => v.visited_at.slice(0, 10) >= cutoffStr).length;
  }, [isPlatformAdmin, platformDaily, visits, now]);

  const last14Days: DailyVisitPoint[] = useMemo(() => {
    if (isPlatformAdmin) {
      return platformDaily.slice(-14).map((point) => {
        const date = new Date(`${point.date}T12:00:00Z`);
        return {
          date: point.date,
          label: formatDate(date, { day: "2-digit", month: "2-digit" }),
          count: point.count,
        };
      });
    }
    const days: { date: string; label: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const iso = toISODate(d);
      const label = formatDate(d, { day: "2-digit", month: "2-digit" });
      const count = (visits ?? []).filter((v) => v.visited_at.slice(0, 10) === iso).length;
      days.push({ date: iso, label, count });
    }
    return days;
  }, [isPlatformAdmin, platformDaily, visits, now, formatDate]);

  const maxBar = Math.max(...last14Days.map((d) => d.count), 1);
  const totalVisits = isPlatformAdmin
    ? platformDaily.reduce((sum, point) => sum + point.count, 0)
    : (visits?.length ?? 0);
  const last30Count = isPlatformAdmin ? totalVisits : (visits?.length ?? 0);

  if (!catalog) return <EmptyCatalog />;

  return (
    <div className="px-5 pb-10 pt-10">
      <h1 className="text-2xl font-bold text-foreground">
        {t(isPlatformAdmin ? "stats.networkTitle" : "stats.title")}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t(isPlatformAdmin ? "stats.networkSubtitle" : "stats.subtitle")}
      </p>

      {platformVisitsQuery.isError && isPlatformAdmin && (
        <p role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {t("stats.networkError")}
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label={t(isPlatformAdmin ? "stats.networkTotal" : "stats.total")}
          value={String(totalVisits)}
          dailyPoints={last14Days}
          dailyTitle={t(isPlatformAdmin ? "stats.networkChartTitle" : "stats.chartTitle")}
        />
        <StatCard label={t("stats.today")} value={String(todayCount)} />
        <StatCard label={t("stats.last7Days")} value={String(sevenDaysCount)} />
        <StatCard label={t("stats.last30Days")} value={String(last30Count)} />
      </div>

      <div className="mt-8 rounded-2xl border border-border bg-card p-4">
        <h2 className="mb-4 text-sm font-semibold text-foreground">
          {t(isPlatformAdmin ? "stats.networkChartTitle" : "stats.chartTitle")}
        </h2>
        {isLoading && <Loader2 className="mx-auto size-5 animate-spin text-primary" />}
        {!isLoading && (
          <div className="overflow-x-auto">
            <div className="flex items-end gap-1.5" style={{ minHeight: 100 }}>
              {last14Days.map((d) => (
                <div
                  key={d.date}
                  className="flex flex-1 flex-col items-center"
                  style={{ minWidth: 32 }}
                >
                  <span className="mb-1 text-[10px] text-muted-foreground">{d.count}</span>
                  <div
                    className="w-full rounded-t-md bg-primary"
                    style={{
                      height: `${(d.count / maxBar) * 80}px`,
                      minHeight: d.count > 0 ? 4 : 0,
                    }}
                  />
                  <span className="mt-1 text-[10px] text-muted-foreground">{d.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  dailyPoints,
  dailyTitle,
}: {
  label: string;
  value: string;
  dailyPoints?: DailyVisitPoint[];
  dailyTitle?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold text-foreground">
        {dailyPoints && dailyTitle ? (
          <DailyVisitsTooltip title={dailyTitle} points={dailyPoints}>
            <button
              type="button"
              aria-label={label}
              className="rounded-sm text-left underline decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {value}
            </button>
          </DailyVisitsTooltip>
        ) : (
          value
        )}
      </p>
    </div>
  );
}
