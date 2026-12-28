"use client";
import { Card, Page } from "./kit";
import { KitLink } from "./link";

export interface Screen {
  group: string;
  name: string;
  path: string;
  note?: string;
}

/** Development only: every screen in the portal, in one place, for reviewing. */
export function Screens({
  areas,
}: {
  areas: { name: string; screens: Screen[] }[];
}) {
  const total = areas.reduce((n, a) => n + a.screens.length, 0);
  return (
    <Page
      title="Every screen"
      intro={`${total} screens and states. Names, amounts and people are placeholders.`}
    >
      {areas
        .filter((a) => a.screens.length)
        .map((a) => (
          <Card key={a.name} title={a.name}>
            {[...new Set(a.screens.map((s) => s.group))].map((g) => (
              <div key={g} className="mt-5 first-of-type:mt-0">
                <h3 className="k-soft mb-3 font-semibold">{g}</h3>
                <div className="k-bar">
                  {a.screens
                    .filter((s) => s.group === g)
                    .map((s) => (
                      <KitLink
                        key={s.name + s.path}
                        to={s.path}
                        className="k-pill"
                      >
                        {s.name}
                      </KitLink>
                    ))}
                </div>
              </div>
            ))}
          </Card>
        ))}
    </Page>
  );
}
