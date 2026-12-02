import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  narrationSupported,
  narrationVoiceLabel,
  speakNarration,
  stopNarration,
  subscribeNarration,
} from "@/lib/voiceNarration";

// Accessible spoken-playback control for an agent response. It uses the same
// shared narration voice everywhere on the site, and never appears as a dead
// control in browsers without speech synthesis.
export default function SpeakButton({ text, label = "Listen", className = "" }) {
  const tokenRef = useRef(`speak-${Math.random().toString(36).slice(2)}`);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const supported = narrationSupported();
  const content = String(text || "").trim();

  useEffect(() => {
    if (!supported) return undefined;
    const unsubscribe = subscribeNarration((active) => {
      setSpeaking(active === tokenRef.current);
    });
    return unsubscribe;
  }, [supported]);

  useEffect(() => {
    const token = tokenRef.current;
    return () => {
      // Leaving the page or replacing the response must not leave audio running.
      let stillActive = false;
      subscribeNarration((active) => { stillActive = active === token; })();
      if (stillActive) stopNarration();
    };
  }, []);

  if (!supported || !content) return null;

  const voiceName = narrationVoiceLabel();

  const toggle = () => {
    setError("");
    if (speaking) {
      stopNarration();
      return;
    }
    const started = speakNarration(content, {
      token: tokenRef.current,
      onError: () => setError("Spoken playback stopped. You can still read the response."),
    });
    if (!started) setError("Spoken playback is unavailable in this browser.");
  };

  return (
    <div className={`flex flex-col items-end gap-1 ${className}`}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={toggle}
        aria-pressed={speaking}
        aria-label={speaking
          ? "Stop spoken playback of this response"
          : `${label} to this response aloud using ${voiceName}`}
        title={speaking ? "Stop spoken playback" : `Spoken with ${voiceName}`}
      >
        {speaking
          ? <Square className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
          : <Volume2 className="mr-2 h-4 w-4" aria-hidden="true" />}
        {speaking ? "Stop" : label}
      </Button>
      {error && <p role="alert" className="text-xs text-amber-600">{error}</p>}
    </div>
  );
}