import type React from "react";
import styles from "./Select.module.css";

export type SelectSize = "sm" | "md";

export type SelectProps = Readonly<
  Omit<React.ComponentPropsWithRef<"select">, "size"> & {
    readonly size?: SelectSize;
    readonly invalid?: boolean;
  }
>;

/**
 * Tailored native `<select>` primitive backed by CSS Modules and design tokens.
 */
export const Select: React.FC<SelectProps> = ({
  size = "md",
  invalid = false,
  className,
  children,
  "aria-invalid": ariaInvalid,
  ...rest
}) => {
  const isInvalid =
    ariaInvalid !== undefined
      ? ariaInvalid !== false && ariaInvalid !== "false"
      : invalid;

  const classes = [
    styles.select,
    styles[size],
    isInvalid ? styles.invalid : undefined,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <select
      className={classes}
      aria-invalid={ariaInvalid ?? (invalid ? true : undefined)}
      {...rest}
    >
      {children}
    </select>
  );
};
