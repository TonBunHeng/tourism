import { useState } from 'react';
import { InsightCard, StatTiles, RankedBars, DataTable, Note } from './InsightKit';
import { money, num, pct, titleCase } from './vizTokens';

const waitingText = (hours, t) =>
  hours >= 48
    ? t('reportInsights.waitingDays', '{count} days', { count: Math.floor(hours / 24) })
    : t('reportInsights.waitingHours', '{count} h', { count: hours });

export default function PaymentsReport({ data, t }) {
  const [statusView, setStatusView] = useState('chart');
  const [methodView, setMethodView] = useState('chart');
  const s = data.summary;
  const stale = data.stale_pending;

  const statusName = (key) => t(`reportInsights.paymentStatus_${key}`, titleCase(key));

  return (
    <div className="space-y-4">
      <StatTiles
        items={[
          { label: t('reportInsights.paymentsCreated', 'Payments created'), value: num(s.payments), sub: t('reportInsights.paymentsSplit', '{paid} paid · {pending} pending · {failed} failed or cancelled', { paid: s.paid, pending: s.pending, failed: s.failed }) },
          { label: t('reportInsights.successRate', 'Success rate'), value: pct(s.success_rate), sub: t('reportInsights.successRateSub', 'Paid out of all payments created') },
          { label: t('reportInsights.paidValue', 'Value of paid payments'), value: money(s.paid_amount), sub: t('reportInsights.avgPaid', 'Average {value} per paid payment', { value: money(s.avg_paid_amount) }) },
          {
            label: t('reportInsights.stuckPayments', 'Pending over 24 hours'),
            value: num(stale.count),
            tone: stale.count > 0 ? 'critical' : undefined,
            sub: t('reportInsights.stuckPaymentsSub', '{amount} waiting to be paid', { amount: money(stale.amount) })
          }
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <InsightCard
          title={t('reportInsights.paymentStatusTitle', 'Payments by status')}
          subtitle={t('reportInsights.paymentStatusSub', 'Payments created in the period, by their current status')}
          view={statusView}
          onViewChange={setStatusView}
          t={t}
        >
          {statusView === 'chart' ? (
            <RankedBars
              rows={data.statuses.map((r) => ({ ...r, name: statusName(r.key) }))}
              valueKey="count"
              format={num}
              describe={(r) => t('reportInsights.amountLine', '{amount} in total', { amount: money(r.amount) })}
              emptyText={t('reportInsights.noPayments', 'No payments were created in this period.')}
            />
          ) : (
            <DataTable
              columns={[
                { key: 'key', label: t('reportInsights.colStatus', 'Status'), format: statusName },
                { key: 'count', label: t('reportInsights.colPayments', 'Payments'), align: 'right', format: num },
                { key: 'amount', label: t('reportInsights.colAmount', 'Amount'), align: 'right', format: money }
              ]}
              rows={data.statuses}
              emptyText={t('reportInsights.noPayments', 'No payments were created in this period.')}
            />
          )}
        </InsightCard>

        <InsightCard
          title={t('reportInsights.methodsTitle', 'Success rate by payment method')}
          subtitle={t('reportInsights.methodsSub', 'Share of payments with each method that were paid')}
          view={methodView}
          onViewChange={setMethodView}
          t={t}
        >
          {methodView === 'chart' ? (
            <RankedBars
              rows={data.methods}
              valueKey="success_rate"
              format={pct}
              max={100}
              describe={(r) => t('reportInsights.methodLine', '{paid} of {total} paid · {amount}', { paid: r.paid, total: r.payments, amount: money(r.paid_amount) })}
              emptyText={t('reportInsights.noPayments', 'No payments were created in this period.')}
            />
          ) : (
            <DataTable
              columns={[
                { key: 'name', label: t('reportInsights.colMethod', 'Method') },
                { key: 'payments', label: t('reportInsights.colPayments', 'Payments'), align: 'right', format: num },
                { key: 'paid', label: t('reportInsights.colPaid', 'Paid'), align: 'right', format: num },
                { key: 'success_rate', label: t('reportInsights.colSuccess', 'Success'), align: 'right', format: pct },
                { key: 'paid_amount', label: t('reportInsights.colPaidAmount', 'Paid amount'), align: 'right', format: money }
              ]}
              rows={data.methods}
              emptyText={t('reportInsights.noPayments', 'No payments were created in this period.')}
            />
          )}
        </InsightCard>
      </div>

      <InsightCard
        title={t('reportInsights.stuckTitle', 'Payments pending for more than 24 hours')}
        subtitle={t('reportInsights.stuckSub', 'Oldest first. These are usually abandoned checkouts or payments stuck at the provider.')}
      >
        {stale.count > 0 && (
          <div className="mb-3">
            <Note tone="warning">
              {t('reportInsights.stuckNote', '{count} payments worth {amount} have been waiting for over a day. Check them with the provider or cancel them.', { count: stale.count, amount: money(stale.amount) })}
            </Note>
          </div>
        )}
        <DataTable
          columns={[
            { key: 'reference', label: t('reportInsights.colReference', 'Reference') },
            { key: 'business', label: t('reportInsights.colBusiness', 'Business'), format: (v) => v || '—' },
            { key: 'method', label: t('reportInsights.colMethod', 'Method') },
            { key: 'amount', label: t('reportInsights.colAmount', 'Amount'), align: 'right', format: money },
            { key: 'hours_pending', label: t('reportInsights.colWaiting', 'Waiting'), align: 'right', format: (v) => waitingText(v, t) }
          ]}
          rows={stale.oldest}
          emptyText={t('reportInsights.noStuck', 'No payment has been pending for more than 24 hours.')}
        />
      </InsightCard>
    </div>
  );
}
