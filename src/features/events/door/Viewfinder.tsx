import { useEffect, useRef } from "react";
import type { reader } from "./camera";

/** What the camera sees. `read` lives outside, so it still remembers the last ticket when this comes back. */
export function Viewfinder({
  stream,
  read,
  onCode,
}: {
  stream: MediaStream | null;
  read: ReturnType<typeof reader>;
  onCode: (code: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  }, [onCode]);
  useEffect(() => {
    const v = video.current;
    if (!v || !stream) return;
    v.srcObject = stream;
    v.play().catch(() => {});
    let timer = 0;
    let gone = false;
    const look = async () => {
      const code = v.readyState > 1 ? await read(v) : "";
      if (gone) return;
      if (code) found.current(code);
      timer = window.setTimeout(look, 120);
    };
    void look();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [stream, read]);
  return (
    <div className="dr-cam">
      <video ref={video} playsInline muted />
      <i className="corners" aria-hidden />
      <p className="hint">
        {stream ? "Hold their code inside the square" : "Opening the camera"}
      </p>
    </div>
  );
}
