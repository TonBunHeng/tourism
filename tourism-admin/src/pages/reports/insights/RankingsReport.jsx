import { useState } from 'react';
import { InsightCard, RankedBars, DataTable, EmptyNote } from './InsightKit';
import { money, num, pct } from './vizTokens';

function RankingCard({ title, subtitle, rows, valueKey, format, describe, columns, emptyText, unavailableText, t }) {
  const [view, setView] = useState('chart');
  if (rows === null) {
    return (
      <InsightCard title={title} subtitle={subtitle}>
        <EmptyNote text={unavailableText} />
      </InsightCard>
    );
  }
  return (
    <InsightCard title={title} subtitle={subtitle} view={view} onViewChange={setView} t={t}>
      {view === 'chart' ? (
        <RankedBars rows={rows} valueKey={valueKey} format={format} describe={describe} emptyText={emptyText} />
      ) : (
        <DataTable columns={columns} rows={rows} emptyText={emptyText} />
      )}
    </InsightCard>
  );
}

export default function RankingsReport({ data, t }) {
  const unavailable = t('reportInsights.rankingUnavailable', 'This ranking cannot be narrowed by the chosen filters.');
  const noBookings = t('reportInsights.noBookings', 'No bookings were created in this period.');
  const rating = (v) => (v === null || v === undefined ? '—' : `${v} ★`);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <RankingCard
        t={t}
        title={t('reportInsights.topBusinesses', 'Top businesses by paid revenue')}
        subtitle={t('reportInsights.topBusinessesSub', 'Top 10 in the period')}
        rows={data.businesses}
        valueKey="revenue"
        format={money}
        describe={(r) => t('reportInsights.businessLine', '{bookings} bookings · {rate} cancelled', { bookings: r.bookings, rate: pct(r.cancellation_rate) })}
        columns={[
          { key: 'name', label: t('reportInsights.colBusiness', 'Business') },
          { key: 'revenue', label: t('reportInsights.paidRevenue', 'Paid revenue'), align: 'right', format: money },
          { key: 'bookings', label: t('reportInsights.colBookings', 'Bookings'), align: 'right', format: num },
          { key: 'cancellation_rate', label: t('reportInsights.colCancelled', 'Cancelled'), align: 'right', format: pct },
          { key: 'rating', label: t('reportInsights.colRating', 'Rating'), align: 'right', format: rating }
        ]}
        emptyText={noBookings}
        unavailableText={unavailable}
      />

      <RankingCard
        t={t}
        title={t('reportInsights.topPlaces', 'Most saved places')}
        subtitle={t('reportInsights.topPlacesSub', 'Places travellers added to favourites in the period')}
        rows={data.places}
        valueKey="favorites"
        format={num}
        describe={(r) => t('reportInsights.placeLine', '{reviews} reviews in period · overall rating {rating}', { reviews: r.reviews, rating: rating(r.rating) })}
        columns={[
          { key: 'name', label: t('reportInsights.colPlace', 'Place') },
          { key: 'favorites', label: t('reportInsights.colFavorites', 'Saved'), align: 'right', format: num },
          { key: 'reviews', label: t('reportInsights.colReviews', 'Reviews'), align: 'right', format: num },
          { key: 'rating', label: t('reportInsights.colRating', 'Rating'), align: 'right', format: rating }
        ]}
        emptyText={t('reportInsights.noFavorites', 'No places were saved in this period.')}
        unavailableText={unavailable}
      />

      <RankingCard
        t={t}
        title={t('reportInsights.topProvinces', 'Provinces by bookings')}
        subtitle={t('reportInsights.topProvincesSub', 'Where the booked businesses are')}
        rows={data.provinces}
        valueKey="bookings"
        format={num}
        describe={(r) => t('reportInsights.revenueLine', '{value} paid revenue', { value: money(r.revenue) })}
        columns={[
          { key: 'name', label: t('reportInsights.colProvince', 'Province') },
          { key: 'bookings', label: t('reportInsights.colBookings', 'Bookings'), align: 'right', format: num },
          { key: 'revenue', label: t('reportInsights.paidRevenue', 'Paid revenue'), align: 'right', format: money }
        ]}
        emptyText={noBookings}
        unavailableText={unavailable}
      />

      <RankingCard
        t={t}
        title={t('reportInsights.topCategories', 'Business categories by bookings')}
        subtitle={t('reportInsights.topCategoriesSub', 'Category of the booked business')}
        rows={data.categories}
        valueKey="bookings"
        format={num}
        describe={(r) => t('reportInsights.revenueLine', '{value} paid revenue', { value: money(r.revenue) })}
        columns={[
          { key: 'name', label: t('reportInsights.colCategory', 'Category') },
          { key: 'bookings', label: t('reportInsights.colBookings', 'Bookings'), align: 'right', format: num },
          { key: 'revenue', label: t('reportInsights.paidRevenue', 'Paid revenue'), align: 'right', format: money }
        ]}
        emptyText={noBookings}
        unavailableText={unavailable}
      />
    </div>
  );
}
