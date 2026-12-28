import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Link, useSearchParams, type LinkProps } from "react-router-dom";
import type { Mood } from "@/kit/Mascot";
import { SignInFrame } from "@/kit/SignIn";

/** The frame of the organizer sign-in and password pages. `?as=events` keeps the photo of the door they came through. */
export const PartnerAuthLayout = ({
  mood,
  children,
}: {
  mood?: Mood;
  children: ReactNode;
}) => {
  const [params] = useSearchParams();
  return (
    <SignInFrame
      door={params.get("as") === "events" ? "events" : "trips"}
      mood={mood}
    >
      {children}
    </SignInFrame>
  );
};

/** The small link back a step, above a partner sign-in page's heading. */
export const BackLink = ({ children, ...props }: LinkProps) => (
  <Link {...props} className="si-back">
    <ChevronLeft aria-hidden />
    {children}
  </Link>
);

export const AuthHeading = ({
  title,
  subtitle,
  className,
}: {
  title: string;
  subtitle: string;
  className?: string;
}) => (
  <div className={className}>
    <h1>{title}</h1>
    <p className="mt-3 text-[17px] text-(--soft)">{subtitle}</p>
  </div>
);
