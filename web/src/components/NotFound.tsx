import { Card } from "@/components/ui/card";
import { href } from "@/lib/route";

export function NotFound({ what = "page" }: { what?: string }) {
  return (
    <Card className="mx-auto max-w-md p-8 text-center">
      <h1 className="text-2xl font-extrabold">Not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">That {what} doesn't exist (or isn't in the published results).</p>
      <a href={href({ name: "home" })} className="mt-4 inline-block text-sm font-semibold rb-teal underline">Back to the latest event</a>
    </Card>
  );
}

export function Loading({ what = "players" }: { what?: string }) {
  return <p className="py-10 text-center text-sm text-muted-foreground">Loading {what}…</p>;
}
