import { useState, useEffect, useRef } from 'react';
import { 
  Volume2, 
  VolumeX, 
  Play, 
  Pause, 
  RotateCcw, 
  ExternalLink, 
  Sparkles,
  Clock
} from 'lucide-react';
import { CircularSpinner } from './LoadingSpinner';

const STORAGE_KEY = 'angkorverse_intro_ad_v1';
const SKIP_DELAY_SECONDS = 10;

const VIDEO_SOURCES = {
  km: {
    src: '/AngkorVerse_Demo_60s_Khmer_Voiceover.mp4',
    name: 'ភាសាខ្មែរ',
    flag: '🇰🇭',
    badge: 'សំឡេងភាសាខ្មែរ ៦០ វិនាទី',
    welcomeTitle: 'សូមស្វាគមន៍មកកាន់ AngkorVerse',
    welcomeDesc: 'វេទិកាទេសចរណ៍ឌីជីថលឆ្លាតវៃជំនាន់ថ្មីរបស់កម្ពុជា។ រុករកប្រាសាទបុរាណ កក់មគ្គុទ្ទេសក៍ទេសចរណ៍មានអាជ្ញាប័ណ្ណ និងទទួលការប្រឹក្សា AI គ្រប់ពេលវេលា។',
    watchAgain: 'ទស្សនាម្តងទៀត',
    explore: 'រុករក AngkorVerse',
  },
  en: {
    src: '/AngkorVerse_Demo_60s_Voiceover.mp4',
    name: 'English',
    flag: '🇬🇧',
    badge: '60s English Voiceover Preview',
    welcomeTitle: 'Welcome to AngkorVerse',
    welcomeDesc: 'Cambodia’s next-generation digital tourism portal. Explore verified heritage destinations, book licensed guides, and enjoy AI travel assistance.',
    watchAgain: 'Watch Again',
    explore: 'Explore AngkorVerse',
  },
};

