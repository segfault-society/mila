import { cn } from "@/lib/utils";
import { day, daysBetween, stamp, todayColombo } from "@/lib/format";
import type { Health, Run } from "@/lib/types";
import { Notice } from "@/components/notice";

/** Prices older than this many days are out of date (same rule as the Prices pill and the digest). */
export const STALE_DAYS = 4;

type Tone = "ok" | "warn" | "off";

function Pill({ label, value, tone, title }: { label: string; value: string; tone: Tone; title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex h-7 items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs whitespace-nowrap"
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          tone === "ok" && "bg-steady",
          tone === "warn" && "bg-rise",
          tone === "off" && "bg-muted-foreground/50",
        )}
      />
      <span className="text-muted-foreground">{label}:</span>
      <span className="font-medium text-foreground">{value}</span>
    </span>
  );
}

function failedSinceSuccess(h: Health | undefined): boolean {
  if (!h?.lastErrorAt) return false;
  return !h.lastSuccessAt || Date.parse(h.lastErrorAt) > Date.parse(h.lastSuccessAt);
}

export function Freshness({ health, run }: { health: Health[]; run: Run | null }) {
  const today = todayColombo();
  const cbsl = health.find((h) => h.source === "cbsl_prices");
  const meteo = health.find((h) => h.source === "open_meteo");

  const priceAge = cbsl?.lastDataDate ? daysBetween(cbsl.lastDataDate, today) : null;
  const priceTone: Tone = !cbsl?.lastDataDate
    ? "off"
    : failedSinceSuccess(cbsl) || (priceAge ?? 0) > STALE_DAYS
      ? "warn"
      : "ok";

  const rainTone: Tone = failedSinceSuccess(meteo) ? "warn" : !meteo?.lastSuccessAt ? "off" : "ok";
  const rainValue = meteo?.lastSuccessAt
    ? `updated ${stamp(meteo.lastSuccessAt)}`
    : meteo?.lastErrorAt
      ? "retrying"
      : "not connected yet";

  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Data freshness">
      <Pill
        label="Prices"
        value={cbsl?.lastDataDate ? `CBSL ${day(cbsl.lastDataDate)}` : "waiting"}
        tone={priceTone}
        title={
          failedSinceSuccess(cbsl)
            ? `Last CBSL fetch failed ${stamp(cbsl?.lastErrorAt)}; showing the last good report.`
            : cbsl?.lastSuccessAt
              ? `Checked ${stamp(cbsl.lastSuccessAt)} (Sri Lanka time)`
              : undefined
        }
      />
      <Pill
        label="Rain"
        value={rainValue}
        tone={rainTone}
        title={
          failedSinceSuccess(meteo)
            ? `Last weather fetch failed ${stamp(meteo?.lastErrorAt)} (Sri Lanka time)`
            : undefined
        }
      />
      <Pill
        label="Forecast"
        value={run ? (run.demo ? "DEMO (fake)" : `run ${stamp(run.createdAt)}`) : "not yet available"}
        tone={run ? (run.demo ? "warn" : "ok") : "off"}
        title={run && !run.demo ? `Model ${run.modelVersion}, prices up to ${day(run.dataDate)}` : undefined}
      />
    </div>
  );
}

/**
 * Says plainly when the newest CBSL report is old: since when, why (from the source's health record),
 * and that the forecasts shown are history once their week has passed. Renders nothing while prices are fresh.
 */
export function StaleNotice({ health, run, className }: { health: Health[]; run: Run | null; className?: string }) {
  if (run?.demo) return null;
  const today = todayColombo();
  const cbsl = health.find((h) => h.source === "cbsl_prices");
  const last = cbsl?.lastDataDate ?? run?.dataDate ?? null;
  if (!last || daysBetween(last, today) <= STALE_DAYS) return null;

  const failing = failedSinceSuccess(cbsl);
  const refused = failing && /^(401|403|429)\b/.test(cbsl?.lastError ?? "");
  const expired = run ? daysBetween(run.dataDate, today) > run.horizonDays : false;

  return (
    <Notice tone="warn" className={className}>
      <p className="font-medium">Prices are out of date. The newest Central Bank report Mila has is from {day(last)}.</p>
      <p className="mt-1 text-muted-foreground">
        {failing
          ? `Every check since then has failed${refused ? ": the Central Bank's site is refusing Mila's requests" : ""} (latest try ${stamp(cbsl?.lastErrorAt)}). `
          : "No newer report has been published since then. "}
        {expired
          ? "The forecasts here were for the week after that report, so read them as history, not advice. "
          : "The forecasts here are from that report. "}
        Mila makes no new forecasts until fresh prices arrive, and catches up by itself when they do.
      </p>
    </Notice>
  );
}
