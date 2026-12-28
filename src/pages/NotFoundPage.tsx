import { useNavigate } from "react-router-dom";
import { PageMessage } from "@/components/PageMessage";
import { Button } from "@/components/ui/Button";
import { Btn } from "@/kit/kit";
import { ThemeButton } from "@/kit/ThemeButton";

export const NotFound = () => {
  const navigate = useNavigate();
  return (
    <div className="k-canvas flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-6 py-5">
        <img src="/brand/brdrs.png" alt="BRDRS" className="brand-img" />
        <ThemeButton />
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-16">
        <PageMessage
          mood="lost"
          title="We can’t find that page"
          text="The address may be mistyped, or the page may have moved."
          action={
            <>
              <Btn to="/trips">Go to my trips</Btn>
              <Button variant="outline" onClick={() => navigate(-1)}>
                Go back
              </Button>
            </>
          }
        />
      </main>
    </div>
  );
};
