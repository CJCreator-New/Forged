import { createElement } from "react";
import { ICON_NODES, type IconName } from "./icon-nodes";
import { cx } from "./tokens";

export type { IconName };

export type IconProps = {
  name: IconName;
  size?: 14 | 16 | 18 | 20 | 24;
  className?: string;
};

export function Icon({ name, size = 18, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cx("shrink-0", className)}
    >
      {ICON_NODES[name].map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
}

export function Spinner({ size = 16, className }: { size?: IconProps["size"]; className?: string }) {
  return <Icon name="loader-circle" size={size} className={cx("animate-spin", className)} />;
}
