import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import { Sparkles, RefreshCw, AlertCircle } from 'lucide-react';
import { CircularSpinner } from '../../components/common/LoadingSpinner';
import ChatHeader from '../../components/chat/ChatHeader';
import ChatSidebar from '../../components/chat/ChatSidebar';
import ChatInput from '../../components/chat/ChatInput';
import ChatMessageItem from '../../components/chat/ChatMessageItem';
import TypingIndicator from '../../components/chat/TypingIndicator';
import SettingsModal from '../../components/chat/SettingsModal';
import aiChatService from '../../services/aiChatService';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import { normalizeRole } from '../../services/authService';
import { 
  generateSessionId, 
  createChatMessage, 
  getTopicsForLanguage,
  formatSuggestedTopic,
  isPredominantlyKhmer,
  TOPICS_EN,
  TOPICS_KM,
  DEFAULT_USER_PROFILE 
} from '../../utils/chatUtils';
import { setPageTitle } from '../../utils/PagesTitle';
import { toggleTheme, THEME_CHANGE_EVENT } from '../../utils/Theme';

export default function AIChat() {
  const { user, token } = useAuth();
  const { showSuccess, showWarning } = useAlert();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  // Guests and authenticated users can both access AngkorVers AI freely (matching angkorvers.vercel.app)
  // No forced login redirect; guest sessions persist locally

  // Language state: 'en' | 'km'
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('aichat_language') || 'en';
  });

  // Dark/Light theme state
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return document.documentElement.classList.contains('dark') || 
      window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    setPageTitle(language === 'km' ? 'AI ជំនួយការទេសចរណ៍' : 'AI Assistant');
  }, [language]);

  // User Profile: dynamically bound to the authenticated user and their business (if business owner)
  const [userProfile, setUserProfile] = useState(() => {
    return aiChatService.getUserProfile(user);
  });

  useEffect(() => {
    if (user) {
      setUserProfile(aiChatService.getUserProfile(user));
    }
  }, [user]);

  // Sidebar & Layout state (true: 280px expanded, false: 80px collapsed on desktop)
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('aichat_sidebar_expanded');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('aichat_sidebar_expanded', JSON.stringify(sidebarOpen));
    } catch {
      // ignore
    }
  }, [sidebarOpen]);

  const [isMobile, setIsMobile] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  // Sessions state: strictly isolated per user and role
  const [sessions, setSessions] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(() => {
    return (
      location.state?.sessionId ||
      aiChatService.getLastActiveSessionId(user) ||
      generateSessionId()
    );
  });

  // Active messages: isolated per user and session
  const [messages, setMessages] = useState(() => {
    if (location.state?.messages && location.state.messages.length > 0) {
      return location.state.messages;
    }
    const initialSession =
      location.state?.sessionId ||
      aiChatService.getLastActiveSessionId(user);
    if (initialSession) {
      const stored = aiChatService.getChatMessages(initialSession, user);
      if (stored && stored.length > 0) return stored;
    }
    return [];
  });

  const [isLoading, setIsLoading] = useState(false);
  const [errorWarning, setErrorWarning] = useState(null);

  // Suggested topics for welcome screen (matching angkorvers.vercel.app random rotation)
  const isKm = language === 'km';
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
        query: item.prompt,
      }));
  }, [language]);

  const [suggestedTopics, setSuggestedTopics] = useState(() => {
    return getRotatedTopics([], language);
  });

  // Keep suggested topics in sync when language switches
  useEffect(() => {
    setSuggestedTopics(getRotatedTopics([], language));
  }, [language, getRotatedTopics]);

  const abortControllerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);

  // Auto-scroll to bottom of messages
  const scrollToBottom = (behavior = 'smooth') => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior });
    });
  };

  // Sync dark theme with document root
  useEffect(() => {
    const handleThemeChange = (event) => setIsDarkMode(event.detail.isDark);
    window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange);
  }, []);

  const handleToggleTheme = (event) => {
    toggleTheme(isDarkMode ? 'dark' : 'light', event);
  };

  // Sync language
  const handleToggleLanguage = () => {
    const nextLang = language === 'en' ? 'km' : 'en';
    setLanguage(nextLang);
    localStorage.setItem('aichat_language', nextLang);
  };

  const handleUpdateLanguage = (newLang) => {
    setLanguage(newLang);
    localStorage.setItem('aichat_language', newLang);
  };

  const handleUpdateProfile = (newProfile) => {
    setUserProfile(newProfile);
    aiChatService.saveUserProfile(newProfile, user);
    if (showSuccess) {
      showSuccess('AI preferences updated successfully.');
    }
  };

  // Load Sessions List (for guest locally or authenticated user via server/local)
  const loadSessions = useCallback(async () => {
    const list = await aiChatService.getChatSessions(user);
    setSessions(list || []);
  }, [user]);

  // Initialize responsive layout & session loading
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setSidebarOpen(false);
      }
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    loadSessions();

    // Check Online Health
    aiChatService.getStatus().then((status) => {
      setIsOnline(status?.success !== false);
    });

    return () => {
      window.removeEventListener('resize', checkMobile);
    };
  }, [loadSessions]);

  // Persist messages whenever they change (scoped to user)
  useEffect(() => {
    if (currentSessionId && messages.length > 0) {
      aiChatService.saveChatMessages(currentSessionId, messages, user);
    }
  }, [currentSessionId, messages, user]);

  // Switch to an existing session
  const handleSelectSession = async (sessionId) => {
    if (isLoading && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setCurrentSessionId(sessionId);
    let stored = aiChatService.getChatMessages(sessionId, user);
    if (!stored || stored.length === 0) {
      stored = await aiChatService.fetchChatMessagesFromApi(sessionId, user);
    }
    setMessages(stored || []);
    setErrorWarning(null);
    scrollToBottom('auto');
  };

  // Start a new chat session
  const handleNewChat = () => {
    if (isLoading && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const newId = generateSessionId();
    setCurrentSessionId(newId);
    setMessages([]);
    setErrorWarning(null);
    if (isMobile) setSidebarOpen(false);
  };

  // Rename a session
  const handleRenameSession = async ({ sessionId, newTitle }) => {
    await aiChatService.renameChatSession(sessionId, newTitle, user);
    await loadSessions();
  };

  // Delete a session
  const handleDeleteSession = async (sessionId) => {
    await aiChatService.deleteChatSession(sessionId, user);
    await loadSessions();
    if (currentSessionId === sessionId) {
      handleNewChat();
    }
  };

  // Stop current streaming generation
  const handleStopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsLoading(false);
    }
  };

  // Refresh suggested topics on welcome screen (matching angkorvers.vercel.app)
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

  // Refresh dynamic suggestions for a specific assistant message
  const handleRefreshMessageSuggestions = async (messageId, msg) => {
    const isMsgKm = isKm || isPredominantlyKhmer(msg?.content || msg?.message || '');
    const targetLang = isMsgKm ? 'km' : 'en';
    const defaultTopicTitle = isMsgKm ? 'ប្រធានបទណែនាំ' : 'Suggested Topics';
    try {
      const msgText = msg?.content || msg?.message || '';
      const currentTexts = (msg?.suggestions || []).map((s) => (typeof s === 'string' ? s : s.title || s.text || s.query || ''));

      const res = await aiChatService.getSuggestions({
        message: msgText,
        answer: msgText,
        sessionId: currentSessionId,
        language: targetLang,
        refresh: true,
        currentSuggestions: currentTexts,
      });

      if (res?.suggestions?.length > 0) {
        const safeTopic = (!isMsgKm && isPredominantlyKhmer(res.topic))
          ? defaultTopicTitle
          : (res.topic || defaultTopicTitle);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, suggestions: res.suggestions, topic: safeTopic } : m
          )
        );
        return res.suggestions;
      } else {
        const pool = isMsgKm ? TOPICS_KM : TOPICS_EN;
        const excludeSet = new Set(currentTexts.map((t) => String(t).trim().toLowerCase()).filter(Boolean));
        const filtered = pool.filter((item) => !excludeSet.has((item.title || '').toLowerCase()) && !excludeSet.has((item.prompt || '').toLowerCase()));
        const source = filtered.length >= 4 ? filtered : pool;
        const shuffled = [...source].sort(() => Math.random() - 0.5).slice(0, 4);
        const formatted = shuffled.map((item) => formatSuggestedTopic(item, targetLang)).filter(Boolean);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, suggestions: formatted, topic: defaultTopicTitle } : m
          )
        );
        return formatted;
      }
    } catch (err) {
      console.warn('Network issue refreshing suggestions, rotating from local pool:', err);
      const pool = isMsgKm ? TOPICS_KM : TOPICS_EN;
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
      const formatted = shuffled.map((item) => formatSuggestedTopic(item, targetLang)).filter(Boolean);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, suggestions: formatted, topic: defaultTopicTitle } : m
        )
      );
      return formatted;
    }
  };

  // Send a message (Streaming SSE with full fallback)
  const handleSendMessage = async (textToSend, attachments = [], baseMessagesOverride = null) => {
    const trimmed = (textToSend || '').trim();
    if ((!trimmed && attachments.length === 0) || isLoading) return;

    setErrorWarning(null);

    const priorMessages = Array.isArray(baseMessagesOverride) ? baseMessagesOverride : messages;

    // 1. Create and append User Message
    const userMsg = createChatMessage({
      role: 'user',
      content: trimmed,
      attachments,
    });

    const isFirstMessage = priorMessages.length === 0;
    const historyPayload = priorMessages
      .filter((m) => m && !m.isError && String(m.content || m.message || '').trim().length > 0)
      .map((m) => ({
        role: m.role === 'user' || m.sender === 'user' ? 'user' : 'assistant',
        content: String(m.content || m.message || '').trim(),
      }))
      .slice(-10);

    const updatedMessages = [...priorMessages, userMsg];
    setMessages(updatedMessages);
    scrollToBottom();

    // 2. Prepare Assistant Message Placeholder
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
      const isBiz = userProfile?.isBusinessOwner || normalizeRole(user?.role) === 'business_owner';
      await aiChatService.streamMessage(
        {
          message: trimmed,
          session_id: currentSessionId,
          language,
          attachments,
          user_name: userProfile?.name || user?.name,
          user_role: isBiz ? 'business_owner' : 'tourist',
          business_name: isBiz ? (userProfile?.businessName || user?.business?.name) : null,
          business_category: isBiz ? (userProfile?.businessCategory || user?.business?.category) : null,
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
            scrollToBottom();
          },
          onSuggestions: (suggestions, topic) => {
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.id === assistantMsgId) {
                return [
                  ...prev.slice(0, -1),
                  {
                    ...last,
                    suggestions: suggestions || [],
                    topic: topic || (isKm ? 'ប្រធានបទណែនាំបន្ត' : 'Suggested Topics'),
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
              setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
            } else if (result) {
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
                      suggestions: result.suggestions || last.suggestions,
                    },
                  ];
                }
                return prev;
              });
            }

            // Save session title if this is the first interaction
            if (isFirstMessage) {
              aiChatService.saveSessionMetadata({
                sessionId: currentSessionId,
                title: trimmed.slice(0, 48),
                firstMessage: trimmed,
              }, user);
              loadSessions();
            }
            scrollToBottom();
          },
          onError: (err) => {
            setIsLoading(false);
            console.warn('Stream failed or was interrupted:', err);
            if (!accumulatedTokens.trim()) {
              setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
            }
            setErrorWarning(
              isKm
                ? 'មិនអាចភ្ជាប់ទៅសេវាកម្ម AI AngkorVers បានទេ សូមពិនិត្យមើលការតភ្ជាប់អ៊ីនធឺណិត។'
                : 'Unable to reach AngkorVers Online AI service. Please check your internet connection and try again.'
            );
          },
        }
      );
    } catch {
      if (!controller.signal.aborted) {
        if (!accumulatedTokens.trim()) {
          setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
        }
        setErrorWarning(
          isKm
            ? 'មានបញ្ហាក្នុងការតភ្ជាប់សេវាកម្ម AI AngkorVers'
            : 'Connection Warning: Unable to reach AngkorVers AI service.'
        );
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  // Handle URL prompt parameters (e.g. ?prompt=... or ?province=...)
  useEffect(() => {
    const promptParam = searchParams.get('prompt');
    const provinceParam = searchParams.get('province');

    if (promptParam && messages.length === 0 && !isLoading) {
      const query = provinceParam 
        ? `${promptParam} (${provinceParam})` 
        : promptParam;
      handleSendMessage(query);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // Regenerate last response
  const handleRegenerate = () => {
    if (isLoading || messages.length === 0) return;
    const lastUserIdx = messages.findLastIndex((m) => m.role === 'user' || m.sender === 'user');
    if (lastUserIdx >= 0) {
      const userText = messages[lastUserIdx].content || messages[lastUserIdx].message;
      const userAttachments = messages[lastUserIdx].attachments || [];
      const sliced = messages.slice(0, lastUserIdx);
      setMessages(sliced);
      handleSendMessage(userText, userAttachments, sliced);
    }
  };

  // Edit user message in place and resend from that point
  const handleEditMessage = ({ id, newText, message }) => {
    if (!newText || !newText.trim() || isLoading) return;
    const idx = messages.findIndex((m) => m.id === id);
    if (idx === -1) return;
    const currentAttachments = message?.attachments || messages[idx]?.attachments || [];
    const sliced = messages.slice(0, idx);
    setMessages(sliced);
    handleSendMessage(newText.trim(), currentAttachments, sliced);
  };

  return (
    <div 
      lang={language}
      data-lang={language}
      className={`h-screen w-screen flex flex-col overflow-hidden bg-[#f8fafc] dark:bg-[#18181b] font-sans selection:bg-[#2563eb] selection:text-white antialiased ${
        isKm ? 'font-khmer' : ''
      }`}
    >
      
      {/* 1. Global Application Header */}
      <ChatHeader
        sidebarOpen={sidebarOpen}
        language={language}
        isOnline={isOnline}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
      />

      {/* 2. Main Workspace Body: Sidebar + Chat Canvas */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Collapsible Session Sidebar */}
        <ChatSidebar
          isOpen={sidebarOpen}
          sessions={sessions}
          currentSessionId={currentSessionId}
          language={language}
          userProfile={userProfile}
          isMobile={isMobile}
          onToggle={() => setSidebarOpen((prev) => !prev)}
          onClose={() => setSidebarOpen(false)}
          onSelectSession={handleSelectSession}
          onNewChat={handleNewChat}
          onDeleteSession={handleDeleteSession}
          onRenameSession={handleRenameSession}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        {/* Central Chat View */}
        <main className="flex-1 flex flex-col overflow-hidden bg-[#fbfbfb] dark:bg-[#18181b] transition-colors duration-200">
          
          {/* Welcome Screen (when messages array is empty) */}
          {messages.length === 0 ? (
            <div className="flex-1 overflow-y-auto px-4 py-8 sm:py-12 flex flex-col justify-center items-center">
              <div className="max-w-2xl mx-auto w-full space-y-6 text-center animate-in fade-in duration-300 my-auto">
                
                {/* Country Flag + Pill Badge */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <span className="text-sm">🇰🇭</span>
                  <span>{isKm ? 'ជំនួយការឆ្លាតវៃ AngkorVers AI' : 'AngkorVers AI Assistant'}</span>
                </div>

                {/* Main Headline */}
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-zinc-900 dark:text-white tracking-tight leading-tight">
                  {isKm
                    ? 'តើខ្ញុំអាចជួយដោះស្រាយ ឬស្វែងយល់អ្វីជូនអ្នកនៅថ្ងៃនេះ?'
                    : 'What can I help you explore or solve today?'}
                </h1>

                {/* Subtitle */}
                <p className="text-xs sm:text-sm md:text-base text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto font-normal leading-relaxed">
                  {isKm
                    ? 'ឆ្លើយតបសំណួរទូទៅ សរសេរកូដ គណិតវិទ្យា ការបកប្រែ និងឯកទេសពេញលេញអំពីកម្ពុជា'
                    : 'General intelligence, programming, math, translation, and deep Cambodia expertise.'}
                </p>

                {/* Centered Composer Box */}
                <div className="pt-2">
                  <ChatInput
                    isLoading={isLoading}
                    language={language}
                    isCentered={true}
                    onSendMessage={handleSendMessage}
                    onStopGenerating={handleStopGenerating}
                  />
                </div>

                {/* Suggested Topics Section */}
                <div className="pt-4 max-w-2xl mx-auto text-left w-full space-y-2.5">
                  <div className="flex items-center justify-between px-1">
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
                        <CircularSpinner size={11} className="text-[#003E83] dark:text-blue-400" />
                      ) : (
                        <RefreshCw
                          size={11}
                          className="transition-transform duration-500 group-hover:-rotate-90"
                        />
                      )}
                      <span>{isKm ? 'ប្តូរសំណួរ' : 'Refresh'}</span>
                    </button>
                  </div>

                  {/* 4 Topic Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {suggestedTopics.map((item, idx) => {
                      const IconComponent = item.icon;
                      return (
                        <button
                          key={item.id || idx}
                          type="button"
                          onClick={() => handleSendMessage(item.prompt || item.title)}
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
            </div>
          ) : (
            /* Active Messages Conversation View */
            <div className="flex-1 flex flex-col overflow-hidden">
              <div
                ref={chatContainerRef}
                className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-8 bg-[#fbfbfb] dark:bg-[#18181b] transition-colors duration-200"
              >
                <div className="max-w-3xl mx-auto w-full">
                  {messages.map((msg, index) => (
                    <ChatMessageItem
                      key={msg.id || index}
                      message={msg}
                      language={language}
                      isLatest={index === messages.length - 1 && !isLoading}
                      onRegenerate={handleRegenerate}
                      onSelectSuggestion={handleSendMessage}
                      onEditMessage={handleEditMessage}
                      onRefreshSuggestions={handleRefreshMessageSuggestions}
                    />
                  ))}

                  {/* Typing Indicator */}
                  {isLoading && (
                    <TypingIndicator language={language} />
                  )}

                  {/* Error Notification Banner */}
                  {errorWarning && (
                    <div className="p-3 mb-4 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 animate-in fade-in">
                      <AlertCircle size={15} className="text-rose-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">{isKm ? 'មានបញ្ហាក្នុងការតភ្ជាប់' : 'Connection Warning'}</p>
                        <p className="text-[11px] opacity-90">{errorWarning}</p>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Bottom Sticky Input */}
              <ChatInput
                isLoading={isLoading}
                language={language}
                isCentered={false}
                onSendMessage={handleSendMessage}
                onStopGenerating={handleStopGenerating}
              />
            </div>
          )}

        </main>
      </div>

      {/* 3. Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        language={language}
        userProfile={userProfile}
        isDarkMode={isDarkMode}
        onClose={() => setIsSettingsOpen(false)}
        onUpdateLanguage={handleUpdateLanguage}
        onUpdateProfile={handleUpdateProfile}
        onToggleTheme={handleToggleTheme}
        onClearHistory={async () => {
          await aiChatService.clearAllUserChatHistory(user);
          handleNewChat();
          await loadSessions();
          if (showSuccess) {
            showSuccess('Chat history cleared for your account.');
          }
        }}
      />
    </div>
  );
}
