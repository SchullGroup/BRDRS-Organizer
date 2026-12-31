/* Announcements, networking and the survey. Each one asks the backend, or changes the sample in the demo. */
import { useEffect, useState } from "react";
import { LIVE } from "@/config/env";
import { api } from "@/services/api/client";
import { soon } from "../live/soon";
import { save } from "../store";
import type { Ev, Networking, News, PageId, Survey } from "../types";

/** Shows or hides one page of the event page, there and then. Whatever else is waiting to be published still waits. */
export const switchPage = (at: string, page: PageId, on: boolean) =>
  api.put(`${at}/page/pages/${page}`, { on });

/* ---------- Announcements ---------- */
/** `was` is null for a new one. Its state says whether to keep it, send it later or send it now. */
export const writeNews = (e: Ev, was: News | null, n: News) =>
  save(
    e.id,
    (at) => {
      const { title, body, kind, to, by, place } = n;
      const words = {
        ...{ title, body, kind, to, by, place },
        at: n.state === "sent" ? null : n.at,
        draft: n.state === "draft",
      };
      return was
        ? api.put(`${at}/news/${was.id}`, words)
        : api.post(`${at}/news`, words);
    },
    (x) => ({
      news: was ? x.news.map((o) => (o.id === n.id ? n : o)) : [n, ...x.news],
    }),
  );
/** A draft is deleted. One that's scheduled goes back to being a draft. */
export const dropNews = (e: Ev, n: News) =>
  save(
    e.id,
    (at) => api.delete(`${at}/news/${n.id}`),
    (x) => ({
      news:
        n.state === "draft"
          ? x.news.filter((o) => o.id !== n.id)
          : x.news.map((o) =>
              o.id === n.id ? { ...o, state: "draft", at: null } : o,
            ),
    }),
  );
/** Asks how a real one is getting on until it has all gone. */
export function useSending(e: Ev) {
  const going = e.news.some((n) => n.sending);
  useEffect(() => {
    if (!going) return;
    const t = setInterval(() => void save(e.id, async () => {}, {}), 3000);
    return () => clearInterval(t);
  }, [going, e.id]);
}

export interface Reach {
  people: number;
  /** The ones with a BRDRS account, and with a phone number. */
  app: number;
  phone: number;
}
/** How many people a group is, as the backend counts them. Null until it has answered, and on the samples. */
export function useReach(e: Ev, to: string) {
  const [found, setFound] = useState<{ to: string; reach: Reach } | null>(null);
  useEffect(() => {
    if (!LIVE) return;
    let here = true;
    api
      .get<Reach>(`/organiser/events/${e.id}/news/reach`, { query: { to } })
      .then(
        (reach) => here && setFound({ to, reach }),
        () => {},
      );
    return () => {
      here = false;
    };
  }, [e.id, to]);
  return found?.to === to ? found.reach : null;
}

/* ---------- Networking ---------- */
const sent = ({
  on,
  requests,
  messages,
  scan,
  places,
  slot,
  ...n
}: Networking) => ({
  networking: { on, requests, messages, scan, places, slot, tiers: n.tiers },
});
export const setNetworking = (e: Ev, change: Partial<Networking>) => {
  const networking = { ...e.networking, ...change };
  return soon(e.id, "networking", (at) => api.patch(at, sent(networking)), {
    networking,
  });
};
export const turnNetworking = (e: Ev, on: boolean) =>
  save(
    e.id,
    async (at) => {
      await api.patch(at, sent({ ...e.networking, on }));
      await switchPage(at, "meet", on);
    },
    (x) => {
      const off = on
        ? x.page.saved.off.filter((p) => p !== "meet")
        : [...new Set([...x.page.saved.off, "meet" as const])];
      return {
        networking: { ...x.networking, on },
        page: { ...x.page, saved: { ...x.page.saved, off } },
      };
    },
  );

/* ---------- Survey ---------- */
export const saveSurvey = (e: Ev, { on, after, questions }: Survey) =>
  save(
    e.id,
    async (at) => {
      await api.patch(at, { survey: { on, after, questions } });
      // The link they're sent opens the event page's own survey page.
      if (on === e.page.saved.off.includes("survey"))
        await switchPage(at, "survey", on);
    },
    (x) => ({ survey: { ...x.survey, on, after, questions } }),
  );
export const allAnswers = (e: Ev) =>
  api.get<NonNullable<Survey["answers"]>>(`/organiser/events/${e.id}/survey`);
