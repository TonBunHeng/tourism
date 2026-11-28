import { useState, useEffect, useCallback, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { useAlert } from '../../context/AlertContext';
import { useSearch } from '../../context/SearchContext';
import securityService from '../../services/securityService';
import SecurityHeader from './SecurityHeader';
import SecurityStats from './SecurityStats';
import SecurityList from './SecurityList';
import SecurityDetailsModal from './SecurityDetailsModal';
import SecurityExportModal from './SecurityExportModal';
import SecurityToolbar from './SecurityToolbar';
import SimplePagination from '../../components/common/SimplePagination';
import { getPageCache, setPageCache } from '../../utils/pageCache';
import { useLanguage } from '../../i18n';
import useRealtimeSync from '../../hooks/useRealtimeSync';

export default function Security() {
  const { t } = useLanguage();
  const { showConfirm, showSuccess, showError } = useAlert();
  const { searchTerm } = useSearch();

  const [alerts, setAlerts] = useState(() => getPageCache('security_data')?.alerts || []);
  const [meta, setMeta] = useState(() => getPageCache('security_data')?.meta || {});
  const [loading, setLoading] = useState(() => !getPageCache('security_data'));

  // Modal States
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Pagination & Filter States
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const itemsPerPage = 10;

  const fetchSecurityAlerts = useCallback(async () => {
    try {
      const res = await securityService.getAlerts({ per_page: 100 });
      const data = res?.data || [];
      const alertsList = Array.isArray(data) ? data : [];
      setAlerts(alertsList);
      const newMeta = res?.meta || {};
      if (res?.meta) {
        setMeta(newMeta);
      }
      setPageCache('security_data', { alerts: alertsList, meta: newMeta });
    } catch (err) {
      console.error('Failed to load security alerts from DB:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSecurityAlerts();
  }, [fetchSecurityAlerts]);

  useRealtimeSync(
    fetchSecurityAlerts,
    15000,
    ['security_updated']
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter]);

  // Group alerts by same (email + ip_address) so only one row is shown with total count & latest time
  const groupedAlerts = useMemo(() => {
    const groups = new Map();

    alerts.forEach((a) => {
      const emailKey = (a.target_email || a.email || '').toLowerCase().trim();
      const ipKey = (a.ip_address || a.ip || '').trim();
      const groupKey = `${emailKey}::${ipKey}`;

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          ...a,
          grouped_ids: [a.id],
          unread_ids: a.is_read ? [] : [a.id],
          occurrence_count: 1,
          max_attempts: Number(a.attempts || 1),
          all_read: Boolean(a.is_read),
          any_blocked: Boolean(a.is_ip_blocked),
        });
      } else {
        const existing = groups.get(groupKey);
        existing.grouped_ids.push(a.id);
        if (!a.is_read) {
          existing.unread_ids.push(a.id);
          existing.all_read = false;
        }
        if (a.is_ip_blocked) {
          existing.any_blocked = true;
        }
        existing.occurrence_count += 1;
        existing.max_attempts = Math.max(existing.max_attempts, Number(a.attempts || 1));

        // Keep newest created_at as primary display record
        const existingTime = new Date(existing.created_at || 0).getTime();
        const currentTime = new Date(a.created_at || 0).getTime();
        if (currentTime > existingTime) {
          existing.id = a.id;
          existing.message = a.message;
          existing.type = a.type;
          existing.data = a.data;
          existing.created_at = a.created_at;
        }
      }
    });

    return Array.from(groups.values()).map((g) => ({
      ...g,
      attempts: Math.max(g.occurrence_count, g.max_attempts),
      is_read: g.all_read,
      is_ip_blocked: g.any_blocked,
    }));
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    return groupedAlerts.filter(a => {
      const q = (searchTerm || '').toLowerCase();
      const matchesSearch = !q || (
        (a.target_email || a.email || '').toLowerCase().includes(q) ||
        (a.ip_address || a.ip || '').toLowerCase().includes(q) ||
        (a.description || a.incident || a.message || '').toLowerCase().includes(q)
      );
      const matchesStatus = statusFilter === 'all' || 
        (statusFilter === 'unread' && !a.is_read) ||
        (statusFilter === 'read' && a.is_read) ||
        (statusFilter === 'blocked' && a.is_ip_blocked);

      return matchesSearch && matchesStatus;
    });
  }, [groupedAlerts, searchTerm, statusFilter]);

  const totalRecords = filteredAlerts.length;
  const totalPages = Math.ceil(totalRecords / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalRecords);
  const paginatedAlerts = filteredAlerts.slice(startIndex, endIndex);

  const handleOpenDetails = (alert) => {
    setSelectedAlert(alert);
    setIsDetailsModalOpen(true);

    if (!alert.is_read) {
      handleMarkRead(alert.id);
    }
  };

  const handleMarkRead = async (id) => {
    const group = groupedAlerts.find((a) => a.id === id || a.grouped_ids?.includes(id));
    const idsToMark = group?.unread_ids?.length ? group.unread_ids : [id];
    const idSet = new Set(idsToMark);

    try {
      await Promise.all(idsToMark.map((targetId) => securityService.markAsRead(targetId)));
      setAlerts(prev =>
        prev.map(a => (idSet.has(a.id) ? { ...a, is_read: true } : a))
      );
      if (selectedAlert && (selectedAlert.id === id || idSet.has(selectedAlert.id))) {
        setSelectedAlert(prev => ({ ...prev, is_read: true }));
      }
      setMeta(prev => ({ ...prev, unread_count: Math.max(0, (prev.unread_count || idsToMark.length) - idsToMark.length) }));
    } catch (err) {
      console.error('Failed to mark alert as read:', err);
    }
  };

  const handleBlockIp = async (ipAddress) => {
    if (!ipAddress) return;
    const confirmed = await showConfirm({
      title: t('security.blockIpConfirmTitle', 'Block IP Address'),
      message: t('security.blockIpConfirmMsg', 'Are you sure you want to block IP address "{ip}"? All login requests and access from this IP will be immediately rejected.', { ip: ipAddress }),
      confirmText: t('security.blockIpConfirmBtn', 'Block IP'),
      type: 'danger'
    });

    if (confirmed) {
      try {
        await securityService.blockIp(ipAddress, 'Blocked by admin due to security threshold violation.');
        setAlerts(prev =>
          prev.map(a => (a.ip_address === ipAddress ? { ...a, is_ip_blocked: true } : a))
        );
        if (selectedAlert && selectedAlert.ip_address === ipAddress) {
          setSelectedAlert(prev => ({ ...prev, is_ip_blocked: true }));
        }
        setMeta(prev => ({ ...prev, blocked_ips_count: (prev.blocked_ips_count || 0) + 1 }));
        showSuccess(
          t('security.blockIpSuccess', 'IP address {ip} has been blocked.', { ip: ipAddress }),
          t('security.blockIpSuccessTitle', 'IP Blocked')
        );
      } catch (err) {
        showError(err.message || 'Failed to block IP address.', 'Error');
      }
    }
  };

  const handleUnblockIp = async (ipAddress) => {
    if (!ipAddress) return;
    const confirmed = await showConfirm({
      title: t('security.unblockIpConfirmTitle', 'Unblock IP Address'),
      message: t('security.unblockIpConfirmMsg', 'Are you sure you want to unblock IP address "{ip}"?', { ip: ipAddress }),
      confirmText: t('security.unblockIpConfirmBtn', 'Unblock IP'),
      type: 'info'
    });

    if (confirmed) {
      try {
        await securityService.unblockIp(ipAddress);
        setAlerts(prev =>
          prev.map(a => (a.ip_address === ipAddress ? { ...a, is_ip_blocked: false } : a))
        );
        if (selectedAlert && selectedAlert.ip_address === ipAddress) {
          setSelectedAlert(prev => ({ ...prev, is_ip_blocked: false }));
        }
        setMeta(prev => ({ ...prev, blocked_ips_count: Math.max(0, (prev.blocked_ips_count || 1) - 1) }));
        showSuccess(
          t('security.unblockIpSuccess', 'IP address {ip} is now unblocked.', { ip: ipAddress }),
          t('security.unblockIpSuccessTitle', 'IP Unblocked')
        );
      } catch (err) {
        showError(err.message || 'Failed to unblock IP address.', 'Error');
      }
    }
  };

  const handleDeleteAlert = async (id) => {
    const group = groupedAlerts.find((a) => a.id === id || a.grouped_ids?.includes(id));
    const idsToDelete = group?.grouped_ids?.length ? group.grouped_ids : [id];
    const idSet = new Set(idsToDelete);

    const confirmed = await showConfirm({
      title: t('security.deleteAlertConfirmTitle', 'Delete Security Alert'),
      message: t('security.deleteAlertConfirmMsg', 'Are you sure you want to permanently remove this incident record?'),
      confirmText: t('security.deleteAlertConfirmBtn', 'Delete'),
      type: 'danger'
    });

    if (confirmed) {
      try {
        await Promise.all(idsToDelete.map((targetId) => securityService.deleteAlert(targetId)));
        setAlerts(prev => prev.filter(a => !idSet.has(a.id)));
        if (selectedAlert && (selectedAlert.id === id || idSet.has(selectedAlert.id))) {
          setIsDetailsModalOpen(false);
          setSelectedAlert(null);
        }
        setMeta(prev => ({ ...prev, total_alerts: Math.max(0, (prev.total_alerts || idsToDelete.length) - idsToDelete.length) }));
        showSuccess(t('security.deleteAlertSuccess', 'Security alert deleted.'), 'Success');
      } catch (err) {
        showError(err.message || 'Failed to delete security alert.', 'Error');
      }
    }
  };

  return (
    <>
      {/* Details Modal with IP Blocking Controls */}
      <SecurityDetailsModal
        isOpen={isDetailsModalOpen}
        alert={selectedAlert}
        onClose={() => setIsDetailsModalOpen(false)}
        onMarkRead={handleMarkRead}
        onDelete={handleDeleteAlert}
        onBlockIp={handleBlockIp}
        onUnblockIp={handleUnblockIp}
      />

      {/* Download Data / Export Modal */}
      <SecurityExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        alerts={alerts}
        meta={meta}
      />

      {/* Header */}
      <SecurityHeader
        onOpenExport={() => setIsExportModalOpen(true)}
      />

      {/* Standard KPI Stats Cards */}
      <SecurityStats meta={meta} />

      {/* Standard Table List View with Pagination */}
      {loading ? (
        <div className="p-12 text-center flex flex-col items-center justify-center space-y-3 bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
          <Loader2 className="w-8 h-8 text-[#003E83] dark:text-blue-500 animate-spin" />
          <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
            {t('security.loadingLogs', 'Loading real security logs from database...')}
          </p>
        </div>
      ) : (
        <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] overflow-hidden shadow-xs">
          <SecurityToolbar
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            totalResults={totalRecords}
          />
          <SecurityList
            alerts={paginatedAlerts}
            loading={loading}
            onOpenDetails={handleOpenDetails}
            onMarkRead={handleMarkRead}
            onDeleteAlert={handleDeleteAlert}
            startIndex={startIndex}
          />

          {/* Simple Pagination Footer */}
          <SimplePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            startIndex={startIndex}
            endIndex={endIndex}
            totalRecords={totalRecords}
            label={t('security.paginationLabel', 'alerts')}
          />
        </div>
      )}
    </>
  );
}
