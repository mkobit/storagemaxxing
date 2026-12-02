import type React from "react";
import styles from "./Panel.module.css";

export type PanelVariant = "panel" | "raised" | "sunken" | "glass";
export type PanelPadding = "none" | "sm" | "md" | "lg";
export type PanelElement = "div" | "section" | "aside";

const PADDING_CLASS: Readonly<Record<PanelPadding, string>> = {
  none: styles.paddingNone,
  sm: styles.paddingSm,
  md: styles.paddingMd,
  lg: styles.paddingLg,
};

export type PanelProps = Readonly<
  React.ComponentPropsWithRef<"div"> & {
    readonly variant?: PanelVariant;
    readonly padding?: PanelPadding;
    readonly as?: PanelElement;
  }
>;

/**
 * Surface container primitive backed by CSS Modules and native surface/border/shadow tokens.
 */
export const Panel: React.FC<PanelProps> = ({
  variant = "panel",
  padding = "md",
  as: Component = "div",
  className,
  children,
  ...rest
}) => {
  const classes = [
    styles.panelBase,
    styles[variant],
    PADDING_CLASS[padding],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Component className={classes} {...rest}>
      {children}
    </Component>
  );
};
