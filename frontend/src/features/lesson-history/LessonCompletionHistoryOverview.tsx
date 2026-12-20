import { useMemo, type JSX } from 'react';
import { DataState } from '@/components/UI/DataState';
import OverviewCard from '@/components/UI/OverviewCard';
import { useCurrentUserDataPackage } from '@/database/state/use-current-user-data-package';
import { useAuthStore } from '@/features/auth/use-auth-store';
import { useQueryErrorToast } from '@/features/logging/use-query-error-toast';
import { ROUTES } from '@/config/routes.config';
import { useRouteClose } from '@/routing/use-route-close';
import type { LessonCompletionHistoryDay } from '@/database/state/data-types';
import { TEXTS } from '@/locales/cs';

type CompletionCell = LessonCompletionHistoryDay | null;

type CompletionWeek = Readonly<{
  startDate: string;
  days: readonly CompletionCell[];
}>;

type CompletionYearSection = Readonly<{
  year: number;
  weeks: readonly CompletionWeek[];
}>;

export default function LessonCompletionHistoryOverview(): JSX.Element {
  const userId = useAuthStore((state) => state.userId);
  const { data, loading, error } = useCurrentUserDataPackage(userId, {
    kind: 'lesson-completion-history',
  });
  const closeRoute = useRouteClose(ROUTES.home);
  const days = data ?? [];

  useQueryErrorToast(error, 'Failed to fetch lesson completion history');

  return (
    <OverviewCard
      title={TEXTS.lessonCompletionHistory}
      loading={loading}
      onClose={closeRoute}
    >
      <DataState
        loading={loading}
        hasData={days.length > 0}
        noDataMessage={error ? TEXTS.loadingError : TEXTS.noCompletedLessons}
      >
        <LessonCompletionHeatmap days={days} />
      </DataState>
    </OverviewCard>
  );
}

function LessonCompletionHeatmap({
  days,
}: Readonly<{ days: readonly LessonCompletionHistoryDay[] }>): JSX.Element {
  const yearSections = useMemo(() => buildYearSections(days), [days]);

  return (
    <section aria-label={TEXTS.lessonCompletionHistory} className="flex flex-col">
      {yearSections.map((section) => (
        <section key={section.year} aria-label={String(section.year)} className="p-4">
          <h2 className="m-0 pb-2 text-center font-headings text-sm">{section.year}</h2>
          <div className="flex flex-col gap-1">
            {section.weeks.map((week) => (
              <div key={week.startDate} className="grid w-full grid-cols-7 gap-1">
                {week.days.map((day, dayIndex) => (
                  <CompletionDayCell
                    key={day?.date ?? `${week.startDate}-${dayIndex}`}
                    day={day}
                  />
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}

function CompletionDayCell({ day }: Readonly<{ day: CompletionCell }>): JSX.Element {
  if (!day) return <span aria-hidden="true" className="h-4" />;

  const label = getDayTooltip(day);
  return (
    <span title={label} className={`h-4 ${getCompletionColorClass(day.count)}`}>
      <span className="sr-only">{label}</span>
    </span>
  );
}

function buildYearSections(days: readonly LessonCompletionHistoryDay[]): CompletionYearSection[] {
  const weeksByYear = new Map<number, Map<string, CompletionCell[]>>();
  for (const day of days) {
    const date = new Date(`${day.date}T00:00:00.000Z`);
    const year = date.getUTCFullYear();
    const dayIndex = (date.getUTCDay() + 6) % 7;
    const weekStart = new Date(date);
    weekStart.setUTCDate(date.getUTCDate() - dayIndex);
    const weekStartKey = weekStart.toISOString().slice(0, 10);
    const yearWeeks = getOrCreateYearWeeks(weeksByYear, year);
    const week = yearWeeks.get(weekStartKey) ?? new Array<CompletionCell>(7).fill(null);
    week[dayIndex] = day;
    yearWeeks.set(weekStartKey, week);
  }

  return [...weeksByYear.entries()]
    .sort(([leftYear], [rightYear]) => rightYear - leftYear)
    .map(([year, yearWeeks]) => ({
      year,
      weeks: [...yearWeeks.entries()]
        .sort(([leftDate], [rightDate]) => rightDate.localeCompare(leftDate))
        .map(([startDate, week]) => ({ startDate, days: week })),
    }));
}

function getOrCreateYearWeeks(
  weeksByYear: Map<number, Map<string, CompletionCell[]>>,
  year: number,
): Map<string, CompletionCell[]> {
  const existingWeeks = weeksByYear.get(year);
  if (existingWeeks) return existingWeeks;

  const newWeeks = new Map<string, CompletionCell[]>();
  weeksByYear.set(year, newWeeks);
  return newWeeks;
}

function getCompletionColorClass(count: number): string {
  if (count === 0) return 'bg-completion-zero-light dark:bg-completion-zero-dark';
  if (count === 1) return 'bg-completion-one-light dark:bg-completion-one-dark';
  if (count === 2) return 'bg-completion-two-light dark:bg-completion-two-dark';
  if (count === 3) return 'bg-completion-three-light dark:bg-completion-three-dark';
  return 'bg-old-progress-light dark:bg-old-progress-dark';
}

function getDayTooltip(day: LessonCompletionHistoryDay): string {
  const [year, month, date] = day.date.split('-');
  return `${Number(date)}. ${Number(month)}. ${year} · ${TEXTS.lessonCountTooltip(day.count)}`;
}
