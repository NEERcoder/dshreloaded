import { useEffect, useRef, useState } from "react";
import { device, media, type Live } from "./api";

export function videoFormat(audio = false) {
  return (
    audio
      ? ["audio/webm", "audio/mp4", "audio/ogg"]
      : ["video/webm;codecs=vp8,opus", "video/mp4", "video/webm"]
  ).find((v) => window.MediaRecorder?.isTypeSupported(v));
}
export function recordStream(stream: MediaStream, audio = false) {
  const mimeType = videoFormat(audio);
  if (!mimeType) throw Error("Recording is unsupported in this browser.");
  return new MediaRecorder(
    audio ? new MediaStream(stream.getAudioTracks()) : stream,
    { mimeType, audioBitsPerSecond: 32000, videoBitsPerSecond: 450000 },
  );
}
export function useCamera() {
  const [stream, set] = useState<MediaStream>(),
    [face, show] = useState("off");
  const ref = useRef<MediaStream>(),
    generation = useRef(0);
  function stop() {
    generation.current++;
    ref.current?.getTracks().forEach((t) => t.stop());
    ref.current = undefined;
    set(undefined);
    show("off");
  }
  async function enable() {
    stop();
    const g = generation.current;
    const video = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 20 },
      },
      audio: true,
    });
    if (g !== generation.current) {
      video.getTracks().forEach((t) => t.stop());
      return;
    }
    ref.current = video;
    set(video);
  }
  useEffect(() => stop, []);
  useEffect(() => {
    if (!stream) return;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    void video.play().catch(() => show("error"));
    const worker = new Worker("/exam-model/worker.js");
    let busy = true,
      closed = false;
    show("loading");
    worker.onerror = () => show("error");
    worker.onmessage = (e) => {
      show(e.data);
      busy = e.data === "error";
    };
    worker.postMessage(null);
    const timer = setInterval(async () => {
      if (busy || document.hidden || video.readyState < 2) return;
      busy = true;
      try {
        const frame = await createImageBitmap(video);
        if (closed) frame.close();
        else worker.postMessage(frame, [frame]);
      } catch {
        show("error");
      }
    }, 440);
    return () => {
      closed = true;
      worker.terminate();
      clearInterval(timer);
      video.srcObject = null;
    };
  }, [stream]);
  return { stream, face, stop, enable };
}

