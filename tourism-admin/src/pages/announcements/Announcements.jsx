import { useState, useEffect, useCallback } from 'react';
import SimplePagination from '../../components/common/SimplePagination';
import AnnouncementsHeader from './AnnouncementsHeader';
import AnnouncementsStats from './AnnouncementsStats';
import AnnouncementsToolbar from './AnnouncementsToolbar';
import AnnouncementsList from './AnnouncementsList';
import AnnouncementComposeModal from './AnnouncementComposeModal';
import AnnouncementDetailsModal from './AnnouncementDetailsModal';
import announcementService, { getAnnouncementError } from '../../services/announcementService';
import { useAlert } from '../../context/AlertContext';
import { useSearch } from '../../context/SearchContext';
import { getPageCache, setPageCache, clearPageCache } from '../../utils/pageCache';
import { useLanguage } from '../../i18n';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import { formatAnnouncementDate } from './announcementOptions';

const CACHE_KEY = 'announcements_data';

export default function Announcements() {
  const { t } = useLanguage();
  const { showConfirm, showSuccess, showError } = useAlert();
  const { searchTerm } = useSearch();

  const cached = getPageCache(CACHE_KEY);
  const [announcements, setAnnouncements] = useState(() => cached?.announcements || []);
  const [stats, setStats] = useState(() => cached?.stats || {});
  const [isLoading, setIsLoading] = useState(() => !cached);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(() => cached?.totalRecords || 0);
  const [totalPages, setTotalPages] = useState(() => cached?.totalPages || 1);
  const itemsPerPage = 10;

  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [prevSearchTerm, setPrevSearchTerm] = useState(searchTerm);
  if (prevSearchTerm !== searchTerm) {
    setPrevSearchTerm(searchTerm);
    setCurrentPage(1);
  }

  const loadAnnouncements = useCallback(async () => {
    await Promise.resolve();
    if (!getPageCache(CACHE_KEY)) {
      setIsLoading(true);
    }
    try {
      const params = { page: currentPage, per_page: itemsPerPage };
      if (searchTerm) params.search = searchTerm;
      if (selectedCategory !== 'all') params.category = selectedCategory;
      if (selectedStatus !== 'all') params.status = selectedStatus;

      const res = await announcementService.getAnnouncements(params);
      const items = Array.isArray(res?.data) ? res.data : [];
      const total = res?.meta?.total ?? items.length;
      const pages = res?.meta?.last_page || Math.ceil(total / itemsPerPage) || 1;
      const nextStats = res?.meta?.stats || {};

      setAnnouncements(items);
      setTotalRecords(total);
      setTotalPages(pages);
      setStats(nextStats);

      if (currentPage === 1 && !searchTerm && selectedCategory === 'all' && selectedStatus === 'all') {
        setPageCache(CACHE_KEY, { announcements: items, stats: nextStats, totalRecords: total, totalPages: pages });
      }
    } catch (err) {
      console.error('Failed to load announcements:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, searchTerm, selectedCategory, selectedStatus]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAnnouncements();
  }, [loadAnnouncements]);

  // Picks up scheduled announcements as the scheduler sends them.
  useRealtimeSync(loadAnnouncements, 15000);

  const reload = () => {
    clearPageCache(CACHE_KEY);
    loadAnnouncements();
  };

  const handleCategoryChange = (value) => {
    setSelectedCategory(value);
    setCurrentPage(1);
  };

  const handleStatusChange = (value) => {
    setSelectedStatus(value);
    setCurrentPage(1);
  };

  const handleCreated = (announcement) => {
    if (!announcement) return;
    if (announcement.status === 'scheduled') {
      showSuccess(
        t('announcements.scheduledSuccess', { date: formatAnnouncementDate(announcement.scheduled_at) }),
        t('announcements.scheduledTitle', 'Announcement Scheduled')
      );
    } else {
      showSuccess(
        t('announcements.sentSuccess', { count: announcement.recipients_count }),
        t('announcements.sentTitle', 'Announcement Sent')
      );
    }
    if (currentPage !== 1) {
      clearPageCache(CACHE_KEY);
      setCurrentPage(1);
    } else {
      reload();
    }
  };

  const handleCancel = async (a) => {
    const confirmed = await showConfirm({
      type: 'warning',
      title: t('announcements.confirmCancelTitle'),
      message: t('announcements.confirmCancelMsg', { title: a.title }),
      confirmText: t('announcements.confirmCancelBtn'),
      cancelText: t('common.cancel', 'Cancel'),
    });
    if (!confirmed) return;

    setBusyId(a.id);
    try {
      await announcementService.cancelAnnouncement(a.id);
      setViewing(null);
      showSuccess(t('announcements.cancelledSuccess'), t('announcements.cancelledTitle', 'Announcement Cancelled'));
      reload();
    } catch (err) {
      showError(getAnnouncementError(err, t('announcements.actionFailed')), t('announcements.actionFailedTitle', 'Action Failed'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRecall = async (a) => {
    const confirmed = await showConfirm({
      type: 'danger',
      title: t('announcements.confirmRecallTitle'),
      message: t('announcements.confirmRecallMsg', { title: a.title, count: a.recipients_count }),
      confirmText: t('announcements.confirmRecallBtn'),
      cancelText: t('common.cancel', 'Cancel'),
    });
    if (!confirmed) return;

    setBusyId(a.id);
    try {
      const res = await announcementService.recallAnnouncement(a.id);
      setViewing(null);
      showSuccess(
        t('announcements.recalledSuccess', { count: res?.data?.removed_count ?? 0 }),
        t('announcements.recalledTitle', 'Announcement Recalled')
      );
      reload();
    } catch (err) {
      showError(getAnnouncementError(err, t('announcements.actionFailed')), t('announcements.actionFailedTitle', 'Action Failed'));
    } finally {
      setBusyId(null);
    }
  };

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + announcements.length, totalRecords);

  return (
    <div className="flex flex-col">
      {/* Header Section */}
      <AnnouncementsHeader onOpenAddModal={() => setIsComposeOpen(true)} />

      {/* Stats Section */}
      <AnnouncementsStats stats={stats} />

      {/* Main Content Section */}
      <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-sm border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] overflow-hidden flex-1">
        <AnnouncementsToolbar
          selectedCategory={selectedCategory}
          onCategoryChange={handleCategoryChange}
          selectedStatus={selectedStatus}
          onStatusChange={handleStatusChange}
          totalCount={totalRecords}
        />

        {isLoading ? (
          <div className="p-12 text-center text-slate-500 dark:text-zinc-400 font-medium">
            {t('announcements.loading', 'Loading announcements...')}
          </div>
        ) : (
          <AnnouncementsList
            announcements={announcements}
            onView={setViewing}
            onCancel={handleCancel}
            onRecall={handleRecall}
            busyId={busyId}
            startIndex={startIndex}
          />
        )}

        {/* Simple Pagination Footer */}
        <SimplePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          startIndex={startIndex}
          endIndex={endIndex}
          totalRecords={totalRecords}
          label={t('announcements.paginationLabel', 'announcements')}
        />
      </div>

      {/* Compose Announcement Modal */}
      {isComposeOpen && (
        <AnnouncementComposeModal
          onClose={() => setIsComposeOpen(false)}
          onCreated={handleCreated}
        />
      )}

      {/* View Announcement Details Modal */}
      <AnnouncementDetailsModal
        announcement={viewing}
        onClose={() => setViewing(null)}
        onCancel={handleCancel}
        onRecall={handleRecall}
      />
    </div>
  );
}
