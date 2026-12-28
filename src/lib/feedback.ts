// Brief synthesized interface effects. No network, samples or background playback.
const key = "javlin.uiSounds";
let ctx: AudioContext | undefined;
let enabled = true;
try { enabled = localStorage.getItem(key) !== "off"; } catch { /* session only */ }
export const soundEnabled = () => enabled;
export function setSound(value: boolean) {
  enabled = value;
  try { localStorage.setItem(key, value ? "on" : "off"); } catch { /* session only */ }
  window.dispatchEvent(new Event("javlin:sound"));
  if (value) cue("save");
}
const effects = {
  tap: [510, 290, .032, .026],
  save: [640, 970, .105, .052],
  undo: [570, 350, .085, .038],
  team: [400, 755, .135, .058],
  complete: [560, 1160, .19, .059],
  copy: [830, 720, .066, .04],
} as const;
export function cue(action: keyof typeof effects) {
  if (!enabled || typeof window === "undefined" || document.hidden) return;
  try {
    const ac = ctx ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume().catch(() => {});
    const [start,end,duration,volume] = effects[action];
    const wave = ac.createOscillator(), env = ac.createGain(), t = ac.currentTime;
    wave.frequency.setValueAtTime(start,t);
    wave.frequency.exponentialRampToValueAtTime(end,t+duration);
    env.gain.setValueAtTime(.0001,t);
    env.gain.exponentialRampToValueAtTime(volume,t+.005);
    env.gain.exponentialRampToValueAtTime(.0001,t+duration);
    wave.connect(env).connect(ac.destination);
    wave.start(t);
    wave.stop(t+duration+.01);
  } catch { /* Sound is optional, including on restricted mobile browsers. */ }
}
export function installFeedback() {
  document.addEventListener("click", event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const target = event.target.closest("button,summary,a[href]");
    if (!target || target.matches(":disabled,[aria-disabled=true],[data-quiet]")) return;
    if (/^\/assessment\//.test(location.pathname)) {
      // Unlock on a gesture but never play into a proctored recording.
      if (enabled && !ctx) {
        try { ctx = new AudioContext(); void ctx.resume().catch(() => {}); } catch { /* unavailable */ }
      }
      return;
    }
    cue("tap");
  }, true);
}

// A short double bell for a new foreground event. Drop blocked sounds instead
// of queuing them to play at the next tap. Never send audio into a recorded test.
let lastNotice = 0;
export function notificationChime() {
  if (!enabled || document.hidden || location.pathname.startsWith("/assessment/") ||
      Date.now() - lastNotice < 1600 || !ctx || ctx.state !== "running") return;
  const ac = ctx;
  lastNotice = Date.now();
  try {
    for (const [delay, hz, level] of [[0, 825, .105], [.115, 1235, .085]]) {
      const t = ac.currentTime + delay;
      const wave = ac.createOscillator();
      const gain = ac.createGain();
      wave.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(level, t + .007);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .37);
      wave.connect(gain).connect(ac.destination);
      wave.start(t);
      wave.stop(t + .39);
    }
  } catch { /* Browser audio can be restricted by the device. */ }
}
