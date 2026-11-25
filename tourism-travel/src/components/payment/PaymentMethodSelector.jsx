import { QrCode, CreditCard, ShieldCheck } from 'lucide-react';

/**
 * PaymentMethodSelector
 *
 * Strictly allows ONLY two official payment methods:
 * 1. ABA KHQR ('abapay_khqr')
 * 2. Credit / Debit Card ('cards')
 */
export default function PaymentMethodSelector({ selectedMethod, onSelect, disabled = false }) {
  const methods = [
    {
      id: 'abapay_khqr',
      name: 'ABA KHQR',
      subtitle: 'Scan & Pay with ABA Mobile or any Bakong app',
      badge: 'Instant & Zero Fee',
      badgeColor: 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400 border border-red-200 dark:border-red-800',
      icon: (
        <div className="w-10 h-10 rounded-md bg-[#002D62] text-white flex items-center justify-center font-black text-xs shadow-xs shrink-0">
          <span className="text-[10px] tracking-tight">ABA</span>
        </div>
      ),
    },
    {
      id: 'cards',
      name: 'Credit / Debit Card',
      subtitle: 'Visa, Mastercard, JCB via ABA 3D-Secure',
      badge: '256-bit TLS',
      badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800',
      icon: (
        <div className="w-10 h-10 rounded-md bg-gradient-to-br from-slate-900 to-slate-800 text-white flex items-center justify-center shrink-0 shadow-xs">
          <CreditCard size={20} className="text-amber-400" />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
          Select Payment Method
        </label>
        <span className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
          <ShieldCheck size={13} className="text-emerald-500" />
          Official ABA Gateway
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {methods.map((method) => {
          const isSelected = selectedMethod === method.id;
          return (
            <button
              key={method.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(method.id)}
              className={`p-3.5 rounded-md border text-left transition relative flex items-start gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isSelected
                  ? 'border-[#002D62] dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 shadow-xs ring-1 ring-[#002D62] dark:ring-blue-500'
                  : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              {method.icon}
              <div className="flex-1 min-w-0 pr-4">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    {method.name}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                  {method.subtitle}
                </p>
                <span className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded mt-1.5 ${method.badgeColor}`}>
                  {method.badge}
                </span>
              </div>

              {/* Radio Circle Indicator */}
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                  isSelected
                    ? 'border-[#002D62] dark:border-blue-400 bg-[#002D62] dark:bg-blue-500'
                    : 'border-slate-300 dark:border-zinc-600'
                }`}
              >
                {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