export function listen(
  a: Live,
  stream: MediaStream,
  signal: (event: string) => void,
  feedback: (s: string) => void,
) {
  const cleanups: Array<() => void> = [];
  const handle = (target: EventTarget, k: string, f: (ev: Event) => void) => {
    target.addEventListener(k, f);
    cleanups.push(() => target.removeEventListener(k, f));
  };
  const prefix = "javlin.evidence." + a.attempt + ".";
  let cancelled = false,
    extra = 0;
  const times: Record<string, number> = {};
  const video = document.createElement("video");
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  void video.play().catch(() => {});
  const pending = new Set<string>();
  const failed = new Set<string>();
  let encoding = 0;
  let recording = false;
  const uploading = () => pending.size > 0 || encoding > 0 || recording;
  async function upload(slot: string, blob: Blob) {
    if (!blob.size || pending.has(slot) || a.files.includes(slot) ||
        sessionStorage.getItem(prefix + slot)) return;
    pending.add(slot);
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await media("upload", a.attempt, slot, blob);
          failed.delete(slot);
          sessionStorage.setItem(prefix + slot, "1");
          return;
        } catch {
          if (attempt < 2)
            await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
      failed.add(slot);
      if (!cancelled) {
        signal("upload");
        feedback("Evidence upload interrupted. Check your connection.");
      }
    } finally {
      pending.delete(slot);
    }
  }
  function snap(slot: string, retries = 0) {
    if (cancelled || sessionStorage.getItem(prefix + slot) ||
        pending.has(slot) || a.files.includes(slot)) return;
    if (video.readyState < 2 || !video.videoWidth || document.hidden) {
      if (retries > 0) later(() => snap(slot, retries - 1), 250);
      return;
    }
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = Math.round((480 * video.videoHeight) / video.videoWidth);
    c.getContext("2d")?.drawImage(video, 0, 0, c.width, c.height);
    encoding++;
    c.toBlob(
      (blob) => {
        encoding--;
        if (blob) void upload(slot, blob);
        else failed.add(slot);
      },
      "image/jpeg",
      0.69,
    );
  }
  function report(kind: string) {
    if (
      cancelled ||
      Date.now() - (times[kind] || 0) < (kind === "away" ? 3500 : 45000)
    )
      return;
    times[kind] = Date.now();
    signal(kind);
    if (
      ["multiple", "movement", "away", "gaze", "noise"].includes(kind) &&
      extra < a.settings.extra
    )
      snap("extra-" + extra++);
  }
  function later(cb: () => void, ms: number) {
    const id = setTimeout(cb, ms);
    cleanups.push(() => clearTimeout(id));
  }
  const remaining = Date.parse(a.deadline!) - Date.parse(a.now);
  // A candidate can finish long before the scheduled deadline.
  if (a.settings.photos > 0) {
    const first = () => snap("photo-0", 20);
    handle(video, "loadeddata", first);
    later(first, 500);
  }
  for (let i = 1; i < a.settings.photos; i++)
    later(
      () => snap("photo-" + i, 12),
      Math.max(1000, (remaining * (i + 0.1 + Math.random() * 0.7)) / a.settings.photos),
    );
  if (
    a.settings.audio &&
    !a.files.includes("audio-0") &&
    !sessionStorage.getItem(prefix + "audio-0")
  ) {
    later(
      () => {
        try {
          const r = recordStream(stream, true);
          r.onstop = () => { recording = false; };
          r.ondataavailable = (e) => {
            if (e.data.size) void upload("audio-0", e.data);
            else failed.add("audio-0");
          };
          r.start();
          recording = true;
          const end = () => {
            if (r.state !== "inactive") r.stop();
          };
          later(end, a.settings.audio * 1000);
          cleanups.push(end);
        } catch {
          failed.add("audio-0");
          report("upload");
        }
      },
      500,
    );
  }
  for (const t of stream.getTracks())
    handle(t, "ended", () => report("camera"));
  let away = 0,
    interrupted = false;
  for (const t of stream.getTracks())
    handle(t, "mute", () => {
      interrupted = true;
    });
  handle(document, "visibilitychange", () => {
    if (document.hidden) {
      away = performance.now();
      interrupted = stream.getTracks().some((t) => t.muted);
    } else if (away) {
      const elapsed = performance.now() - away;
      away = 0;
      if (elapsed > 3000) {
        if (interrupted || navigator.maxTouchPoints > 0) {
          report("interrupt");
          feedback(
            "An interruption was recorded for review. Return to the full assessment window.",
          );
        } else report("away");
      }
    }
  });
  handle(document, "fullscreenchange", () => {
    if (!document.fullscreenElement) report("fullscreen");
  });
  const width = window.innerWidth;
  handle(window, "resize", () => {
    if (innerWidth < width * 0.65) {
      report("resize");
      feedback(
        "Restore the full assessment window. A resize alone does not count as a strike.",
      );
    }
  });
  handle(document, "paste", (e) => {
    e.preventDefault();
    report("paste");
    feedback("Pasting is disabled. Type your own response.");
  });
  for (const key of ["copy", "cut", "drop", "contextmenu"])
    handle(document, key, (e) => e.preventDefault());
  try {
    const ctx = new AudioContext(),
      node = ctx.createMediaStreamSource(stream),
      meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    node.connect(meter);
    const data = new Float32Array(meter.fftSize);
    let loud = 0;
    const timer = setInterval(() => {
      meter.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((n, v) => n + v * v, 0) / data.length);
      loud = rms > 0.14 ? loud + 1 : 0;
      if (loud === 8 && a.kind === "quiz") report("noise");
    }, 500);
    cleanups.push(() => {
      clearInterval(timer);
      void ctx.close();
    });
  } catch {
    /* Devices without Web Audio still use hardware track status. */
  }
  return {
    report,
    uploading,
    recording: () => recording,
    async settle() {
      // Answer submission has already committed. Let the last recorder event
      // and any in-flight private uploads finish before suggesting navigation.
      const until = Date.now() + 35000;
      while (uploading() && Date.now() < until)
        await new Promise(resolve => setTimeout(resolve, 150));
      return !uploading() && !failed.size;
    },
    dispose: () => {
      cancelled = true;
      cleanups.forEach((f) => f());
      video.srcObject = null;
    },
  };
}
export function request(id: string) {
  return { id, device: device() };
}