export default function AngkorVerseAdModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [countdown, setCountdown] = useState(SKIP_DELAY_SECONDS);
  const [canSkip, setCanSkip] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(60);
  const [isEnded, setIsEnded] = useState(false);
  const [videoLang, setVideoLang] = useState(() => {
    try {
      return localStorage.getItem('angkorverse_video_lang') || 'km';
    } catch {
      return 'km';
    }
  });

  const videoRef = useRef(null);

  // Check first-time visitor on mount
  useEffect(() => {
    try {
      const hasSeen = localStorage.getItem(STORAGE_KEY);
      if (!hasSeen) {
        // Mark as seen immediately so refresh does not show it again
        localStorage.setItem(STORAGE_KEY, 'true');
        setIsOpen(true);
      }
    } catch {
      // localStorage disabled or private browsing quota
    }

    // Custom event to allow manual triggering (e.g. from Help Center & Support)
    const handleTrigger = () => {
      setCountdown(SKIP_DELAY_SECONDS);
      setCanSkip(false);
      setIsEnded(false);
      setIsMuted(false);
      setIsOpen(true);
    };

    window.addEventListener('angkorverse:open-ad-modal', handleTrigger);

    const handleLangEvent = (e) => {
      if (e?.detail && (e.detail === 'en' || e.detail === 'km')) {
        setVideoLang(e.detail);
      }
    };
    window.addEventListener('angkorverse:video-lang-change', handleLangEvent);

    return () => {
      window.removeEventListener('angkorverse:open-ad-modal', handleTrigger);
      window.removeEventListener('angkorverse:video-lang-change', handleLangEvent);
    };
  }, []);

  // Lock background scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Handle countdown timer for skip button
  useEffect(() => {
    if (!isOpen) return;

    setCountdown(SKIP_DELAY_SECONDS);
    setCanSkip(false);

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setCanSkip(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen]);

  // Autoplay video when modal opens
  useEffect(() => {
    if (isOpen && videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.muted = isMuted;
      
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true);
          })
          .catch(() => {
            // If browser blocks unmuted playback, force muted and retry
            if (videoRef.current) {
              videoRef.current.muted = true;
              setIsMuted(true);
              videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
            }
          });
      }
    } else if (!isOpen && videoRef.current) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  }, [isOpen]);

  const handleClose = () => {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setIsOpen(false);
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const toggleSound = () => {
    if (!videoRef.current) return;
    const nextMuted = !isMuted;
    videoRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
      if (videoRef.current.duration) {
        setDuration(videoRef.current.duration);
      }
    }
  };

  const handleVideoEnded = () => {
    setIsEnded(true);
    setIsPlaying(false);
    setCanSkip(true);
  };

  const handleReplay = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play();
      setIsEnded(false);
      setIsPlaying(true);
    }
  };

  const handleSwitchLanguage = (lang) => {
    if (lang === videoLang) return;
    const currentPos = videoRef.current ? videoRef.current.currentTime : 0;
    const wasPlaying = isPlaying;
    setVideoLang(lang);
    try {
      localStorage.setItem('angkorverse_video_lang', lang);
      window.dispatchEvent(new CustomEvent('angkorverse:video-lang-change', { detail: lang }));
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }

    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.currentTime = currentPos;
        if (wasPlaying) {
          videoRef.current.play().catch(() => {});
        }
      }
    }, 60);
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[99999] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 animate-in fade-in duration-300"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-4xl bg-zinc-950 rounded-2xl overflow-hidden shadow-2xl border border-white/10 flex flex-col">
        
        {/* Top Ad Info Banner */}
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 border-b border-white/10 text-white z-20">
          <div className="flex items-center gap-3">
            <span className="bg-amber-400 text-black font-black text-[10px] tracking-wider uppercase px-2 py-0.5 rounded shadow-xs">
              Ad · 0:60
            </span>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xs sm:text-sm tracking-tight text-white flex items-center gap-1.5">
                <Sparkles size={14} className="text-amber-400" />
                AngkorVerse Demo
              </span>
              <span className="hidden sm:inline text-zinc-400 text-xs">
                — Official Smart Tourism Platform
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switcher: Khmer & English */}
            <div className="flex items-center rounded-full bg-white/10 p-0.5 border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => handleSwitchLanguage('km')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  videoLang === 'km'
                    ? 'bg-[#002D62] text-white shadow-xs'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="សំឡេងភាសាខ្មែរ (Khmer Voiceover)"
              >
                <span>🇰🇭</span>
                <span>ខ្មែរ</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchLanguage('en')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  videoLang === 'en'
                    ? 'bg-[#002D62] text-white shadow-xs'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="English Voiceover"
              >
                <span>🇬🇧</span>
                <span>English</span>
              </button>
            </div>

            {/* Unmute/Mute Toggle */}
            <button
              onClick={toggleSound}
              type="button"
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-all cursor-pointer ${
                isMuted 
                  ? 'bg-amber-400 text-black animate-pulse hover:bg-amber-300 shadow-md' 
                  : 'bg-white/10 text-zinc-200 hover:bg-white/20'
              }`}
              title={isMuted ? 'Turn Sound On' : 'Mute'}
            >
              {isMuted ? (
                <>
                  <VolumeX size={15} />
                  <span>Unmute Voiceover</span>
                </>
              ) : (
                <>
                  <Volume2 size={15} className="text-emerald-400" />
                  <span>Sound On</span>
                </>
              )}
            </button>

          </div>
        </div>

        {/* Video Player Frame */}
        <div className="relative aspect-video bg-black flex items-center justify-center group overflow-hidden">
          <video
            ref={videoRef}
            key={videoLang}
            src={VIDEO_SOURCES[videoLang]?.src || VIDEO_SOURCES.km.src}
            className="w-full h-full object-contain cursor-pointer"
            playsInline
            muted={isMuted}
            onClick={togglePlay}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleVideoEnded}
          />

          {/* Center Play overlay when paused */}
          {!isPlaying && !isEnded && (
            <button
              type="button"
              onClick={togglePlay}
              className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-black/60 hover:bg-[#002D62] text-white flex items-center justify-center backdrop-blur-xs transition transform hover:scale-110 cursor-pointer shadow-xl border border-white/20"
            >
              <Play size={28} className="fill-current ml-1" />
            </button>
          )}

          {/* End Screen Card */}
          {isEnded && (
            <div className="absolute inset-0 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white z-20 space-y-4">
              <div className="w-14 h-14 rounded-full bg-amber-400/20 text-amber-400 flex items-center justify-center mx-auto">
                <Sparkles size={28} />
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-black">
                  {VIDEO_SOURCES[videoLang]?.welcomeTitle || 'Welcome to AngkorVerse'}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 max-w-md mt-1">
                  {VIDEO_SOURCES[videoLang]?.welcomeDesc || 'Cambodia’s next-generation digital tourism portal. Explore verified heritage destinations, book licensed guides, and enjoy AI travel assistance.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>{VIDEO_SOURCES[videoLang]?.watchAgain || 'Watch Again'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-full bg-[#002D62] hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-2 shadow-lg transition cursor-pointer"
                >
                  <span>{VIDEO_SOURCES[videoLang]?.explore || 'Explore AngkorVerse'}</span>
                  <ExternalLink size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Floating YouTube-style Skip Button */}
          <div className="absolute bottom-4 right-4 z-30">
            {canSkip ? (
              <button
                type="button"
                onClick={handleClose}
                className="bg-white hover:bg-slate-100 text-slate-900 px-5 py-2.5 rounded-full text-xs font-black shadow-2xl transition transform hover:scale-105 active:scale-95 flex items-center gap-2 cursor-pointer border border-white/80"
              >
                <span>Skip Ad</span>
                <span className="text-base leading-none">⏭</span>
              </button>
            ) : (
              <div className="bg-black/80 backdrop-blur-md text-zinc-200 border border-white/20 px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 select-none shadow-xl">
                <CircularSpinner size={13} className="text-amber-400" />
                <span>Skip in <strong className="text-amber-400 font-mono text-sm">{countdown}s</strong></span>
              </div>
            )}
          </div>

          {/* Sound Notification Badge if Muted */}
          {isMuted && isPlaying && (
            <button
              type="button"
              onClick={toggleSound}
              className="absolute top-4 left-4 z-20 bg-black/75 hover:bg-black/90 backdrop-blur-xs text-amber-300 border border-amber-400/40 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 shadow-lg cursor-pointer transition"
            >
              <VolumeX size={14} />
              <span>Click to turn sound on</span>
            </button>
          )}
        </div>

        {/* Video Scrubber & Playback Controls Bar */}
        <div className="px-4 py-3 bg-zinc-950 border-t border-white/10 flex items-center justify-between text-xs text-zinc-300">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              className="text-zinc-200 hover:text-white transition cursor-pointer"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} className="fill-current" />}
            </button>

            <span className="font-mono text-[11px] text-zinc-400">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Visual Progress Bar */}
          <div className="flex-1 mx-4 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-[#002D62] to-blue-500 rounded-full transition-all duration-150"
              style={{ width: `${(currentTime / (duration || 60)) * 100}%` }}
            />
          </div>

          <div className="flex items-center gap-3 text-zinc-400 text-[11px]">
            <span>{VIDEO_SOURCES[videoLang]?.badge || '60s Voiceover Preview'}</span>
          </div>
        </div>

      </div>
    </div>
  );
}
