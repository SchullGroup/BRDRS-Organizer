import { useEffect, useId, useRef, useState } from "react";
import { Check, Paperclip } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { PinInput } from "@/components/form/PinInput";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import { webLink } from "@/lib/documents";
import {
  firstName,
  formatMoney,
  payerLabel,
  splitMethodLabel,
  startOfToday,
  toISODate,
} from "@/components/format";
import { textLinkClass } from "@/components/ui/link-styles";
import { Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
import {
  canMarkPaidBack,
  splitDay,
  splitDeleteBlock,
  splitProgress,
} from "@/lib/ledger";
import {
  NO_PIN_MESSAGE,
  splitEditSchema,
  type SplitEditValues,
} from "@/lib/schemas/money";
import { isClosed } from "@/lib/settlement";
import { cn } from "@/lib/utils";
import { useAuth } from "@/stores/auth-context";
import { useTrips } from "@/stores/trips-context";
import type { Member, Split, SplitShare, Trip } from "@/types/trip";
import { ReceiptPicker } from "./ReceiptPicker";

interface SplitDialogProps {
  trip: Trip;
  /** The split to show; the dialog is closed without one. */
  split: Split | undefined;
  onClose: () => void;
}

/** Everyone's part of a split, and where paybacks are marked as paid. */
export const SplitDialog = ({ trip, split, onClose }: SplitDialogProps) => (
  <Dialog
    open={!!split}
    onOpenChange={(open) => !open && onClose()}
    title={split?.title ?? ""}
    description={split && payerLabel(trip, split)}
  >
    {split && <SplitDetails key={split.id} trip={trip} split={split} />}
  </Dialog>
);

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** A private receipt's link lasts a few minutes after the splits load. */
const ReceiptLink = ({
  receipt,
}: {
  receipt: NonNullable<Split["receipt"]>;
}) => {
  const href = webLink(receipt.url);
  return (
    <p className="flex items-center gap-2.5 text-[15px] text-(--soft)">
      <Paperclip aria-hidden className="size-4.5 shrink-0" />
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={textLinkClass}
        >
          See the receipt
        </a>
      ) : (
        "There’s a receipt, but it won’t open right now"
      )}
    </p>
  );
};

