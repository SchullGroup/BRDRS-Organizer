import { useRouteError } from "react-router-dom";
import { Btn, Outcome } from "@/kit/kit";

/** Shown when a page crashes or can't be fetched, which also happens to open tabs right after a release. */
export const Broken = () => {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <div className="k-canvas grid min-h-dvh place-items-center px-4 py-16">
      <Outcome
        mood="oops"
        title="This page didn’t open"
        actions={
          <>
            <Btn onClick={() => location.reload()}>Try again</Btn>
            <Btn kind="soft" onClick={() => location.assign("/")}>
              Start again
            </Btn>
          </>
        }
      >
        Anything you saved is safe. Reload the page, and if it happens again,
        tell us what you were doing.
      </Outcome>
    </div>
  );
};
