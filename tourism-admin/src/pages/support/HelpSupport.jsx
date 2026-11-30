import { useState, useEffect, useCallback, useRef } from 'react';
import SimplePagination from '../../components/common/SimplePagination';
import SupportHeader from './SupportHeader';
import SupportStats from './SupportStats';
import SupportToolbar from './SupportToolbar';
import SupportItemsList from './SupportItemsList';
import SupportInquiriesList from './SupportInquiriesList';
import SupportItemModal from './SupportItemModal';
import SupportInquiryModal from './SupportInquiryModal';
import supportService from '../../services/supportService';
import authService, { isFullAdminRole } from '../../services/authService';
import { useAlert } from '../../context/AlertContext';
import { useSearch } from '../../context/SearchContext';
import { useLanguage } from '../../i18n';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import {
  EMPTY_SUPPORT_FORM,
  INITIAL_SUPPORT_SUMMARY,
  ITEMS_PER_PAGE,
  buildSupportItemPayload,
  createDefaultFormForTab,
  mapItemToForm,
} from './supportConstants';

export default function HelpSupport() {
  const { showConfirm, showSuccess, showError } = useAlert();
  const { searchTerm } = useSearch();
  const { t } = useLanguage();
  const canDelete = isFullAdminRole(authService.getCurrentUser()?.role);

  const [activeTab, setActiveTab] = useState('all');
  const [statusFilter, setStatusFilter] = useState('All');
  const [items, setItems] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [summary, setSummary] = useState(INITIAL_SUPPORT_SUMMARY);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const hasLoadedRef = useRef(false);

  const [pageCursor, setPageCursor] = useState({ query: '', page: 1 });
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState(EMPTY_SUPPORT_FORM);

  const [selectedInquiry, setSelectedInquiry] = useState(null);
  const [inquiryForm, setInquiryForm] = useState({ status: 'open', admin_notes: '' });

  const effectiveSearch = (searchTerm || '').trim();
  const pageQuery = `${activeTab}:${statusFilter}:${effectiveSearch}`;
  const currentPage = pageCursor.query === pageQuery ? pageCursor.page : 1;

  const loadData = useCallback(async () => {
    // Keep the current table visible during polling and filter refreshes.
    if (!hasLoadedRef.current) setIsLoading(true);
    try {
      if (activeTab === 'inquiries') {
        const [res, summaryRes] = await Promise.all([
          supportService.getInquiries({
            page: currentPage,
            per_page: ITEMS_PER_PAGE,
            search: effectiveSearch || undefined,
            status: statusFilter !== 'All' ? statusFilter : undefined,
          }),
          supportService.getItems({ page: 1, per_page: 1 }),
        ]);

        if (res?.success) {
          setInquiries(res.data || []);
          setTotalRecords(res.meta?.total ?? (res.data?.length || 0));
          setTotalPages(res.meta?.last_page ?? 1);
        }
        if (summaryRes?.meta?.summary) {
          setSummary(summaryRes.meta.summary);
        }
      } else {
        const res = await supportService.getItems({
          page: currentPage,
          per_page: ITEMS_PER_PAGE,
          type: activeTab !== 'all' ? activeTab : undefined,
          status: statusFilter !== 'All' ? statusFilter.toLowerCase() : undefined,
          search: effectiveSearch || undefined,
        });

        if (res?.success) {
          setItems(res.data || []);
          setTotalRecords(res.meta?.total ?? (res.data?.length || 0));
          setTotalPages(res.meta?.last_page ?? 1);
          if (res.meta?.summary) {
            setSummary(res.meta.summary);
          }
        }
      }
    } catch (err) {
      showError(err?.message || t('support.loadFailed', 'Failed to load Help Center & Support records.'));
    } finally {
      hasLoadedRef.current = true;
      setIsLoading(false);
    }
  }, [activeTab, currentPage, effectiveSearch, statusFilter, showError, t]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  useRealtimeSync(loadData, 15000, ['support_updated']);

  const openAddModal = () => {
    setEditingItem(null);
    setFormData(createDefaultFormForTab(activeTab));
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData(mapItemToForm(item));
    setIsModalOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!formData.title?.trim() || !formData.content?.trim()) return;
    setIsSaving(true);
    try {
      const payload = buildSupportItemPayload(formData);
      if (editingItem) {
        await supportService.updateItem(editingItem.id, payload);
        showSuccess(
          t('support.itemUpdatedMsg', '"{title}" updated successfully.', { title: payload.title }),
          t('support.itemUpdatedTitle', 'Item Updated')
        );
      } else {
        await supportService.createItem(payload);
        showSuccess(
          t('support.itemCreatedMsg', '"{title}" created and published.', { title: payload.title }),
          t('support.itemCreatedTitle', 'Item Created')
        );
      }
      setIsModalOpen(false);
      setEditingItem(null);
      loadData();
    } catch (err) {
      showError(err?.message || t('support.saveItemFailed', 'Failed to save Help Center item.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      await supportService.updateItem(item.id, { is_active: !item.is_active });
      const nextStatus = item.is_active
        ? t('support.statusInactive', 'Inactive')
        : t('support.statusActive', 'Active');
      showSuccess(
        t('support.statusUpdatedMsg', '"{title}" is now {status}.', {
          title: item.title,
          status: nextStatus,
        }),
        t('support.statusUpdatedTitle', 'Status Updated')
      );
      loadData();
    } catch (err) {
      showError(err?.message || t('support.statusUpdateFailed', 'Failed to update status.'));
    }
  };

  const handleDeleteItem = async (item) => {
    const confirmed = await showConfirm({
      title: t('support.deleteItemTitle', 'Delete Support Item'),
      message: t('support.deleteItemMessage', 'Are you sure you want to permanently delete "{title}"?', {
        title: item.title,
      }),
      confirmText: t('support.deleteConfirmBtn', 'Delete'),
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      await supportService.deleteItem(item.id);
      showSuccess(
        t('support.itemDeletedMsg', '"{title}" deleted successfully.', { title: item.title }),
        t('support.deletedTitle', 'Deleted')
      );
      loadData();
    } catch (err) {
      showError(err?.message || t('support.deleteItemFailed', 'Failed to delete item.'));
    }
  };

  const openInquiryModal = (inquiry) => {
    setSelectedInquiry(inquiry);
    setInquiryForm({
      status: inquiry.status || 'open',
      admin_notes: inquiry.admin_notes || '',
    });
  };

  const handleSaveInquiry = async (e) => {
    e.preventDefault();
    if (!selectedInquiry) return;
    setIsSaving(true);
    try {
      await supportService.updateInquiry(selectedInquiry.id, inquiryForm);
      showSuccess(
        t('support.inquiryUpdatedMsg', 'Ticket {code} updated.', { code: selectedInquiry.ticket_code }),
        t('support.inquiryUpdatedTitle', 'Inquiry Updated')
      );
      setSelectedInquiry(null);
      loadData();
    } catch (err) {
      showError(err?.message || t('support.updateInquiryFailed', 'Failed to update support inquiry.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteInquiry = async (inquiry) => {
    const confirmed = await showConfirm({
      title: t('support.deleteInquiryTitle', 'Delete Support Inquiry'),
      message: t('support.deleteInquiryMessage', 'Delete ticket "{code}" from {name}?', {
        code: inquiry.ticket_code,
        name: inquiry.name,
      }),
      confirmText: t('support.deleteConfirmBtn', 'Delete'),
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      await supportService.deleteInquiry(inquiry.id);
      showSuccess(
        t('support.inquiryDeletedMsg', 'Ticket {code} deleted.', { code: inquiry.ticket_code }),
        t('support.deletedTitle', 'Deleted')
      );
      loadData();
    } catch (err) {
      showError(err?.message || t('support.deleteInquiryFailed', 'Failed to delete inquiry.'));
    }
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    setStatusFilter('All');
  };

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const activeList = activeTab === 'inquiries' ? inquiries : items;
  const endIndex = Math.min(startIndex + activeList.length, totalRecords);

  return (
    <div className="flex flex-col">
      <SupportHeader onAddClick={openAddModal} />

      <SupportStats summary={summary} />

      <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-sm border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] overflow-hidden flex-1">
        <SupportToolbar
          activeTab={activeTab}
          onTabChange={switchTab}
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          totalRecords={totalRecords}
          summary={summary}
        />

        {isLoading ? (
          <div className="p-12 text-center text-slate-500 dark:text-zinc-400 font-medium">
            {t('support.loadingRecords', 'Loading Help Center & Support records...')}
          </div>
        ) : activeTab === 'inquiries' ? (
          <SupportInquiriesList
            inquiries={inquiries}
            startIndex={startIndex}
            onInspect={openInquiryModal}
            onDelete={canDelete ? handleDeleteInquiry : undefined}
          />
        ) : (
          <SupportItemsList
            items={items}
            startIndex={startIndex}
            onEdit={openEditModal}
            onToggleActive={handleToggleActive}
            onDelete={canDelete ? handleDeleteItem : undefined}
          />
        )}

        <SimplePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(page) => setPageCursor({ query: pageQuery, page })}
          startIndex={startIndex}
          endIndex={endIndex}
          totalRecords={totalRecords}
          label={
            activeTab === 'inquiries'
              ? t('support.paginationInquiriesLabel', 'inquiries')
              : t('support.paginationItemsLabel', 'support items')
          }
        />
      </div>

      <SupportItemModal
        isOpen={isModalOpen}
        editingItem={editingItem}
        formData={formData}
        onChange={setFormData}
        onClose={() => {
          setIsModalOpen(false);
          setEditingItem(null);
        }}
        onSubmit={handleSaveItem}
        isSaving={isSaving}
      />

      <SupportInquiryModal
        inquiry={selectedInquiry}
        formData={inquiryForm}
        onChange={setInquiryForm}
        onClose={() => setSelectedInquiry(null)}
        onSubmit={handleSaveInquiry}
        isSaving={isSaving}
      />
    </div>
  );
}
