import { useCallback, useEffect, useRef, useState } from "react";
import { useBlocker, useSearchParams } from "react-router-dom";
import {
  AppWindow,
  ArrowLeft,
  Monitor,
  Redo2,
  Smartphone,
  Undo2,
} from "lucide-react";
import { Btn, Confirm, Tabs } from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { toast } from "@/kit/toast";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { liveUrl, shortUrl, useShow, useTitle } from "../lib";
import { useSaving } from "../live/saving";
import { follow, same } from "../parts/merge";
import { useEv } from "../parts/useEv";
import { skin } from "../skin";
import { findEvent, publishPage, savePage } from "../store";
import type { PageId } from "../types";
import { AppPreview } from "./AppPreview";
import { LivePage } from "./LivePage";
import { LookPanel, PagesPanel, WordsPanel } from "./panels";
import { useDesign } from "./useDesign";
import "./builder.css";

type Panel = "look" | "words" | "pages";
type Device = "desktop" | "phone" | "app";
const WIDTH: Record<Device, number> = { desktop: 1280, phone: 390, app: 390 };

/** Fits a full-width page into whatever room there is, so desktop looks like desktop. */
function useScale(width: number) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 0.5, height: 800 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const eye = new ResizeObserver(() => {
      if (!el.clientWidth) return; // hidden behind the controls on a phone
      const scale = Math.min(1, el.clientWidth / width);
      setSize({ scale, height: el.clientHeight / scale });
    });
    eye.observe(el);
    return () => eye.disconnect();
  }, [width]);
  return { box, ...size };
}

