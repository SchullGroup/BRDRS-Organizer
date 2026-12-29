import { useSearchParams } from "react-router-dom";
import { Btn, Empty } from "@/kit/kit";
import { eventPath } from "@/config/navigation";
import { many, useTitle } from "../lib";
import { useEv } from "../parts/useEv";
import { BATCHES, SIZES, wearers } from "./badge";
import { BadgeCard } from "./BadgeCard";

/** The sheets themselves, ready for the browser's print dialog. */
export function BadgeSheet() {
  const e = useEv();
  useTitle(`Print badges, ${e.name}`);
  const [params] = useSearchParams();
  const asked = (params.get("for") ?? "guests,people,team").split(",");
  const all = wearers(
    e,
    BATCHES.map((b) => b.id).filter((id) => asked.includes(id)),
  );
  const b = e.badge;
  const size = SIZES[b.size];
  const pages = Array.from(
    { length: Math.ceil(all.length / size.page) },
    (_, i) => all.slice(i * size.page, (i + 1) * size.page),
  );
  const back = b.back !== "blank" && b.size === "a6";
  return (
    <main className="bg-sheets" data-size={b.size}>
      <style>{`@page{size:${size.sheet};margin:0}`}</style>
      <header>
        <div>
          <h1>{many(all.length, "badge")}</h1>
          {all.length > 0 && (
            <span>
              {many(pages.length * (back ? 2 : 1), "page")}. Print at 100%,{" "}
              {back ? "both sides, flipped on the long edge" : "one side"}.
            </span>
          )}
        </div>
        <div className="k-acts">
          <Btn kind="soft" to={eventPath(e.id, "badges")}>
            Back to the design
          </Btn>
          <Btn disabled={!all.length} onClick={() => print()}>
            Print
          </Btn>
        </div>
      </header>
      {!all.length && (
        <Empty
          title="No badges to print"
          actions={<Btn to={eventPath(e.id, "badges")}>Back to the design</Btn>}
        >
          Choose who they’re for first.
        </Empty>
      )}
      {pages.map((page, i) => (
        <div key={i} className="pair">
          <section>
            {page.map((w) => (
              <BadgeCard key={w.id} e={e} b={b} who={w} />
            ))}
          </section>
          {/* Backs run right to left, so each one lands behind its own front. */}
          {back && (
            <section data-back="">
              {page.map((w) => (
                <BadgeCard key={w.id} e={e} b={b} who={w} side="back" />
              ))}
            </section>
          )}
        </div>
      ))}
    </main>
  );
}
