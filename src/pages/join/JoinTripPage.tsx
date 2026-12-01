import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CircleCheck, Link2Off, Loader2, Send } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { firstName, formatDateRange, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ApiError, errorMessage } from "@/services/api/client";
import {
  invitesService,
  type InvitePreview,
  type JoinResult,
} from "@/services/invites";
import { useAuth } from "@/stores/auth-context";
import { AuthCard } from "../auth/AuthCard";

type PreviewState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "failed"; message: string }
  | { status: "ready"; invite: InvitePreview };

/**
 * Where an invite link lands: what the trip is, and a way to join it. Anyone
 * can see it; joining asks them to sign in first.
 */
export const JoinTripPage = () => {
  const { code = "" } = useParams();
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    invitesService.preview(code).then(
      (invite) => current && setPreview({ status: "ready", invite }),
      (error) => {
        if (!current) return;
        setPreview(
          error instanceof ApiError && [400, 404].includes(error.status)
            ? { status: "missing" }
            : {
                status: "failed",
                message: errorMessage(
                  error,
                  "We couldn't open this invite. Try again.",
                ),
              },
        );
      },
    );
    return () => {
      current = false;
    };
  }, [code, attempt]);

  const retry = useCallback(() => {
    setPreview({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  if (preview.status === "loading") {
    return (
      <Shell>
        <p
          role="status"
          className="flex items-center justify-center gap-2.5 py-16 text-sm text-slate-500"
        >
          <Loader2 aria-hidden className="size-5 animate-spin" />
          Opening the invite…
        </p>
      </Shell>
    );
  }
  if (preview.status === "missing") {
    return (
      <Shell>
        <Message
          icon={Link2Off}
          title="This invite doesn't work"
          text="The link may be mistyped, or the trip may have been cancelled. Ask whoever sent it for a new one."
        />
      </Shell>
    );
  }
  if (preview.status === "failed") {
    return (
      <Shell>
        <Message
          icon={Link2Off}
          title="Something went wrong"
          text={preview.message}
        >
          <Button variant="outline" onClick={retry}>
            Try again
          </Button>
        </Message>
      </Shell>
    );
  }
  return <InviteCard code={code} invite={preview.invite} />;
};

/** The page around the card, for the states that come before it. */
const Shell = ({ children }: { children: ReactNode }) => (
  <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
    <div className="w-full max-w-md rounded-2xl border border-slate-100 bg-white p-6 shadow-lg sm:p-10">
      {children}
    </div>
  </main>
);

const Message = ({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: typeof Link2Off;
  title: string;
  text: string;
  children?: ReactNode;
}) => (
  <div className="flex flex-col items-center gap-3 py-6 text-center">
    <span className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
      <Icon className="size-5" />
    </span>
    <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
    <p className="max-w-sm text-sm text-pretty text-slate-500">{text}</p>
    {children}
  </div>
);

const InviteCard = ({
  code,
  invite,
}: {
  code: string;
  invite: InvitePreview;
}) => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { pending, error, run } = useAction();
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<JoinResult | null>(null);
  const organizer = firstName(invite.organizer) || "The organizer";

  const join = async () => {
    const answer: { result?: JoinResult } = {};
    const done = await run(async () => {
      answer.result = await invitesService.join(code, message.trim());
    }, "We couldn't add you to the trip. Try again.");
    const outcome = answer.result;
    if (!done || !outcome) return;
    if (outcome.status === "member" && outcome.manages) {
      navigate(`/trips/${outcome.tripId}`, { replace: true });
      return;
    }
    setResult(outcome);
  };

  const details = [
    {
      label: "When",
      value: formatDateRange(invite.startDate, invite.endDate),
    },
    { label: "Organized by", value: invite.organizer },
    invite.budgetPerPerson > 0 && {
      label: "Budget",
      value: `${formatMoney(invite.budgetPerPerson, invite.currency)} per person`,
    },
  ].filter((row): row is { label: string; value: string } => !!row);

  const subtitle = invite.destination
    ? `You're invited to a trip to ${invite.destination}`
    : "You're invited to a trip";

  if (result) {
    return (
      <AuthCard title={invite.name} subtitle={subtitle}>
        {result.status === "requested" ? (
          <Message
            icon={Send}
            title="Request sent"
            text={`${organizer} has been asked to let you in. You'll get a notification in the BRDRS app when they do.`}
          />
        ) : (
          <Message
            icon={CircleCheck}
            title="You're on the trip"
            text="Open the BRDRS app to say whether you're going and to pay your share."
          />
        )}
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={invite.name}
      subtitle={subtitle}
      footer={
        user ? (
          <>
            Signed in as {user.email}.{" "}
            <Link
              to="/trips"
              className="font-medium text-blue-600 hover:underline"
            >
              Go to my trips
            </Link>
          </>
        ) : (
          "No account yet? Sign up in the BRDRS app, then open this link again."
        )
      }
    >
      {invite.coverImageUrl && (
        <img
          src={invite.coverImageUrl}
          alt=""
          className="aspect-video w-full rounded-xl object-cover outline-1 -outline-offset-1 outline-black/10"
        />
      )}

      <dl className="flex flex-col gap-2.5 text-sm">
        {details.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className="text-slate-500">{row.label}</dt>
            <dd className="text-right text-slate-900">{row.value}</dd>
          </div>
        ))}
      </dl>

      {invite.note && (
        <p className="whitespace-pre-line rounded-lg bg-slate-50 px-3.5 py-3 text-sm text-pretty text-slate-700">
          {invite.note}
        </p>
      )}

      <FormAlert message={error} />

      {user ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
          className="flex flex-col gap-4"
        >
          {invite.requiresApproval && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="join-message" className="text-sm text-slate-700">
                Message to {organizer} (optional)
              </label>
              <textarea
                id="join-message"
                rows={3}
                maxLength={300}
                placeholder="Hi! Ada told me about the trip."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className={cn(inputClass, "h-auto resize-none py-2.5")}
              />
              <p className="text-xs text-slate-500">
                {organizer} approves everyone who joins this trip.
              </p>
            </div>
          )}
          <Button type="submit" size="lg" isLoading={pending}>
            {invite.requiresApproval ? "Ask to join" : "Join trip"}
          </Button>
        </form>
      ) : (
        <Button
          size="lg"
          className="w-full"
          onClick={() => {
            const state: AuthLocationState = { from: location };
            navigate("/login", { state });
          }}
        >
          Sign in to join
        </Button>
      )}
    </AuthCard>
  );
};
