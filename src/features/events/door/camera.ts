import { useEffect, useReducer, useState } from "react";
import { readCode } from "./readCode";

declare global {
  interface Window {
    BarcodeDetector?: new (how: { formats: string[] }) => {
      detect: (from: CanvasImageSource) => Promise<{ rawValue: string }[]>;
    };
  }
}
export type Trouble = "blocked" | "busy" | "none";

/** The phone's back camera, for as long as the scanner is open. */
export function useCamera(on: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [light, setLight] = useState(false);
  const [go, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    let mine: MediaStream | undefined;
    const stop = () => mine?.getTracks().forEach((t) => t.stop());
    (async () => {
      mine = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (gone) return stop();
      // Another app took it, or the phone was locked.
      mine.getVideoTracks()[0].onended = again;
      setTrouble(null);
      setStream(mine);
    })().catch((error: Error) => {
      if (!gone)
        setTrouble(
          error.name === "NotAllowedError"
            ? "blocked"
            : error.name === "NotReadableError"
              ? "busy"
              : "none",
        );
    });
    return () => {
      gone = true;
      stop();
      setStream(null);
      setLight(false);
    };
  }, [on, go]);

  // A phone that sleeps between two people at the gate has to be unlocked for each one.
  useEffect(() => {
    if (!on) return;
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const ask = () =>
      document.visibilityState === "visible" &&
      navigator.wakeLock?.request("screen").then(
        (l) => (gone ? void l.release() : (lock = l)),
        () => {},
      );
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      void lock?.release();
      document.removeEventListener("visibilitychange", ask);
    };
  }, [on]);

  const track = stream?.getVideoTracks()[0];
  const can = track?.getCapabilities?.() as { torch?: boolean } | undefined;
  const flip = () =>
    track
      ?.applyConstraints({
        advanced: [{ torch: !light } as MediaTrackConstraintSet],
      })
      .then(
        () => setLight(!light),
        () => {},
      );
  return { stream, trouble, again, light, flip: can?.torch ? flip : undefined };
}

const SIDE = 480;
/** How many pictures without a code before the same one counts as somebody new holding it up. */
const GONE = 8;
/** The next person may have the same ticket ready, so one that stays up is read again in the end. */
const STILL = 25;
/** Gives each code once. A ticket still held up after it's been let in would otherwise come back as used. */
export function reader() {
  let held = "";
  let missed = 0;
  let still = 0;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  const built =
    window.BarcodeDetector &&
    new window.BarcodeDetector({ formats: ["qr_code"] });
  return async (video: HTMLVideoElement) => {
    const { videoWidth: w, videoHeight: h } = video;
    const side = Math.min(w, h);
    if (!side || !pen) return "";
    pen.drawImage(
      video,
      (w - side) / 2,
      (h - side) / 2,
      side,
      side,
      0,
      0,
      SIDE,
      SIDE,
    );
    const [seen] = (await built?.detect(canvas).catch(() => [])) ?? [];
    const code = seen?.rawValue ?? readCode(pen.getImageData(0, 0, SIDE, SIDE));
    if (!code) {
      if (++missed > GONE) held = "";
      return "";
    }
    missed = 0;
    if (code === held && ++still < STILL) return "";
    still = 0;
    held = code;
    return code;
  };
}