export function PageBuilder() {
  const e = useEv();
  useTitle(`Page builder, ${e.name}`);
  const show = useShow();
  const [params] = useSearchParams();
  const { saved } = e.page;
  const { design, change, settle, undo, redo, canUndo, canRedo } =
    useDesign(saved);
  const [was, setWas] = useState(saved);
  // Somebody else on the team can save while this is open.
  if (!same(was, saved)) {
    setWas(saved);
    settle((now) => follow(now, was, saved));
  }
  // The name comes from Event details, and the site names the button itself.
  const shown = LIVE
    ? { ...design, title: e.name, button: "Get tickets" }
    : design;
  const asked = params.get("panel");
  const [panel, setPanel] = useState<Panel>(
    asked === "words" || asked === "pages" ? asked : "look",
  );
  const wanted = params.get("device");
  const [device, setDevice] = useState<Device>(
    wanted === "phone" || wanted === "app" ? wanted : "desktop",
  );
  const [side, setSide] = useState<"edit" | "see">(
    params.get("side") === "see" ? "see" : "edit",
  );
  const [active, setActive] = useState<string | null>(null);
  const { error, run } = useSaving();
  const failed = !!error;
  const [busy, setBusy] = useState<"save" | "publish" | null>(null);
  const { box, scale, height } = useScale(WIDTH[device]);
  const scroller = useRef<HTMLDivElement>(null);

  const dirty = !same(design, saved);
  const isLive = e.page.live !== null && e.status !== "draft";
  const behind = isLive && !same(design, e.page.live);
  const leave = useBlocker(dirty);

  const save = useCallback(
    async (publish: boolean) => {
      if (busy) return;
      setBusy(publish ? "publish" : "save");
      const ok = await run(async () => {
        // A sample has nothing to wait for, and would look as if it hadn't saved.
        if (!LIVE) await new Promise((done) => setTimeout(done, 450));
        if (show === "save-failed" && !failed) throw new Error();
        await (publish ? publishPage : savePage)(e.id, design, saved);
      });
      setBusy(null);
      if (!ok) return;
      // Words come back tidied and the photo with an address of its own. Anything typed since stays.
      settle((now) => follow(now, design, findEvent(e.id)?.page.saved ?? now));
      if (publish)
        toast("Changes published", {
          label: "View live page",
          run: () => window.open(liveUrl(e), "_blank", "noreferrer"),
        });
    },
    [busy, design, e, failed, run, saved, settle, show],
  );

  useEffect(() => {
    const keys = (k: KeyboardEvent) => {
      if (!(k.metaKey || k.ctrlKey)) return;
      if (k.key === "s") {
        k.preventDefault();
        if (dirty) void save(false);
      }
      // Inside a text field the browser's own undo is the one people expect.
      if (
        k.key === "z" &&
        !(k.target as HTMLElement).closest("input,textarea,[contenteditable]")
      ) {
        k.preventDefault();
        if (k.shiftKey) redo();
        else undo();
      }
    };
    const warn = (u: BeforeUnloadEvent) => dirty && u.preventDefault();
    addEventListener("keydown", keys);
    addEventListener("beforeunload", warn);
    return () => {
      removeEventListener("keydown", keys);
      removeEventListener("beforeunload", warn);
    };
  }, [dirty, save, undo, redo]);

  const reveal = (id: string) => {
    setActive(id);
    // Wait for a page that was just switched on to be drawn.
    requestAnimationFrame(() => {
      const part = scroller.current?.querySelector<HTMLElement>(
        `[data-part=${id}]`,
      );
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (part)
        scroller.current?.scrollTo({
          top: Math.max(0, part.offsetTop - 60),
          behavior: calm ? "auto" : "smooth",
        });
    });
  };
  const pick = (part: PageId | "cover" | "words" | "notes") => {
    setActive(part);
    setPanel(
      part === "cover"
        ? "look"
        : part === "words" || part === "notes"
          ? "words"
          : "pages",
    );
  };

  const status = failed
    ? { tone: "bad", text: "Not saved" }
    : busy
      ? { tone: "", text: busy === "publish" ? "Publishing" : "Saving" }
      : dirty
        ? { tone: "warn", text: "Unsaved", more: " changes" }
        : behind
          ? { tone: "warn", text: "Not live yet" }
          : isLive
            ? LIVE && e.status === "unpublished"
              ? { tone: "", text: "Page is down" }
              : { tone: "good", text: "Live", more: ", up to date" }
            : { tone: "", text: "Draft saved" };

  return (
    <main className="ev-studio" data-side={side}>
      <h1 className="sr-only">Page builder for {e.name}</h1>
      <header className="bar">
        <KitLink to={eventPath(e.id)} className="back">
          <ArrowLeft aria-hidden />
          <span>
            <b>{e.name}</b>
            <small data-tone={status.tone} role="status">
              <span>
                {status.text}
                {"more" in status && (
                  <span className="max-[900px]:sr-only">{status.more}</span>
                )}
              </span>
            </small>
          </span>
        </KitLink>
        <div className="mid">
          <div className="seg" role="group" aria-label="Preview size">
            <button
              type="button"
              aria-pressed={device === "desktop"}
              onClick={() => setDevice("desktop")}
            >
              <Monitor aria-hidden />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              aria-pressed={device === "phone"}
              onClick={() => setDevice("phone")}
            >
              <Smartphone aria-hidden />
              <span>Phone</span>
            </button>
            <button
              type="button"
              aria-pressed={device === "app"}
              onClick={() => setDevice("app")}
            >
              <AppWindow aria-hidden />
              <span>App</span>
            </button>
          </div>
        </div>
        <div className="acts">
          <button
            type="button"
            className="k-x"
            aria-label="Undo"
            title="Undo"
            disabled={!canUndo}
            onClick={undo}
          >
            <Undo2 aria-hidden />
          </button>
          <button
            type="button"
            className="k-x"
            aria-label="Redo"
            title="Redo"
            disabled={!canRedo}
            onClick={redo}
          >
            <Redo2 aria-hidden />
          </button>
          <Btn
            kind={isLive ? "soft" : "fill"}
            disabled={!dirty}
            busy={busy === "save"}
            onClick={() => void save(false)}
          >
            {failed ? "Try again" : dirty || busy === "save" ? "Save" : "Saved"}
          </Btn>
          {isLive && (
            <Btn
              disabled={!behind}
              busy={busy === "publish"}
              onClick={() => void save(true)}
            >
              {behind ? (
                <span>
                  Publish
                  <span className="max-[900px]:sr-only"> changes</span>
                </span>
              ) : (
                "Published"
              )}
            </Btn>
          )}
        </div>
      </header>

      <aside className="panel" aria-label="Design controls">
        <Tabs
          label="Design controls"
          value={panel}
          onPick={setPanel}
          items={[
            { id: "look", name: "Look" },
            { id: "words", name: "Words" },
            { id: "pages", name: "Pages" },
          ]}
        />
        {failed && (
          <p className="failed" role="alert">
            We couldn’t save. Your changes are still here.{" "}
            {LIVE ? error : "Check your connection, then try again."}
          </p>
        )}
        <div className="in" key={panel}>
          {panel === "look" && <LookPanel e={e} d={shown} change={change} />}
          {panel === "words" && <WordsPanel e={e} d={design} change={change} />}
          {panel === "pages" && (
            <PagesPanel
              e={e}
              d={design}
              change={change}
              active={active}
              onActive={reveal}
            />
          )}
          {!isLive && (
            <p className="tip">
              This page goes live when you publish the event.
            </p>
          )}
        </div>
      </aside>

      <section className="stage" style={skin(design)} aria-label="Preview">
        {device === "app" && (
          <p className="ev-appnote">
            This is what people see in the BRDRS app. It keeps its own
            background and order.
          </p>
        )}
        <div
          className="frame"
          data-device={device === "desktop" ? "desktop" : "phone"}
          key={device}
        >
          {device === "desktop" && (
            <div className="url">
              <i />
              <i />
              <i />
              <span>{shortUrl(e)}</span>
            </div>
          )}
          <div className="view" ref={box}>
            <div
              className="scroll"
              ref={scroller}
              tabIndex={0}
              aria-label={
                device === "app"
                  ? "Your event in the app, scrollable"
                  : "Your page, scrollable"
              }
              style={{
                width: WIDTH[device],
                height,
                transform: `scale(${scale})`,
              }}
            >
              {device === "app" ? (
                <AppPreview
                  e={e}
                  d={shown}
                  onEdit={change}
                  onPart={pick}
                  active={active}
                  height={height}
                />
              ) : (
                <LivePage
                  e={e}
                  d={shown}
                  onEdit={change}
                  onPart={pick}
                  active={active}
                  phone={device === "phone"}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="flip seg" role="group" aria-label="Edit or preview">
        <button
          type="button"
          aria-pressed={side === "edit"}
          onClick={() => setSide("edit")}
        >
          Edit
        </button>
        <button
          type="button"
          aria-pressed={side === "see" && device !== "app"}
          onClick={() => {
            setDevice("phone");
            setSide("see");
          }}
        >
          Web page
        </button>
        <button
          type="button"
          aria-pressed={side === "see" && device === "app"}
          onClick={() => {
            setDevice("app");
            setSide("see");
          }}
        >
          App
        </button>
      </div>

      <Confirm
        open={leave.state === "blocked"}
        onClose={() => leave.reset?.()}
        title="Leave without saving?"
        action="Leave and lose changes"
        danger
        onConfirm={() => leave.proceed?.()}
      >
        Your last changes to this page aren’t saved.
      </Confirm>
    </main>
  );
}
