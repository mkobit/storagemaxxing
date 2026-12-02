import type React from "react";
import styles from "./Input.module.css";

export type InputSize = "sm" | "md";

export type InputProps = Readonly<
  Omit<React.ComponentPropsWithRef<"input">, "size"> & {
    readonly size?: InputSize;
    readonly invalid?: boolean;
  }
>;

function isControlInvalid(
  ariaInvalid: React.AriaAttributes["aria-invalid"],
  invalid: boolean,
): boolean {
  if (ariaInvalid === undefined) {
    return invalid;
  }
  return ariaInvalid !== false && ariaInvalid !== "false";
}

/**
 * Tailored native `<input>` primitive backed by CSS Modules and design tokens.
 */
export const Input: React.FC<InputProps> = ({
  size = "md",
  invalid = false,
  type = "text",
  className,
  "aria-invalid": ariaInvalid,
  ...rest
}) => {
  const isInvalid = isControlInvalid(ariaInvalid, invalid);

  const classes = [
    styles.input,
    styles[size],
    isInvalid ? styles.invalid : undefined,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <input
      type={type}
      className={classes}
      aria-invalid={ariaInvalid ?? (invalid ? true : undefined)}
      {...rest}
    />
  );
};
