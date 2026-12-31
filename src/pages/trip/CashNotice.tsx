import { useState } from "react";
import { Field } from "@/components/form/Field";
import { PinInput } from "@/components/form/PinInput";
import { formatMoney } from "@/components/format";
import { Button } from "@/components/ui/Button";
import { LIVE } from "@/config/env";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { Btn, Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { showMistake } from "@/lib/showMistake";

/** Money people handed you counts as paid, but nothing can be booked with it until it's in the wallet. */
export const CashNotice = ({ trip }: { trip: Trip }) => {
  const [open, setOpen] = useState(false);
  const amount = formatMoney(trip.walletCash, trip.currency);
  const yours = !LIVE || trip.myRole === "organizer";
  if (!trip.walletCash) return null;
  return (
    <>
      <Notice
        tone="warn"
        title={
          yours
            ? `${amount} was paid to you directly`
            : `${amount} was paid by hand`
        }
        actions={
          yours && (
            <Btn small onClick={() => setOpen(true)}>
              Put it in the wallet
            </Btn>
          )
        }
      >
        It counts towards people’s shares, but you can’t book with it until it’s
        in here.{!yours && " The main organiser puts it in."}
      </Notice>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={`Put ${amount} in the wallet`}
        description="It comes from your own BRDRS Wallet, and you keep the cash people gave you."
        className="slim"
      >
        <CashIn
          trip={trip}
          onCancel={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            toast(`${amount} is in the group wallet`);
          }}
        />
      </Dialog>
    </>
  );
};

const CashIn = ({
  trip,
  onCancel,
  onDone,
}: {
  trip: Trip;
  onCancel: () => void;
  onDone: () => void;
}) => {
  const { addCash } = useTrips();
  const { pending, error, run } = useAction();
  const [pin, setPin] = useState("");
  const [tried, setTried] = useState(false);
  const short = pin.length < 4;
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        showMistake();
        if (short) return;
        void run(
          () => addCash(trip.id, pin),
          "Nothing was taken from your wallet. Check your PIN and try again.",
        ).then((done) => {
          if (done) return onDone();
          setPin("");
          setTried(false);
        });
      }}
      className="mt-6 flex flex-col gap-6"
    >
      <FormAlert message={error} />
      <Field
        label="Transaction PIN"
        hint="The one you use to pay in the BRDRS app."
        error={tried && short ? "Enter your PIN, 4 to 6 digits" : undefined}
      >
        {(control) => <PinInput {...control} value={pin} onChange={setPin} />}
      </Field>
      <div className="o-foot">
        <Button type="submit" isLoading={pending}>
          Put it in
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};
