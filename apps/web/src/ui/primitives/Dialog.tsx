import type React from "react";
import { useEffect, useId, useRef } from "react";
import { IconButton } from "./IconButton";
import styles from "./Dialog.module.css";

export type DialogSize = "sm" | "md" | "lg";
export type DialogClosedBy = "any" | "closerequest" | "none";

export type DialogProps = Readonly<
  Omit<React.ComponentPropsWithRef<"dialog">, "open" | "title" | "onClose"> & {
    readonly open: boolean;
    readonly onClose: () => void;
    readonly title: React.ReactNode;
    readonly size?: DialogSize;
    readonly closedBy?: DialogClosedBy;
    readonly closeLabel?: string;
  }
>;

const CloseIcon = () => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
  >
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

function isPointerOutsideRect(
  event: PointerEvent,
  dialog: HTMLDialogElement,
): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Tailored modal dialog primitive built on the native `<dialog>` element (`showModal()` / `close()`).
 */
export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  title,
  size = "md",
  closedBy = "any",
  closeLabel = "Close dialog",
  className,
  children,
  ref,
  ...rest
}) => {
  const internalRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const setDialogRef = (node: HTMLDialogElement | null) => {
    Reflect.set(internalRef, "current", node);
    if (typeof ref === "function") {
      ref(node);
    } else if (ref) {
      Reflect.set(ref, "current", node);
    }
  };

  useEffect(() => {
    const dialog = internalRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = internalRef.current;
    if (!dialog) return;

    const handleClose = () => {
      Reflect.set(dialog, "returnValue", "");
      onClose();
    };

    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
    };
  }, [onClose]);

  useEffect(() => {
    const dialog = internalRef.current;
    if (!dialog || closedBy !== "any") return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const handlePointerDown = (downEvent: PointerEvent) => {
      if (!isPointerOutsideRect(downEvent, dialog)) return;
      dialog.addEventListener(
        "pointerup",
        (upEvent: PointerEvent) => {
          if (isPointerOutsideRect(upEvent, dialog)) {
            dialog.close();
          }
        },
        { once: true },
      );
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [closedBy]);

  const handleCloseClick = () => {
    const dialog = internalRef.current;
    if (dialog?.open) {
      dialog.close();
      return;
    }
    onClose();
  };

  const classes = [styles.dialog, styles[size], className]
    .filter(Boolean)
    .join(" ");

  const closedByAttribute: Record<string, string> = {
    closedby: closedBy,
  };

  return (
    <dialog
      ref={setDialogRef}
      className={classes}
      aria-labelledby={titleId}
      {...closedByAttribute}
      {...rest}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <IconButton
          variant="ghost"
          size="sm"
          aria-label={closeLabel}
          onClick={handleCloseClick}
        >
          <CloseIcon />
        </IconButton>
      </div>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
};
