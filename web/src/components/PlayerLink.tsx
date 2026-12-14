import { useContext } from "react";
import { href } from "@/lib/route";
import { EventContext } from "@/lib/eventContext";
import { cn } from "@/lib/utils";

/** A player's name linked to their page (inside an event: their page for that event); plain text when
 *  they have no page. stopPropagation so a click inside a clickable deck tile or standings row goes to
 *  the player instead of opening the deck or the row. */
export function PlayerLink({ name, slug, className }: { name: string; slug: string | null | undefined; className?: string }) {
  const eventSlug = useContext(EventContext);
  if (!slug) return <span className={className}>{name}</span>;
  return (
    <a
      href={eventSlug ? href({ name: "eventPlayer", slug: eventSlug, player: slug }) : href({ name: "player", slug })}
      onClick={(e) => e.stopPropagation()}
      className={cn("underline-offset-2 hover:underline", className)}
    >
      {name}
    </a>
  );
}
