import { useState, useRef, useEffect } from 'react';
import { Search, X } from 'lucide-react';
import { useSearch } from '../../context/SearchContext';

/**
 * Reusable search input for admin table/list toolbars.
 * Automatically binds to SearchContext when `value` and `onChange` are omitted.
 */
export default function SearchInput({
  value,
  onChange,
  placeholder,
  debounceMs = 0,
  className = 'w-full sm:w-64',
  ariaLabel,
}) {
  const { searchTerm, setSearchTerm, placeholder: contextPlaceholder } = useSearch();

  const isControlled = value !== undefined || onChange !== undefined;
  const activeValue = isControlled ? (value ?? '') : searchTerm;
  const activeOnChange = isControlled ? (onChange ?? (() => {})) : setSearchTerm;
  const resolvedPlaceholder = placeholder || contextPlaceholder || 'Search...';

  const [draft, setDraft] = useState(activeValue);
  const [prevValue, setPrevValue] = useState(activeValue);
  const timerRef = useRef(null);

  if (prevValue !== activeValue) {
    setPrevValue(activeValue);
    setDraft(activeValue);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const displayValue = debounceMs > 0 ? draft : activeValue;

  const handleChange = (e) => {
    const next = e.target.value;
    if (debounceMs > 0) {
      setDraft(next);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        activeOnChange(next);
      }, debounceMs);
    } else {
      activeOnChange(next);
    }
  };

  const handleClear = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (debounceMs > 0) setDraft('');
    activeOnChange('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && debounceMs > 0) {
      if (timerRef.current) clearTimeout(timerRef.current);
      activeOnChange(draft);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <Search
        className="w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <input
        type="text"
        value={displayValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={resolvedPlaceholder}
        aria-label={ariaLabel || resolvedPlaceholder}
        className="w-full pl-9 pr-8 py-2 text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] placeholder:text-[var(--color-text-muted-light)] dark:placeholder:text-[var(--color-text-secondary-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent shadow-xs transition-colors"
      />
      {displayValue && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] hover:text-[var(--color-text-primary-light)] dark:hover:text-[var(--color-white)] cursor-pointer transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
