import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, FileSpreadsheet, AlertTriangle } from 'lucide-react';
import ReportsHeader from './ReportsHeader';
import ReportsStats from './ReportsStats';
import ReportsTable from './ReportsTable';
import { exportToPDF, exportToExcel, formatExportStatus, formatExportLabel } from '../../utils/exportReports';
import { useAlert } from '../../context/AlertContext';
import placeService from '../../services/placeService';
import eventService from '../../services/eventService';
import userService from '../../services/userService';
import reviewService from '../../services/reviewService';
import categoryService from '../../services/categoryService';
import bookingService from '../../services/bookingService';
import tourService from '../../services/tourService';
import paymentService from '../../services/paymentService';
import payoutService from '../../services/payoutService';
import { useSearch } from '../../context/SearchContext';
import { getPageCache, setPageCache } from '../../utils/pageCache';
import { useLanguage } from '../../i18n';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import { resolveRangeDates, isInRange, getRangeLabel } from './reportRange';

const PAGE_SIZE = 100;
// Up to 5,000 rows per dataset; anything beyond that is reported in the incomplete-data banner.
const MAX_PAGES = 50;
const PARALLEL_PAGES = 5;

const pageRows = (resVal) => {
  if (!resVal) return [];
  if (Array.isArray(resVal)) return resVal;
  if (Array.isArray(resVal.data)) return resVal.data;
  if (Array.isArray(resVal.data?.data)) return resVal.data.data;
  for (const key of ['bookings', 'tours', 'payments', 'payouts']) {
    if (Array.isArray(resVal.data?.[key])) return resVal.data[key];
  }
  return [];
};
const pageMeta = (resVal) => resVal?.meta || resVal?.data?.pagination || resVal?.pagination || {};

/**
 * Loads every page of a list endpoint (up to MAX_PAGES) and returns one response
 * shaped { data: rows, meta: { total } }. Pages that fail are skipped, and the
 * shortfall then shows up as loaded < total.
 */
async function fetchAllPages(fetchPage) {
  const first = await fetchPage({ per_page: PAGE_SIZE, page: 1 });
  const meta = pageMeta(first);
  const lastPage = Math.min(Number(meta.last_page) || 1, MAX_PAGES);
  const rows = [...pageRows(first)];
  for (let page = 2; page <= lastPage; page += PARALLEL_PAGES) {
    const batch = [];
    for (let p = page; p < page + PARALLEL_PAGES && p <= lastPage; p += 1) {
      batch.push(fetchPage({ per_page: PAGE_SIZE, page: p }));
    }
    const results = await Promise.allSettled(batch);
    results.forEach((r) => { if (r.status === 'fulfilled') rows.push(...pageRows(r.value)); });
  }
  const total = Number(meta.total);
  return { data: rows, meta: { total: Number.isFinite(total) ? total : rows.length } };
}

const VALID_TABS = ['all', 'payments', 'payouts', 'bookings', 'places', 'events', 'tours', 'users', 'reviews', 'categories'];

const safeStr = (val, fallback = '') => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return String(val);
  if (typeof val === 'object') return val.name || val.title || val.label || fallback;
  return String(val);
};

const safeDateStr = (dateVal, fallback = 'N/A') => {
  if (!dateVal) return fallback;
  try {
    const value = String(dateVal).split('T')[0];
    return value || fallback;
  } catch {
    return fallback;
  }
};

