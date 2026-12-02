import React, { useState } from "react";
import { Button } from "../primitives/Button";
import { CreateSpaceDialog } from "./CreateSpaceDialog";

export interface CreateSpaceFormPanelProps {
  readonly defaultOpen?: boolean;
}

export const CreateSpaceFormPanel: React.FC<CreateSpaceFormPanelProps> = ({
  defaultOpen = false,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <>
      <Button
        size="sm"
        data-testid="create-space-open"
        onClick={() => setIsOpen(true)}
      >
        + New space
      </Button>
      <CreateSpaceDialog isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
};
