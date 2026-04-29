import {
  Suspense,
  useCallback,
  useState,
  useEffect,
  useRef,
  useMemo,
  Component
} from "react";
import { useAgent } from "agents/react";
import type { SerenadeAgent } from "./agent";
import {
  PlayIcon,
  PauseIcon,
  SparkleIcon,
  MusicNotesIcon
} from "@phosphor-icons/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// ── Types ─────────────────────────────────────────────────────────

interface SongEntry {
  id: string;
  company: string;
  genre: string;
  statusSummary: string;
  audioUrl: string;
  createdAt: string;
}

interface WorkflowProgress {
  step: string;
  status: string;
  percent: number;
  message?: string;
}

// ── Constants ─────────────────────────────────────────────────────

const GENRES = [
  "Pop",
  "Country",
  "Heavy Metal",
  "Lo-fi Hip Hop",
  "Power Ballad",
  "K-Pop",
  "Jazz",
  "EDM",
  "Folk",
  "Punk Rock",
  "Opera",
  "Reggae"
];

const STEP_LABELS: Record<string, string> = {
  fetch: "RETRIEVING STATUS DATA VIA FORM 402-B...",
  prompt: "COMPOSING LYRICS PER REGULATION 7.3...",
  generate: "RENDERING AUDIO — DO NOT DISTURB CLERK..."
};

// ── Coffee Stain SVG ──────────────────────────────────────────────

function CoffeeStain({ className = "" }: { className?: string }) {
  return (
    <div className={`coffee-stain ${className}`} aria-hidden="true">
      <svg viewBox="0 0 120 120" className="w-full h-full opacity-20">
        <ellipse
          cx="60"
          cy="60"
          rx="56"
          ry="56"
          fill="none"
          stroke="#8B7759"
          strokeWidth="2.5"
        />
        <ellipse
          cx="60"
          cy="60"
          rx="48"
          ry="48"
          fill="none"
          stroke="#8B7759"
          strokeWidth="1.5"
        />
        <ellipse
          cx="60"
          cy="60"
          rx="38"
          ry="38"
          fill="none"
          stroke="#8B7759"
          strokeWidth="0.8"
          opacity="0.5"
        />
        <circle
          cx="60"
          cy="20"
          r="10"
          fill="none"
          stroke="#8B7759"
          strokeWidth="1.5"
          opacity="0.4"
        />
      </svg>
    </div>
  );
}

// ── Paper Wrapper ─────────────────────────────────────────────────

function Paper({
  children,
  angle = 0,
  className = "",
  stain,
  clip
}: {
  children: React.ReactNode;
  angle?: number;
  className?: string;
  stain?: boolean;
  clip?: boolean;
}) {
  return (
    <div
      className={`paper-card p-5 sm:p-6 ${className}`}
      style={{ transform: angle !== 0 ? `rotate(${angle}deg)` : undefined }}
    >
      {stain && <CoffeeStain className="-top-6 -right-6 w-24 h-24" />}
      {clip && (
        <svg className="paperclip-decor" viewBox="0 0 32 48" fill="none">
          <path
            d="M8 12V36C8 40 10 44 16 44C22 44 24 40 24 36V10C24 6 22 4 18 4C14 4 12 6 12 10V32"
            stroke="#9A9A9A"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      )}
      {children}
    </div>
  );
}

// ── Rubber Stamp Button ───────────────────────────────────────────

