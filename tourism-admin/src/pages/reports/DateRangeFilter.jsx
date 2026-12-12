import { Calendar, ChevronDown } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { RANGE_PRESETS, toDateString } from './reportRange';

const controlClass =
  'border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs md:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent shadow-xs';

/**
 * Preset date range picker with "Custom Range" start / end dates.
 * value: { preset, from, to }; onChange receives the next value.
 * presets: optional list of preset values to offer (defaults to all).
 */
export default function DateRangeFilter({ value, onChange, presets = null, className = '' }) {
  const { t } = useLanguage();
  const options = presets ? RANGE_PRESETS.filter((p) => presets.includes(p.value)) : RANGE_PRESETS;
  const today = toDateString(new Date());
  const invalid = value.preset === 'custom' && value.from && value.to && value.from > value.to;

  const handlePreset = (preset) => {
    if (preset === 'custom') {
      // Start the custom range from today so both inputs have a sensible value.
      onChange({ preset, from: value.from || today, to: value.to || today });
    } else {
      onChange({ preset, from: '', to: '' });
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <div className="relative w-full sm:w-auto">
        <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
        <select
          value={value.preset}
          onChange={(e) => handlePreset(e.target.value)}
          aria-label={t('reports.dateRange', 'Date range')}
          className={`appearance-none w-full sm:w-auto pl-8 pr-8 py-2 cursor-pointer ${controlClass}`}
        >
          {options.map((p) => (
            <option key={p.value} value={p.value}>{t(p.key, p.fallback)}</option>
          ))}
        </select>
        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
      </div>

      {value.preset === 'custom' && (
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <input
            type="date"
            value={value.from}
            max={value.to || today}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            aria-label={t('reports.rangeFrom', 'From')}
            className={`flex-1 sm:flex-initial px-2.5 py-1.5 ${controlClass} ${invalid ? 'border-[var(--color-danger-border)]' : ''}`}
          />
          <span className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">–</span>
          <input
            type="date"
            value={value.to}
            min={value.from || undefined}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            aria-label={t('reports.rangeTo', 'To')}
            className={`flex-1 sm:flex-initial px-2.5 py-1.5 ${controlClass} ${invalid ? 'border-[var(--color-danger-border)]' : ''}`}
          />
        </div>
      )}
    </div>
  );
}
