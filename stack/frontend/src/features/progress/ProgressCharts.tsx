import { useMemo } from 'react';
import { CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useTranslation } from 'react-i18next';
import { useChartPalette } from '@/features/account/useChartPalette';
import { withAlpha } from '@/features/account/chartColors';
import type { ProgressWeek } from '@/lib/api/types';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

/** The median wpm of each ISO week of the month. Colours come from the theme tokens. */
export function WeeklyMedianChart({ weeks, title }: { weeks: ProgressWeek[]; title: string }) {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? 'en';
  const palette = useChartPalette();

  const chart = useMemo(() => {
    const label = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    return {
      labels: weeks.map((w) => label.format(new Date(`${w.week}T00:00:00Z`))),
      datasets: [
        {
          label: title,
          data: weeks.map((w) => w.medianWpm),
          borderColor: palette.main,
          backgroundColor: withAlpha(palette.main, 0.12),
          fill: true,
          pointRadius: 3,
          borderWidth: 2,
          tension: 0.3,
        },
      ],
    };
  }, [weeks, lang, palette, title]);

  return (
    <div className="h-56" role="img" aria-label={title}>
      <Line
        data={chart}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: palette.sub }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { color: palette.sub }, grid: { color: withAlpha(palette.sub, 0.15) } },
          },
        }}
      />
    </div>
  );
}