function RubberStampButton({
  disabled,
  onClick,
  isGenerating,
  label
}: {
  disabled: boolean;
  onClick: () => void;
  isGenerating: boolean;
  label: string;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const inkRef = useRef<HTMLDivElement>(null);

  const handleClick = useCallback(() => {
    if (!btnRef.current || disabled) return;

    const tl = gsap.timeline();
    tl.to(btnRef.current, {
      y: -6,
      rotation: -2,
      duration: 0.12,
      ease: "power2.out"
    })
      .to(btnRef.current, {
        y: 4,
        rotation: 0,
        duration: 0.08,
        ease: "power4.in"
      })
      .to(btnRef.current, {
        y: 0,
        duration: 0.25,
        ease: "elastic.out(1, 0.4)"
      });

    if (inkRef.current) {
      gsap.fromTo(
        inkRef.current,
        { scale: 0, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.2,
          delay: 0.15,
          ease: "power2.out"
        }
      );
    }

    onClick();
  }, [disabled, onClick]);

  return (
    <div className="relative inline-flex flex-col items-center gap-2">
      <button
        ref={btnRef}
        disabled={disabled}
        onClick={handleClick}
        className="rubber-stamp"
      >
        {isGenerating ? (
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            PROCESSING...
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <SparkleIcon size={18} weight="fill" />
            {label}
          </span>
        )}
      </button>
      <div
        ref={inkRef}
        className="stamp-mark absolute -bottom-8 opacity-0 pointer-events-none"
        style={{ transform: "rotate(-8deg)" }}
      >
        RECEIVED
      </div>
    </div>
  );
}

// ── Typewriter Text ───────────────────────────────────────────────

function TypewriterText({ text, trigger }: { text: string; trigger: boolean }) {
  const [display, setDisplay] = useState(text);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!trigger) {
      setDisplay(text);
      return;
    }
    setDisplay("");
    let i = 0;
    const interval = setInterval(() => {
      i++;
      setDisplay(text.slice(0, i));
      if (i >= text.length) clearInterval(interval);
    }, 30);
    return () => clearInterval(interval);
  }, [text, trigger]);

  return (
    <span ref={containerRef} className="typewriter-text">
      {display}
      {trigger && display.length < text.length && (
        <span className="ticker-cursor" />
      )}
    </span>
  );
}

// ── Processing Slip ───────────────────────────────────────────────

function ProcessingSlip({
  progress,
  isGenerating
}: {
  progress: WorkflowProgress | null;
  isGenerating: boolean;
}) {
  const paperRef = useRef<HTMLDivElement>(null);
  const progressPercent = progress
    ? Math.round((progress.percent || 0) * 100)
    : 0;
  const caseNumber = useMemo(
    () => Math.floor(Math.random() * 90000) + 10000,
    []
  );

  useEffect(() => {
    if (!paperRef.current || !isGenerating) return;
    gsap.from(paperRef.current, {
      y: 40,
      opacity: 0,
      duration: 0.5,
      ease: "power3.out"
    });
  }, [isGenerating]);

  if (!isGenerating || !progress) return null;

  return (
    <div ref={paperRef} className="paper-card p-5 sm:p-6 relative">
      <div className="flex items-start justify-between mb-4">
        <div>
          <span
            className="font-typewriter text-[10px] tracking-widest uppercase block mb-1"
            style={{ color: "var(--ink-light)" }}
          >
            Case No. {caseNumber}
          </span>
          <h3
            className="font-display text-lg"
            style={{ color: "var(--ink-black)" }}
          >
            Processing Request
          </h3>
        </div>
        <div className="stamp-mark text-[10px]">URGENT</div>
      </div>

      {/* Progress bar on graph paper */}
      <div className="graph-paper p-3 mb-4">
        <div className="flex items-center justify-between mb-2">
          <TypewriterText
            text={STEP_LABELS[progress.step] || progress.step}
            trigger={isGenerating}
          />
          <span
            className="font-stamp text-xl"
            style={{ color: "var(--bureau-red)" }}
          >
            {progressPercent}%
          </span>
        </div>
        <div className="w-full h-3 bg-transparent border border-black/10 rounded-sm overflow-hidden relative">
          <div
            className="h-full rounded-sm transition-all duration-500"
            style={{
              width: `${progressPercent}%`,
              background:
                "repeating-linear-gradient(90deg, var(--bureau-red), var(--bureau-red) 8px, var(--bureau-red-light) 8px, var(--bureau-red-light) 16px)"
            }}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
        <span
          className="font-typewriter text-xs"
          style={{ color: "var(--ink-gray)" }}
        >
          {progress.message || "Clerk processing your request..."}
        </span>
      </div>
    </div>
  );
}

// ── Manila Envelope ───────────────────────────────────────────────

