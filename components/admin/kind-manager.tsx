"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GitMerge, ImageUp, Images, Plus, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader } from "@/components/admin/admin-chrome";
import { listFolder, type MediaItem } from "@/components/admin/media-library";
import { deleteTagKind, mergeTagKinds, upsertTagKind } from "@/lib/actions/admin";
import {
  MEDIA_IMAGE_ACCEPT,
  mediaPathFromPublicUrl,
  uploadToMediaBucket,
} from "@/lib/media";
import { createClient } from "@/lib/supabase/client";
import { tagKey } from "@/lib/tag-icons";
import { cn } from "@/lib/utils";
import type { Tables } from "@/types/helpers";

type TagKind = Tables<"tag_kinds">;
type Tone = "dark" | "light" | "colour";

/* ------------------------------------------------------------------------ */
/* helpers                                                                  */
/* ------------------------------------------------------------------------ */

/** Best-effort cleanup of a replaced or deleted icon file under media/kinds/. */
function removeIconFile(url: string) {
  const path = mediaPathFromPublicUrl(url);
  if (!path?.startsWith("kinds/")) return;
  void createClient().storage.from("media").remove([path]);
}

/** "kdb, q,  kdb+" → ["kdb", "q", "kdb+"] */
function parseAliases(text: string): string[] {
  return [
    ...new Set(
      text
        .split(",")
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

const toneCache = new Map<string, Tone | null>();

/**
 * Whether a logo is all black, all white or in colour, read off its pixels.
 * A black or white logo vanishes on one of the two themes unless it is drawn
 * as Mono (a silhouette in the text colour).
 */
function useLogoTone(url: string | null): Tone | null {
  const [read, setRead] = React.useState<{ url: string; tone: Tone | null } | null>(null);
  React.useEffect(() => {
    if (!url || toneCache.has(url)) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        let n = 0;
        let lum = 0;
        let sat = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 48) continue;
          const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          lum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sat += max === 0 ? 0 : (max - min) / max;
          n += 1;
        }
        // Mostly transparent with an opaque background reads as colour.
        const result: Tone | null =
          n === 0
            ? null
            : sat / n > 0.25
              ? "colour"
              : lum / n < 70
                ? "dark"
                : lum / n > 200
                  ? "light"
                  : "colour";
        toneCache.set(url, result);
        if (!cancelled) setRead({ url, tone: result });
      } catch {
        // A canvas tainted by a cross-origin image: no advice, no harm.
        toneCache.set(url, null);
      }
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  if (!url) return null;
  if (toneCache.has(url)) return toneCache.get(url) ?? null;
  return read?.url === url ? read.tone : null;
}

/* ------------------------------------------------------------------------ */
/* the logo, on both themes                                                 */
/* ------------------------------------------------------------------------ */

function LogoMark({ url, mono }: { url: string; mono: boolean }) {
  const mask = `url("${url}") center / contain no-repeat`;
  return mono ? (
    <span aria-hidden className="block size-full bg-current" style={{ mask, WebkitMask: mask }} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="size-full object-contain" />
  );
}

/** The logo as the site draws it, on a light page and on a dark one. */
function ThemePair({
  url,
  mono,
  size = "md",
}: {
  url: string | null;
  mono: boolean;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "size-16 p-3" : "size-10 p-2";
  return (
    <div className="flex w-fit shrink-0 overflow-hidden rounded-md border border-border/70">
      <div className={cn("grid place-items-center bg-white text-neutral-900", box)} title="Light theme">
        {url ? <LogoMark url={url} mono={mono} /> : <ImageUp className="size-4 text-neutral-400" />}
      </div>
      <div className={cn("grid place-items-center bg-neutral-950 text-neutral-100", box)} title="Dark theme">
        {url ? <LogoMark url={url} mono={mono} /> : <ImageUp className="size-4 text-neutral-600" />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* choosing a logo: drop, browse, paste, or pick from Media                 */
/* ------------------------------------------------------------------------ */

function LogoInput({
  onPicked,
  busy,
  compact,
}: {
  onPicked: (url: string, uploaded: boolean) => void;
  busy?: boolean;
  compact?: boolean;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [over, setOver] = React.useState(false);
  const [mediaOpen, setMediaOpen] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("That isn't an image");
      return;
    }
    setUploading(true);
    try {
      onPicked(await uploadToMediaBucket(file, "kinds"), true);
    } catch (error) {
      toast.error("Upload failed", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setUploading(false);
    }
  }

  const working = uploading || busy;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={MEDIA_IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
      {compact ? (
        <div className="flex gap-1">
          <Button type="button" variant="outline" size="sm" disabled={working} onClick={() => inputRef.current?.click()}>
            {working ? <Spinner /> : <ImageUp />} Upload
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={working} onClick={() => setMediaOpen(true)}>
            <Images /> Media
          </Button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label="Drop a logo here, or click to choose a file"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          onPaste={(e) => {
            const file = [...e.clipboardData.files][0];
            if (file) void upload(file);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const file = e.dataTransfer.files[0];
            if (file) void upload(file);
          }}
          className={cn(
            "grid cursor-pointer place-items-center gap-1 rounded-lg border border-dashed px-4 py-5 text-center transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            over ? "border-brand bg-brand/5" : "border-border hover:border-foreground/40",
          )}
        >
          {working ? <Spinner /> : <ImageUp className="size-5 text-muted-foreground" />}
          <span className="text-sm">Drop a logo, or click to choose</span>
          <span className="font-mono text-[11px] text-muted-foreground">
            SVG works best · square · paste works too
          </span>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              setMediaOpen(true);
            }}
          >
            or use an image already in Media
          </Button>
        </div>
      )}
      <MediaPicker
        open={mediaOpen}
        onOpenChange={setMediaOpen}
        onPick={(url) => {
          setMediaOpen(false);
          onPicked(url, false);
        }}
      />
    </>
  );
}

function MediaPicker({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (url: string) => void;
}) {
  const [items, setItems] = React.useState<MediaItem[] | null>(null);
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    if (!open || items) return;
    listFolder(createClient(), "")
      .then((all) => setItems(all.filter((i) => i.mimetype.startsWith("image/"))))
      .catch(() => {
        toast.error("Couldn't list Media");
        setItems([]);
      });
  }, [open, items]);

  const shown = (items ?? []).filter((i) =>
    i.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Use an image from Media</DialogTitle>
          <DialogDescription>Pick the logo you uploaded to Media. It stays where it is.</DialogDescription>
        </DialogHeader>
        <Input placeholder="Search by file name" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
          {items === null
            ? Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="aspect-square" />)
            : shown.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onPick(item.url)}
                  className="group grid gap-1 rounded-md border border-border/70 p-2 text-left outline-none hover:border-brand focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="grid aspect-square place-items-center rounded bg-muted/40 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.url} alt="" className="max-h-full max-w-full object-contain" />
                  </span>
                  <span className="truncate font-mono text-[10px] text-muted-foreground group-hover:text-foreground">
                    {item.name}
                  </span>
                </button>
              ))}
          {items !== null && shown.length === 0 ? (
            <p className="col-span-full py-8 text-center text-sm text-muted-foreground">No images found.</p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------------ */
/* page                                                                     */
/* ------------------------------------------------------------------------ */

export function KindManager({
  kinds,
  usage,
}: {
  kinds: TagKind[];
  /** Technologies in use, lowercased, with how many posts and projects use each. */
  usage: Record<string, number>;
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<"all" | "attention">("all");
  const [prefill, setPrefill] = React.useState<{ name: string; at: number } | null>(null);
  const addRef = React.useRef<HTMLDivElement>(null);

  // Which kind covers each tagKey (its name and its aliases).
  const owner = React.useMemo(() => {
    const map = new Map<string, TagKind>();
    for (const kind of kinds)
      for (const n of [kind.name, ...kind.aliases]) {
        const key = tagKey(n);
        if (key && !map.has(key)) map.set(key, kind);
      }
    return map;
  }, [kinds]);

  // Kinds that cover the same tag as an earlier kind.
  const duplicates = React.useMemo(() => {
    const seen = new Map<string, TagKind>();
    const dup = new Map<string, TagKind>();
    for (const kind of kinds) {
      for (const n of [kind.name, ...kind.aliases]) {
        const key = tagKey(n);
        const first = seen.get(key);
        if (first && first.id !== kind.id) dup.set(kind.id, first);
        else if (!first) seen.set(key, kind);
      }
    }
    return dup;
  }, [kinds]);

  const used = (kind: TagKind) =>
    Object.entries(usage)
      .filter(([tag]) => {
        const k = tagKey(tag);
        return [kind.name, ...kind.aliases].some((n) => tagKey(n) === k);
      })
      .reduce((sum, [, count]) => sum + count, 0);

  const missing = Object.keys(usage)
    .filter((tag) => !owner.has(tagKey(tag)))
    .sort();

  const shown = filter === "all" ? kinds : kinds.filter((k) => duplicates.has(k.id) || used(k) === 0);
  const attention = kinds.filter((k) => duplicates.has(k.id) || used(k) === 0).length;

  return (
    <>
      <AdminPageHeader
        command="ls tag-icons"
        title="Tag icons"
        description="The logo beside each technology on the site. One row per technology; other spellings go in as aliases."
      />

      {missing.length > 0 ? (
        <Card className="admin-rise mt-6 gap-3 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">Needs a logo</h2>
            <span className="font-mono text-[11px] text-muted-foreground">{missing.length} in use without one</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {missing.map((tag) => (
              <Badge key={tag} asChild variant="outline" className="h-6 cursor-pointer font-mono hover:border-brand hover:text-brand">
                <button
                  type="button"
                  onClick={() => {
                    setPrefill({ name: tag, at: Date.now() });
                    addRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                >
                  <Plus /> {tag}
                </button>
              </Badge>
            ))}
          </div>
        </Card>
      ) : null}

      <div ref={addRef}>
        <AddKind
          key={prefill?.at ?? 0}
          initialName={prefill?.name ?? ""}
          owner={owner}
          onSaved={() => router.refresh()}
        />
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">
          {kinds.length} logos
        </h2>
        <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="attention">Needs attention {attention > 0 ? attention : ""}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Card className="admin-rise mt-3 gap-0 divide-y divide-border/60 py-0">
        {shown.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {kinds.length === 0 ? "No logos yet. Add the first one above." : "Nothing needs attention."}
          </p>
        ) : (
          shown.map((kind) => (
            <KindRow
              key={`${kind.id}:${kind.aliases.join(",")}:${kind.icon_url}:${kind.mono}`}
              kind={kind}
              uses={used(kind)}
              duplicateOf={duplicates.get(kind.id) ?? null}
              onChanged={() => router.refresh()}
            />
          ))
        )}
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------------ */
/* add                                                                      */
/* ------------------------------------------------------------------------ */

function AddKind({
  initialName,
  owner,
  onSaved,
}: {
  initialName: string;
  owner: Map<string, TagKind>;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState(initialName);
  const [aliases, setAliases] = React.useState("");
  const [iconUrl, setIconUrl] = React.useState("");
  const [uploaded, setUploaded] = React.useState(false);
  const [mono, setMono] = React.useState(false);
  const [monoTouched, setMonoTouched] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const tone = useLogoTone(iconUrl || null);
  const nameRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (initialName) nameRef.current?.focus();
  }, [initialName]);

  // A black or white logo is drawn as Mono unless you've said otherwise.
  const effectiveMono = monoTouched ? mono : tone === "dark" || tone === "light";

  const clash = name.trim() ? owner.get(tagKey(name)) : undefined;

  function reset() {
    setName("");
    setAliases("");
    setIconUrl("");
    setUploaded(false);
    setMono(false);
    setMonoTouched(false);
  }

  function save() {
    startTransition(async () => {
      const result = await upsertTagKind({
        name,
        icon_url: iconUrl,
        mono: effectiveMono,
        aliases: parseAliases(aliases),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Logo added for “${name.trim().toLowerCase()}”`);
      reset();
      onSaved();
    });
  }

  function addAsAlias(kind: TagKind) {
    startTransition(async () => {
      const result = await upsertTagKind({
        id: kind.id,
        name: kind.name,
        icon_url: kind.icon_url,
        mono: kind.mono,
        aliases: [...kind.aliases, name.trim().toLowerCase()],
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (uploaded && iconUrl) removeIconFile(iconUrl);
      toast.success(`“${name.trim()}” now shows the ${kind.name} logo`);
      reset();
      onSaved();
    });
  }

  return (
    <Card className="admin-rise mt-4 gap-4 p-4 sm:p-5" style={{ "--i": 1 } as React.CSSProperties}>
      <h2 className="font-mono text-[11px] font-medium tracking-wider uppercase">Add a logo</h2>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          <Field>
            <FieldLabel htmlFor="kind-name">Technology</FieldLabel>
            <Input
              id="kind-name"
              ref={nameRef}
              value={name}
              placeholder="e.g. Next.js"
              onChange={(e) => setName(e.target.value)}
              className="font-mono"
            />
          </Field>
          {clash ? (
            <Alert>
              <TriangleAlert />
              <AlertTitle>Already has a logo</AlertTitle>
              <AlertDescription>
                <p>
                  “{name.trim()}” is the same tag as <span className="font-mono text-foreground">{clash.name}</span>, which
                  already has a logo. Add it there as another spelling instead.
                </p>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => addAsAlias(clash)}>
                  {pending ? <Spinner /> : <GitMerge />} Add as an alias of {clash.name}
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}
          <Field>
            <FieldLabel htmlFor="kind-aliases">Other spellings</FieldLabel>
            <Input
              id="kind-aliases"
              value={aliases}
              placeholder="nextjs, next"
              onChange={(e) => setAliases(e.target.value)}
              className="font-mono"
            />
            <FieldDescription>Comma separated. Spaces, dots and case don&apos;t matter.</FieldDescription>
          </Field>
        </div>

        <div className="grid content-start gap-3">
          <Field>
            <FieldLabel>Logo</FieldLabel>
            {iconUrl ? (
              <div className="flex flex-wrap items-center gap-3">
                <ThemePair url={iconUrl} mono={effectiveMono} size="lg" />
                <LogoInput
                  compact
                  onPicked={(url, wasUploaded) => {
                    if (uploaded) removeIconFile(iconUrl);
                    setIconUrl(url);
                    setUploaded(wasUploaded);
                    setMonoTouched(false);
                  }}
                />
              </div>
            ) : (
              <LogoInput
                onPicked={(url, wasUploaded) => {
                  setIconUrl(url);
                  setUploaded(wasUploaded);
                }}
              />
            )}
          </Field>
          <Field orientation="horizontal">
            <Switch
              id="kind-mono"
              checked={effectiveMono}
              onCheckedChange={(checked) => {
                setMonoTouched(true);
                setMono(checked);
              }}
            />
            <FieldLabel htmlFor="kind-mono" className="font-normal">
              Mono: draw it in the text colour
            </FieldLabel>
          </Field>
          {iconUrl && !monoTouched && (tone === "dark" || tone === "light") ? (
            <p className="text-xs text-muted-foreground">
              This logo is all {tone === "dark" ? "black" : "white"}, so Mono is on. Otherwise it would disappear in{" "}
              {tone === "dark" ? "dark" : "light"} mode.
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex justify-end">
        <Button disabled={pending || !name.trim() || !iconUrl || Boolean(clash)} onClick={save}>
          {pending ? <Spinner /> : <Plus />} Add logo
        </Button>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------------ */
/* row                                                                      */
/* ------------------------------------------------------------------------ */

function KindRow({
  kind,
  uses,
  duplicateOf,
  onChanged,
}: {
  kind: TagKind;
  uses: number;
  duplicateOf: TagKind | null;
  onChanged: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [aliases, setAliases] = React.useState(kind.aliases.join(", "));
  const tone = useLogoTone(kind.icon_url);
  const invisible = !kind.mono && (tone === "dark" || tone === "light");

  async function save(patch: Partial<Pick<TagKind, "icon_url" | "mono" | "aliases">>) {
    setBusy(true);
    const result = await upsertTagKind({
      id: kind.id,
      name: kind.name,
      icon_url: kind.icon_url,
      mono: kind.mono,
      aliases: kind.aliases,
      ...patch,
    });
    setBusy(false);
    if (!result.ok) toast.error(result.error);
    return result.ok;
  }

  async function merge() {
    if (!duplicateOf) return;
    setBusy(true);
    const result = await mergeTagKinds(duplicateOf.id, kind.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (kind.icon_url !== duplicateOf.icon_url) removeIconFile(kind.icon_url);
    toast.success(`Merged “${kind.name}” into ${duplicateOf.name}`);
    onChanged();
  }

  async function remove() {
    setBusy(true);
    const result = await deleteTagKind(kind.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    removeIconFile(kind.icon_url);
    toast.success("Logo deleted");
    onChanged();
  }

  return (
    <div className="grid gap-3 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
      <ThemePair url={kind.icon_url} mono={kind.mono} />

      <div className="grid min-w-0 gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate font-mono text-sm font-medium">{kind.name}</span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {uses > 0 ? `used ${uses}×` : "not used"}
          </span>
          {duplicateOf ? (
            <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-300">
              same tag as {duplicateOf.name}
            </Badge>
          ) : null}
          {invisible ? (
            <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-300">
              hard to see in {tone === "dark" ? "dark" : "light"} mode
            </Badge>
          ) : null}
        </div>
        <Input
          aria-label={`Other spellings of ${kind.name}`}
          placeholder="Other spellings, comma separated"
          value={aliases}
          disabled={busy}
          onChange={(e) => setAliases(e.target.value)}
          onBlur={async () => {
            const next = parseAliases(aliases);
            if (next.join(",") === kind.aliases.join(",")) return;
            if (await save({ aliases: next })) {
              toast.success(`Spellings saved for “${kind.name}”`);
              onChanged();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="h-8 font-mono text-xs"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Field orientation="horizontal" className="w-auto">
          <Switch
            id={`mono-${kind.id}`}
            checked={kind.mono}
            disabled={busy}
            onCheckedChange={async (mono) => {
              if (await save({ mono })) onChanged();
            }}
          />
          <FieldLabel htmlFor={`mono-${kind.id}`} className="font-normal text-muted-foreground">
            Mono
          </FieldLabel>
        </Field>
        <LogoInput
          compact
          busy={busy}
          onPicked={async (url, uploaded) => {
            if (await save({ icon_url: url })) {
              removeIconFile(kind.icon_url);
              toast.success("Logo replaced");
              onChanged();
            } else if (uploaded) {
              removeIconFile(url);
            }
          }}
        />
        {duplicateOf ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" disabled={busy}>
                <GitMerge /> Merge
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Merge “{kind.name}” into {duplicateOf.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  “{kind.name}” and its spellings become spellings of {duplicateOf.name}, which keeps its logo. This row
                  goes.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void merge()}>Merge</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={`Delete the ${kind.name} logo`}>
              <Trash2 className="text-destructive" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete the “{kind.name}” logo?</AlertDialogTitle>
              <AlertDialogDescription>
                Badges for this technology and its spellings go back to plain text.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => void remove()}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
