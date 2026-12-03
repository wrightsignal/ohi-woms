import { Card, CardContent } from "@/components/ui/card";

/** Placeholder for sections scheduled in a later build phase. */
export function ComingSoon({ phase, items }: { phase: string; items: string[] }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 text-sm">
        <p className="font-medium">Coming in {phase}</p>
        <ul className="list-disc pl-5 text-muted-foreground">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
