import type { ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export type DailyVisitPoint = {
  date: string;
  label: string;
  count: number;
};

export function DailyVisitsTooltip({
  title,
  points,
  children,
}: {
  title: string;
  points: DailyVisitPoint[];
  children: ReactNode;
}) {
  const maxCount = Math.max(1, ...points.map((point) => point.count));

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent
          side="top"
          className="w-72 max-w-[calc(100vw-2rem)] border border-border bg-card p-3 text-foreground shadow-lg"
        >
          <div role="img" aria-label={title}>
            <p className="text-xs font-semibold text-foreground">{title}</p>
            <div className="mt-3 flex h-[4.5rem] items-end gap-1">
              {points.map((point) => {
                const height =
                  point.count === 0 ? 2 : Math.max(4, Math.round((point.count / maxCount) * 44));
                return (
                  <div
                    key={point.date}
                    title={`${point.date}: ${point.count}`}
                    className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                  >
                    <span className="text-[9px] leading-none text-foreground">{point.count}</span>
                    <span className="w-full rounded-t-sm bg-primary/80" style={{ height }} />
                    <span className="text-[8px] leading-none text-muted-foreground">
                      {point.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
