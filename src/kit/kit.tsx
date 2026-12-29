"use client";
/* The portal kit: the building blocks every new screen uses, so all three portals look and behave alike.
   Same file in brdrs-vendor, BRDRS-Organizer and borders-admin; only link.tsx differs. */
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CircleAlert,
  Clock,
  Info,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useKitGo } from "./go";
import { KitLink } from "./link";
import { Mascot, type Mood } from "./Mascot";
import {
  useArrival,
  useDialogClicks,
  usePanel,
  useTopDialog,
  watchFileDrops,
} from "./overlay";
import { dropToast, readToasts, toast, watchToasts } from "./toast";

export type Tone = "good" | "warn" | "bad" | "info" | "plain";
const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/* ---------- Page ---------- */
export function Page({
  title,
  intro,
  back,
  actions,
  narrow,
  children,
}: {
  title?: ReactNode;
  intro?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
  narrow?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cx("k-page", narrow && "narrow")}>
      {(title || back) && (
        <header>
          {back && (
            <KitLink to={back.to} className="k-back">
              <ArrowLeft aria-hidden />
              {back.label}
            </KitLink>
          )}
          <div className="k-head">
            <div>
              {title && <h1 tabIndex={-1}>{title}</h1>}
              {intro && <p>{intro}</p>}
            </div>
            {actions && <div className="k-acts">{actions}</div>}
          </div>
        </header>
      )}
      {children}
    </div>
  );
}
/** `flush` lets a table or list run to the card's edges. */
export function Card({
  title,
  note,
  action,
  flush,
  className,
  children,
}: {
  title?: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      className={cx("k-card", flush && "flush", className)}
      aria-labelledby={title ? id : undefined}
    >
      {title && (
        <div className="k-card-head">
          <h2 id={id}>{title}</h2>
          {action}
          {note && <p>{note}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------- Buttons ---------- */
type BtnProps = {
  kind?: "fill" | "soft" | "ghost" | "danger" | "white";
  to?: string;
  href?: string;
  small?: boolean;
  wide?: boolean;
  busy?: boolean;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;
export function Btn({
  kind = "fill",
  to,
  href,
  small,
  wide,
  busy,
  className,
  children,
  type = "button",
  ...rest
}: BtnProps) {
  const cls = cx("k-btn", kind, small && "sm", wide && "wide", className);
  const labels = Object.fromEntries(
    Object.entries(rest).filter(([k]) => /^(aria|data)-|^(id|title)$/.test(k)),
  );
  if (to)
    return (
      <KitLink to={to} className={cls} {...labels}>
        {children}
      </KitLink>
    );
  if (href)
    return (
      <a
        href={href}
        className={cls}
        {...labels}
        {...(/^https?:/.test(href) && { target: "_blank", rel: "noreferrer" })}
      >
        {children}
      </a>
    );
  // While it works, Enter and Space must not send the form a second time.
  return (
    <button
      type={type}
      className={cls}
      aria-busy={busy || undefined}
      {...rest}
      onClick={busy ? (e) => e.preventDefault() : rest.onClick}
    >
      {children}
    </button>
  );
}

/* ---------- Status and messages ---------- */
export const Status = ({
  tone = "plain",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) => (
  <span className="k-status" data-tone={tone}>
    {children}
  </span>
);
export function Notice({
  tone = "info",
  title,
  children,
  actions,
  alert,
}: {
  tone?: Tone;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  alert?: boolean;
}) {
  const Glyph =
    tone === "good"
      ? Check
      : tone === "warn"
        ? Clock
        : tone === "bad"
          ? CircleAlert
          : Info;
  return (
    <div
      className="k-notice"
      data-tone={tone}
      role={alert ? "alert" : undefined}
    >
      <Glyph aria-hidden />
      <b>{title}</b>
      {children && <p>{children}</p>}
      {actions && <div className="k-acts">{actions}</div>}
    </div>
  );
}
/** Nothing to show yet, and what to do about it. */
export const Empty = ({
  title,
  children,
  actions,
  mood = "looking",
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  mood?: Mood;
}) => (
  <div className="k-empty">
    <Mascot mood={mood} size={140} />
    <h2>{title}</h2>
    <p>{children}</p>
    {actions && <div className="k-acts">{actions}</div>}
  </div>
);
/** One message for a whole page: sent, approved, declined, under review. */
export const Outcome = ({
  mood,
  title,
  children,
  actions,
  below,
}: {
  mood: Mood;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  below?: ReactNode;
}) => {
  const heading = useArrival<HTMLHeadingElement>();
  return (
    <div className="k-outcome">
      <Mascot mood={mood} size={210} />
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      <p>{children}</p>
      {actions && <div className="k-acts">{actions}</div>}
      {below && <div className="below">{below}</div>}
    </div>
  );
};
/** For waits longer than about a second. Say what is happening. */
export const Loading = ({ children }: { children: ReactNode }) => (
  <div className="k-wait" role="status">
    <Mascot mood="loading" size={130} />
    <p>{children}</p>
  </div>
);

/* ---------- Numbers ---------- */
export const Stats = ({
  items,
  label,
}: {
  items: {
    label: ReactNode;
    value: ReactNode;
    note?: ReactNode;
    tone?: Tone;
  }[];
  label?: string;
}) => (
  <dl className="k-stats" aria-label={label}>
    {items.map((s, i) => (
      <div key={i}>
        <dt>{s.label}</dt>
        <dd>
          {s.value}
          {s.note && <small data-tone={s.tone}>{s.note}</small>}
        </dd>
      </div>
    ))}
  </dl>
);
export const Lines = ({
  rows,
  total,
}: {
  rows: { label: ReactNode; value: ReactNode }[];
  total?: { label: ReactNode; value: ReactNode };
}) => (
  <dl className="k-lines">
    {rows.map((r, i) => (
      <div key={i}>
        <dt>{r.label}</dt>
        <dd>{r.value}</dd>
      </div>
    ))}
    {total && (
      <div className="tot">
        <dt>{total.label}</dt>
        <dd>{total.value}</dd>
      </div>
    )}
  </dl>
);

/* ---------- Tables and lists ---------- */
export interface Column<T> {
  head: string;
  cell: (row: T) => ReactNode;
  /** Right-aligned: money, counts, buttons. */ end?: boolean;
}
/** Becomes a stack of cards on phones. The first column is the row's name. Give `to` or `onOpen` and the whole row opens it. */
export function Table<T>({
  label,
  columns,
  rows,
  keyOf,
  to,
  onOpen,
  empty,
}: {
  label: string;
  columns: Column<T>[];
  rows: T[];
  keyOf: (row: T) => string;
  to?: (row: T) => string;
  onOpen?: (row: T) => void;
  empty?: ReactNode;
}) {
  const go = useKitGo();
  if (!rows.length)
    return (
      empty ?? (
        <Empty title="Nothing here">Try a different search or filter.</Empty>
      )
    );
  const open = to ? (r: T) => go(to(r)) : onOpen;
  return (
    <div className="k-scroll">
      <table className="k-table stack">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.head}
                scope="col"
                className={c.end ? "end" : undefined}
              >
                {c.head || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={keyOf(r)}
              className={open ? "go" : undefined}
              tabIndex={open ? 0 : undefined}
              onClick={
                open &&
                ((e) => {
                  if (
                    !(e.target as HTMLElement).closest(
                      "a,button,input,select,label,[role^=menu]",
                    ) &&
                    e.currentTarget.contains(e.target as Node)
                  )
                    open(r);
                })
              }
              onKeyDown={
                open &&
                ((e) => {
                  if (e.key === "Enter" && e.target === e.currentTarget)
                    open(r);
                })
              }
            >
              {columns.map((c) => (
                <td
                  key={c.head}
                  data-label={c.head}
                  className={c.end ? "end" : undefined}
                >
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function RowLink({
  to,
  onClick,
  img,
  icon,
  title,
  note,
  end,
}: {
  to?: string;
  onClick?: () => void;
  img?: string;
  icon?: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  end?: ReactNode;
}) {
  const inner = (
    <>
      {img ? <img className="k-thumb" src={img} alt="" /> : icon}
      <span className="min-w-0">
        <b>{title}</b>
        {note && <small>{note}</small>}
      </span>
      <span className="end">
        {end ??
          ((to || onClick) && (
            <ChevronRight aria-hidden className="size-5 opacity-50" />
          ))}
      </span>
    </>
  );
  return to ? (
    <KitLink to={to} className="k-row-link">
      {inner}
    </KitLink>
  ) : onClick ? (
    <button type="button" className="k-row-link" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className="k-row-link">{inner}</div>
  );
}
export const Timeline = ({
  items,
}: {
  items: { title: ReactNode; note?: ReactNode; state?: "done" | "now" }[];
}) => (
  <ol className="k-time">
    {items.map((t, i) => (
      <li
        key={i}
        data-done={t.state === "done" ? "" : undefined}
        data-now={t.state === "now" ? "" : undefined}
      >
        <b>{t.title}</b>
        {t.note && <small>{t.note}</small>}
      </li>
    ))}
  </ol>
);
export const Avatar = ({ name, src }: { name: string; src?: string }) => (
  <span className="k-avatar" aria-hidden>
    {src ? (
      <img src={src} alt="" />
    ) : (
      name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
    )}
  </span>
);
/** Photo card with a hover lift, for listings and events. */
export function Tile({
  to,
  img,
  title,
  note,
  status,
}: {
  to: string;
  img: string;
  title: ReactNode;
  note?: ReactNode;
  status?: ReactNode;
}) {
  return (
    <KitLink to={to} className="k-tile">
      <img src={img} alt="" />
      {status}
      <h3>{title}</h3>
      {note && <p>{note}</p>}
    </KitLink>
  );
}

/* ---------- Forms ---------- */
interface FieldBase {
  label: string;
  hint?: ReactNode;
  error?: string;
}
const Frame = ({
  label,
  hint,
  error,
  id,
  children,
}: FieldBase & { id: string; children: ReactNode }) => (
  <div className="k-field" data-bad={error ? "" : undefined}>
    <label htmlFor={id}>{label}</label>
    {children}
    {error ? (
      <span className="err" id={`${id}-e`}>
        {error}
      </span>
    ) : (
      hint && (
        <span className="hint" id={`${id}-h`}>
          {hint}
        </span>
      )
    )}
  </div>
);
const says = (id: string, { error, hint }: FieldBase) => ({
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? `${id}-e` : hint ? `${id}-h` : undefined,
});
export function Field({
  label,
  hint,
  error,
  id,
  ...rest
}: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId(),
    at = id ?? auto,
    f = { label, hint, error };
  return (
    <Frame {...f} id={at}>
      <input id={at} {...says(at, f)} {...rest} />
    </Frame>
  );
}
export function TextArea({
  label,
  hint,
  error,
  id,
  ...rest
}: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId(),
    at = id ?? auto,
    f = { label, hint, error };
  return (
    <Frame {...f} id={at}>
      <textarea id={at} {...says(at, f)} {...rest} />
    </Frame>
  );
}
export function Select({
  label,
  hint,
  error,
  id,
  children,
  ...rest
}: FieldBase & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId(),
    at = id ?? auto,
    f = { label, hint, error };
  return (
    <Frame {...f} id={at}>
      <select id={at} {...says(at, f)} {...rest}>
        {children}
      </select>
    </Frame>
  );
}
export const SearchBox = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) => (
  <div className="k-find">
    <Search aria-hidden />
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
);
export const Bar = ({ children }: { children: ReactNode }) => (
  <div className="k-bar">{children}</div>
);

function arrows(e: KeyboardEvent<HTMLElement>, role: string) {
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  const all = [
      ...e.currentTarget.querySelectorAll<HTMLElement>(
        `[role=${role}]:not(:disabled)`,
      ),
    ],
    at = all.indexOf(e.target as HTMLElement);
  if (!d || at < 0) return;
  e.preventDefault();
  const next = all[(at + d + all.length) % all.length];
  next.focus();
  next.click();
}
export interface Option<T> {
  id: T;
  title: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
  end?: ReactNode;
  off?: boolean;
}
export function PickOne<T extends string>({
  label,
  items,
  value,
  onPick,
  cols,
}: {
  label: string;
  items: Option<T>[];
  value: T | null;
  onPick: (id: T) => void;
  cols?: boolean;
}) {
  const none = !items.some((i) => i.id === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx("k-opts", cols && "cols")}
      onKeyDown={(e) => arrows(e, "radio")}
    >
      {items.map((o, i) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          disabled={o.off}
          tabIndex={o.id === value || (none && i === 0) ? 0 : -1}
          className="k-opt"
          onClick={() => onPick(o.id)}
        >
          {o.icon}
          <span>
            <b>{o.title}</b>
            {o.note && <small>{o.note}</small>}
          </span>
          {o.end ? (
            <span className="end">{o.end}</span>
          ) : (
            <span className="dot ml-auto" />
          )}
        </button>
      ))}
    </div>
  );
}
export const Toggle = ({
  title,
  note,
  on,
  onChange,
  disabled,
}: {
  title: ReactNode;
  note?: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) => (
  <button
    type="button"
    className="k-opt"
    role="switch"
    aria-checked={on}
    disabled={disabled}
    onClick={() => onChange(!on)}
  >
    <span>
      <b>{title}</b>
      {note && <small>{note}</small>}
    </span>
    <span className="k-sw">
      <i />
    </span>
  </button>
);
export function Pills<T extends string>({
  label,
  items,
  value,
  onPick,
}: {
  label: string;
  items: readonly { id: T; name: string }[];
  value: T | readonly T[];
  onPick: (id: T) => void;
}) {
  return (
    <div className="k-bar" role="group" aria-label={label}>
      {items.map((o) => (
        <button
          key={o.id}
          type="button"
          className="k-pill"
          aria-pressed={
            Array.isArray(value) ? value.includes(o.id) : value === o.id
          }
          onClick={() => onPick(o.id)}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
/** Tabs that swap content on the page. For tabs that are links, use NavTabs. */
/** Keeps the chosen tab in sight when a row of tabs is wider than the screen. */
function useTabInView<E extends HTMLElement>(now: string) {
  const row = useRef<E>(null);
  useEffect(() => {
    const r = row.current,
      t = r?.querySelector<HTMLElement>(
        "[aria-selected=true],[aria-current=page]",
      );
    if (r && t && r.scrollWidth > r.clientWidth)
      r.scrollLeft +=
        t.getBoundingClientRect().left -
        r.getBoundingClientRect().left -
        (r.clientWidth - t.offsetWidth) / 2;
  }, [now]);
  return row;
}
export function Tabs<T extends string>({
  label,
  items,
  value,
  onPick,
}: {
  label: string;
  items: readonly { id: T; name: string; count?: number }[];
  value: T;
  onPick: (id: T) => void;
}) {
  const row = useTabInView<HTMLDivElement>(value);
  return (
    <div
      ref={row}
      className="k-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(e) => arrows(e, "tab")}
    >
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          className="k-tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onPick(t.id)}
        >
          {t.name}
          {t.count !== undefined && <span>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function NavTabs({
  label,
  items,
  path,
}: {
  label: string;
  items: readonly { to: string; name: string }[];
  path: string;
}) {
  const row = useTabInView<HTMLElement>(path);
  return (
    <nav ref={row} className="k-tabs" aria-label={label}>
      {items.map((t) => (
        <KitLink key={t.to} to={t.to} className="k-tab" current={path === t.to}>
          {t.name}
        </KitLink>
      ))}
    </nav>
  );
}
/** Shows the names of the files picked. TODO(backend): upload them. */
export function Drop({
  label,
  hint,
  accept,
  multiple,
  onFiles,
}: {
  label: string;
  hint?: string;
  accept?: string;
  multiple?: boolean;
  onFiles?: (files: File[]) => void;
}) {
  const [names, setNames] = useState<string[]>([]);
  return (
    <label className="k-drop">
      <Upload aria-hidden />
      <b>{names.length ? names.join(", ") : label}</b>
      {hint && <span>{hint}</span>}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          const f = [...(e.target.files ?? [])];
          setNames(f.map((x) => x.name));
          onFiles?.(f);
        }}
      />
    </label>
  );
}
export const Steps = ({ now, names }: { now: number; names: string[] }) => (
  <div className="k-steps">
    <ol aria-hidden>
      {names.map((n, i) => (
        <li key={n} data-done={i < now ? "" : undefined} />
      ))}
    </ol>
    <p>
      Step {now} of {names.length}: {names[now - 1]}
    </p>
  </div>
);

/* ---------- Dialogs and toasts ---------- */
/** `side` opens a tall panel from the right, for looking at one record without losing the list. */
export function Sheet({
  open,
  onClose,
  title,
  side,
  actions,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    clicks = useDialogClicks(open, onClose);
  usePanel(ref, open);
  return (
    <dialog
      ref={ref}
      className={cx("k-sheet", side && "side")}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      {...clicks}
    >
      {open && (
        <>
          <div className="k-sheet-head">
            <h2>{title}</h2>
            <button
              type="button"
              className="k-x"
              aria-label="Close"
              onClick={onClose}
            >
              <X aria-hidden />
            </button>
          </div>
          {children}
          {actions && <div className="k-foot">{actions}</div>}
        </>
      )}
    </dialog>
  );
}
/** Ask before anything that can't be undone. Say what will happen, and put the action on the button. */
export const Confirm = ({
  open,
  onClose,
  title,
  children,
  action,
  onConfirm,
  danger,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  action: string;
  onConfirm: () => void;
  danger?: boolean;
  busy?: boolean;
}) => (
  <Sheet
    open={open}
    onClose={onClose}
    title={title}
    actions={
      <>
        <Btn kind={danger ? "danger" : "fill"} busy={busy} onClick={onConfirm}>
          {action}
        </Btn>
        <Btn kind="soft" onClick={onClose}>
          Not now
        </Btn>
      </>
    }
  >
    <div className="k-soft leading-relaxed">{children}</div>
  </Sheet>
);
export function Toasts() {
  const items = useSyncExternalStore(watchToasts, readToasts, readToasts);
  const top = useTopDialog(items.length > 0);
  useEffect(() => watchFileDrops(toast), []);
  const shown = (
    <div className="k-toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={cx("k-toast", t.leaving && "bye")}>
          {t.text}
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action?.run();
                dropToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
  return top ? createPortal(shown, top) : shown;
}
