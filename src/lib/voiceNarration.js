// One shared narration voice for every place the IFund agent speaks.
//
// The browser's own speech synthesis is used, so nothing is downloaded, no key
// is needed and no external paid voice service is contacted. The goal is a
// clear, warm, polished female narration voice: natural/neural/premium system
// voices are preferred over compact ones, and a curated list of well-known
// female narrators wins when the platform offers several.
//
// This is the best voice the visitor's device already provides. It is not a
// clone of any particular person and must never be described as one.

const CURATED_FEMALE_VOICES = [
  // Microsoft neural/natural voices (Edge, Windows 11) — warm female narration.
  "Microsoft Aria Online (Natural)",
  "Microsoft Aria",
  "Microsoft Jenny Online (Natural)",
  "Microsoft Jenny",
  "Microsoft Michelle Online (Natural)",
  "Microsoft Michelle",
  "Microsoft Emma",
  "Microsoft Sonia",
  "Microsoft Libby",
  "Microsoft Zira",
  // Apple voices (macOS, iOS, iPadOS).
  "Ava",
  "Samantha",
  "Allison",
  "Susan",
  "Nicky",
  "Serena",
  "Karen",
  "Moira",
  "Tessa",
  "Fiona",
  "Victoria",
  // Google voices (Chrome, Android).
  "Google US English",
  "Google UK English Female",
];

const MALE_VOICE_HINTS = [
  "alex", "daniel", "fred", "tom", "aaron", "david", "mark", "guy", "ryan",
  "eric", "christopher", "george", "james", "arthur", "oliver", "thomas",
  "male", "man",
];

const QUALITY_HINTS = /natural|neural|premium|enhanced|siri|wavenet/i;

let cachedVoice = null;
let voicesBound = false;

const synth = () => (typeof window !== "undefined" ? window.speechSynthesis : null);

export function narrationSupported() {
  return Boolean(synth());
}

function isEnglish(voice) {
  const lang = String(voice?.lang || "");
  if (lang) return /^en([-_]|$)/i.test(lang);
  return /english/i.test(String(voice?.name || ""));
}

function scoreVoice(voice) {
  if (!voice || !isEnglish(voice)) return -1;
  const name = String(voice.name || "");
  let score = 0;

  const curated = CURATED_FEMALE_VOICES.findIndex((entry) => name.includes(entry));
  if (curated >= 0) score += 600 - curated * 12;
  else score += 120;

  if (QUALITY_HINTS.test(name)) score += 80;
  if (/^en[-_]US$/i.test(String(voice.lang || ""))) score += 25;
  if (MALE_VOICE_HINTS.some((hint) => name.toLowerCase().includes(hint))) score -= 700;
  if (voice.localService) score += 5;

  return score;
}

function pickVoice() {
  const voices = synth()?.getVoices?.() || [];
  let best = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const score = scoreVoice(voice);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : null;
}

// The voice list loads asynchronously on some browsers, so the cache is
// refreshed whenever the platform reports a change.
export function getNarrationVoice() {
  const engine = synth();
  if (!engine) return null;
  if (!voicesBound) {
    voicesBound = true;
    engine.addEventListener?.("voiceschanged", () => { cachedVoice = pickVoice(); });
  }
  if (!cachedVoice) cachedVoice = pickVoice();
  return cachedVoice;
}

export function narrationVoiceLabel() {
  const voice = getNarrationVoice();
  if (!voice) return "your browser's voice";
  return String(voice.name || "")
    .replace(/\s*[-–]\s*English.*$/i, "")
    .replace(/\s*\(?(Natural|Neural|Premium|Enhanced)\)?/gi, "")
    .replace(/\s+/g, " ")
    .trim() || "your browser's voice";
}

// A tiny shared store keeps every Speak control honest: starting one narration
// stops another, and all buttons reflect the same state.
let activeToken = null;
const listeners = new Set();

function notify() {
  listeners.forEach((listener) => {
    try { listener(activeToken); } catch { /* A broken listener must not stop narration. */ }
  });
}

export function subscribeNarration(listener) {
  listeners.add(listener);
  listener(activeToken);
  return () => listeners.delete(listener);
}

export function isNarrating(token) {
  return Boolean(token) && activeToken === token;
}

export function stopNarration() {
  activeToken = null;
  try { synth()?.cancel(); } catch { /* Nothing to cancel. */ }
  notify();
}

function chunkText(text) {
  const sentences = String(text || "").replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]*/g) || [];
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    const next = `${current} ${sentence}`.trim();
    if (next.length > 190 && current) {
      chunks.push(current);
      current = sentence.trim();
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// Speaks narration text in short sentence groups so long answers keep natural
// pacing. Returns false when speech is unavailable in this browser.
export function speakNarration(text, { token = "narration", onError } = {}) {
  const engine = synth();
  if (!engine) return false;
  const chunks = chunkText(text);
  if (!chunks.length) return false;

  stopNarration();
  activeToken = token;
  notify();

  const finish = () => {
    if (activeToken !== token) return;
    activeToken = null;
    notify();
  };

  const speakChunk = (index) => {
    if (activeToken !== token || index >= chunks.length) {
      finish();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunks[index].slice(0, 700));
    const voice = getNarrationVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || "en-US";
    utterance.rate = 0.97;
    utterance.pitch = 1.03;
    utterance.volume = 1;
    utterance.onend = () => speakChunk(index + 1);
    utterance.onerror = (event) => {
      if (["canceled", "interrupted"].includes(event?.error)) { finish(); return; }
      finish();
      if (typeof onError === "function") onError(event);
    };
    engine.speak(utterance);
  };

  speakChunk(0);
  return true;
}