export default function Reports() {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const { searchTerm, setSearchTerm, placeholder, setPlaceholder } = useSearch();

  // Tab persistence via search param + sessionStorage (defaults to 'all' master dataset)
  const [activeTab, setActiveTab] = useState(() => {
    const tabFromUrl = searchParams.get('tab');
    if (tabFromUrl && VALID_TABS.includes(tabFromUrl)) return tabFromUrl;
    const tabFromStorage = sessionStorage.getItem('reports_active_tab');
    if (tabFromStorage && VALID_TABS.includes(tabFromStorage)) return tabFromStorage;
    return 'all';
  });

  useEffect(() => {
    const tabPlaceholders = {
      all: t('reports.searchAllPlaceholder', 'Search all records across platform...'),
      payments: t('reports.searchPaymentsPlaceholder', 'Search payments & revenue report...'),
      payouts: t('reports.searchPayoutsPlaceholder', 'Search business payouts report...'),
      bookings: t('reports.searchBookingsPlaceholder', 'Search bookings report...'),
      places: t('reports.searchPlacesPlaceholder', 'Search places report...'),
      events: t('reports.searchEventsPlaceholder', 'Search events report...'),
      tours: t('reports.searchToursPlaceholder', 'Search tours report...'),
      users: t('reports.searchUsersPlaceholder', 'Search users report...'),
      reviews: t('reports.searchReviewsPlaceholder', 'Search reviews report...'),
      categories: t('reports.searchCategoriesPlaceholder', 'Search categories report...')
    };
    const desired = tabPlaceholders[activeTab] || t('reports.searchPlaceholder', 'Search reports...');
    if (setPlaceholder && placeholder !== desired) {
      setPlaceholder(desired);
    }
  }, [activeTab, setPlaceholder, t, placeholder]);

  const [dateRange, setDateRange] = useState({ preset: 'all', from: '', to: '' });
  const [statusFilter, setStatusFilter] = useState('All');
  const { showConfirm, showSuccess, showError } = useAlert();
  const [totalExports, setTotalExports] = useState(0);
  // { datasetKey: { loaded, total } } for datasets where the API holds more rows than were loaded.
  const [truncated, setTruncated] = useState({});

  const [isLoading, setIsLoading] = useState(() => !getPageCache('reports_datasets'));

  const [datasets, setDatasets] = useState(() => getPageCache('reports_datasets') || {
    all: [],
    payments: [],
    payouts: [],
    bookings: [],
    places: [],
    events: [],
    tours: [],
    users: [],
    reviews: [],
    categories: []
  });

  const loadAllReportsData = async () => {
    if (datasets.all.length === 0) {
      setIsLoading(true);
    }
    try {
      const [placesRes, eventsRes, usersRes, reviewsRes, categoriesRes, bookingsRes, toursRes, paymentsRes, payoutsRes] = await Promise.allSettled([
        fetchAllPages((params) => placeService.getPlaces(params)),
        fetchAllPages((params) => eventService.getEvents(params)),
        fetchAllPages((params) => userService.getUsers(params)),
        fetchAllPages((params) => reviewService.getReviews(params)),
        fetchAllPages((params) => categoryService.getCategories(params)),
        fetchAllPages((params) => bookingService.getBookings(params)),
        fetchAllPages((params) => tourService.getTours(params)),
        fetchAllPages((params) => paymentService.getPayments(params)),
        fetchAllPages((params) => payoutService.getPayouts(params))
      ]);

      const extractArray = (resVal) => {
        if (!resVal) return [];
        if (Array.isArray(resVal)) return resVal;
        if (Array.isArray(resVal.data)) return resVal.data;
        if (Array.isArray(resVal.data?.data)) return resVal.data.data;
        if (Array.isArray(resVal.data?.bookings)) return resVal.data.bookings;
        if (Array.isArray(resVal.data?.tours)) return resVal.data.tours;
        if (Array.isArray(resVal.data?.payments)) return resVal.data.payments;
        if (Array.isArray(resVal.data?.payouts)) return resVal.data.payouts;
        return [];
      };

      // Server-side totals, when the endpoint reports them, so cut-off datasets can be flagged.
      const reportedTotal = (res) => {
        if (res?.status !== 'fulfilled') return null;
        const v = res.value;
        const total = v?.meta?.total ?? v?.data?.pagination?.total ?? v?.pagination?.total;
        return total !== undefined && total !== null && Number.isFinite(Number(total)) ? Number(total) : null;
      };
      const nextTruncated = {};
      [['places', placesRes], ['events', eventsRes], ['users', usersRes], ['reviews', reviewsRes], ['categories', categoriesRes],
        ['bookings', bookingsRes], ['tours', toursRes], ['payments', paymentsRes], ['payouts', payoutsRes]].forEach(([key, res]) => {
        const loaded = res.status === 'fulfilled' ? extractArray(res.value).length : 0;
        const total = reportedTotal(res);
        if (total !== null && total > loaded) nextTruncated[key] = { loaded, total };
      });
      setTruncated(nextTruncated);

      const rawPlaces = placesRes.status === 'fulfilled' ? extractArray(placesRes.value) : [];
      const rawEvents = eventsRes.status === 'fulfilled' ? extractArray(eventsRes.value) : [];
      const rawUsers = usersRes.status === 'fulfilled' ? extractArray(usersRes.value) : [];
      const rawReviews = reviewsRes.status === 'fulfilled' ? extractArray(reviewsRes.value) : [];
      const rawCategories = categoriesRes.status === 'fulfilled' ? extractArray(categoriesRes.value) : [];
      const rawBookings = bookingsRes.status === 'fulfilled' ? extractArray(bookingsRes.value) : [];
      const rawTours = toursRes.status === 'fulfilled' ? extractArray(toursRes.value) : [];
      const rawPayments = paymentsRes.status === 'fulfilled' ? extractArray(paymentsRes.value) : [];
      const rawPayouts = payoutsRes.status === 'fulfilled' ? extractArray(payoutsRes.value) : [];

      // 1. Formatted Places
      const formattedPlaces = rawPlaces.filter(Boolean).map(p => {
        const catName = safeStr(p.category_name || (typeof p.category === 'object' ? p.category?.name : p.category), 'General');
        const provName = safeStr(p.province_name || (typeof p.province === 'object' ? p.province?.name : p.province), 'N/A');
        const placeDate = safeDateStr(p.created_at || p.createdAt);
        const pName = safeStr(p.name, 'Unnamed Place');
        return {
          id: p.id,
          entityType: 'Place',
          name: pName,
          category: catName,
          province: provName,
          rating: Number(p.rating ?? 0),
          reviews: Number(p.reviews_count || 0),
          status: safeStr(p.status, 'Unknown'),
          createdAt: placeDate,
          location: safeStr(p.address, 'N/A'),
          primaryName: pName,
          secondaryDetail: `${catName} • ${provName}`,
          date: placeDate
        };
      });

      // 2. Formatted Events
      const formattedEvents = rawEvents.filter(Boolean).map(e => {
        const startDate = safeDateStr(e.start_date || e.startDate);
        const endDate = safeDateStr(e.end_date || e.endDate);
        const loc = safeStr(e.location, 'N/A');
        const eTitle = safeStr(e.title, 'Untitled Event');
        return {
          id: e.id,
          entityType: 'Event',
          title: eTitle,
          location: loc,
          startDate,
          endDate,
          attendees: Number(e.attendees_count ?? 0),
          status: safeStr(e.status, 'Unknown'),
          primaryName: eTitle,
          secondaryDetail: loc,
          date: startDate
        };
      });

      // 3. Formatted Tours
      const formattedTours = rawTours.filter(Boolean).map(t => {
        const dest = safeStr(t.destination || (typeof t.province === 'object' ? t.province?.name : t.province), 'N/A');
        const tourPrice = parseFloat(t.price || t.price_per_person || 0);
        const tourCat = safeStr(typeof t.category === 'object' ? t.category?.name : t.category, 'Tour Package');
        const tourDate = safeDateStr(t.created_at);
        const tourTitle = safeStr(t.title, 'Tour Package');
        return {
          id: t.id,
          entityType: 'Tour',
          title: tourTitle,
          destination: dest,
          duration: safeStr(t.duration || (t.duration_days ? `${t.duration_days} Days` : null), 'N/A'),
          price_per_person: tourPrice,
          rating: Number(t.rating ?? 0),
          reviews_count: Number(t.reviews_count || 0),
          status: String(t.status || '').toLowerCase() === 'active' ? 'Active' : safeStr(t.status, 'Unknown'),
          category: tourCat,
          description: safeStr(t.description, 'N/A'),
          primaryName: tourTitle,
          secondaryDetail: `${dest} • $${tourPrice} / person`,
          date: tourDate
        };
      });

      // 4. Formatted Bookings
      const formattedBookings = rawBookings.filter(Boolean).map(b => {
        const code = safeStr(b.booking_code || b.booking_reference || (b.id ? `BK-${b.id}` : null), 'N/A');
        const sName = safeStr(b.service?.name || b.service_name, 'N/A');
        const bName = safeStr(b.business?.name || b.business_name, 'N/A');
        const cName = safeStr(b.user?.name || b.customer_name, 'N/A');
        const cEmail = safeStr(b.user?.email || b.customer_email, 'N/A');
        const price = Number(b.total_price) || 0;
        const bDate = safeDateStr(b.booking_date || b.created_at);
        const bStatus = String(b.status || '').toLowerCase();
        const normStatus = bStatus === 'confirmed' ? 'Active' : (bStatus === 'pending' ? 'Pending' : safeStr(b.status, 'Unknown'));
        return {
          id: b.id,
          entityType: 'Booking',
          booking_code: code,
          service_name: sName,
          business_name: bName,
          total_price: price,
          booking_date: bDate,
          status: normStatus,
          customer_name: cName,
          customer_email: cEmail,
          primaryName: `Booking #${code}`,
          secondaryDetail: `${sName} • $${price}`,
          date: bDate
        };
      });

      // 5. Formatted Users
      const formattedUsers = rawUsers.filter(Boolean).map(u => {
        const uName = safeStr(u.name, 'User');
        const uEmail = safeStr(u.email, 'N/A');
        const uRole = safeStr(u.role, 'User');
        const uDate = safeDateStr(u.created_at || u.joinedDate);
        return {
          id: u.id,
          entityType: 'User',
          name: uName,
          email: uEmail,
          role: uRole,
          joinedDate: uDate,
          reviewsCount: Number(u.reviews_count || 0),
          status: safeStr(u.status, 'Unknown'),
          primaryName: uName,
          secondaryDetail: `${uRole} • ${uEmail}`,
          date: uDate
        };
      });

      // 6. Formatted Reviews
      const formattedReviews = rawReviews.filter(Boolean).map(r => {
        const uName = safeStr(r.user_name || (typeof r.user === 'object' ? r.user?.name : r.user), 'N/A');
        const pName = safeStr(r.place_name || (typeof r.place === 'object' ? r.place?.name : r.place), 'N/A');
        const commentStr = safeStr(r.comment || r.title, '');
        const rDate = safeDateStr(r.created_at || r.date);
        const rRating = Number(r.rating ?? 0);
        return {
          id: r.id,
          entityType: 'Review',
          userName: uName,
          avatar: r.avatar || r.user_avatar || (typeof r.user === 'object' ? r.user?.avatar : null),
          placeName: pName,
          rating: rRating,
          comment: commentStr,
          createdAt: rDate,
          date: rDate,
          status: safeStr(r.status, 'Unknown'),
          primaryName: `${uName} on ${pName}`,
          secondaryDetail: `${rRating.toFixed(1)}★ • ${commentStr ? `"${commentStr.slice(0, 40)}..."` : 'Feedback'}`
        };
      });

      // 7. Formatted Categories
      const formattedCategories = rawCategories.filter(Boolean).map(c => {
        const cName = safeStr(c.name, 'Category');
        const cDesc = safeStr(c.description, 'N/A');
        const cPlaces = Number(c.places_count || 0);
        const cDate = safeDateStr(c.created_at);
        return {
          id: c.id,
          entityType: 'Category',
          name: cName,
          description: cDesc,
          totalPlaces: cPlaces,
          status: safeStr(c.status, 'Unknown'),
          primaryName: cName,
          secondaryDetail: `${cPlaces} Places Listed`,
          date: cDate
        };
      });

      // 8. Formatted Payments & Revenue
      const formattedPayments = rawPayments.filter(Boolean).map(p => {
        const ref = safeStr(p.payment_reference || (p.id ? `PAY-${p.id}` : null), 'N/A');
        const bCode = safeStr(p.booking?.booking_code || p.booking_code, 'N/A');
        const cName = safeStr(p.customer?.name || p.user?.name || p.customer_name, 'Guest Traveler');
        const bName = safeStr(p.business?.name || p.booking?.business?.name || p.business_name, 'Angkor Tourism Partner');
        const sName = safeStr(p.booking?.service?.name || p.service_name, 'Tourism Experience');
        const method = safeStr(p.payment_method || 'KHQR', 'KHQR').toUpperCase();
        const amt = Number(p.amount) || 0;
        const pDate = safeDateStr(p.paid_at || p.created_at);
        const rawStatus = String(p.status || '').toLowerCase();
        const normStatus = rawStatus === 'paid' ? 'Active' : (rawStatus === 'pending' ? 'Pending' : safeStr(p.status, 'Unknown'));
        return {
          id: p.id,
          entityType: 'Payment',
          payment_reference: ref,
          booking_code: bCode,
          customer_name: cName,
          business_name: bName,
          service_name: sName,
          payment_method: method,
          amount: amt,
          currency: p.currency || 'USD',
          status: normStatus,
          rawStatus: p.status,
          date: pDate,
          createdAt: pDate,
          primaryName: `Payment #${ref}`,
          secondaryDetail: `${method} • $${amt.toFixed(2)} (${cName})`,
        };
      });

      // 9. Formatted Payout Settlements
      const formattedPayouts = rawPayouts.filter(Boolean).map(po => {
        const ref = safeStr(po.settlement_reference || po.payout_reference || (po.id ? `PO-${po.id}` : null), 'N/A');
        const bName = safeStr(po.business?.name || po.business_name, 'Partner Business');
        const amt = Number(po.amount) || 0;
        const poDate = safeDateStr(po.created_at);
        const rawStatus = String(po.status || '').toLowerCase();
        const normStatus = ['approved', 'completed'].includes(rawStatus) ? 'Active' : (rawStatus === 'pending' ? 'Pending' : safeStr(po.status, 'Unknown'));
        const bankName = safeStr(po.bank_name, 'ABA Bank / KHQR');
        const accName = safeStr(po.bank_account_name, 'Merchant Account');
        const accNum = safeStr(po.bank_account_number, 'N/A');
        return {
          id: po.id,
          entityType: 'Payout',
          payout_reference: ref,
          business_name: bName,
          amount: amt,
          bank_name: bankName,
          account_name: accName,
          account_number: accNum,
          status: normStatus,
          rawStatus: po.status,
          date: poDate,
          createdAt: poDate,
          primaryName: `Payout #${ref}`,
          secondaryDetail: `${bName} • $${amt.toFixed(2)} (${bankName})`,
        };
      });

      // Master Consolidated Dataset (All records united across platform)
      const combinedAll = [
        ...formattedPayments,
        ...formattedPayouts,
        ...formattedBookings,
        ...formattedPlaces,
        ...formattedEvents,
        ...formattedTours,
        ...formattedUsers,
        ...formattedReviews,
        ...formattedCategories
      ];

      // Sort by date descending
      combinedAll.sort((a, b) => {
        const dateA = a.date || a.createdAt || a.startDate || '';
        const dateB = b.date || b.createdAt || b.startDate || '';
        return String(dateB).localeCompare(String(dateA));
      });

      const newDatasets = {
        all: combinedAll,
        payments: formattedPayments,
        payouts: formattedPayouts,
        bookings: formattedBookings,
        places: formattedPlaces,
        events: formattedEvents,
        tours: formattedTours,
        users: formattedUsers,
        reviews: formattedReviews,
        categories: formattedCategories
      };

      setDatasets(newDatasets);
      setPageCache('reports_datasets', newDatasets);
    } catch (e) {
      console.error('Failed to load reports datasets from API:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAllReportsData();
  }, []);

  useRealtimeSync(
    loadAllReportsData,
    25000,
    [
      'booking_updated',
      'payment_updated',
      'payout_updated',
      'place_updated',
      'event_updated',
      'tour_updated',
      'user_updated',
      'review_updated',
      'category_updated',
    ]
  );

  const currentDataset = datasets[activeTab] || datasets.all || [];

  const rangeBounds = resolveRangeDates(dateRange);
  const rangeLabel = getRangeLabel(dateRange, t);

  // Date range, search and status filters, shared by the table and every export.
  const matchesFilters = (item) => {
    const itemDate = item.date || item.createdAt || item.startDate || item.joinedDate || item.booking_date;

    // Events count when their run overlaps the range; other rows by their own date.
    const matchesDate = item.startDate && item.endDate
      ? isInRange(rangeBounds, item.startDate, item.endDate)
      : isInRange(rangeBounds, itemDate);

    const term = (searchTerm || '').trim().toLowerCase();
    const matchesSearch = !term || Object.values(item).some(val =>
      val !== null && val !== undefined && String(val).toLowerCase().includes(term)
    );

    let matchesStatus = true;
    if (statusFilter !== 'All') {
      const s = String(item.status || '').toLowerCase();
      const f = statusFilter.toLowerCase();
      if (f === 'active') {
        matchesStatus = ['active', 'approved', 'completed', 'confirmed', 'published'].includes(s);
      } else if (f === 'pending') {
        matchesStatus = ['pending', 'upcoming', 'scheduled', 'draft', 'under_review'].includes(s);
      } else if (f === 'suspended') {
        matchesStatus = ['suspended', 'flagged', 'inactive', 'rejected', 'cancelled'].includes(s);
      } else {
        matchesStatus = s.includes(f);
      }
    }

    return matchesDate && matchesSearch && matchesStatus;
  };

  const filteredData = currentDataset.filter(matchesFilters);

  const handleTabChange = (tabId) => {
    const validTab = VALID_TABS.includes(tabId) ? tabId : 'all';
    setActiveTab(validTab);
    sessionStorage.setItem('reports_active_tab', validTab);
    if (validTab === 'all') {
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ tab: validTab }, { replace: true });
    }
  };

  const handleResetFilter = () => {
    setDateRange({ preset: 'all', from: '', to: '' });
    setSearchTerm('');
    setStatusFilter('All');
    loadAllReportsData();
  };

  // Datasets in the current tab that the browser only partly loaded.
  const truncatedKeys = Object.keys(truncated).filter((key) => activeTab === 'all' || key === activeTab);
  const truncatedSummary = truncatedKeys
    .map((key) => `${key} (${truncated[key].loaded} / ${truncated[key].total})`)
    .join(', ');
  const truncationNote = truncatedKeys.length > 0
    ? ' ' + t('reports.truncatedExportNote', { list: truncatedSummary })
    : '';

  const handleOpenExportPDF = async () => {
    const tabName = activeTab === 'all'
      ? t('reports.tabAllRecords', 'All Records')
      : (activeTab ? (activeTab.charAt(0).toUpperCase() + activeTab.slice(1)) : 'Data');
    const recordCount = filteredData.length;

    const confirmed = await showConfirm({
      title: t('reports.exportPdfConfirmation', 'Export PDF Report Confirmation'),
      message: t('reports.confirmPdfExportMessage', { tab: tabName, count: recordCount }, `Are you sure you want to export the "${tabName}" dataset (${recordCount} items) as a styled PDF document?`) + truncationNote,
      confirmText: t('reports.btnExportPdf', 'Export PDF'),
      cancelText: t('common.cancel', 'Cancel'),
      type: 'danger',
      customIcon: (
        <div className="w-16 h-16 rounded-md bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 ring-8 ring-red-50/70 dark:ring-red-950/30 flex items-center justify-center shadow-xs">
          <FileText size={30} />
        </div>
      )
    });

    if (!confirmed) return;

    try {
      const todayStr = new Date().toISOString().slice(0, 10);
      let headers = [];
      let rows = [];

      if (activeTab === 'all') {
        headers = ['#', 'Type', 'ID', 'Title / Subject', 'Category / Detail', 'Status', 'Date'];
        rows = filteredData.map((r, idx) => [
          idx + 1,
          r.entityType || 'Record',
          r.id,
          r.primaryName || r.name || r.title || r.userName || 'N/A',
          r.secondaryDetail || r.category || r.destination || r.email || 'N/A',
          formatExportStatus(r.status),
          r.date || r.createdAt || r.startDate || 'N/A'
        ]);
      } else if (activeTab === 'payments') {
        headers = ['ID', 'Payment Ref', 'Booking Code', 'Customer', 'Partner Business', 'Method', 'Amount ($)', 'Status', 'Date'];
        rows = filteredData.map(r => [r.id, r.payment_reference, r.booking_code, r.customer_name, r.business_name, r.payment_method, `$${Number(r.amount || 0).toFixed(2)}`, formatExportStatus(r.status), r.date]);
      } else if (activeTab === 'payouts') {
        headers = ['ID', 'Payout Ref', 'Partner Business', 'Bank / Gateway', 'Account Name', 'Amount ($)', 'Status', 'Settlement Date'];
        rows = filteredData.map(r => [r.id, r.payout_reference, r.business_name, r.bank_name, r.account_name, `$${Number(r.amount || 0).toFixed(2)}`, formatExportStatus(r.status), r.date]);
      } else if (activeTab === 'places') {
        headers = ['ID', 'Place Name', 'Category', 'Province', 'Rating', 'Reviews', 'Status', 'Created Date'];
        rows = filteredData.map(r => [r.id, r.name, r.category, r.province, r.rating, r.reviews, formatExportStatus(r.status), r.createdAt]);
      } else if (activeTab === 'events') {
        headers = ['ID', 'Event Title', 'Location', 'Start Date', 'End Date', 'Attendees', 'Status'];
        rows = filteredData.map(r => [r.id, r.title, r.location, r.startDate, r.endDate, r.attendees, formatExportStatus(r.status)]);
      } else if (activeTab === 'tours') {
        headers = ['ID', 'Tour Title', 'Destination', 'Duration', 'Price / Person ($)', 'Rating', 'Status'];
        rows = filteredData.map(r => [r.id, r.title, r.destination, r.duration, `$${Number(r.price_per_person || 0).toFixed(2)}`, r.rating, formatExportStatus(r.status)]);
      } else if (activeTab === 'bookings') {
        headers = ['ID', 'Booking Code', 'Guest Name', 'Service Name', 'Date', 'Price ($)', 'Status'];
        rows = filteredData.map(r => [r.id, r.booking_code, r.customer_name || 'Guest', r.service_name, r.booking_date || r.date, `$${Number(r.total_price || 0).toFixed(2)}`, formatExportStatus(r.status)]);
      } else if (activeTab === 'users') {
        headers = ['User ID', 'Full Name', 'Email', 'Role', 'Joined Date', 'Reviews Written', 'Status'];
        rows = filteredData.map(r => [r.id, r.name, r.email, formatExportLabel(r.role, 'User'), r.joinedDate, r.reviewsCount, formatExportStatus(r.status)]);
      } else if (activeTab === 'reviews') {
        headers = ['ID', 'User Name', 'Target Place', 'Rating', 'Comment', 'Date', 'Status'];
        rows = filteredData.map(r => [r.id, r.userName, r.placeName, r.rating, r.comment, r.date, formatExportStatus(r.status)]);
      } else if (activeTab === 'categories') {
        headers = ['Category ID', 'Category Name', 'Description', 'Total Places', 'Status'];
        rows = filteredData.map(r => [r.id, r.name, r.description, r.totalPlaces, formatExportStatus(r.status)]);
      }

      const activeCount = filteredData.filter(item => ['active', 'approved', 'completed', 'confirmed', 'published'].includes(String(item.status || '').toLowerCase())).length;

      const result = exportToPDF({
        title: `${tabName.toUpperCase()} DATASET REPORT`,
        subtitle: `Consolidated dataset export for "${tabName}" with active search and status filters applied. Period: ${rangeLabel}.`,
        headers,
        rows,
        summaryCards: [
          { label: 'Dataset Scope', value: tabName, accent: [0, 62, 131] },
          { label: 'Total Records', value: String(recordCount), accent: [16, 185, 129] },
          { label: 'Active / Completed', value: String(activeCount), accent: [6, 182, 212] },
          { label: 'Status Filter', value: statusFilter, accent: [99, 102, 241] },
        ],
        filename: `Tourism_${activeTab === 'all' ? 'All_Records_Master' : (activeTab.charAt(0).toUpperCase() + activeTab.slice(1))}_Report_${todayStr}.pdf`
      });

      if (result.success) {
        setTotalExports(prev => prev + 1);
        showSuccess(
          t('reports.pdfExportSuccess', { tab: tabName, count: recordCount }, `The "${tabName}" dataset (${recordCount} items) has been exported to PDF successfully.`),
          t('reports.pdfExportedSuccessTitle', 'PDF Exported Successfully')
        );
      } else {
        showError(
          result.error || t('reports.pdfExportFailed', 'Failed to generate PDF report document.'), 
          t('reports.exportFailedTitle', 'Export Failed')
        );
      }
    } catch (e) {
      showError(
        e.message || t('reports.pdfExportFailed', 'Failed to generate PDF report document.'), 
        t('reports.exportFailedTitle', 'Export Failed')
      );
    }
  };

  const handleOpenExportExcel = async () => {
    const tabName = activeTab === 'all'
      ? t('reports.tabAllRecords', 'All Records')
      : (activeTab ? (activeTab.charAt(0).toUpperCase() + activeTab.slice(1)) : 'Data');
    const recordCount = filteredData.length;

    const confirmed = await showConfirm({
      title: t('reports.exportExcelConfirmation', 'Export Excel Spreadsheet Confirmation'),
      message: t('reports.confirmExcelExportMessage', { tab: tabName, count: recordCount }, `Are you sure you want to export the "${tabName}" dataset (${recordCount} items) as an Excel spreadsheet?`) + (activeTab === 'all' ? t('reports.excelMasterNote', ' This will generate a comprehensive workbook with all datasets in separate sheets.') : '') + truncationNote,
      confirmText: t('reports.btnExportExcel', 'Export Excel'),
      cancelText: t('common.cancel', 'Cancel'),
      type: 'success',
      customIcon: (
        <div className="w-16 h-16 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 ring-8 ring-emerald-50/70 dark:ring-emerald-950/30 flex items-center justify-center shadow-xs">
          <FileSpreadsheet size={30} />
        </div>
      )
    });

    if (!confirmed) return;

    try {
      const todayStr = new Date().toISOString().slice(0, 10);
      let result;

      if (activeTab === 'all') {
        // Multi-Sheet Master Workbook Export
        const sheets = [
          {
            name: 'All Records Master',
            data: filteredData.map((r, idx) => ({
              '#': idx + 1,
              'Dataset Type': r.entityType || 'Record',
              'Record ID': r.id,
              'Title / Subject': r.primaryName || r.name || r.title || r.booking_code || r.userName || '',
              'Category / Detail': r.secondaryDetail || r.category || r.destination || r.role || '',
              'Status': formatExportStatus(r.status),
              'Date': r.date || r.createdAt || r.startDate || ''
            }))
          },
          {
            name: 'Payments & Revenue',
            data: (datasets.payments || []).filter(matchesFilters).map(p => ({
              'Payment ID': p.id,
              'Payment Reference': p.payment_reference,
              'Booking Code': p.booking_code,
              'Customer Name': p.customer_name,
              'Partner Business': p.business_name,
              'Payment Method': p.payment_method,
              'Amount ($)': Number(p.amount || 0).toFixed(2),
              'Currency': p.currency,
              'Status': formatExportStatus(p.status),
              'Payment Date': p.date
            }))
          },
          {
            name: 'Payout Settlements',
            data: (datasets.payouts || []).filter(matchesFilters).map(po => ({
              'Payout ID': po.id,
              'Payout Reference': po.payout_reference,
              'Business Partner': po.business_name,
              'Bank Name': po.bank_name,
              'Account Name': po.account_name,
              'Account Number': po.account_number,
              'Disbursed Amount ($)': Number(po.amount || 0).toFixed(2),
              'Settlement Status': formatExportStatus(po.status),
              'Request Date': po.date
            }))
          },
          {
            name: 'Places',
            data: datasets.places.filter(matchesFilters).map(p => ({
              'ID': p.id,
              'Place Name': p.name,
              'Category': p.category,
              'Province': p.province,
              'Rating': p.rating,
              'Reviews Count': p.reviews,
              'Status': formatExportStatus(p.status),
              'Created Date': p.createdAt,
              'Location': p.location
            }))
          },
          {
            name: 'Events',
            data: datasets.events.filter(matchesFilters).map(e => ({
              'ID': e.id,
              'Event Title': e.title,
              'Location': e.location,
              'Start Date': e.startDate,
              'End Date': e.endDate,
              'Attendees': e.attendees,
              'Status': formatExportStatus(e.status)
            }))
          },
          {
            name: 'Tours',
            data: datasets.tours.filter(matchesFilters).map(t => ({
              'ID': t.id,
              'Tour Title': t.title,
              'Destination': t.destination,
              'Duration': t.duration,
              'Price ($)': Number(t.price_per_person || 0).toFixed(2),
              'Rating': t.rating,
              'Status': formatExportStatus(t.status),
              'Category': t.category
            }))
          },
          {
            name: 'Bookings',
            data: datasets.bookings.filter(matchesFilters).map(b => ({
              'ID': b.id,
              'Booking Code': b.booking_code,
              'Guest': b.customer_name || 'Traveler',
              'Email': b.customer_email,
              'Service': b.service_name,
              'Partner': b.business_name,
              'Date': b.booking_date || b.date,
              'Total Price ($)': Number(b.total_price || 0).toFixed(2),
              'Status': formatExportStatus(b.status)
            }))
          },
          {
            name: 'Users',
            data: datasets.users.filter(matchesFilters).map(u => ({
              'User ID': u.id,
              'Full Name': u.name,
              'Email': u.email,
              'Role': formatExportLabel(u.role, 'User'),
              'Joined Date': u.joinedDate,
              'Reviews Written': u.reviewsCount,
              'Status': formatExportStatus(u.status)
            }))
          },
          {
            name: 'Reviews',
            data: datasets.reviews.filter(matchesFilters).map(r => ({
              'ID': r.id,
              'Reviewer': r.userName,
              'Target Place': r.placeName,
              'Rating': r.rating,
              'Comment': r.comment,
              'Date': r.date,
              'Status': formatExportStatus(r.status)
            }))
          },
          {
            name: 'Categories',
            data: datasets.categories.filter(matchesFilters).map(c => ({
              'ID': c.id,
              'Category Name': c.name,
              'Description': c.description,
              'Total Places': c.totalPlaces,
              'Status': formatExportStatus(c.status)
            }))
          }
        ];

        result = exportToExcel({
          sheets,
          filename: `Tourism_All_Data_Master_${todayStr}.xlsx`
        });
      } else {
        // Single sheet export for specific active dataset
        const cleanTabData = filteredData.map(item => {
          const rowCopy = { ...item };
          delete rowCopy.primaryName;
          delete rowCopy.secondaryDetail;
          delete rowCopy.avatar;
          if (rowCopy.status) rowCopy.status = formatExportStatus(rowCopy.status);
          return rowCopy;
        });

        result = exportToExcel({
          data: cleanTabData,
          sheetName: `${activeTab.toUpperCase()} Report`,
          title: `${tabName} Dataset Report`,
          subtitle: `Period: ${rangeLabel}  |  Filter: ${statusFilter}  |  Total Records: ${recordCount}  |  Generated: ${new Date().toLocaleString()}`,
          filename: `Tourism_${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}_Report_${todayStr}.xlsx`
        });
      }

      if (result.success) {
        setTotalExports(prev => prev + 1);
        showSuccess(
          t('reports.excelExportSuccess', { tab: tabName, count: recordCount }, `The "${tabName}" dataset (${recordCount} items) has been exported to Excel successfully.`),
          t('reports.excelExportedSuccessTitle', 'Excel Exported Successfully')
        );
      } else {
        showError(
          result.error || t('reports.excelExportFailed', 'Failed to generate Excel spreadsheet.'), 
          t('reports.exportFailedTitle', 'Export Failed')
        );
      }
    } catch (e) {
      showError(
        e.message || t('reports.excelExportFailed', 'Failed to generate Excel spreadsheet.'), 
        t('reports.exportFailedTitle', 'Export Failed')
      );
    }
  };

  const totalCount = filteredData.length;
  const activeCount = filteredData.filter(i =>
    ['active', 'approved', 'completed', 'confirmed', 'published'].includes(String(i.status || '').toLowerCase())
  ).length;

  const ratedItems = filteredData.filter(i => Number(i.rating) > 0);
  const avgRating = ratedItems.length > 0
    ? (ratedItems.reduce((acc, curr) => acc + Number(curr.rating), 0) / ratedItems.length).toFixed(1)
    : null;

  return (
    <div className="flex flex-col">

      <ReportsHeader
        dateRange={dateRange}
        setDateRange={setDateRange}
        onResetFilter={handleResetFilter}
        onExportPDF={handleOpenExportPDF}
        onExportExcel={handleOpenExportExcel}
      />

      <ReportsStats
        totalCount={totalCount}
        activeCount={activeCount}
        avgRating={avgRating}
        totalExports={totalExports}
        activeTab={activeTab}
        data={filteredData}
      />

      {truncatedKeys.length > 0 && (
        <div className="mb-4 p-3 rounded-md border border-[var(--color-warning-border)] dark:border-[var(--color-warning-dark-border)] bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)] flex items-start gap-2 text-xs text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
          <span>
            {t('reports.truncatedBanner', { list: truncatedSummary })}
          </span>
        </div>
      )}

      <ReportsTable
        activeTab={activeTab}
        onTabChange={handleTabChange}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        data={filteredData}
        isLoading={isLoading}
      />
    </div>
  );
}
