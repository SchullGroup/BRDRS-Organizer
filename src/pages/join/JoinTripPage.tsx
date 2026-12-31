import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import {
  firstName,
  formatDateRange,
  formatMoney,
  formatShortDate,
} from "@/components/format";
import { LIVE } from "@/config/env";
import { textLinkClass } from "@/components/ui/link-styles";
import { Lines, Loading, Outcome } from "@/kit/kit";
import { Mascot } from "@/kit/Mascot";
import { cn } from "@/lib/utils";
import { ApiError, errorMessage } from "@/services/api/client";
import {
  invitesService,
  type InvitePreview,
  type JoinResult,
} from "@/services/invites";
import { useAuth } from "@/stores/auth-context";
import { TripPhoto } from "../trips/TripPhoto";

type PreviewState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ended"; message: string }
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
            : error instanceof ApiError && error.status === 410
              ? { status: "ended", message: error.message }
              : {
                  status: "failed",
                  message: errorMessage(
                    error,
                    "We couldn’t open this invite. Try again.",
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
        <Loading>Opening your invite</Loading>
      </Shell>
    );
  }
  if (preview.status === "missing") {
    return (
      <Shell>
        <Outcome mood="lost" title="This invite doesn’t work">
          The link may have a typo in it, or the trip may have been cancelled.
          Ask whoever sent it for a new one.
        </Outcome>
      </Shell>
    );
  }
  if (preview.status === "ended") {
    return (
      <Shell>
        <Outcome mood="lost" title="This invite has ended">
          {preview.message}
        </Outcome>
      </Shell>
    );
  }
  if (preview.status === "failed") {
    return (
      <Shell>
        <Outcome
          mood="oops"
          title="We couldn’t open your invite"
          actions={<Button onClick={retry}>Try again</Button>}
        >
          {preview.message}
        </Outcome>
      </Shell>
    );
  }
  return <Invite code={code} invite={preview.invite} />;
};

const Logo = ({ className }: { className?: string }) => (
  <img
    src="/brand/brdrs.png"
    alt="BRDRS"
    className={cn("h-13 w-auto", className)}
  />
);

/** The page for the states that come before the invite. */
const Shell = ({ children }: { children: ReactNode }) => (
  <main className="k-canvas flex min-h-dvh flex-col p-6 sm:p-10">
    <Logo className="brand-img self-start" />
    <div className="m-auto w-full">{children}</div>
  </main>
);

const Invite = ({ code, invite }: { code: string; invite: InvitePreview }) => {
  const [result, setResult] = useState<JoinResult | null>(null);
  const organizer = firstName(invite.organizer) || "The organiser";
  const place = [
    invite.destination,
    invite.startDate && formatDateRange(invite.startDate, invite.endDate),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="k-canvas grid min-h-dvh lg:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)]">
      <header className="relative isolate flex min-h-[min(58dvh,480px)] flex-col justify-between overflow-hidden rounded-b-[34px] p-6 text-[#fff] sm:p-9 lg:sticky lg:top-3.5 lg:m-3.5 lg:mr-0 lg:h-[calc(100dvh-28px)] lg:rounded-[36px]">
        <TripPhoto
          trip={{ coverImageUrl: invite.coverImageUrl ?? undefined }}
          className="absolute inset-0 -z-20 size-full"
        />
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/25 to-black/45"
        />
        <Logo className="self-start" />
        <div>
          <h1 className="text-[clamp(42px,6vw,92px)] leading-[0.96] font-extrabold tracking-[-0.055em] text-balance wrap-anywhere">
            {invite.name}
          </h1>
          {place && (
            <p className="mt-4 text-[clamp(17px,1.4vw,20px)]">{place}</p>
          )}
        </div>
      </header>

      <div className="flex min-w-0 p-6 py-10 sm:p-10">
        <div className="m-auto w-full max-w-[470px]">
          {result ? (
            <Joined result={result} organizer={organizer} />
          ) : (
            <AskToJoin
              code={code}
              invite={invite}
              organizer={organizer}
              onJoined={setResult}
            />
          )}
        </div>
      </div>
    </main>
  );
};

const headingClass =
  "text-[clamp(32px,3.2vw,46px)] leading-[1.05] font-extrabold tracking-[-0.045em] text-balance";

const Joined = ({
  result,
  organizer,
}: {
  result: JoinResult;
  organizer: string;
}) => {
  const asked = result.status === "requested";
  return (
    <div role="status">
      <div className="mb-4 -ml-3">
        <Mascot mood={asked ? "waiting" : "happy"} size={170} />
      </div>
      <h2 className={headingClass}>
        {asked ? `We’ve asked ${organizer}` : "You’re on the trip"}
      </h2>
      <p className="mt-4 text-[17px] text-(--soft)">
        {asked
          ? "You’ll get a notification in the BRDRS app when they say yes."
          : "Now open the BRDRS app to say whether you’re going, and to pay your share."}
      </p>
    </div>
  );
};

