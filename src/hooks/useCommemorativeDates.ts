import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import {
  getUpcomingCommemorativeEvents,
  type CustomCommemorativeDate,
} from "@/lib/commemorativeDates";

export function useCommemorativeDates(catalogId?: string) {
  const query = useQuery<CustomCommemorativeDate[]>({
    queryKey: ["catalog-date-reminders", catalogId],
    enabled: !!catalogId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalog_date_reminders" as any)
        .select("id,title,event_date,repeat_yearly,remind_days_before")
        .eq("catalog_id", catalogId!)
        .order("event_date", { ascending: true });
      if (error) throw error;
      return ((data ?? []) as unknown) as CustomCommemorativeDate[];
    },
  });

  const events = getUpcomingCommemorativeEvents(query.data ?? [], new Date());

  return {
    customDates: query.data ?? [],
    events,
    isLoading: query.isLoading,
    error: query.error,
  };
}
