import { createContext } from "react";

/** Shows the suggestion for each system. The app shell supplies the view. */
export const CompareRequestContext = createContext<() => void>(() => undefined);