function ManilaEnvelope({ song }: { song: SongEntry }) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const envelopeRef = useRef<HTMLDivElement>(null);
  const flapRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!envelopeRef.current) return;
    gsap.from(envelopeRef.current, {
      x: 80,
      opacity: 0,
      rotation: 3,
      duration: 0.7,
      ease: "power3.out"
    });
  }, []);

  const handleOpen = useCallback(() => {
    if (open) return;
    setOpen(true);
    if (flapRef.current) {
      gsap.to(flapRef.current, {
        rotationX: 180,
        duration: 0.5,
        ease: "power2.inOut"
      });
    }
    if (contentRef.current) {
      gsap.from(contentRef.current, {
        y: 30,
        opacity: 0,
        duration: 0.5,
        delay: 0.3,
        ease: "power3.out"
      });
    }
  }, [open]);

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (playing) audioRef.current.pause();
    else audioRef.current.play().catch(() => setAudioError(true));
  }, [playing]);

  return (
    <div ref={envelopeRef} className="manila-envelope min-h-[200px]">
      {!open && (
        <>
          <button
            type="button"
            ref={flapRef}
            className="envelope-flap cursor-pointer"
            onClick={handleOpen}
            aria-label="Open envelope"
            style={{
              transformOrigin: "top center",
              perspective: "600px",
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: "40%",
              background: "linear-gradient(180deg, #D4A84B 0%, #C49A3D 100%)",
              borderBottom: "1px solid #B08A30",
              zIndex: 2,
              clipPath: "polygon(0 0, 100% 0, 50% 100%)",
              border: "none",
              padding: 0,
              margin: 0,
              appearance: "none"
            }}
          />
          <button
            type="button"
            className="envelope-body flex flex-col items-center justify-center py-12 cursor-pointer"
            onClick={handleOpen}
            aria-label="Open envelope"
            style={{
              position: "relative",
              zIndex: 1,
              padding: "24px",
              width: "100%",
              boxSizing: "border-box",
              display: "flex",
              border: "none",
              background: "transparent",
              fontFamily: "inherit",
              fontSize: "inherit",
              color: "inherit"
            }}
          >
            <span
              className="font-stamp text-2xl tracking-wider"
              style={{ color: "rgba(0,0,0,0.4)" }}
            >
              CONFIDENTIAL
            </span>
            <span
              className="font-typewriter text-xs mt-2"
              style={{ color: "rgba(0,0,0,0.3)" }}
            >
              Click to open
            </span>
          </button>
        </>
      )}

      {open && (
        <div ref={contentRef} className="p-6">
          <div className="paper-card p-5 bg-white">
            <div className="flex items-start gap-4 mb-4">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center border-2 border-red-100">
                <MusicNotesIcon
                  size={24}
                  style={{ color: "var(--bureau-red)" }}
                />
              </div>
              <div className="flex-1">
                <h3
                  className="font-display text-xl"
                  style={{ color: "var(--ink-black)" }}
                >
                  Official Serenade
                </h3>
                <div className="flex items-center gap-2 flex-wrap mt-1">
                  <span className="stamp-mark blue text-[10px]">
                    {song.company}
                  </span>
                  <span className="stamp-mark text-[10px]">{song.genre}</span>
                </div>
              </div>
            </div>

            <p
              className="font-body text-sm italic mb-4"
              style={{ color: "var(--ink-gray)" }}
            >
              &ldquo;{song.statusSummary}&rdquo;
            </p>

            <div className="flex items-center gap-3">
              <button
                onClick={togglePlay}
                className="w-10 h-10 rounded-full flex items-center justify-center border-2"
                aria-label={playing ? "Pause audio" : "Play audio"}
                style={{
                  borderColor: playing
                    ? "var(--bureau-red)"
                    : "var(--ink-light)",
                  background: playing ? "var(--bureau-red)" : "transparent",
                  color: playing ? "white" : "var(--ink-black)"
                }}
              >
                {playing ? (
                  <PauseIcon size={16} weight="fill" />
                ) : (
                  <PlayIcon size={16} weight="fill" />
                )}
              </button>
              <audio
                ref={audioRef}
                src={song.audioUrl}
                onEnded={() => setPlaying(false)}
                onPause={() => setPlaying(false)}
                onPlay={() => {
                  setPlaying(true);
                  setAudioError(false);
                }}
                onError={() => setAudioError(true)}
              >
                <track kind="captions" label="No captions" />
              </audio>
              <div className="flex-1 h-8 graph-paper flex items-center justify-center">
                <span
                  className="font-typewriter text-[10px]"
                  style={{ color: "var(--ink-light)" }}
                >
                  {audioError
                    ? "⚠ Audio unavailable"
                    : playing
                      ? "♪ Audio transmission in progress..."
                      : "Press play to review"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Rejection Stamp ───────────────────────────────────────────────

function RejectionStamp({
  message,
  details
}: {
  message: string;
  details?: string;
}) {
  const stampRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!stampRef.current) return;
    gsap.from(stampRef.current, {
      scale: 2,
      opacity: 0,
      rotation: -20,
      duration: 0.4,
      ease: "power4.out"
    });
  }, []);

  return (
    <div className="paper-card p-5 sm:p-6 relative overflow-visible">
      <div
        ref={stampRef}
        className="stamp-mark rejected absolute -top-4 -right-2 z-10"
      >
        REJECTED
      </div>
      <div className="flex items-center gap-3 mb-2">
        <div
          className="w-3 h-3 rounded-full"
          style={{ background: "var(--bureau-red)" }}
        />
        <span
          className="font-body text-sm font-bold"
          style={{ color: "var(--bureau-red)" }}
        >
          {message}
        </span>
      </div>
      {details && (
        <p
          className="font-typewriter text-xs pl-6"
          style={{ color: "var(--ink-light)" }}
        >
          {details}
        </p>
      )}
    </div>
  );
}

// ── Archive Drawer ────────────────────────────────────────────────

function ArchiveDrawer({ songs }: { songs: SongEntry[] }) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const tabIds = useMemo(
    () =>
      songs.slice(0, 5).map(() => Math.floor(Math.random() * 90000) + 10000),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [songs.length]
  );

  useEffect(() => {
    if (!drawerRef.current || songs.length === 0) return;
    const cards = drawerRef.current.querySelectorAll(".archive-card");
    gsap.from(cards, {
      y: 30,
      opacity: 0,
      duration: 0.4,
      stagger: 0.06,
      ease: "power3.out",
      scrollTrigger: {
        trigger: drawerRef.current,
        start: "top 90%"
      }
    });
  }, [songs.length]);

  return (
    <div ref={drawerRef}>
      <div className="flex items-end gap-1 mb-0">
        {tabIds.map((id, i) => (
          <div key={id} className="filing-tab" style={{ zIndex: 5 - i }}>
            CASE #{id}
          </div>
        ))}
      </div>
      <div
        className="p-4 space-y-2"
        style={{
          background: "linear-gradient(180deg, #C49A3D 0%, #B08A30 100%)",
          borderRadius: "0 4px 4px 4px",
          boxShadow: "inset 0 2px 8px rgba(0,0,0,0.15)"
        }}
      >
        {songs.map((song) => (
          <div
            key={song.id}
            className="archive-card paper-card p-3 flex items-center gap-3"
          >
            <span className="text-lg">{song.company.charAt(0)}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-body text-sm font-bold truncate">
                  {song.company}
                </span>
                <span className="stamp-mark blue text-[9px] py-0.5">
                  {song.genre}
                </span>
              </div>
              <p
                className="font-typewriter text-[10px] truncate"
                style={{ color: "var(--ink-light)" }}
              >
                {song.statusSummary}
              </p>
            </div>
            <a
              href={song.audioUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-full flex items-center justify-center border"
              style={{
                borderColor: "var(--ink-light)",
                color: "var(--ink-black)"
              }}
            >
              <PlayIcon size={12} weight="fill" />
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────

function SerenadeApp() {
  const [company, setCompany] = useState("");
  const [genre, setGenre] = useState("Pop");
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<WorkflowProgress | null>(null);
  const [currentSong, setCurrentSong] = useState<SongEntry | null>(null);
  const [songs, setSongs] = useState<SongEntry[]>([]);
  const [error, setError] = useState<{
    message: string;
    details?: string;
  } | null>(null);

  const companyInputRef = useRef<HTMLInputElement>(null);

  const agent = useAgent<SerenadeAgent>({
    agent: "SerenadeAgent",
    onError: useCallback(
      (err: Event) => console.error("Agent error:", err),
      []
    ),
    onMessage: useCallback((msg: MessageEvent) => {
      try {
        const data = JSON.parse(String(msg.data));
        if (data.type === "workflow-progress") {
          setProgress(data.progress as WorkflowProgress);
        }
        if (data.type === "new-song") {
          const song = data.song as SongEntry;
          setCurrentSong(song);
          setSongs((previousSongs) => [
            song,
            ...previousSongs.filter((entry) => entry.id !== song.id)
          ]);
          setIsGenerating(false);
          setProgress(null);
          setError(null);
        }
        if (data.type === "error") {
          setError({ message: data.message, details: data.details });
          setIsGenerating(false);
          setProgress(null);
        }
      } catch (err) {
        console.error("Failed to parse agent message:", err);
      }
    }, [])
  });
  const selectedCompany = company.trim();
  const isAgentConnected = agent.identified;
  const canGenerate =
    Boolean(selectedCompany) && !isGenerating && isAgentConnected;

  useEffect(() => {
    fetch("/api/songs")
      .then((res) => res.json())
      .then((data) => {
        const existingSongs = data as SongEntry[];
        if (existingSongs.length > 0) {
          setSongs(existingSongs);
        }
      })
      .catch((err: unknown) => {
        console.error("Failed to load songs:", err);
      });
  }, []);

  useEffect(() => {
    if (!isGenerating) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isGenerating]);

  const handleGenerate = useCallback(async () => {
    const selected = company.trim();
    if (!selected || isGenerating || !isAgentConnected) return;

    setIsGenerating(true);
    setProgress(null);
    setCurrentSong(null);
    setError(null);

    try {
      await agent.stub.generateSerenade(selected, genre);
    } catch (err) {
      setError({
        message: "Failed to start generation",
        details: err instanceof Error ? err.message : String(err)
      });
      setIsGenerating(false);
    }
  }, [company, genre, isGenerating, isAgentConnected, agent.stub]);

  return (
    <div
      className="min-h-screen pb-20"
      style={{ background: "var(--paper-base)" }}
    >
      {/* Memo Header */}
      <header className="memo-header px-6 py-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between">
            <div>
              <h1
                className="font-display text-xl sm:text-2xl tracking-wide"
                style={{ color: "var(--ink-black)" }}
              >
                Status Page Serenade
              </h1>
              <p
                className="font-typewriter text-[11px] tracking-wider mt-0.5"
                style={{ color: "var(--ink-light)" }}
              >
                DEPT. OF DIGITAL INFRASTRUCTURE — CASE #2025-404
              </p>
            </div>
            <div className="hidden sm:block text-right">
              <span className="stamp-mark blue text-[10px]">OFFICIAL USE</span>
              <p
                className="font-typewriter text-[10px] mt-1"
                style={{ color: "var(--ink-light)" }}
              >
                {new Date().toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric"
                })}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Desk */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 space-y-6 relative">
        {/* Coffee stains */}
        <CoffeeStain className="absolute top-12 -left-8 w-32 h-32 opacity-40" />
        <CoffeeStain className="absolute top-64 -right-10 w-28 h-28 opacity-30" />

        {/* Cover Sheet */}
        <Paper angle={-0.8} clip className="relative z-10">
          <div className="flex items-start justify-between">
            <div>
              <span
                className="font-typewriter text-[10px] tracking-widest uppercase block"
                style={{ color: "var(--ink-light)" }}
              >
                Form 1040-SPS Rev. 2025
              </span>
              <h2
                className="font-display text-2xl mt-1"
                style={{ color: "var(--ink-black)" }}
              >
                Request for Musical
                <br />
                Status Analysis
              </h2>
              <p
                className="font-body text-sm mt-2 max-w-md"
                style={{ color: "var(--ink-gray)" }}
              >
                Submit a company status page for bureaucratic review and
                subsequent audio composition per Regulation 7.3.
              </p>
            </div>
            <div className="hidden sm:block">
              <div className="stamp-mark text-[10px] rotate-3">PRIORITY</div>
            </div>
          </div>
        </Paper>

        {/* Company Selection Form */}
        <Paper angle={0.5} stain className="relative z-10">
          <div className="flex items-center gap-3 mb-4">
            <span
              className="font-typewriter text-[10px] tracking-widest uppercase"
              style={{ color: "var(--ink-light)" }}
            >
              Section A
            </span>
            <div
              className="flex-1 h-px"
              style={{ background: "var(--ink-light)", opacity: 0.3 }}
            />
          </div>
          <h3
            className="font-display text-lg mb-4"
            style={{ color: "var(--ink-black)" }}
          >
            Subject Company
          </h3>
          <div>
            <label
              htmlFor="company-input"
              className="font-typewriter text-xs block mb-1"
              style={{ color: "var(--ink-light)" }}
            >
              Company name:
            </label>
            <input
              id="company-input"
              ref={companyInputRef}
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleGenerate();
              }}
              placeholder="e.g. GitHub, AWS..."
              className="w-full bg-transparent font-body text-sm py-2 focus:outline-none"
              style={{
                borderBottom: "1px solid var(--ink-light)",
                color: "var(--ink-black)"
              }}
            />
          </div>
        </Paper>

        {/* Genre Form */}
        <Paper angle={-0.4} className="relative z-10">
          <div className="flex items-center gap-3 mb-4">
            <span
              className="font-typewriter text-[10px] tracking-widest uppercase"
              style={{ color: "var(--ink-light)" }}
            >
              Section B
            </span>
            <div
              className="flex-1 h-px"
              style={{ background: "var(--ink-light)", opacity: 0.3 }}
            />
          </div>
          <h3
            className="font-display text-lg mb-4"
            style={{ color: "var(--ink-black)" }}
          >
            Musical Format
          </h3>
          <div className="flex flex-wrap gap-2">
            {GENRES.map((g) => (
              <button
                key={g}
                onClick={() => setGenre(g)}
                className="relative px-3 py-1.5 text-sm transition-all"
                style={
                  genre === g
                    ? {
                        background: "var(--highlighter-soft)",
                        color: "var(--ink-black)",
                        borderRadius: "3px",
                        fontWeight: 600
                      }
                    : {
                        background: "transparent",
                        color: "var(--ink-gray)",
                        border: "1px dashed var(--ink-light)",
                        borderRadius: "3px"
                      }
                }
              >
                {g}
                {genre === g && (
                  <span className="stamp-mark blue text-[8px] ml-1 align-middle">
                    OK
                  </span>
                )}
              </button>
            ))}
          </div>
        </Paper>

        {/* Generate Button */}
        <div className="flex justify-center py-4 relative z-10">
          <RubberStampButton
            disabled={!canGenerate}
            onClick={handleGenerate}
            isGenerating={isGenerating}
            label={
              !selectedCompany
                ? "SUBMIT REQUEST"
                : !isAgentConnected
                  ? "CONNECTING TO CLERK..."
                  : `STAMP FOR ${selectedCompany.toUpperCase()}`
            }
          />
        </div>

        {/* Processing Slip */}
        {isGenerating && progress && (
          <ProcessingSlip progress={progress} isGenerating={isGenerating} />
        )}

        {/* Error */}
        {error && (
          <RejectionStamp message={error.message} details={error.details} />
        )}

        {/* Manila Envelope Result */}
        {currentSong && <ManilaEnvelope song={currentSong} />}

        {/* Archive Drawer */}
        {songs.length > 0 && (
          <div className="pt-6">
            <div className="flex items-center gap-3 mb-1">
              <span
                className="font-typewriter text-[10px] tracking-widest uppercase"
                style={{ color: "var(--ink-light)" }}
              >
                Archives
              </span>
              <div
                className="flex-1 h-px"
                style={{ background: "var(--ink-light)", opacity: 0.3 }}
              />
              <span
                className="font-typewriter text-[10px]"
                style={{ color: "var(--ink-light)" }}
              >
                {songs.length} CASE{songs.length !== 1 ? "S" : ""} ON FILE
              </span>
            </div>
            <ArchiveDrawer songs={songs} />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-3xl mx-auto px-6 pt-12 pb-8 text-center">
        <p
          className="font-typewriter text-[10px] tracking-wider"
          style={{ color: "var(--ink-light)" }}
        >
          THIS DOCUMENT IS THE PROPERTY OF THE DEPT. OF DIGITAL INFRASTRUCTURE.
          <br />
          UNAUTHORIZED REPRODUCTION IS A VIOLATION OF REGULATION 404-B.
        </p>
      </footer>
    </div>
  );
}

// ── Error Boundary ────────────────────────────────────────────────

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("App error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex items-center justify-center min-h-screen font-typewriter px-6"
          style={{ background: "var(--paper-base)", color: "var(--ink-black)" }}
        >
          <div className="paper-card p-6 max-w-md w-full text-center">
            <div className="stamp-mark rejected mb-4">SYSTEM FAILURE</div>
            <p className="font-body text-sm mb-2">
              A critical error has occurred in the Dept. of Digital
              Infrastructure.
            </p>
            <p
              className="font-typewriter text-xs"
              style={{ color: "var(--ink-light)" }}
            >
              {this.state.error?.message || "Unknown error"}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rubber-stamp mt-6"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Fallback Loader ───────────────────────────────────────────────

function Loader() {
  return (
    <div
      className="flex items-center justify-center min-h-screen font-typewriter"
      style={{ background: "var(--paper-base)", color: "var(--ink-light)" }}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="w-16 h-1 bg-black/10 rounded overflow-hidden">
          <div
            className="h-full bg-red-500 animate-pulse"
            style={{ width: "60%" }}
          />
        </div>
        <span className="text-xs tracking-widest uppercase">
          Retrieving forms...
        </span>
      </div>
    </div>
  );
}

// ── Export ────────────────────────────────────────────────────────

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Loader />}>
        <SerenadeApp />
      </Suspense>
    </ErrorBoundary>
  );
}
