import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Save, X, Loader2 } from 'lucide-react';
import { control, textPrimary, textSecondary, textMuted, divider, primaryBtn, secondaryBtn } from './exportUi';

/** Name (and optionally share) the current export settings as a template. */
export default function SaveTemplateModal({ defaultName, saving, onSave, onClose, t }) {
  const [name, setName] = useState(defaultName || '');
  const [description, setDescription] = useState('');
  const [shared, setShared] = useState(false);
  const valid = name.trim().length > 0;

  const submit = (e) => {
    e.preventDefault();
    if (valid && !saving) onSave({ name: name.trim(), description: description.trim() || null, is_shared: shared });
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-labelledby="save-template-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={submit} className={`w-full max-w-md rounded-md shadow-2xl border ${divider} bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] animate-alert-popup`}>
        <div className={`flex items-center justify-between px-5 py-4 border-b ${divider}`}>
          <h2 id="save-template-title" className={`text-base font-semibold ${textPrimary}`}>{t('reportExports.saveTemplateTitle', 'Save as template')}</h2>
          <button type="button" onClick={onClose} className={`p-1 rounded-md ${textMuted} hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] cursor-pointer`} aria-label={t('common.close', 'Close')}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 space-y-4">
          <label className="block space-y-1.5">
            <span className={`text-xs font-semibold ${textPrimary}`}>{t('reportExports.templateName', 'Template name')}</span>
            <input autoFocus type="text" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={`w-full px-3 py-2 ${control}`} />
          </label>
          <label className="block space-y-1.5">
            <span className={`text-xs font-semibold ${textPrimary}`}>{t('reportExports.templateDescription', 'Description (optional)')}</span>
            <input type="text" value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} className={`w-full px-3 py-2 ${control}`} />
          </label>
          <label className={`flex items-start gap-3 p-3 rounded-md border ${divider} cursor-pointer`}>
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#003E83] cursor-pointer" />
            <span>
              <span className={`block text-sm font-medium ${textPrimary}`}>{t('reportExports.shareTemplate', 'Share with the team')}</span>
              <span className={`block text-xs mt-0.5 ${textSecondary}`}>
                {t('reportExports.shareTemplateHint', 'Others who can open these reports can run it. Only you can change or delete it.')}
              </span>
            </span>
          </label>
        </div>
        <div className={`flex justify-end gap-2 px-5 py-3 border-t ${divider}`}>
          <button type="button" onClick={onClose} className={secondaryBtn}>{t('common.cancel', 'Cancel')}</button>
          <button type="submit" disabled={!valid || saving} className={primaryBtn}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {t('reportExports.saveTemplateBtn', 'Save template')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