const AskToJoin = ({
  code,
  invite,
  organizer,
  onJoined,
}: {
  code: string;
  invite: InvitePreview;
  organizer: string;
  onJoined: (result: JoinResult) => void;
}) => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { pending, error, run } = useAction();
  const [message, setMessage] = useState("");
  const [answers, setAnswers] = useState(invite.questions.map(() => ""));
  const asks = invite.requiresApproval && !invite.joined;

  const join = async () => {
    const answer: { result?: JoinResult } = {};
    const done = await run(async () => {
      answer.result = await invitesService.join(
        code,
        message.trim(),
        answers.map((a) => a.trim()),
      );
    }, "We couldn’t add you to the trip. Try again.");
    const outcome = answer.result;
    if (!done || !outcome) return;
    if (outcome.status === "member" && outcome.manages) {
      navigate(`/trips/${outcome.tripId}`, { replace: true });
      return;
    }
    onJoined(outcome);
  };

  return (
    <>
      <h2 className={headingClass}>
        {invite.helps
          ? `Will you help ${organizer} run this trip?`
          : "You’re invited"}
      </h2>
      {invite.helps && (
        <p className="mt-4 text-[17px] text-pretty text-(--soft)">
          Say yes and it opens here, with the parts {organizer} has given you.
          You also have a place on the trip.
        </p>
      )}
      {invite.note && (
        <p className="mt-4 text-[17px] text-pretty whitespace-pre-line text-(--soft)">
          {invite.note}
        </p>
      )}

      <div className="mt-7">
        <Lines
          rows={[
            { label: "Organised by", value: invite.organizer },
            {
              label: "When",
              value: invite.startDate
                ? formatDateRange(invite.startDate, invite.endDate)
                : "No dates yet",
            },
            ...(invite.budgetPerPerson > 0
              ? [
                  {
                    label: "Each person pays",
                    value: formatMoney(invite.budgetPerPerson, invite.currency),
                  },
                ]
              : []),
            ...(invite.deposit
              ? [
                  {
                    label: "To hold a place",
                    value: `${formatMoney(invite.deposit.amount, invite.currency)}${invite.deposit.due ? ` by ${formatShortDate(invite.deposit.due)}` : ""}`,
                  },
                ]
              : []),
          ]}
        />
      </div>

      <div className="mt-8 grid gap-6">
        <FormAlert message={error} />
        {invite.full && !invite.joined ? (
          <p className="font-semibold">
            This trip is full. Ask {organizer} if there’s room for one more.
          </p>
        ) : user ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void join();
            }}
            className="grid grid-cols-1 gap-6"
          >
            {asks &&
              invite.questions.map((question, i) => (
                <Field key={question} label={question}>
                  {(control) => (
                    <input
                      {...control}
                      maxLength={300}
                      value={answers[i]}
                      onChange={(e) =>
                        setAnswers(
                          answers.map((a, n) => (n === i ? e.target.value : a)),
                        )
                      }
                      className={inputClass}
                    />
                  )}
                </Field>
              ))}
            {asks && (
              <Field
                label={`A message for ${organizer} (optional)`}
                hint={`${organizer} says yes or no to everyone who asks.`}
              >
                {(control) => (
                  <textarea
                    {...control}
                    rows={3}
                    maxLength={300}
                    placeholder="Hi, it’s me from Tuesday netball."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className={inputClass}
                  />
                )}
              </Field>
            )}
            <Button type="submit" size="lg" isLoading={pending}>
              {asks
                ? "Ask to join"
                : invite.helps
                  ? "Yes, I’ll help"
                  : "Join the trip"}
            </Button>
          </form>
        ) : (
          <Button
            size="lg"
            onClick={() => {
              const state: AuthLocationState = { from: location };
              navigate("/login", { state });
            }}
          >
            Sign in to join
          </Button>
        )}
        <p className="text-[15px] text-(--soft)">
          {user ? (
            <>
              You’re signed in as {user.email}.{" "}
              <Link to="/trips" className={textLinkClass}>
                Go to my trips
              </Link>
            </>
          ) : (
            <>
              {LIVE
                ? "New to BRDRS? You can make an account on the next page."
                : "New to BRDRS? Sign up in the app first, then open this link again."}
            </>
          )}
        </p>
      </div>
    </>
  );
};
