import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { InsightCard, StatTiles, DataTable, SeriesLegend, ChartTooltip, ChartFrame, Delta } from './InsightKit';
import { SERIES, MUTED, axisProps, gridProps, money, moneyShort, num, percentChange } from './vizTokens';

export default function FinanceReport({ data, t }) {
  const [trendView, setTrendView] = useState('chart');
  const s = data.summary;
  const hasPrevious = s.previous_revenue !== null;
  const revenueChange = hasPrevious ? percentChange(s.revenue, s.previous_revenue) : null;
  const empty = data.trend.every((r) => !r.revenue && !r.previous_revenue);
  const vsPrevious = t('reportInsights.vsPrevious', 'vs previous period');

  return (
    <div className="space-y-4">
      <StatTiles
        items={[
          {
            label: t('reportInsights.paidRevenue', 'Paid revenue'),
            value: money(s.revenue),
            delta: hasPrevious && (revenueChange === null
              ? <span className="text-[11px] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">{t('reportInsights.noEarlierRevenue', 'No revenue in the previous period')}</span>
              : <Delta value={revenueChange} label={vsPrevious} />),
            sub: hasPrevious ? t('reportInsights.previousValue', 'Previous period: {value}', { value: money(s.previous_revenue) }) : null
          },
          { label: t('reportInsights.commission', 'Platform commission'), value: money(s.commission), sub: t('reportInsights.businessShare', 'Businesses earned {value} after commission', { value: money(s.business_share) }) },
          { label: t('reportInsights.paidOut', 'Paid out to businesses'), value: money(s.payouts), sub: t('reportInsights.refundedSub', 'Refunded to customers: {value}', { value: money(s.refunds) }) },
          {
            label: t('reportInsights.owed', 'Owed to businesses'),
            value: money(s.owed_to_businesses),
            sub: t('reportInsights.owedSub', 'All time: earned after commission minus paid out')
          }
        ]}
      />

      <InsightCard
        title={t('reportInsights.revenueTrendTitle', 'Paid revenue over time')}
        subtitle={t('reportInsights.revenueTrendSub', 'Counted on the day each payment was paid')}
        view={trendView}
        onViewChange={setTrendView}
        t={t}
      >
        {trendView === 'chart' ? (
          <>
            <SeriesLegend
              items={[
                { label: t('reportInsights.thisPeriod', 'This period'), color: SERIES[0], line: true },
                ...(hasPrevious ? [{ label: t('reportInsights.previousPeriod', 'Previous period'), color: MUTED, line: true }] : [])
              ]}
            />
            <ChartFrame height={260} empty={empty} emptyText={t('reportInsights.noRevenue', 'No payments were paid in this period.')}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis {...axisProps} axisLine={false} width={52} tickFormatter={moneyShort} />
                  <Tooltip
                    cursor={{ stroke: 'var(--viz-axis)', strokeWidth: 1 }}
                    content={(props) => (
                      <ChartTooltip
                        {...props}
                        rows={(d) => ({
                          items: [
                            { label: t('reportInsights.thisPeriod', 'This period'), value: money(d.revenue), color: SERIES[0] },
                            ...(hasPrevious ? [{ label: `${t('reportInsights.previousPeriod', 'Previous period')} (${d.previous_label ?? '—'})`, value: money(d.previous_revenue), color: MUTED }] : []),
                            { label: t('reportInsights.commission', 'Platform commission'), value: money(d.commission) }
                          ]
                        })}
                      />
                    )}
                  />
                  {hasPrevious && (
                    <Line type="monotone" dataKey="previous_revenue" stroke={MUTED} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                  )}
                  <Line type="monotone" dataKey="revenue" stroke={SERIES[0]} strokeWidth={2} strokeLinecap="round" dot={{ r: 3, fill: SERIES[0], strokeWidth: 0 }} activeDot={{ r: 5, stroke: 'var(--viz-surface)', strokeWidth: 2 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartFrame>
          </>
        ) : (
          <DataTable
            columns={[
              { key: 'label', label: t('reportInsights.colPeriod', 'Period') },
              { key: 'revenue', label: t('reportInsights.paidRevenue', 'Paid revenue'), align: 'right', format: money },
              ...(hasPrevious ? [{ key: 'previous_revenue', label: t('reportInsights.previousPeriod', 'Previous period'), align: 'right', format: money }] : []),
              { key: 'commission', label: t('reportInsights.colCommission', 'Commission'), align: 'right', format: money },
              { key: 'refunds', label: t('reportInsights.colRefunds', 'Refunds'), align: 'right', format: money },
              { key: 'payouts', label: t('reportInsights.colPayouts', 'Paid out'), align: 'right', format: money }
            ]}
            rows={data.trend}
          />
        )}
      </InsightCard>

      <InsightCard
        title={t('reportInsights.statementTitle', 'Statement by business')}
        subtitle={t('reportInsights.statementSub', 'Paid revenue, commission and payouts for each business in the period')}
      >
        <DataTable
          columns={[
            { key: 'name', label: t('reportInsights.colBusiness', 'Business') },
            { key: 'payments', label: t('reportInsights.colPaid', 'Paid'), align: 'right', format: num },
            { key: 'revenue', label: t('reportInsights.paidRevenue', 'Paid revenue'), align: 'right', format: money },
            { key: 'commission', label: t('reportInsights.colCommission', 'Commission'), align: 'right', format: money },
            { key: 'business_share', label: t('reportInsights.colBusinessShare', 'Business share'), align: 'right', format: money },
            { key: 'payouts', label: t('reportInsights.colPayouts', 'Paid out'), align: 'right', format: money }
          ]}
          rows={data.by_business}
          emptyText={t('reportInsights.noRevenue', 'No payments were paid in this period.')}
        />
      </InsightCard>
    </div>
  );
}
