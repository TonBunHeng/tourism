import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  UserCheck, 
  Search, 
  Star, 
  MapPin, 
  CheckCircle2, 
  Calendar, 
  X,
  ChevronDown,
  Clock,
  DollarSign,
  Languages,
  Mail,
  Phone,
  ShieldCheck
} from 'lucide-react';
import travelService from '../../services/travelService';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import ModalPortal from '../../components/common/ModalPortal';
import BookingEngineModal from '../../components/booking/BookingEngineModal';
import CheckoutModal from '../../components/booking/CheckoutModal';
import BookingVoucherModal from '../../components/booking/BookingVoucherModal';
import useRealtimeSync from '../../hooks/useRealtimeSync';

const ITEMS_PER_PAGE = 9;

export default function TourGuides() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { showSuccess } = useAlert();
  const [searchParams, setSearchParams] = useSearchParams();

  const [guides, setGuides] = useState([]);
  const [availableLanguages, setAvailableLanguages] = useState(['All']);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0, per_page: ITEMS_PER_PAGE });
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const search = searchParams.get('search') || '';
  const selectedProvince = searchParams.get('province') || 'All';
  const selectedLanguage = searchParams.get('lang') || 'All';

  // Hire & Checkout Modals
  const [selectedGuideForHire, setSelectedGuideForHire] = useState(null);
  const [activeCheckoutBooking, setActiveCheckoutBooking] = useState(null);
  const [activeVoucherBooking, setActiveVoucherBooking] = useState(null);

  // Guide Details Modal
  const [activeGuideDetails, setActiveGuideDetails] = useState(null);

  const loadGuides = useCallback((isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    travelService.getGuides({
      page: currentPage,
      per_page: ITEMS_PER_PAGE,
      search: search || undefined,
      province: selectedProvince !== 'All' ? selectedProvince : undefined,
      language: selectedLanguage !== 'All' ? selectedLanguage : undefined,
    })
      .then((res) => {
        if (res?.success) {
          const raw = res.data?.guides || res.data?.data || res.data || [];
          setGuides(Array.isArray(raw) ? raw : []);
          if (res.data?.pagination) setPagination(res.data.pagination);
          if (Array.isArray(res.data?.available_languages)) {
            setAvailableLanguages(['All', ...res.data.available_languages]);
          }
        } else if (!isSilent) {
          setGuides([]);
        }
      })
      .catch((err) => {
        console.error('Failed to load guides from API:', err);
        if (!isSilent) setGuides([]);
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
      });
  }, [currentPage, search, selectedProvince, selectedLanguage]);

  useEffect(() => {
    loadGuides(false);
  }, [loadGuides]);

  useRealtimeSync(
    () => loadGuides(true),
    15000,
    ['guide_updated', 'user_updated']
  );

  const handleFilterChange = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'All') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setCurrentPage(1);
    setSearchParams(next);
  };

  const totalPages = pagination.last_page;
  const paginatedGuides = guides;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-1">
            Tour Guides Database
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Accredited Tour Guides
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Search licensed tour guides registered with the Ministry of Tourism.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md p-4 sm:p-5 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              placeholder="Search guide name, location..."
              className="w-full pl-9 pr-9 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#002D62] transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => handleFilterChange('search', '')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="relative">
            <select
              value={selectedProvince}
              onChange={(e) => handleFilterChange('province', e.target.value)}
              className="w-full pl-3.5 pr-9 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs sm:text-sm text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#002D62] appearance-none cursor-pointer transition-colors"
            >
              <option value="All">All Locations</option>
              <option value="Siem Reap">Siem Reap</option>
              <option value="Phnom Penh">Phnom Penh</option>
              <option value="Battambang">Battambang</option>
              <option value="Preah Sihanouk">Preah Sihanouk</option>
              <option value="Kampot">Kampot</option>
              <option value="Koh Kong">Koh Kong</option>
            </select>
            <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={selectedLanguage}
              onChange={(e) => handleFilterChange('lang', e.target.value)}
              className="w-full pl-3.5 pr-9 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs sm:text-sm text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#002D62] appearance-none cursor-pointer transition-colors"
            >
              {availableLanguages.map((l) => (
                <option key={l} value={l}>{l === 'All' ? 'All Languages' : l}</option>
              ))}
            </select>
            <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-500">
          <div>
            Active Guides in Database: <strong className="text-slate-800 dark:text-zinc-200">{guides.length}</strong>
          </div>
        </div>
      </div>

      {/* Guides Grid */}
      {isLoading ? (
        <LoadingSpinner text="Retrieving guides from database..." />
      ) : guides.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No guide records found in database"
          description="There are currently no registered guide profiles matching your search criteria."
        />
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {paginatedGuides.map((g) => (
              <div
                key={g.id}
                className="group rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs hover:shadow-xl transition-all duration-300 p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start gap-4">
                    <div className="relative shrink-0">
                      {g.avatar ? (
                        <img
                          src={g.avatar}
                          alt={g.name}
                          className="w-16 h-16 rounded-md object-cover ring-2 ring-emerald-500/30"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-md bg-[#002D62] text-white flex items-center justify-center font-bold text-lg">
                          {g.name?.charAt(0) || 'G'}
                        </div>
                      )}
                      <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-emerald-500 text-white">
                        <CheckCircle2 size={12} />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="font-extrabold text-base text-slate-900 dark:text-white truncate">
                          {g.name}
                        </h3>
                        {g.daily_rate && (
                          <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                            ${g.daily_rate}/day
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#002D62] dark:text-blue-400 font-semibold line-clamp-1 mt-0.5">
                        {g.title || 'Tour Guide'}
                      </p>

                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 mt-1">
                        <div className="flex items-center gap-1 text-amber-500 font-bold">
                          <Star size={12} className="fill-amber-400 text-amber-400" />
                          <span>{g.rating || 0}</span>
                        </div>
                        <span>({g.reviews_count ?? g.review_count ?? 0} reviews)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 pt-1 border-t border-slate-100 dark:border-zinc-800">
                    <div className="flex items-center gap-1 truncate">
                      <MapPin size={12} className="text-rose-500 shrink-0" />
                      <span>{g.location || g.province || 'Cambodia'}</span>
                    </div>
                    {g.license_no && (
                      <span className="font-mono text-[10px] bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md text-slate-600 dark:text-zinc-300">
                        {g.license_no}
                      </span>
                    )}
                  </div>

                  {g.languages && Array.isArray(g.languages) && g.languages.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Languages</span>
                      <div className="flex flex-wrap gap-1">
                        {g.languages.map((l, i) => (
                          <span key={i} className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-[#002D62] dark:text-blue-300">
                            {l}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                    {g.bio || 'No biography recorded in database.'}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveGuideDetails(g)}
                    className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-semibold flex items-center transition cursor-pointer shadow-2xs"
                  >
                    <span>View Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        navigate('/login', { state: { from: window.location } });
                      } else {
                        setSelectedGuideForHire(g);
                      }
                    }}
                    className="px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Calendar size={13} />
                    <span>Hire Guide</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          <Pagination
            currentPage={currentPage}
            lastPage={totalPages}
            total={pagination.total}
            perPage={pagination.per_page}
            onPageChange={(page) => {
              setCurrentPage(page);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>
      )}

      {/* Hire Guide Modal (Reservation Engine -> Checkout -> Voucher) */}
      <BookingEngineModal
        isOpen={Boolean(selectedGuideForHire)}
        onClose={() => setSelectedGuideForHire(null)}
        mode="guide"
        item={selectedGuideForHire}
        onBookingCreated={(createdBooking) => {
          if (Number(createdBooking?.total_price || createdBooking?.total_amount || 0) > 0) {
            setActiveCheckoutBooking(createdBooking);
          } else {
            setActiveVoucherBooking(createdBooking);
          }
        }}
      />

      {activeCheckoutBooking && (
        <CheckoutModal
          booking={activeCheckoutBooking}
          onClose={() => {
            setActiveCheckoutBooking(null);
            navigate('/bookings');
          }}
          onPaymentSuccess={(paymentRes) => {
            showSuccess('Payment confirmed successfully! Your booking voucher is now ready.');
            const completed = {
              ...activeCheckoutBooking,
              ...(paymentRes?.booking || {}),
              payment_status: 'paid',
              status: 'confirmed',
            };
            setActiveCheckoutBooking(null);
            setActiveVoucherBooking(completed);
          }}
        />
      )}

      {activeVoucherBooking && (
        <BookingVoucherModal
          booking={activeVoucherBooking}
          onClose={() => {
            setActiveVoucherBooking(null);
            navigate('/bookings');
          }}
        />
      )}

      {/* Guide Details Modal */}
      {activeGuideDetails && (
        <ModalPortal onClose={() => setActiveGuideDetails(null)}>
          <div
            onClick={() => setActiveGuideDetails(null)}
            className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl animate-alert-popup overflow-hidden"
            >
              {/* Header */}
              <div className="p-6 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40 shrink-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative shrink-0">
                      {activeGuideDetails.avatar ? (
                        <img
                          src={activeGuideDetails.avatar}
                          alt={activeGuideDetails.name}
                          className="w-16 h-16 rounded-md object-cover ring-2 ring-emerald-500/30"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-md bg-[#002D62] text-white flex items-center justify-center font-bold text-xl">
                          {activeGuideDetails.name?.charAt(0) || 'G'}
                        </div>
                      )}
                      <div className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-emerald-500 text-white">
                        <CheckCircle2 size={12} />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white truncate">
                          {activeGuideDetails.name}
                        </h2>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <ShieldCheck size={12} />
                          Accredited
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-zinc-400 mt-1">
                        <span className="font-semibold text-[#002D62] dark:text-blue-400">
                          {activeGuideDetails.title || 'Tour Guide'}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin size={12} className="text-rose-500" />
                          {activeGuideDetails.location || activeGuideDetails.province || 'Cambodia'}
                        </span>
                        <span className="flex items-center gap-1 text-amber-500 font-bold">
                          <Star size={12} className="fill-amber-400 text-amber-400" />
                          {activeGuideDetails.rating || 0}
                          <span className="font-normal text-slate-500 dark:text-zinc-400">
                            ({activeGuideDetails.reviews_count ?? activeGuideDetails.review_count ?? 0} reviews)
                          </span>
                        </span>
                      </div>

                      {activeGuideDetails.license_no && (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-1">
                          MoT License: {activeGuideDetails.license_no}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="p-6 overflow-y-auto space-y-5 flex-1">
                {/* Key Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-md bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/70 dark:border-zinc-800">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                      <DollarSign size={13} className="text-emerald-600 dark:text-emerald-400" />
                      Daily Rate
                    </span>
                    <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
                      ${activeGuideDetails.daily_rate ?? 45}
                      <span className="text-xs font-normal text-slate-500 dark:text-zinc-400"> / day</span>
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/70 dark:border-zinc-800">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                      <Clock size={13} className="text-[#002D62] dark:text-blue-400" />
                      Experience
                    </span>
                    <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
                      {activeGuideDetails.experience_years ?? 5}+
                      <span className="text-xs font-normal text-slate-500 dark:text-zinc-400"> years</span>
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/70 dark:border-zinc-800">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                      <MapPin size={13} className="text-rose-500" />
                      Region
                    </span>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                      {activeGuideDetails.location || activeGuideDetails.province || 'Cambodia'}
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-slate-50 dark:bg-zinc-800/50 border border-slate-200/70 dark:border-zinc-800">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                      <Languages size={13} className="text-purple-600 dark:text-purple-400" />
                      Languages
                    </span>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-1">
                      {Array.isArray(activeGuideDetails.languages) ? activeGuideDetails.languages.length : 0} Spoken
                    </p>
                  </div>
                </div>

                {/* Spoken Languages */}
                {Array.isArray(activeGuideDetails.languages) && activeGuideDetails.languages.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Spoken Languages
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {activeGuideDetails.languages.map((lang, idx) => (
                        <span
                          key={idx}
                          className="px-3 py-1 rounded-md text-xs font-medium bg-blue-50 text-[#002D62] dark:bg-blue-950/50 dark:text-blue-300 border border-blue-100 dark:border-blue-900/40"
                        >
                          {lang}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Biography & Specialties */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Biography & Specialties
                  </h4>
                  <div className="p-4 rounded-md bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/70 dark:border-zinc-800">
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
                      {activeGuideDetails.bio || activeGuideDetails.specialties || 'No biography recorded in database.'}
                    </p>
                  </div>
                </div>

                {/* Contact Information */}
                {(activeGuideDetails.email || activeGuideDetails.phone) && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Contact Information
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-md bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/70 dark:border-zinc-800">
                      {activeGuideDetails.email && (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-2 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#002D62] dark:text-blue-400 shrink-0">
                            <Mail size={14} />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">Email</span>
                            <span className="text-xs font-medium text-slate-900 dark:text-white truncate block">
                              {activeGuideDetails.email}
                            </span>
                          </div>
                        </div>
                      )}
                      {activeGuideDetails.phone && (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-2 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
                            <Phone size={14} />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">Phone</span>
                            <span className="text-xs font-medium text-slate-900 dark:text-white truncate block">
                              {activeGuideDetails.phone}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-100 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-800/20 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveGuideDetails(null)}
                  className="px-5 py-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-semibold text-xs transition cursor-pointer shadow-2xs"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const guide = activeGuideDetails;
                    setActiveGuideDetails(null);
                    if (!isAuthenticated) {
                      navigate('/login', { state: { from: window.location } });
                    } else {
                      setSelectedGuideForHire(guide);
                    }
                  }}
                  className="px-5 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-xs transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Calendar size={13} />
                  <span>Hire Guide</span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
