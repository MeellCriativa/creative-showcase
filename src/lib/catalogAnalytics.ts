import { supabase } from "@/integrations/supabase/client";

export type DailyVisitCount = {
  date: string;
  count: number;
};

async function requestDailyVisits(body: { mode: string; days: number; catalog_id?: string }) {
  const { data, error } = await supabase.functions.invoke("catalog-analytics", { body });
  if (error) throw error;
  const daily = (data as { daily?: unknown } | null)?.daily;
  if (!Array.isArray(daily)) throw new Error("Invalid daily analytics response.");
  return daily.flatMap((row): DailyVisitCount[] => {
    if (
      !row ||
      typeof row !== "object" ||
      typeof (row as Record<string, unknown>)["date"] !== "string" ||
      typeof (row as Record<string, unknown>)["count"] !== "number"
    ) {
      return [];
    }
    return [
      {
        date: (row as Record<string, unknown>)["date"] as string,
        count: (row as Record<string, unknown>)["count"] as number,
      },
    ];
  });
}

export function getCatalogDailyVisits(catalogId: string, days = 7) {
  return requestDailyVisits({ mode: "catalog-daily", catalog_id: catalogId, days });
}

export function getPlatformCustomerDailyVisits(days = 30) {
  return requestDailyVisits({ mode: "platform-daily", days });
}
