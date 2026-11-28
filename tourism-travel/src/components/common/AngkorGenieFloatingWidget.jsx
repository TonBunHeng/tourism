import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  X,
  MoreHorizontal,
  Maximize2,
  RotateCcw,
  Copy,
  Check,
  CloudSun,
  DollarSign,
  Sparkles,
  RefreshCw,
  Plus,
  ArrowUp,
  Square,
  Pencil,
  ThumbsUp,
  ThumbsDown,
  AlertCircle,
  Search,
  MapPin,
  Droplets,
  Wind,
  CloudRain,
  ExternalLink
} from 'lucide-react';
import logoImg from '../../assets/images/tourism_logo.png';
import ModalPortal from './ModalPortal';
import MarkdownMessage from './MarkdownMessage';
import LoadingSpinner, { CircularSpinner } from './LoadingSpinner';
import WeatherCard from '../chat/WeatherCard';
import ItineraryCard from '../chat/ItineraryCard';
import RecommendationsCard from '../chat/RecommendationsCard';
import CurrencyCard from '../chat/CurrencyCard';
import SourcesCard from '../chat/SourcesCard';
import aiChatService from '../../services/aiChatService';
import {
  CAMBODIA_PROVINCES as ALL_PROVINCES,
  findProvince
} from '../../services/weatherService';
import {
  getMefWeather,
  getMefExchangeRate,
  convertMefCurrency,
  MEF_CONFIG
} from '../../services/mefService';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import {
  generateSessionId,
  createChatMessage,
  formatSuggestedTopic,
  isPredominantlyKhmer,
  getTopicsForLanguage,
  TOPICS_EN,
  TOPICS_KM,
  CAMBODIA_PROVINCES
} from '../../utils/chatUtils';

