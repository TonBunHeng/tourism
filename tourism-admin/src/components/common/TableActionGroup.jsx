import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

const INLINE_TONE_CLASSES = {
  purple:
    'border-[var(--color-purple-badge-border)] dark:border-[var(--color-purple-badge-dark-border)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)] hover:bg-[var(--color-purple-badge-bg)] dark:hover:bg-[var(--color-purple-badge-dark-bg)]',
  blue:
    'border-[var(--color-info-border)] dark:border-[var(--color-info-dark-border)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-blue-600 dark:text-blue-400 hover:bg-[var(--color-info-bg)] dark:hover:bg-[var(--color-info-dark-bg)]',
  info:
    'border-[var(--color-info-border)] dark:border-[var(--color-info-dark-border)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-blue-600 dark:text-blue-400 hover:bg-[var(--color-info-bg)] dark:hover:bg-[var(--color-info-dark-bg)]',
  success:
    'border-[var(--color-success-border)] dark:border-[var(--color-success-dark-border)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-emerald-600 dark:text-emerald-400 hover:bg-[var(--color-success-bg)] dark:hover:bg-[var(--color-success-dark-bg)]',
  warning:
    'border-[var(--color-warning-border)] dark:border-[var(--color-warning-dark-border)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-amber-600 dark:text-amber-400 hover:bg-[var(--color-warning-bg)] dark:hover:bg-[var(--color-warning-dark-bg)]',
  danger:
    'border-[var(--color-danger-border)] dark:border-[var(--color-danger-dark-border)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-rose-600 dark:text-rose-400 hover:bg-[var(--color-danger-bg)] dark:hover:bg-[var(--color-danger-dark-bg)]',
  neutral:
    'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]',
};

const MENU_TONE_CLASSES = {
  danger: 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30',
  success: 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30',
  warning: 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30',
  purple: 'text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)] hover:bg-[var(--color-purple-badge-bg)] dark:hover:bg-[var(--color-purple-badge-dark-bg)]',
  blue: 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30',
  info: 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30',
  neutral:
    'text-[var(--color-text-primary-light)] dark:text-[var(--color-text-primary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]',
};

/**
 * Renders outlined square action buttons.
 * When 3 or more actions are present (default collapseFrom = 3),
 * shows the first 2 inline buttons plus a vertical 3-dot overflow menu
 * containing the remaining actions.
 */
export default function TableActionGroup({
  actions = [],
  align = 'end',
  gapClass = 'gap-1.5',
  collapseFrom = 3,
}) {
  const validActions = actions.filter(Boolean);
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const hasOverflow = validActions.length >= collapseFrom;
  const inlineActions = hasOverflow ? validActions.slice(0, 2) : validActions;
  const overflowActions = hasOverflow ? validActions.slice(2) : [];

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const menuWidth = 192;
      const estimatedHeight = overflowActions.length * 38 + 12;
      const openUpward = rect.bottom + estimatedHeight + 8 > window.innerHeight && rect.top > estimatedHeight;
      const top = openUpward ? Math.max(8, rect.top - estimatedHeight - 6) : rect.bottom + 6;
      const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
      setMenuPos({ top, left });
    };

    const handleClickOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    updatePosition();
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, overflowActions.length]);

  const renderInlineAction = (action) => {
    const Icon = action.icon;
    const toneCls = INLINE_TONE_CLASSES[action.tone] || INLINE_TONE_CLASSES.neutral;
    const baseCls =
      action.className ||
      `w-8 h-8 rounded-lg border ${toneCls} transition-all active:scale-90 hover:scale-105 cursor-pointer inline-flex items-center justify-center shrink-0`;

    if (action.href) {
      return (
        <a
          key={action.key}
          href={action.href}
          target={action.target || '_blank'}
          rel={action.rel || 'noopener noreferrer'}
          className={baseCls}
          title={action.title || action.label}
          aria-label={action.label}
        >
          {Icon && <Icon className="w-4 h-4" />}
        </a>
      );
    }

    return (
      <button
        key={action.key}
        type="button"
        onClick={(e) => action.onClick?.(e)}
        disabled={action.disabled}
        className={`${baseCls} disabled:opacity-50 disabled:pointer-events-none`}
        title={action.title || action.label}
        aria-label={action.label}
      >
        {Icon && <Icon className="w-4 h-4" />}
      </button>
    );
  };

  if (validActions.length === 0) return null;

  return (
    <div className={`inline-flex items-center ${align === 'end' ? 'justify-end' : ''} ${gapClass} shrink-0`}>
      {inlineActions.map(renderInlineAction)}

      {hasOverflow && (
        <>
          <button
            ref={triggerRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((prev) => !prev);
            }}
            className={`w-8 h-8 rounded-lg border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] transition-all active:scale-90 hover:scale-105 cursor-pointer inline-flex items-center justify-center shrink-0 ${
              open ? 'bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]' : ''
            }`}
            title="More actions"
            aria-label="More actions"
            aria-expanded={open}
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {open &&
            createPortal(
              <div
                ref={menuRef}
                onClick={(e) => e.stopPropagation()}
                style={{ top: `${menuPos.top}px`, left: `${menuPos.left}px` }}
                className="fixed z-[9995] w-48 py-1.5 rounded-lg bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-xl animate-dropdown"
              >
                {overflowActions.map((action) => {
                  const Icon = action.icon;
                  const itemTone =
                    MENU_TONE_CLASSES[action.menuTone || action.tone] || MENU_TONE_CLASSES.neutral;

                  if (action.href) {
                    return (
                      <a
                        key={action.key}
                        href={action.href}
                        target={action.target || '_blank'}
                        rel={action.rel || 'noopener noreferrer'}
                        onClick={() => setOpen(false)}
                        className={`w-full px-3 py-2 text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer border-0 ${itemTone}`}
                      >
                        {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{action.label}</span>
                      </a>
                    );
                  }

                  return (
                    <button
                      key={action.key}
                      type="button"
                      disabled={action.disabled}
                      onClick={(e) => {
                        setOpen(false);
                        action.onClick?.(e);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer border-0 disabled:opacity-50 ${itemTone}`}
                    >
                      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">{action.label}</span>
                    </button>
                  );
                })}
              </div>,
              document.body
            )}
        </>
      )}
    </div>
  );
}
