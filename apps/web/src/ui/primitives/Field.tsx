import React, { useId } from "react";
import styles from "./Field.module.css";

export type FieldControlProps = Readonly<{
  readonly id: string;
  readonly "aria-describedby"?: string;
  readonly "aria-invalid"?: true;
}>;

type ChildControlProps = Readonly<{
  readonly id?: string;
  readonly "aria-describedby"?: string;
  readonly "aria-invalid"?: boolean | "true" | "false";
}>;

export type FieldProps = Readonly<{
  readonly label: React.ReactNode;
  readonly htmlFor?: string;
  readonly hint?: React.ReactNode;
  readonly error?: React.ReactNode;
  readonly required?: boolean;
  readonly className?: string;
  readonly children:
    React.ReactNode | ((controlProps: FieldControlProps) => React.ReactNode);
}>;

function isPresent(value: React.ReactNode): boolean {
  return value !== undefined && value !== null && value !== false;
}

function mergeDescribedBy(
  existing: string | undefined,
  generated: string | undefined,
): string | undefined {
  const tokens = [existing, generated].filter(Boolean).join(" ").trim();
  return tokens.length > 0 ? tokens : undefined;
}

function buildDescribedBy(
  hint: React.ReactNode,
  hintId: string,
  error: React.ReactNode,
  errorId: string,
): string | undefined {
  const ids = [
    isPresent(hint) ? hintId : undefined,
    isPresent(error) ? errorId : undefined,
  ].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

function renderFieldControl(
  children: FieldProps["children"],
  controlProps: FieldControlProps,
): React.ReactNode {
  if (typeof children === "function") {
    return children(controlProps);
  }
  if (!React.isValidElement<ChildControlProps>(children)) {
    return children;
  }
  const childProps = children.props;
  const mergedDescribedBy = mergeDescribedBy(
    childProps["aria-describedby"],
    controlProps["aria-describedby"],
  );
  const invalidProp =
    childProps["aria-invalid"] === undefined && controlProps["aria-invalid"]
      ? { "aria-invalid": true as const }
      : {};

  return React.cloneElement(children, {
    id: childProps.id ?? controlProps.id,
    ...(mergedDescribedBy ? { "aria-describedby": mergedDescribedBy } : {}),
    ...invalidProp,
  });
}

/**
 * Accessible form field wrapper pairing a `<label>`, optional hint, and optional error message
 * with `htmlFor`, `aria-describedby`, and `aria-invalid` wiring.
 */
export const Field: React.FC<FieldProps> = ({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  className,
  children,
}) => {
  const generatedId = useId();
  const controlId = htmlFor ?? `${generatedId}-control`;
  const hintId = `${generatedId}-hint`;
  const errorId = `${generatedId}-error`;
  const hasError = isPresent(error);
  const describedBy = buildDescribedBy(hint, hintId, error, errorId);

  const controlProps: FieldControlProps = {
    id: controlId,
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    ...(hasError ? { "aria-invalid": true } : {}),
  };

  const classes = [styles.field, className].filter(Boolean).join(" ");

  return (
    <div className={classes}>
      <label htmlFor={controlId} className={styles.label}>
        <span>{label}</span>
        {required ? (
          <span className={styles.required} aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {renderFieldControl(children, controlProps)}
      {isPresent(hint) ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {hasError ? (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
};
