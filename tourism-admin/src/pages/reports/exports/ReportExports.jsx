import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BarChart2 } from 'lucide-react';
import ExportBuilder from './ExportBuilder';
import TemplatesList from './TemplatesList';
import ExportHistory from './ExportHistory';
import SaveTemplateModal from './SaveTemplateModal';
import reportService, { getReportError, saveBlob } from '../../../services/reportService';
import { EMPTY_DRAFT, FILE_TYPES, draftToParams, paramsToDraft, sheetCount } from './exportOptions';
import { textPrimary, textSecondary, secondaryBtn } from './exportUi';
import { useAlert } from '../../../context/AlertContext';
import { useLanguage } from '../../../i18n';
import authService from '../../../services/authService';
import { hasUserPermission } from '../../../utils/permissions';

const EMPTY_OPTIONS = { provinces: [], businesses: [], categories: [], booking_types: [] };

/**
 * Export Center: build complete report files on the server, save export settings as
 * templates, and download / rerun past exports from the report history.
 */
export default function ReportExports() {
  const { t } = useLanguage();
  const { showConfirm, showSuccess, showError } = useAlert();
  const topRef = useRef(null);
  const historyRequest = useRef(0);
  const templateRequest = useRef(0);

  const [kinds, setKinds] = useState(() => {
    const user = authService.getCurrentUser();
    return [
      ...(hasUserPermission(user, 'reports') ? ['datasets', 'insights'] : []),
      ...(hasUserPermission(user, 'tracking') ? ['audit'] : []),
    ];
  });
  const [draft, setDraft] = useState(() => ({ ...EMPTY_DRAFT, kind: kinds[0] || 'audit' }));
  const resetDraft = () => setDraft({ ...EMPTY_DRAFT, kind: kinds[0] || 'audit' });
  const [filterOptions, setFilterOptions] = useState(EMPTY_OPTIONS);
  const [generating, setGenerating] = useState(false);

  const [templates, setTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templateBusyId, setTemplateBusyId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const [exportsList, setExportsList] = useState([]);
  const [meta, setMeta] = useState({});
  const [historyLoading, setHistoryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [kindFilter, setKindFilter] = useState('all');
  const [historyBusyId, setHistoryBusyId] = useState(null);

  const loadHistory = useCallback(() => {
    const request = ++historyRequest.current;
    const params = { page, per_page: 10 };
    if (kindFilter !== 'all') params.kind = kindFilter;
    return reportService.getExports(params).then((res) => {
      if (request !== historyRequest.current) return;
      setExportsList(Array.isArray(res?.data) ? res.data : []);
      setMeta(res?.meta || {});
      const allowed = res?.meta?.kinds;
      if (Array.isArray(allowed) && allowed.length) {
        setKinds(allowed);
        setDraft((d) => (allowed.includes(d.kind) ? d : { ...d, kind: allowed[0] }));
      }
    }).catch((err) => {
      if (request !== historyRequest.current) return;
      showError(getReportError(err, t('reportExports.historyFailed', 'Could not load the report history.')), t('reportExports.errorTitle', 'Export Center'));
    }).finally(() => {
      if (request === historyRequest.current) setHistoryLoading(false);
    });
  }, [page, kindFilter, showError, t]);

  const loadTemplates = useCallback(() => {
    const request = ++templateRequest.current;
    return reportService.getTemplates().then((res) => {
      if (request !== templateRequest.current) return;
      setTemplates(Array.isArray(res?.data) ? res.data : []);
    }).catch(() => {
      if (request === templateRequest.current) setTemplates([]);
    }).finally(() => {
      if (request === templateRequest.current) setTemplatesLoading(false);
    });
  }, []);

  useEffect(() => {
    const requests = historyRequest;
    loadHistory();
    return () => { requests.current++; };
  }, [loadHistory]);

  useEffect(() => {
    const requests = templateRequest;
    loadTemplates();
    return () => { requests.current++; };
  }, [loadTemplates]);

  const canExportReports = kinds.includes('datasets');
  useEffect(() => {
    if (!canExportReports) return;
    let cancelled = false;
    reportService
      .getFilterOptions()
      .then((res) => {
        if (!cancelled && res?.data) setFilterOptions({ ...EMPTY_OPTIONS, ...res.data });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canExportReports]);

  // Downloads a finished export (the file name comes from the server).
  const downloadFile = useCallback(async (exp) => {
    const blob = await reportService.downloadExport(exp.id);
    saveBlob(blob, exp.file_name || `report-${exp.id}.${exp.format}`, FILE_TYPES[exp.format]);
  }, []);

  const afterGenerated = async (exp, successKey) => {
    if (exp?.status === 'ready') {
      await downloadFile(exp);
      showSuccess(
        t(successKey, '"{name}" is ready: {rows} rows. The download has started.', { name: exp.name, rows: (exp.row_count ?? 0).toLocaleString() }),
        t('reportExports.readyTitle', 'Export Ready')
      );
    }
    if (page !== 1) setPage(1);
    else loadHistory();
  };

  const failed = (err, fallback) => {
    showError(getReportError(err, fallback), t('reportExports.failedTitle', 'Export Failed'));
    loadHistory();
  };

  const payloadFromDraft = () => ({
    kind: draft.kind,
    format: sheetCount(draft) === 1 ? draft.format : 'xlsx',
    params: draftToParams(draft),
  });

  // --- New export -----------------------------------------------------

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await reportService.createExport({ ...payloadFromDraft(), name: draft.name.trim() || undefined });
      await afterGenerated(res?.data, 'reportExports.readyMessage');
    } catch (err) {
      failed(err, t('reportExports.generateFailed', 'The export could not be generated.'));
    } finally {
      setGenerating(false);
    }
  };

  // --- Templates ------------------------------------------------------

  const handleSaveTemplate = async (fields) => {
    setSavingTemplate(true);
    try {
      await reportService.createTemplate({ ...payloadFromDraft(), ...fields });
      setSaveOpen(false);
      showSuccess(t('reportExports.templateSaved', 'Template "{name}" saved.', { name: fields.name }), t('reportExports.templatesTitle', 'Templates'));
      loadTemplates();
    } catch (err) {
      showError(getReportError(err, t('reportExports.templateSaveFailed', 'The template could not be saved.')), t('reportExports.templatesTitle', 'Templates'));
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleUpdateTemplate = async () => {
    if (!editing) return;
    setGenerating(true);
    try {
      await reportService.updateTemplate(editing.id, {
        ...payloadFromDraft(),
        name: editing.name,
        description: editing.description,
        is_shared: editing.is_shared,
      });
      showSuccess(t('reportExports.templateUpdated', 'Template "{name}" updated.', { name: editing.name }), t('reportExports.templatesTitle', 'Templates'));
      setEditing(null);
      resetDraft();
      loadTemplates();
    } catch (err) {
      showError(getReportError(err, t('reportExports.templateSaveFailed', 'The template could not be saved.')), t('reportExports.templatesTitle', 'Templates'));
    } finally {
      setGenerating(false);
    }
  };

  const handleRunTemplate = async (tpl) => {
    setTemplateBusyId(tpl.id);
    try {
      const res = await reportService.createExport({ template_id: tpl.id });
      await afterGenerated(res?.data, 'reportExports.readyMessage');
      loadTemplates();
    } catch (err) {
      failed(err, t('reportExports.generateFailed', 'The export could not be generated.'));
    } finally {
      setTemplateBusyId(null);
    }
  };

  const scrollToForm = () => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const handleLoadTemplate = (tpl) => {
    setDraft(paramsToDraft(tpl.kind, tpl.format, tpl.params, tpl.can_manage ? '' : tpl.name));
    setEditing(tpl.can_manage ? tpl : null);
    scrollToForm();
  };

  const handleDeleteTemplate = async (tpl) => {
    const ok = await showConfirm({
      title: t('reportExports.deleteTemplateTitle', 'Delete template?'),
      message: t('reportExports.deleteTemplateMsg', 'Delete the template "{name}"? Past exports made from it stay in the history.', { name: tpl.name }),
      confirmText: t('reportExports.deleteTemplate', 'Delete'),
      cancelText: t('common.cancel', 'Cancel'),
      type: 'danger',
    });
    if (!ok) return;
    setTemplateBusyId(tpl.id);
    try {
      await reportService.deleteTemplate(tpl.id);
      if (editing?.id === tpl.id) {
        setEditing(null);
        resetDraft();
      }
      loadTemplates();
    } catch (err) {
      showError(getReportError(err, t('reportExports.templateDeleteFailed', 'The template could not be deleted.')), t('reportExports.templatesTitle', 'Templates'));
    } finally {
      setTemplateBusyId(null);
    }
  };

  // --- History --------------------------------------------------------

  const handleDownload = async (exp) => {
    setHistoryBusyId(exp.id);
    try {
      await downloadFile(exp);
    } catch (err) {
      const gone = err?.status === 410 || err?.status === 404;
      showError(
        gone
          ? t('reportExports.fileGone', 'This file is no longer available. Run the export again to rebuild it.')
          : getReportError(err, t('reportExports.downloadFailed', 'The file could not be downloaded.')),
        t('reportExports.failedTitle', 'Export Failed')
      );
      if (gone) loadHistory();
    } finally {
      setHistoryBusyId(null);
    }
  };

  const handleRerun = async (exp) => {
    setHistoryBusyId(exp.id);
    try {
      const res = await reportService.rerunExport(exp.id);
      await afterGenerated(res?.data, 'reportExports.readyMessage');
    } catch (err) {
      failed(err, t('reportExports.generateFailed', 'The export could not be generated.'));
    } finally {
      setHistoryBusyId(null);
    }
  };

  const handleLoadExport = (exp) => {
    setDraft(paramsToDraft(exp.kind, exp.format, exp.params, ''));
    setEditing(null);
    scrollToForm();
  };

  const handleDeleteExport = async (exp) => {
    const ok = await showConfirm({
      title: t('reportExports.deleteExportTitle', 'Delete export?'),
      message: t('reportExports.deleteExportMsg', 'Delete "{name}" and its file from the history?', { name: exp.name }),
      confirmText: t('reportExports.delete', 'Delete'),
      cancelText: t('common.cancel', 'Cancel'),
      type: 'danger',
    });
    if (!ok) return;
    setHistoryBusyId(exp.id);
    try {
      await reportService.deleteExport(exp.id);
      if (exportsList.length === 1 && page > 1) setPage(page - 1);
      else loadHistory();
    } catch (err) {
      showError(getReportError(err, t('reportExports.deleteFailed', 'The export could not be deleted.')), t('reportExports.failedTitle', 'Export Failed'));
    } finally {
      setHistoryBusyId(null);
    }
  };

  const showOwner = exportsList.some((e) => !e.is_mine);

  return (
    <div ref={topRef} className="scroll-mt-6">
      <div className="mb-6 sm:mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${textPrimary}`}>{t('reportExports.title', 'Export Center')}</h1>
          <p className={`text-xs sm:text-sm mt-1 ${textSecondary}`}>
            {t('reportExports.subtitle', 'Complete Excel and CSV exports built on the server, reusable templates, and a history of every file.')}
          </p>
        </div>
        <div className="flex gap-2">
          {kinds.includes('datasets') && (
            <>
              <Link to="/reports" className={secondaryBtn}>
                <ArrowLeft className="w-4 h-4" />
                {t('sidebar.reports', 'Reports')}
              </Link>
              <Link to="/reports/analytics" className={secondaryBtn}>
                <BarChart2 className="w-4 h-4" />
                {t('reports.btnAnalytics', 'Analytics')}
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
        <div className="xl:col-span-2">
          <ExportBuilder
            draft={draft}
            setDraft={setDraft}
            kinds={kinds}
            filterOptions={filterOptions}
            busy={generating}
            editingTemplate={editing}
            onGenerate={handleGenerate}
            onSaveTemplate={() => setSaveOpen(true)}
            onUpdateTemplate={handleUpdateTemplate}
            onCancelEdit={() => {
              setEditing(null);
              resetDraft();
            }}
            t={t}
          />
        </div>
        <TemplatesList
          templates={templates}
          loading={templatesLoading}
          busyId={templateBusyId}
          editingId={editing?.id}
          onRun={handleRunTemplate}
          onLoad={handleLoadTemplate}
          onDelete={handleDeleteTemplate}
          t={t}
        />
      </div>

      <ExportHistory
        exports={exportsList}
        meta={meta}
        loading={historyLoading}
        page={page}
        onPageChange={(nextPage) => {
          if (nextPage === page) return;
          setHistoryLoading(true);
          setPage(nextPage);
        }}
        kindFilter={kindFilter}
        onKindFilterChange={(k) => {
          if (k === kindFilter) return;
          setHistoryLoading(true);
          setKindFilter(k);
          setPage(1);
        }}
        kinds={kinds}
        busyId={historyBusyId}
        onDownload={handleDownload}
        onRerun={handleRerun}
        onLoad={handleLoadExport}
        onDelete={handleDeleteExport}
        showOwner={showOwner}
        t={t}
      />

      {saveOpen && (
        <SaveTemplateModal
          defaultName={draft.name.trim()}
          saving={savingTemplate}
          onSave={handleSaveTemplate}
          onClose={() => setSaveOpen(false)}
          t={t}
        />
      )}
    </div>
  );
}
