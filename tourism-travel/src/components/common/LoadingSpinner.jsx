/**
 * Unified Modern Circular Loading Spinner matching Picture 2
 * Features smooth SVG rounded caps and two-tone circular ring.
 */

export function CircularSpinner({ 
  size = 'md', 
  className = '', 
  strokeWidth = 3.8, 
  style = {} 
}) {
  const sizeClasses = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-10 h-10',
    '2xl': 'w-12 h-12',
  };

  const resolvedClass = typeof size === 'string' && sizeClasses[size]
    ? `${sizeClasses[size]} ${className}`
    : typeof size === 'number'
    ? className
    : `${sizeClasses.md} ${className}`;

  const resolvedStyle = typeof size === 'number'
    ? { width: size, height: size, ...style }
    : style;

  return (
    <svg
      className={`animate-spin inline-block shrink-0 ${resolvedClass}`}
      style={resolvedStyle}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Background track circle (faint / light blue) */}
      <circle
        cx="18"
        cy="18"
        r="14"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="opacity-20"
      />
      {/* Active rotating arc with rounded caps matching Picture 2 */}
      <circle
        cx="18"
        cy="18"
        r="14"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray="44 88"
      />
    </svg>
  );
}

export default function LoadingSpinner({ 
  text = 'Loading...', 
  size = 'md', 
  className = '', 
  spinnerClassName = 'text-blue-600 dark:text-blue-400' 
}) {
  const sizeClasses = {
    sm: 'w-5 h-5',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  };

  return (
    <div className={`flex flex-col items-center justify-center p-8 text-center animate-fade-in ${className}`}>
      <CircularSpinner 
        size={sizeClasses[size] ? size : 'md'} 
        className={`${sizeClasses[size] || 'w-8 h-8'} ${spinnerClassName} mb-3`} 
      />
      {text && <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">{text}</p>}
    </div>
  );
}
