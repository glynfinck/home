import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MAX_HIGHLIGHTS, type Highlight } from "@/lib/highlights";

/**
 * A paper's or an experience record's headline numbers: label, the figure as
 * it should read, and whether it is the one that went against him (drawn in
 * amber).
 */
export function HighlightsField({
  value,
  onChange,
}: {
  value: Highlight[];
  onChange: (value: Highlight[]) => void;
}) {
  function update(index: number, patch: Partial<Highlight>) {
    onChange(value.map((h, i) => (i === index ? { ...h, ...patch } : h)));
  }

  return (
    <div className="grid gap-2">
      {value.map((highlight, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <Input
            aria-label={`Label of number ${i + 1}`}
            value={highlight.label}
            placeholder="Break-even fee"
            className="w-full sm:flex-1"
            onChange={(e) => update(i, { label: e.target.value })}
          />
          <Input
            aria-label={`Number ${i + 1}`}
            value={highlight.value}
            placeholder="14.3 bps"
            className="flex-1 font-mono sm:w-32 sm:flex-none"
            onChange={(e) => update(i, { value: e.target.value })}
          />
          <Select
            value={highlight.tone}
            onValueChange={(tone) =>
              update(i, { tone: tone as Highlight["tone"] })
            }
          >
            <SelectTrigger className="w-32" aria-label={`Tone of number ${i + 1}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="neutral">Neutral</SelectItem>
              <SelectItem value="negative">Negative</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Remove number"
            className="shrink-0"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      {value.length < MAX_HIGHLIGHTS ? (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onChange([...value, { label: "", value: "", tone: "neutral" }])
            }
          >
            <Plus className="size-4" /> Add number
          </Button>
        </div>
      ) : null}
    </div>
  );
}
