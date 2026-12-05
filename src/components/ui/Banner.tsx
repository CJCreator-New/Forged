import type { ReactNode } from "react";
import { bannerClass, cx, STATUS_INK, TEXT_SIZE, type BannerPad, type BannerTone, type StatusInk } from "./tokens";

type BannerLook = { tone?: BannerTone; pad?: BannerPad; size?: "sm" | "xs"; radius?: "lg" | "md" };

export type AlertProps = BannerLook & {
  /**
   * "live": an always-mounted region that holds the banner only while there is a message
   *   (alert: daily-flow.tsx:419, week-flow.tsx:536, carousel-flow.tsx:422, settings-flow.tsx:470, voice-flow.tsx:216;
   *    status: week-flow.tsx:543).
   * "bare": the banner itself carries the role and is not rendered when empty
   *   (voice-flow.tsx:117, carousel-flow.tsx:701, perf-panel.tsx:443, post-card.tsx:395, result-card.tsx:645;
   *    status: voice-flow.tsx:225, carousel-flow.tsx:416, result-card.tsx:653, 666).
   */
  mode: "live" | "bare";
  role?: "alert" | "status";
  /** Live mode: classes on the region (voice-flow.tsx:216 "mt-3"). Bare mode: classes before the banner. */
  className?: string;
  /** Live mode only: render the banner even with children, e.g. week-flow.tsx:544 hides status while an error shows. */
  show?: boolean;
  children?: ReactNode;
};

const empty = (c: ReactNode) => c === undefined || c === null || c === false || c === "";

export function Alert({ mode, role = "alert", tone, pad = "p-3", size = "sm", radius = "lg", className, show = true, children }: AlertProps) {
  const t: BannerTone = tone ?? (role === "alert" ? "danger" : "success");
  const banner = bannerClass(t, pad, size, radius);
  if (mode === "bare") {
    if (empty(children)) return null;
    return (
      <p role={role} className={cx(className, banner)}>
        {children}
      </p>
    );
  }
  const live = role === "alert" ? "assertive" : "polite";
  return (
    <div role={role} aria-live={live} className={className}>
      {show && !empty(children) && <p className={banner}>{children}</p>}
    </div>
  );
}

export type StatusTextProps = {
  ink?: StatusInk;
  size?: "sm" | "xs";
  /** Spacing before the text classes, e.g. "mt-3" (carousel-flow.tsx:621). */
  className?: string;
  children?: ReactNode;
};

/** Plain role=status line, always mounted: carousel-flow.tsx:520, 621, 696, 708, 762, 799; week-flow.tsx:434; settings-flow.tsx:477, 881; perf-panel.tsx:448; post-card.tsx:400; result-card.tsx:660, 673. */
export function StatusText({ ink = "muted", size = "sm", className, children }: StatusTextProps) {
  return (
    <p role="status" className={cx(className, TEXT_SIZE[size], STATUS_INK[ink])}>
      {children}
    </p>
  );
}
