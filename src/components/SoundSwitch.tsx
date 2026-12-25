import { useEffect, useState } from "react";
import { setSound, soundEnabled } from "../lib/feedback";

export default function SoundSwitch() {
  const [on, update] = useState(soundEnabled);
  useEffect(() => {
    const sync = () => update(soundEnabled());
    window.addEventListener("javlin:sound", sync);
    return () => window.removeEventListener("javlin:sound", sync);
  }, []);
  return <button type="button" className="jv-sound" data-quiet role="switch" aria-checked={on}
    aria-label="Interface sounds" onClick={() => setSound(!on)}>
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9h4l5-5v16l-5-5H3Z"/><path d={on ? "M16 8q4 4 0 8M19 5q7 7 0 14" : "m16 9 6 6m0-6-6 6"}/>
    </svg> Sounds {on ? "on" : "off"} <i/>
  </button>;
}
