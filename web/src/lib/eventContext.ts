import { createContext } from "react";

/** The event being viewed: inside it, player names link to that player's page for this event. */
export const EventContext = createContext<string | null>(null);
