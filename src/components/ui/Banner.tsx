import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { bannerClass, cx, STATUS_INK, TEXT_SIZE, type BannerPad, type StatusInk, type Tone } from "./tokens";

type BannerLook = { tone?: Tone; pad?: BannerPad; size?: "sm" | "xs"; radius?: "lg" | "md" };

export type AlertProps = BannerLook & {
  mode: "live" | "bare";
  role?: "alert" | "status" | "note";
  className?: string;
  show?: boolean;
  children?: ReactNode;
};

const TONE_ICON: Record<Tone, IconName> = {
  danger: "circle-alert",
  warning: "triangle-alert",
  success: "circle-check",
  accent: "info",
  neutral: "info",
};

const empty = (c: ReactNode) => c === undefined || c === null || c === false || c === "";

function Body({ tone, size, children }: { tone: Tone; size: "sm" | "xs"; children: ReactNode }) {
  return (
    <>
      <Icon name={TONE_ICON[tone]} size={16} className={size === "sm" ? "mt-0.5" : "mt-px"} />
      <span className="min-w-0 flex-1">{children}</span>
    </>
  );
}

export function Alert({ mode, role = "alert", tone, size = "sm", className, show = true, children }: AlertProps) {
  const t: Tone = tone ?? (role === "alert" ? "danger" : "success");
  const banner = bannerClass(t, size);
  if (mode === "bare") {
    if (empty(children)) return null;
    return (
      <p role={role} className={cx(className, banner)}>
        <Body tone={t} size={size}>
          {children}
        </Body>
      </p>
    );
  }
  const live = role === "alert" ? "assertive" : "polite";
  return (
    <div role={role} aria-live={live} className={className}>
      {show && !empty(children) && (
        <p className={banner}>
          <Body tone={t} size={size}>
            {children}
          </Body>
        </p>
      )}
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
