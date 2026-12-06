import type { ReactNode } from "react";
import { bannerClass, cx, STATUS_INK, TEXT_SIZE, type BannerPad, type BannerTone, type StatusInk } from "./tokens";

type BannerLook = { tone?: BannerTone; pad?: BannerPad; size?: "sm" | "xs"; radius?: "lg" | "md" };

export type AlertProps = BannerLook & {
  mode: "live" | "bare";
  role?: "alert" | "status" | "note";
  className?: string;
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
  className?: string;
  children?: ReactNode;
};

export function StatusText({ ink = "muted", size = "sm", className, children }: StatusTextProps) {
  return (
    <p role="status" className={cx(className, TEXT_SIZE[size], STATUS_INK[ink])}>
      {children}
    </p>
  );
}
