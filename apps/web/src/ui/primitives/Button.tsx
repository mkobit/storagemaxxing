import type React from "react";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export type ButtonProps = Readonly<
  React.ComponentPropsWithRef<"button"> & {
    readonly variant?: ButtonVariant;
    readonly size?: ButtonSize;
    readonly active?: boolean;
  }
>;

/**
 * Tailored action and toggle button primitive backed by CSS Modules and native CSS tokens.
 */
export const Button: React.FC<ButtonProps> = ({
  variant = "secondary",
  size = "md",
  active,
  type = "button",
  className,
  children,
  "aria-pressed": ariaPressed,
  ...rest
}) => {
  const classes = [
    styles.button,
    styles[variant],
    styles[size],
    active ? styles.active : undefined,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      aria-pressed={ariaPressed ?? active}
      {...rest}
    >
      {children}
    </button>
  );
};
