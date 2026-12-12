import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { InsightCard, StatTiles, RankedBars, DataTable, SeriesLegend, ChartTooltip, ChartFrame, Note } from './InsightKit';
import { SERIES, ORDINAL, SURFACE, axisProps, gridProps, money, num, pct, titleCase } from './vizTokens';
import { stackTopShape } from './stackShape';

const STATUS_SERIES = ['completed', 'confirmed', 'pending', 'cancelled'];

export default function BookingsReport({ data, t }) {
  const [trendView, setTrendView] = useState('chart');
  const [typeView, setTypeView] = useState('chart');
  const s = data.summary;

  const statusLabel = {
    completed: t('reportInsights.statusCompleted', 'Completed'),
    confirmed: t('reportInsights.statusConfirmed', 'Confirmed'),
    pending: t('reportInsights.statusPending', 'Pending'),
    cancelled: t('reportInsights.statusCancelled', 'Cancelled')
  };
  const stageLabel = {
    created: t('reportInsights.stageCreated', 'Created'),
    confirmed: t('reportInsights.stageConfirmed', 'Confirmed or completed'),
    completed: t('reportInsights.stageCompleted', 'Completed')
  };
  const leadLabel = {
    same_day: t('reportInsights.leadSameDay', 'Same day'),
    '1_3': t('reportInsights.lead1to3', '1–3 days ahead'),
    '4_7': t('reportInsights.lead4to7', '4–7 days ahead'),
    '8_30': t('reportInsights.lead8to30', '8–30 days ahead'),
    over_30: t('reportInsights.leadOver30', 'Over 30 days ahead')
  };
  const typeName = (type) => t(`reportInsights.bookingType_${type}`, titleCase(type));
  const trendEmpty = data.trend.every((row) => STATUS_SERIES.every((k) => !row[k]));
  const created = data.funnel[0]?.count || 0;

  return (
    <div className="space-y-4">
      <StatTiles
        items={[
          { label: t('reportInsights.bookingsCreated', 'Bookings created'), value: num(s.bookings), sub: t('reportInsights.bookingsSplit', '{pending} pending · {cancelled} cancelled', { pending: s.pending, cancelled: s.cancelled }) },
          { label: t('reportInsights.completionRate', 'Completed'), value: pct(data.funnel[2]?.share_of_created), sub: t('reportInsights.completionSub', '{count} bookings completed', { count: s.completed }) },
          { label: t('reportInsights.cancellationRate', 'Cancellation rate'), value: pct(s.cancellation_rate), sub: t('reportInsights.cancellationSub', '{count} cancelled', { count: s.cancelled }) },
          { label: t('reportInsights.leadTime', 'Average lead time'), value: s.avg_lead_days === null ? '—' : t('reportInsights.daysValue', '{count} days', { count: s.avg_lead_days }), sub: t('reportInsights.guestsSub', '{count} guests per booking on average', { count: s.avg_guests ?? '—' }) }
        ]}
      />

      {s.marked_paid_without_payment > 0 && (
        <Note tone="warning">
          {t('reportInsights.paidMismatch', '{count} bookings are marked "paid" but have no paid payment and no paid amount. Only {paid} bookings have a recorded payment. Check these bookings before relying on their payment status.', { count: s.marked_paid_without_payment, paid: s.paid_bookings })}
        </Note>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <InsightCard
          title={t('reportInsights.funnelTitle', 'Booking funnel')}
          subtitle={t('reportInsights.funnelSub', 'Bookings created in the period and how far they got')}
        >
          {created === 0 ? (
            <RankedBars rows={[]} valueKey="count" emptyText={t('reportInsights.noBookings', 'No bookings were created in this period.')} />
          ) : (
            <>
              <ul className="space-y-3">
                {data.funnel.map((stage, i) => (
                  <li key={stage.key}>
                    <div className="flex items-baseline justify-between gap-3 text-xs mb-1">
                      <span className="font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{stageLabel[stage.key]}</span>
                      <span className="tabular-nums font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                        {num(stage.count)} <span className="font-normal text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">({pct(stage.share_of_created)})</span>
                      </span>
                    </div>
                    <div className="h-6 rounded-sm bg-[var(--viz-track)] overflow-hidden">
                      <div className="h-full rounded-r-[4px] transition-[width] duration-500" style={{ width: `${(stage.count / created) * 100}%`, backgroundColor: ORDINAL[i] }} />
                    </div>
                    {stage.from_previous !== null && (
                      <p className="text-[11px] mt-0.5 text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                        {t('reportInsights.fromPrevious', '{rate} of the step before', { rate: pct(stage.from_previous) })}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-[11px] mt-3 text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {t('reportInsights.funnelAside', 'Not shown as a step: {pending} still pending, {cancelled} cancelled. {paid} bookings ({rate}) have a recorded payment.', { pending: s.pending, cancelled: s.cancelled, paid: s.paid_bookings, rate: pct(s.paid_rate) })}
              </p>
            </>
          )}
        </InsightCard>

        <InsightCard
          title={t('reportInsights.leadTitle', 'How far ahead people book')}
          subtitle={t('reportInsights.leadSub', 'Days between booking and the service date (cancelled bookings left out)')}
        >
          <RankedBars
            rows={data.lead_time.map((b) => ({ ...b, name: leadLabel[b.key] }))}
            valueKey="count"
            format={num}
            sort={false}
            emptyText={t('reportInsights.noBookings', 'No bookings were created in this period.')}
          />
        </InsightCard>
      </div>

      <InsightCard
        title={t('reportInsights.bookingTrendTitle', 'Bookings over time')}
        subtitle={t('reportInsights.bookingTrendSub', 'Bookings created in each period, by current status')}
        view={trendView}
        onViewChange={setTrendView}
        t={t}
      >
        {trendView === 'chart' ? (
          <>
            <SeriesLegend items={STATUS_SERIES.map((k, i) => ({ label: statusLabel[k], color: SERIES[i] }))} />
            <ChartFrame height={240} empty={trendEmpty} emptyText={t('reportInsights.noBookings', 'No bookings were created in this period.')}>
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
                        rows={(d) => ({ items: STATUS_SERIES.map((k, i) => ({ label: statusLabel[k], value: num(d[k]), color: SERIES[i] })) })}
                      />
                    )}
                  />
                  {STATUS_SERIES.map((k, i) => (
                    <Bar
                      key={k}
                      dataKey={k}
                      stackId="status"
                      fill={SERIES[i]}
                      stroke={SURFACE}
                      strokeWidth={1}
                      maxBarSize={24}
                      shape={stackTopShape(STATUS_SERIES, k)}
                      name={statusLabel[k]} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>
          </>
        ) : (
          <DataTable
            columns={[
              { key: 'label', label: t('reportInsights.colPeriod', 'Period') },
              ...STATUS_SERIES.map((k) => ({ key: k, label: statusLabel[k], align: 'right', format: num }))
            ]}
            rows={data.trend}
          />
        )}
      </InsightCard>

      <InsightCard
        title={t('reportInsights.typeTitle', 'Bookings by type')}
        subtitle={t('reportInsights.typeSub', 'Volume, value and cancellations for each booking type')}
        view={typeView}
        onViewChange={setTypeView}
        t={t}
      >
        {typeView === 'chart' ? (
          <RankedBars
            rows={data.by_type.map((r) => ({ ...r, name: typeName(r.type) }))}
            valueKey="bookings"
            format={num}
            describe={(r) => t('reportInsights.typeLine', '{value} booked · {rate} cancelled', { value: money(r.value), rate: pct(r.cancellation_rate) })}
            emptyText={t('reportInsights.noBookings', 'No bookings were created in this period.')}
          />
        ) : (
          <DataTable
            columns={[
              { key: 'type', label: t('reportInsights.colType', 'Type'), format: typeName },
              { key: 'bookings', label: t('reportInsights.colBookings', 'Bookings'), align: 'right', format: num },
              { key: 'value', label: t('reportInsights.colBookedValue', 'Booked value'), align: 'right', format: money },
              { key: 'avg_value', label: t('reportInsights.colAvgValue', 'Average'), align: 'right', format: money },
              { key: 'cancellation_rate', label: t('reportInsights.colCancelled', 'Cancelled'), align: 'right', format: pct }
            ]}
            rows={data.by_type}
            emptyText={t('reportInsights.noBookings', 'No bookings were created in this period.')}
          />
        )}
      </InsightCard>
    </div>
  );
}
