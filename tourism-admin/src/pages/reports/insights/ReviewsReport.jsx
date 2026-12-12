import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { InsightCard, StatTiles, RankedBars, DataTable, ChartTooltip, ChartFrame, Note } from './InsightKit';
import { SERIES, axisProps, gridProps, num, pct } from './vizTokens';

export default function ReviewsReport({ data, t }) {
  const [trendView, setTrendView] = useState('chart');
  const s = data.summary;
  const noReviews = t('reportInsights.noReviews', 'No reviews were written in this period.');
  const rating = (v) => (v === null || v === undefined ? '—' : `${v} ★`);

  return (
    <div className="space-y-4">
      <StatTiles
        items={[
          { label: t('reportInsights.reviewsWritten', 'Reviews written'), value: num(s.reviews) },
          { label: t('reportInsights.avgRating', 'Average rating'), value: rating(s.avg_rating) },
          { label: t('reportInsights.replyRate', 'Answered'), value: pct(s.reply_rate), sub: t('reportInsights.replySub', '{count} reviews have a reply', { count: s.replied }) },
          { label: t('reportInsights.awaiting', 'Awaiting moderation'), value: num(s.awaiting_moderation), tone: s.awaiting_moderation > 0 ? 'critical' : undefined, sub: t('reportInsights.awaitingSub', 'Pending or flagged reviews from this period') }
        ]}
      />

      {s.reviews === 0 && <Note>{t('reportInsights.noReviewsNote', 'No reviews were written in this period. If travellers are completing bookings, check that they are asked to leave a review.')}</Note>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <InsightCard title={t('reportInsights.starsTitle', 'Rating distribution')} subtitle={t('reportInsights.starsSub', 'Reviews by star rating, 5 to 1')}>
          <RankedBars
            rows={data.stars.map((r) => ({ ...r, name: t('reportInsights.starsLabel', '{count} stars', { count: r.stars }) }))}
            valueKey="count"
            format={num}
            sort={false}
            emptyText={noReviews}
          />
        </InsightCard>

        <InsightCard title={t('reportInsights.lowestTitle', 'Lowest-rated places')} subtitle={t('reportInsights.lowestSub', 'From reviews written in the period')}>
          <DataTable
            columns={[
              { key: 'name', label: t('reportInsights.colPlace', 'Place') },
              { key: 'avg_rating', label: t('reportInsights.colRating', 'Rating'), align: 'right', format: rating },
              { key: 'reviews', label: t('reportInsights.colReviews', 'Reviews'), align: 'right', format: num }
            ]}
            rows={data.lowest_rated_places}
            emptyText={noReviews}
          />
        </InsightCard>
      </div>

      <InsightCard
        title={t('reportInsights.reviewTrendTitle', 'Reviews over time')}
        subtitle={t('reportInsights.reviewTrendSub', 'Reviews written in each period; average rating in the tooltip and table')}
        view={trendView}
        onViewChange={setTrendView}
        t={t}
      >
        {trendView === 'chart' ? (
          <ChartFrame height={220} empty={data.trend.every((r) => !r.reviews)} emptyText={noReviews}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...axisProps} axisLine={false} allowDecimals={false} width={36} />
                <Tooltip
                  cursor={{ fill: 'var(--viz-track)' }}
                  content={(props) => (
                    <ChartTooltip
                      {...props}
                      rows={(d) => ({
                        items: [
                          { label: t('reportInsights.reviewsWritten', 'Reviews written'), value: num(d.reviews), color: SERIES[0] },
                          { label: t('reportInsights.avgRating', 'Average rating'), value: rating(d.avg_rating) }
                        ]
                      })}
                    />
                  )}
                />
                <Bar dataKey="reviews" fill={SERIES[0]} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </ChartFrame>
        ) : (
          <DataTable
            columns={[
              { key: 'label', label: t('reportInsights.colPeriod', 'Period') },
              { key: 'reviews', label: t('reportInsights.colReviews', 'Reviews'), align: 'right', format: num },
              { key: 'avg_rating', label: t('reportInsights.colRating', 'Rating'), align: 'right', format: rating }
            ]}
            rows={data.trend}
          />
        )}
      </InsightCard>
    </div>
  );
}