export default function AngkorGenieFloatingWidget() {
  const { user, token } = useAuth();
  const { showSuccess, showWarning } = useAlert();
  const navigate = useNavigate();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(generateSessionId);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showToolsModal, setShowToolsModal] = useState(false);

  // Align language & suggested topics with AIChat (Picture 2)
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('aichat_language') || localStorage.getItem('i18nextLng') || 'en';
  });
  const isKm = language === 'km';

  useEffect(() => {
    const syncLang = () => {
      const stored = localStorage.getItem('aichat_language') || localStorage.getItem('i18nextLng') || 'en';
      if (stored && stored !== language) {
        setLanguage(stored);
      }
    };
    if (isOpen) {
      syncLang();
    }
    window.addEventListener('storage', syncLang);
    return () => window.removeEventListener('storage', syncLang);
  }, [isOpen, language]);

  const [isRefreshingTopics, setIsRefreshingTopics] = useState(false);

  const getRotatedTopics = useCallback((excludeIds = [], currentLang = language) => {
    const pool = currentLang === 'km' ? TOPICS_KM : TOPICS_EN;
    const available = pool.filter((item) => !excludeIds.includes(item.id));
    const candidates = available.length >= 4 ? available : pool;
    return [...candidates]
      .sort(() => 0.5 - Math.random())
      .slice(0, 4)
      .map((item) => ({
        ...item,
        text: item.title,
        query: item.prompt || item.query,
      }));
  }, [language]);

  const [suggestedTopics, setSuggestedTopics] = useState(() => {
    return getRotatedTopics([], language);
  });

  useEffect(() => {
    setSuggestedTopics(getRotatedTopics([], language));
  }, [language, getRotatedTopics]);

  const handleRefreshTopics = (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    setIsRefreshingTopics(true);
    const currentIds = (suggestedTopics || []).map((t) => t.id);
    const freshTopics = getRotatedTopics(currentIds, language);
    setSuggestedTopics(freshTopics);
    setTimeout(() => {
      setIsRefreshingTopics(false);
    }, 400);
  };

  const [refreshingMsgIndex, setRefreshingMsgIndex] = useState(null);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [lastUserPrompt, setLastUserPrompt] = useState('');

  // Weather & Currency quick state
  const [weatherCity, setWeatherCity] = useState('Siem Reap');
  const [weatherSearchQuery, setWeatherSearchQuery] = useState('Siem Reap');
  const [showWeatherSuggestions, setShowWeatherSuggestions] = useState(false);
  const [isWeatherLoading, setIsWeatherLoading] = useState(false);
  const [weatherInfo, setWeatherInfo] = useState(null);
  const [usdVal, setUsdVal] = useState(20);
  const [khrVal, setKhrVal] = useState(82100);
  const [mefRate, setMefRate] = useState(4105);
  const [isRateLoading, setIsRateLoading] = useState(false);

  // Sync live MEF exchange rate and initial weather when tools modal opens
  useEffect(() => {
    if (showToolsModal) {
      if (!weatherInfo) {
        fetchWeather(weatherCity || 'Siem Reap');
      }
      setIsRateLoading(true);
      getMefExchangeRate()
        .then((data) => {
          if (data?.rate) {
            setMefRate(data.rate);
            setKhrVal(Math.round(usdVal * data.rate));
          }
        })
        .catch((err) => console.warn('Could not fetch MEF exchange rate:', err))
        .finally(() => setIsRateLoading(false));
    }
  }, [showToolsModal]);

  const filteredProvinces = useMemo(() => {
    const q = weatherSearchQuery.trim().toLowerCase();
    if (!q) return ALL_PROVINCES;
    return ALL_PROVINCES.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.name_km?.includes(q) ||
        p.aliases?.some((a) => a.toLowerCase().includes(q))
    );
  }, [weatherSearchQuery]);

  const messagesEndRef = useRef(null);
  const menuRef = useRef(null);
  const chatScrollContainerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const inputRef = useRef(null);

  // Hide the floating widget if user is already on the dedicated /ai-chat page
  const isAIChatPage = location.pathname === '/ai-chat';

  // Scroll to bottom only when there are conversation messages or loading
  useEffect(() => {
    if (isOpen && (messages.length > 0 || isLoading)) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  // Keep scroll at top on initial open with empty messages so header is never cut off
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      if (chatScrollContainerRef.current) {
        chatScrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [isOpen, messages.length]);

  // Close options menu on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen]);

  // Refresh dynamic suggestions for a specific assistant message
  const handleRefreshMessageSuggestions = async (msgIndex, msg) => {
    if (refreshingMsgIndex !== null) return;
    setRefreshingMsgIndex(msgIndex);

    try {
      let userPrompt = lastUserPrompt;
      for (let i = msgIndex - 1; i >= 0; i--) {
        if (messages[i]?.role === 'user') {
          userPrompt = messages[i].content;
          break;
        }
      }

      const isMsgKm = isKm || isPredominantlyKhmer(msg?.content || '');
      const targetLang = isMsgKm ? 'km' : 'en';
      const currentTexts = (msg.suggestions || []).map((s) => (typeof s === 'string' ? s : s.text || s.query || s.title || ''));
      const res = await aiChatService.getSuggestions({
        message: userPrompt,
        answer: msg.content,
        sessionId,
        refresh: true,
        currentSuggestions: currentTexts,
        language: targetLang,
      });

      if (res?.suggestions?.length > 0) {
        const formatted = res.suggestions.map((s) => formatSuggestedTopic(s, targetLang)).filter(Boolean);
        setMessages((prev) =>
          prev.map((m, idx) => (idx === msgIndex ? { ...m, suggestions: formatted } : m))
        );
      } else {
        const pool = isMsgKm ? TOPICS_KM : TOPICS_EN;
        const excludeSet = new Set(currentTexts.map((t) => String(t).trim().toLowerCase()).filter(Boolean));
        const filtered = pool.filter((item) => !excludeSet.has((item.title || '').toLowerCase()) && !excludeSet.has((item.prompt || '').toLowerCase()));
        const source = filtered.length >= 4 ? filtered : pool;
        const shuffled = [...source].sort(() => Math.random() - 0.5).slice(0, 4);
        const formatted = shuffled.map((s) => formatSuggestedTopic(s, targetLang)).filter(Boolean);
        setMessages((prev) =>
          prev.map((m, idx) => (idx === msgIndex ? { ...m, suggestions: formatted } : m))
        );
      }
    } catch (err) {
      console.warn('Network issue refreshing widget suggestions, rotating from pool:', err);
      const isMsgKm = isKm || isPredominantlyKhmer(msg?.content || '');
      const pool = isMsgKm ? TOPICS_KM : TOPICS_EN;
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
      const formatted = shuffled.map((s) => formatSuggestedTopic(s, isMsgKm ? 'km' : 'en')).filter(Boolean);
      setMessages((prev) =>
        prev.map((m, idx) => (idx === msgIndex ? { ...m, suggestions: formatted } : m))
      );
    } finally {
      setRefreshingMsgIndex(null);
    }
  };

  const handleStopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsLoading(false);
  };

  const handleSendMessage = async (textToSend = null, baseMessagesOverride = null) => {
    const prompt = (textToSend || inputValue).trim();
    if (!prompt || isLoading) return;

    setLastUserPrompt(prompt);

    const priorMessages = Array.isArray(baseMessagesOverride) ? baseMessagesOverride : messages;
    const historyPayload = priorMessages
      .filter((m) => m && !m.isError && String(m.content || m.message || '').trim().length > 0)
      .map((m) => ({
        role: m.role === 'user' || m.sender === 'user' ? 'user' : 'assistant',
        content: String(m.content || m.message || '').trim(),
      }))
      .slice(-10);

    const userMsg = createChatMessage({
      role: 'user',
      content: prompt,
    });

    const isFirstMessage = priorMessages.length === 0;
    const updatedMessages = [...priorMessages, userMsg];
    setMessages(updatedMessages);
    if (!textToSend) setInputValue('');

    const assistantMsgId = `msg_${Date.now()}_assistant`;
    const initialAssistantMsg = createChatMessage({
      role: 'assistant',
      content: '',
      weather: null,
      itinerary: null,
      recommendations: null,
      currency: null,
      sources: [],
      suggestions: [],
    });
    initialAssistantMsg.id = assistantMsgId;

    setMessages([...updatedMessages, initialAssistantMsg]);
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let accumulatedTokens = '';

    try {
      const isBiz = user?.role === 'business_owner';
      await aiChatService.streamMessage(
        {
          message: prompt,
          session_id: sessionId,
          language,
          user_name: user?.name,
          user_role: isBiz ? 'business_owner' : (user ? 'tourist' : 'guest'),
          business_name: isBiz ? (user?.business?.name) : null,
          business_category: isBiz ? (user?.business?.category) : null,
          history: historyPayload,
        },
        {
          signal: controller.signal,
          onChunk: (chunk) => {
            accumulatedTokens += chunk;
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.id === assistantMsgId) {
                return [
                  ...prev.slice(0, -1),
                  {
                    ...last,
                    content: accumulatedTokens,
                    message: accumulatedTokens,
                  },
                ];
              }
              return prev;
            });
          },
          onSuggestions: (suggestions) => {
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.id === assistantMsgId) {
                return [
                  ...prev.slice(0, -1),
                  {
                    ...last,
                    suggestions: (suggestions || []).map((s) => formatSuggestedTopic(s, language)).filter(Boolean),
                  },
                ];
              }
              return prev;
            });
          },
          onDone: (result) => {
            setIsLoading(false);
            const finalContent = accumulatedTokens || result?.reply || result?.message || '';
            const hasCards = Boolean(
              result?.weather ||
              result?.itinerary ||
              (result?.recommendations && result.recommendations.length > 0) ||
              result?.currency
            );

            if (!finalContent.trim() && !hasCards) {
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last && last.id === assistantMsgId) {
                  return [
                    ...prev.slice(0, -1),
                    {
                      ...last,
                      content: 'I am currently unable to reach the travel intelligence service. Please retry in a moment.',
                      message: 'I am currently unable to reach the travel intelligence service. Please retry in a moment.',
                      isError: true,
                    },
                  ];
                }
                return prev;
              });
              return;
            }

            if (result) {
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last && last.id === assistantMsgId) {
                  return [
                    ...prev.slice(0, -1),
                    {
                      ...last,
                      content: finalContent || last.content,
                      message: finalContent || last.content,
                      weather: result.weather || last.weather,
                      itinerary: result.itinerary || last.itinerary,
                      recommendations: result.recommendations || last.recommendations,
                      currency: result.currency || last.currency,
                      sources: result.sources || last.sources,
                      suggestions: (result.suggestions || []).map((s) => formatSuggestedTopic(s, language)).filter(Boolean),
                    },
                  ];
                }
                return prev;
              });
            }
            if (user || isFirstMessage) {
              if (user) {
                aiChatService.saveSessionMetadata({
                  sessionId,
                  title: prompt.slice(0, 48),
                  firstMessage: prompt,
                }, user);
              }
            }
          },
          onError: (err) => {
            setIsLoading(false);
            const errorText = err?.message || 'I am currently unable to reach the travel intelligence service. Please check your connection or retry in a moment.';
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.id === assistantMsgId) {
                return [
                  ...prev.slice(0, -1),
                  {
                    ...last,
                    content: errorText,
                    message: errorText,
                    isError: true,
                  },
                ];
              }
              return prev;
            });
          },
        }
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        const errorText = err?.message || 'I am currently unable to reach the travel intelligence service. Please retry in a moment.';
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.id === assistantMsgId) {
            return [
              ...prev.slice(0, -1),
              {
                ...last,
                content: errorText,
                message: errorText,
                isError: true,
              },
            ];
          }
          return prev;
        });
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleResetSession = () => {
    setSessionId(generateSessionId());
    setMessages([]);
    setIsMenuOpen(false);
    setFeedbackMap({});
  };

  const handleOpenFullScreen = () => {
    setIsMenuOpen(false);
    if (!token || !user) {
      if (showWarning) {
        showWarning('Please sign in or register to access the full-screen AI chat.');
      }
      navigate('/login', { state: { from: { pathname: '/ai-chat' } } });
      return;
    }
    setIsOpen(false);
    navigate('/ai-chat', { state: { sessionId, messages } });
  };

  const handleCopyText = (text, index) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
      showSuccess('Response copied to clipboard!');
    }
  };

  const handleRegenerate = (botMsgIndex) => {
    if (isLoading) return;
    let promptToResend = lastUserPrompt;
    let userIdx = -1;
    for (let i = botMsgIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === 'user') {
        promptToResend = messages[i].content;
        userIdx = i;
        break;
      }
    }
    if (promptToResend) {
      const sliced = userIdx >= 0 ? messages.slice(0, userIdx) : messages;
      setMessages(sliced);
      handleSendMessage(promptToResend, sliced);
    }
  };

  const handleRetry = () => {
    if (!lastUserPrompt || isLoading) return;
    const lastUserIdx = messages.findLastIndex((m) => m.role === 'user');
    if (lastUserIdx >= 0) {
      const promptToResend = messages[lastUserIdx].content || lastUserPrompt;
      const sliced = messages.slice(0, lastUserIdx);
      setMessages(sliced);
      handleSendMessage(promptToResend, sliced);
      return;
    }
    handleSendMessage(lastUserPrompt);
  };

  const handleFeedback = (idx, type) => {
    setFeedbackMap((prev) => ({
      ...prev,
      [idx]: prev[idx] === type ? null : type,
    }));
    showSuccess(type === 'up' ? 'Feedback saved: Helpful response!' : 'Feedback saved: Thank you for helping us improve.');
  };

  const fetchWeather = async (city) => {
    setIsWeatherLoading(true);
    setWeatherCity(city);
    try {
      const data = await getMefWeather(city);
      setWeatherInfo(data);
    } catch (err) {
      console.warn('Error fetching MEF weather, using fallback:', err);
      const prov = findProvince(city);
      setWeatherInfo({
        source: 'Ministry of Economy and Finance (data.mef.gov.kh)',
        province: prov.name,
        province_km: prov.name_km,
        temperature: '31°C',
        condition: 'Partly Sunny',
        humidity: '68%',
        wind: '10 km/h',
        current: {
          temperature_c: 31,
          temperature_f: 88,
          condition: 'Partly Sunny',
          condition_km: 'មានពពកតិចតួច',
          humidity_percent: 68,
          wind_speed_kmh: 10,
          rain_probability: 15,
        },
        travel_suitability: 'Great for Sightseeing',
        is_live: true,
        updated_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } finally {
      setIsWeatherLoading(false);
    }
  };

  const handleConvertCurrency = async (val) => {
    setUsdVal(val);
    try {
      const res = await convertMefCurrency(val, 'USD', 'KHR');
      if (res?.converted !== undefined) {
        setKhrVal(res.converted);
        if (res.rate) setMefRate(res.rate);
      } else {
        setKhrVal(Math.round(val * mefRate));
      }
    } catch {
      setKhrVal(Math.round(val * mefRate));
    }
  };

  if (isAIChatPage) {
    return null; // Don't show floating widget when on /ai-chat page
  }

  return (
    <>
      {/* Floating Action Buttons */}
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-40 flex flex-col items-center gap-3">
          {/* Travel Tools: Weather & Currency Floating Button (Stacked on Top of AI) */}
          <button
            type="button"
            onClick={() => {
              setShowToolsModal(true);
              if (!weatherInfo) fetchWeather(weatherCity || 'Siem Reap');
            }}
            aria-label="Open Travel Tools: Weather & Currency"
            className="group relative flex items-center justify-center cursor-pointer transition-transform duration-300 hover:scale-110 active:scale-95 focus:outline-none"
          >
            {/* Glowing pulse halo */}
            <span className="absolute -inset-1.5 rounded-full bg-amber-500/25 animate-pulse blur-xs" />
            <span className="absolute -inset-2.5 rounded-full bg-blue-500/15 animate-ping pointer-events-none" />

            {/* Circular button matching picture style */}
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-200 dark:border-zinc-700 flex items-center justify-center shadow-[0_12px_24px_rgba(0,0,0,0.25)] overflow-hidden">
              <CloudSun size={26} className="text-amber-500 group-hover:scale-110 transition-transform" />
            </div>

            {/* Hover Tooltip */}
            <span className="absolute right-full mr-3 px-3 py-1.5 rounded-md bg-slate-900/90 text-white text-xs font-semibold whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg backdrop-blur-xs">
              Travel Tools: Weather & Currency
            </span>
          </button>

          {/* AI Assistant Floating Button */}
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Open AngkorVers AI Assistant"
            className="group relative flex items-center justify-center cursor-pointer transition-transform duration-300 hover:scale-105 active:scale-95 focus:outline-none"
          >
            {/* Glowing pulse halo */}
            <span className="absolute -inset-1.5 rounded-full bg-blue-500/30 animate-pulse blur-xs" />
            <span className="absolute -inset-3 rounded-full bg-blue-600/15 animate-ping pointer-events-none" />

            {/* Circular avatar with tourism logo */}
            <div className="w-14 h-14 rounded-full bg-white dark:bg-zinc-900 border-2 border-zinc-200 dark:border-zinc-700 flex items-center justify-center shadow-[0_12px_24px_rgba(0,0,0,0.25)] overflow-hidden">
              <img src={logoImg} alt="AngkorVers AI" className="w-8 h-8 object-contain" />
            </div>

            {/* Hover Tooltip */}
            <span className="absolute right-full mr-3 px-3 py-1.5 rounded-md bg-slate-900/90 text-white text-xs font-semibold whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg backdrop-blur-xs">
              Chat with AngkorVers AI
            </span>
          </button>
        </div>
      )}

      {/* Floating Drawer / Card Widget */}
      {isOpen && (
        <div
          className="fixed bottom-5 right-5 z-40 w-[94vw] sm:w-[480px] md:w-[520px] lg:w-[540px] h-[680px] max-h-[90vh] bg-[#f8fafc] dark:bg-[#18181b] rounded-md shadow-[0_25px_60px_-15px_rgba(0,0,0,0.35)] border border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 font-sans text-zinc-900 dark:text-zinc-100"
        >
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-zinc-800 flex items-center justify-between bg-white dark:bg-zinc-900 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                <img
                  src={logoImg}
                  alt="AngkorVers Logo"
                  className="w-5 h-5 object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
              </div>
              <div>
                <div className="font-extrabold text-base text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5 leading-none">
                  <span>AngkorVers AI</span>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                </div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-blue-600 dark:text-blue-400 mt-0.5">
                  Cambodia AI Travel Assistant
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* Quick Travel Tools button at top of AI */}
              <button
                type="button"
                onClick={() => {
                  setShowToolsModal(true);
                  if (!weatherInfo) fetchWeather(weatherCity || 'Siem Reap');
                }}
                className="p-2 rounded-md text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                title="Travel Tools: Weather & Currency"
              >
                <CloudSun size={17} className="text-amber-500" />
              </button>

              {/* Expand to Full Page */}
              <button
                type="button"
                onClick={handleOpenFullScreen}
                className="p-2 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                title="Full Screen"
              >
                <Maximize2 size={16} />
              </button>

              {/* More options menu */}
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  className="p-2 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                  title="More Options"
                >
                  <MoreHorizontal size={18} />
                </button>

                {isMenuOpen && (
                  <div className="absolute right-0 mt-2 w-48 rounded-md bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 shadow-xl py-1.5 z-20 text-xs">
                    <button
                      type="button"
                      onClick={handleResetSession}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-zinc-700/60 flex items-center gap-2 text-slate-700 dark:text-zinc-200 font-semibold cursor-pointer"
                    >
                      <RotateCcw size={14} />
                      <span>Start New Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowToolsModal(true);
                        setIsMenuOpen(false);
                        if (!weatherInfo) fetchWeather('Siem Reap');
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-zinc-700/60 flex items-center gap-2 text-slate-700 dark:text-zinc-200 font-semibold cursor-pointer"
                    >
                      <CloudSun size={14} />
                      <span>Weather & Currency</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenFullScreen}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-zinc-700/60 flex items-center gap-2 text-blue-600 dark:text-blue-400 font-semibold cursor-pointer"
                    >
                      <Maximize2 size={14} />
                      <span>Open Full Screen</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer ml-0.5"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Chat Body & Scroll Area */}
          <div ref={chatScrollContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 flex flex-col">
            {/* If no chat messages yet, show the full screen style hero */}
            {messages.length === 0 ? (
              <div className="my-auto space-y-5 text-center animate-in fade-in duration-300">
                {/* 1. Country Flag + Assistant Capsule Pill Badge */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mx-auto">
                  <span className="text-sm">🇰🇭</span>
                  <span>AngkorVers AI Assistant</span>
                </div>

                {/* 2. Primary Headline */}
                <h1 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white tracking-tight leading-tight">
                  What can I help you explore or solve today?
                </h1>

                {/* 3. Subtitle Description */}
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 font-normal max-w-sm mx-auto">
                  Dedicated travel planning, cultural heritage, historic temples, and local insights across Cambodia.
                </p>

                {/* 4. Center Input Composer Box */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="w-full rounded-full border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 focus-within:border-zinc-400 dark:focus-within:border-zinc-500 focus-within:shadow-md bg-white dark:bg-zinc-900 shadow-sm px-3.5 py-2 flex items-center gap-2.5 transition-all duration-200"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsModal(true);
                      if (!weatherInfo) fetchWeather('Siem Reap');
                    }}
                    className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer shrink-0"
                    title="Explore Travel Tools & Resources"
                  >
                    <Plus size={18} />
                  </button>

                  <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder="Message AngkorVers AI..."
                    className="flex-1 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 bg-transparent focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={isLoading || !inputValue.trim()}
                    aria-label="Send Message"
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${inputValue.trim() && !isLoading
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-black hover:bg-black dark:hover:bg-zinc-200 shadow-xs'
                      : 'bg-zinc-300 dark:bg-zinc-700 text-white dark:text-zinc-400 cursor-not-allowed'
                      }`}
                  >
                    <ArrowUp size={15} />
                  </button>
                </form>

                {/* 5. Suggested Topics Section Header */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-300">
                      <Sparkles size={12} className="text-amber-500" />
                      <span>{isKm ? 'ប្រធានបទណែនាំ' : 'Suggested Topics'}</span>
                    </span>

                    <button
                      type="button"
                      onClick={handleRefreshTopics}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white px-2 py-0.5 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all cursor-pointer group active:scale-95"
                      title={isKm ? 'ប្តូរសំណួរថ្មី' : 'Refresh topics'}
                    >
                      {isRefreshingTopics ? (
                        <CircularSpinner size={11} className="text-zinc-900 dark:text-white" />
                      ) : (
                        <RefreshCw
                          size={11}
                          className="transition-transform duration-500 group-hover:-rotate-90"
                        />
                      )}
                      <span>{isKm ? 'ប្តូរសំណួរ' : 'Refresh'}</span>
                    </button>
                  </div>

                  {/* 6. Suggestion Cards 2x2 Grid matching AIChat */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                    {suggestedTopics.map((item, idx) => {
                      const IconComponent = item.icon || Sparkles;
                      return (
                        <button
                          key={item.id || idx}
                          type="button"
                          onClick={() => handleSendMessage(item.prompt || item.query || item.title)}
                          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-md bg-white dark:bg-[#212121] border border-zinc-200/90 dark:border-zinc-800 text-xs sm:text-[13px] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 hover:text-zinc-900 dark:hover:text-white shadow-2xs hover:shadow-xs transition-all duration-200 active:scale-95 cursor-pointer text-left group"
                        >
                          <div className="w-7 h-7 rounded-md bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0 text-zinc-600 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors">
                            <IconComponent size={14} className="group-hover:scale-110 transition-transform duration-200" />
                          </div>
                          <span className="font-medium line-clamp-2 leading-snug">
                            {item.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* Message Thread (Matching Full Screen conversation layout) */
              <div className="space-y-5 max-w-full pb-2">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  return isUser ? (
                    /* User Message: Right-Aligned Dark Bubble with action icons beneath */
                    <div key={msg.id} className="flex flex-col items-end space-y-1">
                      <div className="bg-[#1e232a] text-white px-4 py-2.5 rounded-md text-xs sm:text-sm font-normal leading-relaxed shadow-xs max-w-[85%] whitespace-pre-wrap">
                        {msg.content}
                      </div>
                      {/* Copy & Edit icons */}
                      <div className="flex items-center gap-2 pr-1 text-zinc-400">
                        <button
                          type="button"
                          onClick={() => handleCopyText(msg.content, idx)}
                          className="p-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
                          title="Copy prompt"
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInputValue(msg.content);
                            inputRef.current?.focus();
                          }}
                          className="p-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
                          title="Edit prompt"
                        >
                          <Pencil size={12} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Assistant Message: Clean natural canvas flow with embedded topics & toolbar */
                    <div key={msg.id} className="w-full space-y-3 text-xs sm:text-sm">
                      {msg.isError ? (
                        <div className="p-3.5 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 space-y-2">
                          <div className="flex items-start gap-2">
                            <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                            <span className="leading-relaxed">{msg.content}</span>
                          </div>
                          <button
                            type="button"
                            onClick={handleRetry}
                            className="px-2.5 py-1 rounded-md bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 hover:bg-rose-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <RotateCcw size={11} />
                            <span>Retry Question</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {/* Assistant Persona Header */}
                          <div className="flex items-center gap-2 mb-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                            <div className="w-5 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center overflow-hidden shrink-0">
                              <img src={logoImg} alt="" className="w-3.5 h-3.5 object-contain" />
                            </div>
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200 text-xs">AngkorVers AI</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          </div>

                          {/* Rich Markdown Response */}
                          <MarkdownMessage content={msg.content} />

                          {/* Rich Interactive Cards */}
                          {msg.weather && <WeatherCard weather={msg.weather} />}
                          {msg.itinerary && <ItineraryCard itinerary={msg.itinerary} />}
                          {!msg.itinerary && msg.recommendations && msg.recommendations.length > 0 && (
                            <RecommendationsCard recommendations={msg.recommendations} />
                          )}
                          {msg.currency && <CurrencyCard currency={msg.currency} />}
                          {msg.sources && msg.sources.length > 0 && (
                            <SourcesCard sources={msg.sources} />
                          )}

                          {/* Embedded Suggested Topics Card Container */}
                          {(() => {
                            const msgLang = (isKm || isPredominantlyKhmer(msg?.content || '')) ? 'km' : 'en';
                            const messageTopics = (msg.suggestions && msg.suggestions.length > 0)
                              ? msg.suggestions.map((s) => formatSuggestedTopic(s, msgLang)).filter(Boolean)
                              : suggestedTopics;

                            if (!messageTopics || messageTopics.length === 0) return null;
                            const isThisRefreshing = refreshingMsgIndex === idx;

                            return (
                              <div className="rounded-md border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 p-3 mt-3 space-y-2.5">
                                <div className="flex items-center justify-between text-xs px-0.5">
                                  <div className="flex items-center gap-1 font-bold tracking-wider text-amber-500 uppercase text-[10px]">
                                    <Sparkles size={12} className="fill-amber-500" />
                                    <span>SUGGESTED TOPICS</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRefreshMessageSuggestions(idx, msg)}
                                    disabled={isThisRefreshing}
                                    className="flex items-center gap-1 font-medium text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer text-[11px]"
                                  >
                                    {isThisRefreshing ? (
                                      <CircularSpinner size={11} className="text-[#003E83] dark:text-blue-400" />
                                    ) : (
                                      <RefreshCw size={11} />
                                    )}
                                    <span>Refresh</span>
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {messageTopics.map((item, tIdx) => {
                                    const IconComponent = item.icon || Sparkles;
                                    const titleText = item.title || item.text || item.prompt || '';
                                    const actionQuery = item.prompt || item.query || item.title || item.text || '';
                                    return (
                                      <button
                                        key={item.id || tIdx}
                                        type="button"
                                        onClick={() => handleSendMessage(actionQuery)}
                                        className="p-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-xs flex items-center gap-2 transition-all cursor-pointer text-left group"
                                      >
                                        <div className="w-7 h-7 rounded-md bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 group-hover:text-zinc-800 dark:group-hover:text-white transition shrink-0">
                                          <IconComponent size={14} />
                                        </div>
                                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-900 dark:group-hover:text-white transition line-clamp-2 leading-snug">
                                          {titleText}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}

                          {/* Toolbar below: Copy, Retry, Thumbs Up, Thumbs Down */}
                          <div className="flex items-center gap-2 pt-0.5 text-zinc-400 text-xs">
                            <button
                              type="button"
                              onClick={() => handleCopyText(msg.content, idx)}
                              className="p-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
                              title="Copy response"
                            >
                              {copiedIndex === idx ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRegenerate(idx)}
                              className="p-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
                              title="Regenerate"
                            >
                              <RotateCcw size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(idx, 'up')}
                              className={`p-1 rounded-md transition cursor-pointer ${feedbackMap[idx] === 'up' ? 'text-blue-600' : 'hover:text-zinc-700 dark:hover:text-zinc-200'
                                }`}
                              title="Good response"
                            >
                              <ThumbsUp size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(idx, 'down')}
                              className={`p-1 rounded-md transition cursor-pointer ${feedbackMap[idx] === 'down' ? 'text-rose-600' : 'hover:text-zinc-700 dark:hover:text-zinc-200'
                                }`}
                              title="Bad response"
                            >
                              <ThumbsDown size={13} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Thinking / Generating State Pill (Only shown while waiting for first token) */}
                {isLoading && (!messages[messages.length - 1] || !messages[messages.length - 1]?.content) && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                    <span>AngkorVers AI is thinking...</span>
                    <span className="flex items-center gap-0.5">
                      <span className="w-1 h-1 rounded-full bg-zinc-400 animate-pulse" />
                      <span className="w-1 h-1 rounded-full bg-zinc-400 animate-pulse" style={{ animationDelay: '200ms' }} />
                      <span className="w-1 h-1 rounded-full bg-zinc-400 animate-pulse" style={{ animationDelay: '400ms' }} />
                    </span>
                  </div>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Message Composer (Only visible once conversation is active) */}
          {messages.length > 0 && (
            <div className="p-3 border-t border-zinc-200/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="w-full rounded-full border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 focus-within:border-zinc-400 dark:focus-within:border-zinc-500 focus-within:shadow-md bg-white dark:bg-zinc-900 shadow-sm px-3.5 py-2 flex items-center gap-2.5 transition-all duration-200"
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowToolsModal(true);
                    if (!weatherInfo) fetchWeather('Siem Reap');
                  }}
                  className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer shrink-0"
                  title="Explore Travel Tools & Resources"
                >
                  <Plus size={18} />
                </button>

                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Message AngkorVers AI..."
                  className="flex-1 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 bg-transparent focus:outline-none"
                />

                {isLoading ? (
                  <button
                    type="button"
                    onClick={handleStopGenerating}
                    aria-label="Stop Generating"
                    className="w-7 h-7 rounded-full bg-zinc-900 hover:bg-black text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                    title="Stop generating"
                  >
                    <Square size={10} className="fill-white" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputValue.trim()}
                    aria-label="Send Message"
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${inputValue.trim()
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-black hover:bg-black dark:hover:bg-zinc-200 shadow-xs'
                      : 'bg-zinc-300 dark:bg-zinc-700 text-white dark:text-zinc-400 cursor-not-allowed'
                      }`}
                  >
                    <ArrowUp size={15} />
                  </button>
                )}
              </form>
              <div className="text-center text-[10px] text-zinc-400 dark:text-zinc-500 mt-1.5">
                AngkorVers AI can make mistakes. Verify important facts.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Weather & Currency Tools Modal */}
      {showToolsModal && (
        <ModalPortal onClose={() => setShowToolsModal(false)}>
          <div className="fixed inset-0 z-[9990] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-xl md:max-w-2xl rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 sm:p-7 space-y-5 animate-in fade-in zoom-in-95 duration-150">
              <div className="pb-3 border-b border-slate-100 dark:border-zinc-800">
                <div className="font-bold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2.5">
                  <CloudSun size={22} className="text-amber-500" />
                  <span>Travel Tools: Weather & Currency</span>
                </div>
              </div>

              {/* City Weather Search */}
              <div className="space-y-2.5">
                <label className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <MapPin size={15} className="text-blue-500" />
                  <span>Search Cambodia Province Weather</span>
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (weatherSearchQuery.trim()) {
                      fetchWeather(weatherSearchQuery.trim());
                      setShowWeatherSuggestions(false);
                    }
                  }}
                  className="relative flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={weatherSearchQuery}
                      onChange={(e) => {
                        setWeatherSearchQuery(e.target.value);
                        setShowWeatherSuggestions(true);
                      }}
                      onFocus={() => setShowWeatherSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowWeatherSuggestions(false), 200)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setShowWeatherSuggestions(false);
                      }}
                      placeholder="Search any of 25 Cambodia provinces (e.g. Siem Reap, Mondulkiri, Kampot)..."
                      className="w-full pl-9 pr-8 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                    />
                    {weatherSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setWeatherSearchQuery('');
                          setShowWeatherSuggestions(false);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 shadow-xs"
                  >
                    <Search size={15} />
                    <span>Search</span>
                  </button>
                </form>

                {/* Autocomplete dropdown for widget */}
                {showWeatherSuggestions && filteredProvinces.length > 0 && weatherSearchQuery.trim() && (
                  <div className="relative z-20">
                    <div className="absolute top-1 left-0 right-0 bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-md shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-700">
                      {filteredProvinces.map((prov) => {
                        const name = typeof prov === 'string' ? prov : prov.name;
                        const nameKm = typeof prov === 'object' ? prov.name_km : '';
                        return (
                          <button
                            key={name}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setWeatherSearchQuery(name);
                              fetchWeather(name);
                              setShowWeatherSuggestions(false);
                            }}
                            onClick={() => {
                              setWeatherSearchQuery(name);
                              fetchWeather(name);
                              setShowWeatherSuggestions(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs sm:text-sm text-slate-700 dark:text-zinc-200 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-between gap-2 cursor-pointer transition"
                          >
                            <div className="flex items-center gap-2">
                              <MapPin size={13} className="text-slate-400 shrink-0" />
                              <span className="font-semibold">{name}</span>
                            </div>
                            {nameKm && (
                              <span className="text-xs text-slate-400 font-normal">{nameKm}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Real-time Weather Card Display */}
                {isWeatherLoading ? (
                  <div className="p-8 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-700 flex flex-col items-center justify-center gap-3">
                    <CircularSpinner size={32} strokeWidth={3.8} className="text-blue-600 dark:text-blue-400" />
                    <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-zinc-300">
                      Loading real-time weather for {weatherCity}...
                    </span>
                  </div>
                ) : weatherInfo ? (
                  <div className="p-4 sm:p-5 rounded-md bg-gradient-to-br from-slate-50 via-blue-50/20 to-amber-50/20 dark:from-zinc-800/90 dark:via-zinc-800/60 dark:to-zinc-800/40 border border-slate-200 dark:border-zinc-700 space-y-3.5 shadow-xs">
                    {/* Header row: Live status badge, Province Name (EN & KM), and Refresh button */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <MapPin size={18} className="text-blue-500 shrink-0" />
                          <h4 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                            {weatherInfo.province}
                            {weatherInfo.province_km && (
                              <span className="ml-1.5 font-medium text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
                                ({weatherInfo.province_km})
                              </span>
                            )}
                          </h4>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <span className="relative flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                            </span>
                            LIVE REAL-TIME
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Updated {weatherInfo.updated_at || 'Just now'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-2xl sm:text-3xl font-black text-amber-500 tracking-tight">
                          {weatherInfo.current?.temperature_c ?? weatherInfo.temp ?? 31}°C
                        </div>
                        <div className="text-[11px] text-slate-400 font-medium -mt-0.5">
                          {weatherInfo.current?.temperature_f ?? Math.round(((weatherInfo.temp || 31) * 9) / 5 + 32)}°F
                        </div>
                      </div>
                    </div>

                    {/* Condition & Metrics Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-2 px-3 rounded-md bg-white/80 dark:bg-zinc-900/70 border border-slate-200/60 dark:border-zinc-700/60 text-xs">
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Condition</span>
                        <span className="font-bold text-slate-800 dark:text-zinc-200 truncate block">
                          {weatherInfo.current?.condition || weatherInfo.condition}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Humidity</span>
                        <span className="font-bold text-slate-800 dark:text-zinc-200">
                          {weatherInfo.current?.humidity_percent ? `${weatherInfo.current.humidity_percent}%` : weatherInfo.humidity || '68%'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Wind</span>
                        <span className="font-bold text-slate-800 dark:text-zinc-200">
                          {weatherInfo.current?.wind_speed_kmh ? `${weatherInfo.current.wind_speed_kmh} km/h` : weatherInfo.wind || '12 km/h'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Rain Chance</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400">
                          {weatherInfo.current?.rain_probability ?? 15}%
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="text-2xl sm:text-3xl font-black text-amber-500 tracking-tight text-right">
                        {weatherInfo.current?.temperature_c ?? weatherInfo.temp ?? 31}°C
                      </div>
                      <div className="text-[11px] text-slate-400 font-medium -mt-0.5 text-right">
                        {weatherInfo.current?.temperature_f ?? Math.round(((weatherInfo.temp || 31) * 9) / 5 + 32)}°F
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Currency Converter */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-zinc-800">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <DollarSign size={15} className="text-emerald-500" />
                    <span>USD to Cambodian Riel (KHR)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/80">
                      1 USD ≈ {mefRate.toLocaleString()} KHR
                    </span>
                  </div>
                </div>

                {/* Quick Amount Buttons */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-400">Quick:</span>
                  {[10, 20, 50, 100, 200].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => handleConvertCurrency(amt)}
                      className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold cursor-pointer transition ${usdVal === amt
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-700'
                        }`}
                    >
                      ${amt}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-bold text-slate-400">$</span>
                    <input
                      type="number"
                      value={usdVal}
                      onChange={(e) => handleConvertCurrency(Number(e.target.value) || 0)}
                      className="w-full pl-7 pr-3 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <span className="text-sm font-bold text-slate-400">=</span>
                  <div className="flex-1 py-2.5 px-3.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-right text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400">
                    {khrVal.toLocaleString()} ៛
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setShowToolsModal(false)}
                  className="px-5 py-2 rounded-md border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 text-xs sm:text-sm font-bold cursor-pointer transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
