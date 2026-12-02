import type React from "react";
import styles from "./IconButton.module.css";

export type IconButtonVariant = "secondary" | "ghost" | "primary";
export type IconButtonSize = "sm" | "md";

export type IconButtonProps = Readonly<
  Omit<React.ComponentPropsWithRef<"button">, "aria-label"> & {
    readonly "aria-label": string;
    readonly variant?: IconButtonVariant;
    readonly size?: IconButtonSize;
  }
>;

/**
 * Accessible icon-only button primitive requiring an explicit `aria-label`.
 */
export const IconButton: React.FC<IconButtonProps> = ({
  variant = "secondary",
  size = "md",
  type = "button",
  className,
  children,
  ...rest
}) => {
  const classes = [styles.iconButton, styles[variant], styles[size], className]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
};
