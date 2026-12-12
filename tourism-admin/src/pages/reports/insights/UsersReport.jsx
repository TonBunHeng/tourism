import { useState } from 'react';
import { BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { InsightCard, StatTiles, DataTable, SeriesLegend, ChartTooltip, ChartFrame, Note } from './InsightKit';
import { SERIES, SURFACE, axisProps, gridProps, num, pct } from './vizTokens';
import { stackTopShape } from './stackShape';

const GROUPS = ['tourists', 'business_owners', 'staff'];

export default function UsersReport({ data, t }) {
  const [newView, setNewView] = useState('chart');
  const [totalView, setTotalView] = useState('chart');
  const growth = data.growth;
  const customers = data.customers;

  const groupLabel = {
    tourists: t('reportInsights.groupTourists', 'Tourists'),
    business_owners: t('reportInsights.groupBusinessOwners', 'Business owners'),
    staff: t('reportInsights.groupStaff', 'Staff (admins and editors)')
  };

  const tiles = [];
  if (growth) {
    tiles.push(
      { label: t('reportInsights.newUsers', 'New accounts'), value: num(growth.new_users), sub: t('reportInsights.newUsersSplit', '{tourists} tourists · {owners} business owners', { tourists: growth.by_role.tourists, owners: growth.by_role.business_owners }) },
      { label: t('reportInsights.activeUsers', 'Active in period'), value: num(growth.active_users), sub: t('reportInsights.activeUsersSub', 'Last seen during the period, out of {total} accounts', { total: num(growth.total_users) }) }
    );
  }
  if (customers) {
    tiles.push(
      { label: t('reportInsights.customers', 'Customers who booked'), value: num(customers.customers), sub: t('reportInsights.firstTimeSub', '{count} booked for the first time', { count: customers.first_time_customers }) },
      { label: t('reportInsights.repeatCustomers', 'Repeat customers'), value: pct(customers.repeat_rate), sub: t('reportInsights.repeatSub', '{count} booked twice or more · {avg} bookings each on average', { count: customers.repeat_customers, avg: customers.bookings_per_customer ?? '—' }) }
    );
  }

  const newEmpty = !growth || growth.trend.every((r) => GROUPS.every((g) => !r[g]));

  return (
    <div className="space-y-4">
      {tiles.length > 0 && <StatTiles items={tiles} />}

      {!growth && (
        <Note>
          {t('reportInsights.growthUnavailable', 'Accounts have no province, business or category, so account growth is hidden while those filters are set. Customer figures above still follow the filters.')}
        </Note>
      )}

      {growth && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <InsightCard
            title={t('reportInsights.newUsersTitle', 'New accounts over time')}
            subtitle={t('reportInsights.newUsersSub', 'Sign-ups in each period, by account type')}
            view={newView}
            onViewChange={setNewView}
            t={t}
          >
            {newView === 'chart' ? (
              <>
                <SeriesLegend items={GROUPS.map((g, i) => ({ label: groupLabel[g], color: SERIES[i] }))} />
                <ChartFrame height={220} empty={newEmpty} emptyText={t('reportInsights.noNewUsers', 'No accounts were created in this period.')}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={growth.trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="label" {...axisProps} />
                      <YAxis {...axisProps} axisLine={false} allowDecimals={false} width={36} />
                      <Tooltip
                        cursor={{ fill: 'var(--viz-track)' }}
                        content={(props) => (
                          <ChartTooltip {...props} rows={(d) => ({ items: GROUPS.map((g, i) => ({ label: groupLabel[g], value: num(d[g]), color: SERIES[i] })) })} />
                        )}
                      />
                      {GROUPS.map((g, i) => (
                        <Bar key={g} dataKey={g} stackId="users" fill={SERIES[i]} stroke={SURFACE} strokeWidth={1} maxBarSize={24} shape={stackTopShape(GROUPS, g)} name={groupLabel[g]} isAnimationActive={false} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </ChartFrame>
              </>
            ) : (
              <DataTable
                columns={[
                  { key: 'label', label: t('reportInsights.colPeriod', 'Period') },
                  ...GROUPS.map((g) => ({ key: g, label: groupLabel[g], align: 'right', format: num }))
                ]}
                rows={growth.trend}
              />
            )}
          </InsightCard>

          <InsightCard
            title={t('reportInsights.totalUsersTitle', 'Total accounts')}
            subtitle={t('reportInsights.totalUsersSub', 'All accounts at the end of each period')}
            view={totalView}
            onViewChange={setTotalView}
            t={t}
          >
            {totalView === 'chart' ? (
              <ChartFrame height={250}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={growth.trend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="label" {...axisProps} />
                    <YAxis {...axisProps} axisLine={false} allowDecimals={false} width={36} />
                    <Tooltip
                      cursor={{ stroke: 'var(--viz-axis)', strokeWidth: 1 }}
                      content={(props) => (
                        <ChartTooltip {...props} rows={(d) => ({ items: [{ label: t('reportInsights.totalAccounts', 'Accounts'), value: num(d.total_users), color: SERIES[0] }] })} />
                      )}
                    />
                    <Area type="monotone" dataKey="total_users" stroke={SERIES[0]} strokeWidth={2} fill={SERIES[0]} fillOpacity={0.1} connectNulls={false} activeDot={{ r: 5, stroke: 'var(--viz-surface)', strokeWidth: 2 }} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartFrame>
            ) : (
              <DataTable
                columns={[
                  { key: 'label', label: t('reportInsights.colPeriod', 'Period') },
                  { key: 'total_users', label: t('reportInsights.totalAccounts', 'Accounts'), align: 'right', format: num }
                ]}
                rows={growth.trend}
              />
            )}
          </InsightCard>
        </div>
      )}
    </div>
  );
}
