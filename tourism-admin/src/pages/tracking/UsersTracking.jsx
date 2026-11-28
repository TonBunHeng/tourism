import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, FileText, FileSpreadsheet } from 'lucide-react';
import { useAlert } from '../../context/AlertContext';
import { useSearch } from '../../context/SearchContext';
import authService, { isSuperAdminRole } from '../../services/authService';
import userTrackingService from '../../services/userTrackingService';
import { exportToPDF, exportToExcel, formatExportLabel, formatExportDateTime } from '../../utils/exportReports';
import { getPageCache, setPageCache } from '../../utils/pageCache';
import TrackingHeader from './TrackingHeader';
import TrackingStats from './TrackingStats';
import TrackingToolbar from './TrackingToolbar';
import TrackingList from './TrackingList';
import TrackingDetailsModal from './TrackingDetailsModal';
import SimplePagination from '../../components/common/SimplePagination';
import { useLanguage } from '../../i18n';
import useRealtimeSync from '../../hooks/useRealtimeSync';

export default function UsersTracking() {
  const { t } = useLanguage();
  const { showConfirm, showSuccess, showError } = useAlert();
  const { searchTerm } = useSearch();
  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = isSuperAdminRole(currentUser?.role);

  // Data states
  const [logs, setLogs] = useState(() => getPageCache('user_tracking_data')?.logs || []);
  const [meta, setMeta] = useState(() => getPageCache('user_tracking_data')?.meta || {});
  const [stats, setStats] = useState(() => getPageCache('user_tracking_data')?.stats || {});
  const [loading, setLoading] = useState(() => !getPageCache('user_tracking_data'));

  // Filters & Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [totalRecords, setTotalRecords] = useState(() => getPageCache('user_tracking_data')?.totalRecords || 0);
  const [totalPages, setTotalPages] = useState(() => getPageCache('user_tracking_data')?.totalPages || 1);
  const itemsPerPage = 10;

  // Modals
  const [selectedLog, setSelectedLog] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  // Fetch logs from backend
  const fetchLogs = useCallback(async (showLoadingSpinner = true) => {
    if (showLoadingSpinner && !getPageCache('user_tracking_data')) setLoading(true);
    try {
      const params = {
        page: currentPage,
        per_page: itemsPerPage,
        role: roleFilter !== 'all' ? roleFilter : undefined,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        period: periodFilter !== 'all' ? periodFilter : undefined,
        search: searchTerm ? searchTerm.trim() : undefined,
      };

      const res = await userTrackingService.getLogs(params);
      if (res && res.data) {
        const list = Array.isArray(res.data) ? res.data : [];
        const resMeta = res.meta || {};
        setLogs(list);
        setMeta(resMeta);

        const total = res.pagination?.total ?? resMeta.total ?? resMeta.total_logs ?? list.length;
        const pages = res.pagination?.last_page ?? resMeta.last_page ?? Math.ceil(total / itemsPerPage) ?? 1;
        setTotalRecords(total);
        setTotalPages(pages);

        const currentCache = getPageCache('user_tracking_data') || {};
        setPageCache('user_tracking_data', {
          ...currentCache,
          logs: list,
          meta: resMeta,
          totalRecords: total,
          totalPages: pages,
        });
      }
    } catch (err) {
      console.error('Failed to load tracking logs:', err);
      showError(err.message || t('tracking.loadingRecords', 'Failed to fetch user tracking records'), 'Data Error');
    } finally {
      setLoading(false);
    }
  }, [currentPage, roleFilter, actionFilter, periodFilter, searchTerm]);

  // Fetch stats for cards
  const fetchStats = useCallback(async () => {
    try {
      const res = await userTrackingService.getStatistics();
      if (res && res.data) {
        setStats(res.data);
        const currentCache = getPageCache('user_tracking_data') || {};
        setPageCache('user_tracking_data', {
          ...currentCache,
          stats: res.data,
        });
      }
    } catch (err) {
      console.warn('Could not load tracking statistics:', err);
    }
  }, []);

  useEffect(() => {
    fetchLogs(true);
  }, [fetchLogs]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useRealtimeSync(
    () => {
      fetchLogs(false);
      fetchStats();
    },
    15000,
    ['tracking_updated']
  );

  // Reset to page 1 on search
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const handleRoleFilterChange = (val) => {
    setRoleFilter(val);
    setCurrentPage(1);
  };

  const handleActionFilterChange = (val) => {
    setActionFilter(val);
    setCurrentPage(1);
  };

  const handlePeriodFilterChange = (val) => {
    setPeriodFilter(val);
    setCurrentPage(1);
  };

  // Handle View Details Modal
  const handleViewDetails = (log) => {
    setSelectedLog(log);
    setIsDetailsOpen(true);
  };

  // Super Admin: Delete single log
  const handleDeleteLog = async (log) => {
    const confirmed = await showConfirm({
      title: t('tracking.deleteConfirmTitle', 'Delete Activity Record'),
      message: t(
        'tracking.deleteConfirmMsg',
        'Are you sure you want to permanently delete activity record #{id} ({action})?\n\nThis action cannot be undone.',
        { id: log.id, action: log.action }
      ),
      confirmText: t('tracking.deleteConfirmBtn', 'Delete Record'),
      type: 'danger',
    });

    if (!confirmed) return;

    try {
      await userTrackingService.deleteLog(log.id);
      showSuccess(t('tracking.deleteSuccess', 'Activity record permanently deleted.'), t('tracking.deleteSuccessTitle', 'Record Deleted'));
      fetchLogs(false);
      fetchStats();
    } catch (err) {
      showError(err.message || t('tracking.deleteFailed', 'Failed to delete record.'), t('tracking.deleteFailed', 'Failed to delete record.'));
    }
  };

  // Export to PDF
  const handleExportPDF = async () => {
    const recordCount = totalRecords || logs.length;
    if (recordCount === 0) {
      showError(t('tracking.noRecordsToExport', 'No records found to export.'), t('tracking.exportFailedTitle', 'Export Failed'));
      return;
    }

    const confirmed = await showConfirm({
      title: t('tracking.exportPdfConfirmTitle', 'Export PDF Report Confirmation'),
      message: t(
        'tracking.exportPdfConfirmMsg',
        'Are you sure you want to export the "Users Tracking" dataset ({count} items) as a styled PDF document?',
        { count: recordCount }
      ),
      confirmText: t('tracking.exportPdfConfirmBtn', 'Export PDF'),
      cancelText: t('tracking.btnCancel', 'Cancel'),
      type: 'danger',
      customIcon: (
        <div className="w-16 h-16 rounded-md bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 ring-8 ring-red-50/70 dark:ring-red-950/30 flex items-center justify-center shadow-xs">
          <FileText size={30} />
        </div>
      )
    });

    if (!confirmed) return;

    try {
      const params = {
        role: roleFilter !== 'all' ? roleFilter : undefined,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        period: periodFilter !== 'all' ? periodFilter : undefined,
        search: searchTerm ? searchTerm.trim() : undefined,
      };
      const res = await userTrackingService.getExportData(params);
      const items = res?.data || [];

      if (items.length === 0) {
        showError(t('tracking.noRecordsToExport', 'No records found to export.'), t('tracking.exportFailedTitle', 'Export Failed'));
        return;
      }

      const headers = ['ID', 'Date & Time', 'User / Initiator', 'Role', 'Action', 'Target Item', 'Description', 'IP Address'];
      const rows = items.map(item => [
        item.ID || '',
        formatExportDateTime(item.Timestamp, ''),
        item.User || '',
        formatExportLabel(item.Role, 'User'),
        formatExportLabel(item.Action, 'Action'),
        item.Entity || '',
        item.Description || '',
        item['IP Address'] || ''
      ]);

      const uniqueActors = new Set(items.map(i => i.User).filter(Boolean)).size;
      const todayStr = new Date().toISOString().slice(0, 10);
      const result = exportToPDF({
        title: t('tracking.exportPdfDocTitle', 'Users Tracking & Activity History Report'),
        subtitle: `User CRUD operations and action history across all platform roles (${items.length} records).`,
        headers,
        rows,
        filename: `Users_Tracking_Report_${todayStr}.pdf`,
        summaryCards: [
          { label: 'Total Activity Logs', value: String(items.length), accent: [0, 62, 131] },
          { label: 'Unique Initiators', value: String(uniqueActors), accent: [16, 185, 129] },
          { label: 'Role Filter', value: roleFilter === 'all' ? 'All Roles' : formatExportLabel(roleFilter), accent: [99, 102, 241] },
          { label: 'Period Scope', value: periodFilter === 'all' ? 'All Time' : formatExportLabel(periodFilter), accent: [245, 158, 11] },
        ],
        columnStyles: {
          0: { cellWidth: 12 },
          1: { cellWidth: 36 },
          2: { cellWidth: 28 },
          3: { cellWidth: 24 },
          4: { cellWidth: 28 },
          5: { cellWidth: 24 },
          6: { cellWidth: 89 },
          7: { cellWidth: 28 },
        }
      });

      if (result.success) {
        showSuccess(
          t('tracking.exportPdfSuccess', 'The "Users Tracking" dataset ({count} items) has been exported to PDF successfully.', { count: items.length }),
          t('tracking.exportPdfSuccessTitle', 'PDF Exported Successfully')
        );
      } else {
        showError(result.error || t('tracking.exportPdfFailed', 'Failed to generate PDF report document.'), t('tracking.exportFailedTitle', 'Export Failed'));
      }
    } catch (err) {
      console.error('PDF Export Error:', err);
      showError(err.message || t('tracking.exportPdfFailed', 'An unexpected error occurred during PDF export.'), t('tracking.exportFailedTitle', 'Export Failed'));
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    const recordCount = totalRecords || logs.length;
    if (recordCount === 0) {
      showError(t('tracking.noRecordsToExport', 'No records found to export.'), t('tracking.exportFailedTitle', 'Export Failed'));
      return;
    }

    const confirmed = await showConfirm({
      title: t('tracking.exportExcelConfirmTitle', 'Export Excel Spreadsheet Confirmation'),
      message: t(
        'tracking.exportExcelConfirmMsg',
        'Are you sure you want to export the "Users Tracking" dataset ({count} items) as an Excel spreadsheet?',
        { count: recordCount }
      ),
      confirmText: t('tracking.exportExcelConfirmBtn', 'Export Excel'),
      cancelText: t('tracking.btnCancel', 'Cancel'),
      type: 'success',
      customIcon: (
        <div className="w-16 h-16 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 ring-8 ring-emerald-50/70 dark:ring-emerald-950/30 flex items-center justify-center shadow-xs">
          <FileSpreadsheet size={30} />
        </div>
      )
    });

    if (!confirmed) return;

    try {
      const params = {
        role: roleFilter !== 'all' ? roleFilter : undefined,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        period: periodFilter !== 'all' ? periodFilter : undefined,
        search: searchTerm ? searchTerm.trim() : undefined,
      };
      const res = await userTrackingService.getExportData(params);
      const items = res?.data || [];

      if (items.length === 0) {
        showError(t('tracking.noRecordsToExport', 'No records found to export.'), t('tracking.exportFailedTitle', 'Export Failed'));
        return;
      }

      const formattedItems = items.map(item => ({
        'ID': item.ID || '',
        'Date & Time': formatExportDateTime(item.Timestamp, ''),
        'User / Initiator': item.User || '',
        'Role': formatExportLabel(item.Role, 'User'),
        'Action': formatExportLabel(item.Action, 'Action'),
        'Target Item': item.Entity || '',
        'Description': item.Description || '',
        'IP Address': item['IP Address'] || '',
      }));

      const todayStr = new Date().toISOString().slice(0, 10);
      const result = exportToExcel({
        data: formattedItems,
        sheetName: t('tracking.exportExcelSheetName', 'Users Tracking'),
        title: 'Users Tracking & Activity History Report',
        subtitle: `Total Records: ${formattedItems.length}  |  Role Filter: ${roleFilter === 'all' ? 'All Roles' : formatExportLabel(roleFilter)}  |  Generated: ${new Date().toLocaleString()}`,
        filename: `Users_Tracking_Report_${todayStr}.xlsx`
      });

      if (result.success) {
        showSuccess(
          t('tracking.exportExcelSuccess', 'The "Users Tracking" dataset ({count} items) has been exported to Excel successfully.', { count: items.length }),
          t('tracking.exportExcelSuccessTitle', 'Excel Exported Successfully')
        );
      } else {
        showError(result.error || t('tracking.exportExcelFailed', 'Failed to generate Excel spreadsheet.'), t('tracking.exportFailedTitle', 'Export Failed'));
      }
    } catch (err) {
      console.error('Excel Export Error:', err);
      showError(err.message || t('tracking.exportExcelFailed', 'An unexpected error occurred during Excel export.'), t('tracking.exportFailedTitle', 'Export Failed'));
    }
  };

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + logs.length, totalRecords);

  return (
    <div className="flex flex-col">
      {/* 1. Header Section with PDF & Excel */}
      <TrackingHeader
        onExportPDF={handleExportPDF}
        onExportExcel={handleExportExcel}
      />

      {/* 2. Key Metrics & Analytics Row */}
      <TrackingStats meta={meta} stats={stats} />

      {/* 3. Main Activities Table / Grid Section */}
      <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-sm border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] overflow-hidden flex-1">
        {/* Toolbar with Role Dropdown, Action Dropdown, and Timeframe Dropdown */}
        <TrackingToolbar
          totalCount={totalRecords}
          roleFilter={roleFilter}
          onRoleFilterChange={handleRoleFilterChange}
          actionFilter={actionFilter}
          onActionFilterChange={handleActionFilterChange}
          periodFilter={periodFilter}
          onPeriodFilterChange={handlePeriodFilterChange}
        />

        {/* Content Table or Spinner */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-[#003E83] dark:text-blue-500 animate-spin" />
              <p className="text-xs font-medium text-gray-500 dark:text-zinc-400">
                {t('tracking.loadingRecords', 'Loading user activity records...')}
              </p>
            </div>
          </div>
        ) : (
          <TrackingList
            logs={logs}
            startIndex={startIndex}
            loading={loading}
            isSuperAdmin={isSuperAdmin}
            onViewDetails={handleViewDetails}
            onDeleteLog={handleDeleteLog}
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
          label={t('tracking.paginationLabel', 'activities')}
        />
      </div>

      {/* View Activity Record Details Modal */}
      <TrackingDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        log={selectedLog}
      />
    </div>
  );
}
