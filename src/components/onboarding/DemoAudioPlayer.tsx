'use client';

import { useEffect, useRef, useState } from 'react';
import { PlayCircle, PauseCircle, Volume2, Radio } from 'lucide-react';

export interface DemoAudioPlayerProps {
  src: string;
  label?: string;
}

function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function DemoAudioPlayer({
  src,
  label = 'Live Vapi Neural Receptionist — Real Booking Call',
}: DemoAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleLoadedMetadata = () => setDuration(audio.duration);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      void audio.play();
      setIsPlaying(true);
    }
  }

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const cacheBustedSrc = src.includes('?') ? src : `${src}?v=26`;

  return (
    <div
      id="demo-audio-player"
      className={`p-4 sm:p-5 bg-zinc-950/90 border rounded-xl flex items-center gap-4 transition-all ${
        isPlaying
          ? 'border-red-500 shadow-[0_0_24px_rgba(239,68,68,0.35)]'
          : 'border-zinc-800 hover:border-red-500/60'
      }`}
    >
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audioRef} src={cacheBustedSrc} preload="metadata" />

      <button
        id="demo-audio-toggle-button"
        type="button"
        onClick={togglePlayback}
        aria-label={isPlaying ? 'Pause live call recording' : 'Play live call recording'}
        className="shrink-0 w-14 h-14 rounded-full bg-gradient-to-br from-red-600 via-orange-600 to-amber-500 hover:from-red-500 hover:to-amber-400 flex items-center justify-center text-white shadow-lg shadow-red-600/30 focus:outline-none focus:ring-4 focus:ring-red-500 transition-all active:scale-95 cursor-pointer"
      >
        {isPlaying ? <PauseCircle className="w-8 h-8" /> : <PlayCircle className="w-8 h-8" />}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase text-zinc-200 truncate">
            <Radio className={`w-3.5 h-3.5 shrink-0 ${isPlaying ? 'text-red-500 animate-pulse' : 'text-amber-400'}`} />
            <span className="truncate">{label}</span>
          </div>
          <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/30 shrink-0">
            HD Neural Voice
          </span>
        </div>

        <div className="h-2 w-full bg-zinc-900 border border-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 transition-all"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400 font-mono">
          <span>{formatDuration(currentTime)}</span>
          <span className="flex items-center gap-1">
            <Volume2 className="w-3 h-3 text-red-400" />
            {formatDuration(duration)}
          </span>
        </div>
      </div>
    </div>
  );
}