const SplitDetails = ({ trip, split }: { trip: Trip; split: Split }) => {
  const { markPaidBack, unmarkPaidBack, payBack } = useTrips();
  const { pending, error, run } = useAction();
  /** Whose part is being confirmed. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const progress = splitProgress(split);
  const over = isClosed(trip) || trip.status === "cancelled";

  if (editing) {
    return (
      <EditSplit
        trip={trip}
        split={split}
        onDone={(saved) => {
          setEditing(false);
          if (saved) toast("Split saved");
        }}
      />
    );
  }

  // Whoever paid comes first. The rest stay put as they're marked.
  const shares = [...split.shares].sort(
    (a, b) =>
      Number(b.memberId === split.paidBy) - Number(a.memberId === split.paidBy),
  );

  const confirm = async (share: SplitShare, part: string) => {
    const done = await run(
      () => markPaidBack(trip.id, split, share),
      `We couldn’t mark ${part} as paid. Try again.`,
    );
    if (!done) return false;
    setConfirming(null);
    toast(`${capital(part)} is marked as paid back`);
    return true;
  };

  const undo = async (share: SplitShare, part: string) => {
    const done = await run(
      () => unmarkPaidBack(trip.id, split, share),
      `We couldn’t undo ${part}. Try again.`,
    );
    if (done) toast(`${capital(part)} is back to unpaid`);
  };

  const pay = async (share: SplitShare, pin: string) => {
    const done = await run(
      () => payBack(trip.id, split, share, pin),
      "We couldn’t pay your part back. Try again.",
    );
    if (!done) return false;
    setConfirming(null);
    toast("You’ve paid your part back");
    return true;
  };

  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="font-display text-[44px] leading-none font-extrabold tracking-[-0.05em] tabular-nums">
            {money(split.amount)}
          </p>
          <p className="text-[15px] tabular-nums text-(--soft)">
            {progress.done
              ? splitMethodLabel(split)
              : `${money(progress.left)} still to come back`}
          </p>
        </div>
        {!split.fromWallet && progress.total > 0 && (
          <ProgressBar
            value={progress.settled / progress.total}
            tone="green"
            label={`${progress.settled} of ${progress.total} paid back`}
          />
        )}
      </div>

      {split.receipt ? (
        <ReceiptLink receipt={split.receipt} />
      ) : (
        <p className="flex items-center gap-2.5 text-[15px] text-(--soft)">
          <Paperclip aria-hidden className="size-4.5 shrink-0" />
          No receipt
        </p>
      )}

      <FormAlert message={error} />

      <ul
        aria-label="Everyone’s part"
        className="o-list rounded-(--r) bg-(--raise)"
      >
        {shares.map((share) => (
          <ShareRow
            key={share.memberId}
            trip={trip}
            split={split}
            share={share}
            member={trip.members.find((m) => m.id === share.memberId)}
            confirming={confirming === share.memberId}
            pending={pending}
            onAsk={(on) => setConfirming(on ? share.memberId : null)}
            onConfirm={(part) => confirm(share, part)}
            onUndo={over ? undefined : (part) => void undo(share, part)}
            onPay={(pin) => pay(share, pin)}
          />
        ))}
      </ul>

      {!over && (
        <SplitActions
          trip={trip}
          split={split}
          disabled={pending}
          onEdit={() => setEditing(true)}
        />
      )}
    </div>
  );
};

/** Edit and delete, under the split. */
const SplitActions = ({
  trip,
  split,
  disabled,
  onEdit,
}: {
  trip: Trip;
  split: Split;
  disabled: boolean;
  onEdit: () => void;
}) => {
  const { deleteSplit } = useTrips();
  const { pending, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  const blocked = splitDeleteBlock(split);
  const marked = split.shares.some((s) => s.settled && s.confirmedManually);

  return (
    <div className="flex flex-col gap-3">
      <FormAlert message={error} />
      {asking ? (
        <Notice
          tone="bad"
          title={`Delete ${split.title}?`}
          actions={
            <>
              <Button
                size="sm"
                variant="destructive"
                isLoading={pending}
                onClick={async () => {
                  // The dialog closes once it's gone from the list.
                  const done = await run(
                    () => deleteSplit(trip.id, split),
                    "We couldn’t delete the split. Try again.",
                  );
                  if (done) toast("Split deleted");
                }}
              >
                Delete it
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => setAsking(false)}
              >
                Keep it
              </Button>
            </>
          }
        >
          It comes off everyone’s balance
          {marked ? ", along with the parts marked as paid back" : ""}. You
          can’t undo it.
        </Notice>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={onEdit}
          >
            {split.receipt ? "Edit" : "Edit or add a receipt"}
          </Button>
          {blocked ? (
            <p className="o-hint">Can’t be deleted: {blocked.toLowerCase()}.</p>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() => setAsking(true)}
            >
              Delete
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

/** Fixes the title, the day or the receipt. Amounts and people can't change. */
const EditSplit = ({
  trip,
  split,
  onDone,
}: {
  trip: Trip;
  split: Split;
  onDone: (saved: boolean) => void;
}) => {
  const { updateSplit } = useTrips();
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm<SplitEditValues>({
    title: split.title,
    spentOn: splitDay(split),
    receipt: null,
    removeReceipt: false,
  });

  const submit = async () => {
    const data = validate(splitEditSchema);
    if (!data) return;
    const patch = {
      title: data.title !== split.title ? data.title : undefined,
      spentOn: data.spentOn !== splitDay(split) ? data.spentOn : undefined,
      receipt: data.receipt,
    };
    if (Object.values(patch).every((v) => v === undefined)) {
      onDone(false);
      return;
    }
    const done = await run(
      () => updateSplit(trip.id, split, patch),
      "We couldn’t save the split. Try again.",
    );
    if (done) onDone(true);
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-6 flex flex-col gap-6"
    >
      <FormAlert message={error} />
      <Field label="What was it for?" error={errors.title}>
        {(control) => (
          <input
            {...control}
            data-field="title"
            maxLength={60}
            value={values.title}
            onChange={(e) => setValue("title", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>
      <Field label="When?" error={errors.spentOn}>
        {(control) => (
          <input
            {...control}
            data-field="spentOn"
            type="date"
            max={toISODate(startOfToday())}
            value={values.spentOn}
            onChange={(e) => setValue("spentOn", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>
      {split.receipt && !values.receipt && (
        <label className="flex cursor-pointer items-center gap-3 font-semibold">
          <input
            type="checkbox"
            checked={values.removeReceipt}
            onChange={(e) => setValue("removeReceipt", e.target.checked)}
            className="o-tick"
          />
          Take the receipt off
        </label>
      )}
      {!values.removeReceipt && (
        <ReceiptPicker
          file={values.receipt}
          error={errors.receipt}
          disabled={pending}
          label={split.receipt ? "Swap the receipt" : undefined}
          onChange={(file) => setValue("receipt", file)}
        />
      )}
      {split.receipt && values.receipt && (
        <p className="o-hint">It replaces the receipt that’s there now.</p>
      )}
      <p className="o-hint">
        To change the amount or who’s in it, delete the split and add it again.
      </p>
      <div className="o-foot">
        <Button type="submit" isLoading={pending}>
          Save
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onDone(false)}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};

/** A check on the avatar's corner, once the part is paid back. */
const PaidBadge = ({ paid }: { paid: boolean }) => (
  <span
    aria-hidden
    className={cn(
      "absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-(--good) text-(--canvas) ring-2 ring-(--raise) transition-[opacity,filter,scale] duration-240 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none",
      paid ? "scale-100 opacity-100 blur-none" : "scale-25 opacity-0 blur-xs",
    )}
  >
    <Check className="size-2.5" strokeWidth={3.5} />
  </span>
);

/** Small press feedback, on top of the button's own colors. */
const press =
  "transition-[color,background-color,border-color,scale] duration-150 ease-out active:scale-[0.96] motion-reduce:active:scale-100";

interface ShareRowProps {
  trip: Trip;
  split: Split;
  share: SplitShare;
  /** Missing only if they left while this was open. */
  member: Member | undefined;
  confirming: boolean;
  pending: boolean;
  onAsk: (on: boolean) => void;
  /** Takes whose part it is, and resolves to whether it worked. */
  onConfirm: (part: string) => Promise<boolean>;
  /** Undoes a part marked as paid by hand; not offered when unset. */
  onUndo?: (part: string) => void;
  /** Pays your part back with your PIN; resolves to whether it worked. */
  onPay: (pin: string) => Promise<boolean>;
}

const ShareRow = ({
  trip,
  split,
  share,
  member,
  confirming,
  pending,
  onAsk,
  onConfirm,
  onUndo,
  onPay,
}: ShareRowProps) => {
  const { user } = useAuth();
  const panelId = useId();
  const pinId = useId();
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const row = useRef<HTMLLIElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  // It can't be undone, so the keyboard starts on the way out.
  useEffect(() => {
    if (confirming) cancel.current?.focus({ preventScroll: true });
  }, [confirming]);

  const fullName = member?.name ?? "Someone who left";
  const name = firstName(fullName);
  const payer = trip.members.find((m) => m.id === split.paidBy);
  const payerName = payer && (payer.isYou ? "you" : firstName(payer.name));
  const isPayer = share.memberId === split.paidBy;
  const canMark = !share.settled && canMarkPaidBack(split, member);
  // Your own part, paid straight to whoever paid. The backend needs them to
  // have an account to pay into.
  const canPay =
    !canMark &&
    !share.settled &&
    !isPayer &&
    !split.fromWallet &&
    !!member?.isYou &&
    trip.ledger.instantSettle &&
    !!payer?.hasAccount;
  const noPin = user?.hasTransactionPin === false;
  // Marked by hand can be taken back; paid in the app can't.
  const canUndo =
    !!onUndo &&
    share.settled &&
    share.confirmedManually &&
    !isPayer &&
    canMarkPaidBack(split, member);
  const part = member?.isYou ? "your part" : `${name}’s part`;
  const open = confirming && (canMark || canPay);
  const amount = formatMoney(share.amount, trip.currency);

  const status = isPayer
    ? "Paid for it"
    : split.fromWallet
      ? "From the wallet"
      : share.settled
        ? "Paid back"
        : canMark || canPay
          ? null
          : `${firstName(payer?.name ?? "Whoever paid")} confirms it`;

  // The PIN isn't kept once the panel closes.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setPin("");
      setPinError("");
    }
  }

  const submitPin = async () => {
    if (!/^\d{4,6}$/.test(pin)) {
      setPinError(
        pin ? "Your PIN has 4 to 6 digits" : "Type your transaction PIN",
      );
      return;
    }
    const done = await onPay(pin);
    if (done) row.current?.focus({ preventScroll: true });
    // A wrong PIN is the usual reason, so it starts again empty.
    else setPin("");
  };

  return (
    <li ref={row} tabIndex={-1} className="px-4 focus:outline-none">
      <div className="flex min-h-15 items-center gap-3 py-2.5">
        <span className="relative flex shrink-0">
          <Avatar name={fullName} />
          <PaidBadge paid={share.settled} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {member?.isYou ? `${fullName} (you)` : fullName}
          </p>
          <p className="text-[14.5px] tabular-nums text-(--soft)">
            {formatMoney(share.amount, trip.currency)}
          </p>
        </div>
        {status ? (
          <span className="flex shrink-0 items-center gap-2">
            {canUndo && (
              <button
                type="button"
                disabled={pending}
                onClick={() => onUndo(part)}
                className="k-link cursor-pointer text-[14px] disabled:opacity-50"
              >
                Undo<span className="sr-only">: {part} paid back</span>
              </button>
            )}
            <Badge
              tone={
                isPayer || split.fromWallet
                  ? "neutral"
                  : share.settled
                    ? "success"
                    : "warning"
              }
            >
              {share.settled && share.confirmedManually && !isPayer
                ? "Paid back"
                : status}
            </Badge>
          </span>
        ) : (
          <Button
            ref={trigger}
            variant="outline"
            size="sm"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={canPay ? undefined : `Mark as paid: ${fullName}`}
            disabled={pending}
            onClick={() => onAsk(!open)}
            className={cn(press, "shrink-0", open && "opacity-60")}
          >
            {canPay ? "Pay back" : "Mark as paid"}
          </Button>
        )}
      </div>

      {/* Always here, so it opens, closes and reverses smoothly. */}
      <div
        id={panelId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] ease-out motion-reduce:transition-none",
          open
            ? "grid-rows-[1fr] opacity-100 duration-200"
            : "grid-rows-[0fr] opacity-0 duration-150",
        )}
      >
        <div className="overflow-hidden">
          {canPay ? (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void submitPin();
              }}
              className="flex flex-col gap-3 pb-3 sm:pl-13"
            >
              <p className="text-[15px] text-pretty text-(--soft)">
                {noPin
                  ? NO_PIN_MESSAGE
                  : `Sends ${amount} from your ${trip.currency} BRDRS Wallet to ${payerName}. You can’t undo it.`}
              </p>
              {!noPin && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={pinId} className="o-label">
                    Transaction PIN
                  </label>
                  <PinInput
                    id={pinId}
                    value={pin}
                    disabled={pending}
                    aria-invalid={pinError ? true : undefined}
                    aria-describedby={pinError ? `${pinId}-error` : undefined}
                    onChange={(next) => {
                      setPin(next);
                      setPinError("");
                    }}
                    className="bg-(--surface) sm:w-44"
                  />
                  {pinError && (
                    <p id={`${pinId}-error`} className="o-err">
                      {pinError}
                    </p>
                  )}
                </div>
              )}
              {/* Room for the focus ring, which the panel would cut off. */}
              <div className="-m-1 flex flex-wrap justify-end gap-2 p-1">
                <Button
                  ref={cancel}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    onAsk(false);
                    trigger.current?.focus();
                  }}
                  className={press}
                >
                  Cancel
                </Button>
                {!noPin && (
                  <Button
                    type="submit"
                    size="sm"
                    isLoading={confirming && pending}
                    className={press}
                  >
                    Pay {amount}
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-3 pb-3 sm:pl-13">
              <p className="text-[15px] text-pretty text-(--soft)">
                {payerName
                  ? `Only do this once ${name} has paid ${payerName} back outside BRDRS.`
                  : "Whoever paid has left the trip, so this just closes it."}{" "}
                It doesn’t move any money, and you can undo it.
              </p>
              {/* Room for the focus ring, which the panel would cut off. */}
              <div className="-m-1 flex flex-wrap justify-end gap-2 p-1">
                <Button
                  ref={cancel}
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    onAsk(false);
                    trigger.current?.focus();
                  }}
                  className={press}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  isLoading={confirming && pending}
                  onClick={async () => {
                    const done = await onConfirm(part);
                    // The buttons are gone by then.
                    if (done) row.current?.focus({ preventScroll: true });
                  }}
                  className={press}
                >
                  Yes, it’s paid back
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  );
};
