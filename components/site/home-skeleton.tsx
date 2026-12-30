"use client";

import { useChatIsHere } from "@/components/site/chat/open-chat";
import { Lines } from "@/components/site/loading-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** The home page: its prompt, headline and introduction with the chat's box beside them, then the first cards. */
export function HomeSkeleton() {
  const chat = useChatIsHere();
  return (
    <>
      <div className="border-b border-border/60">
        <div
          className={cn(
            "mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)] px-6 py-24 sm:py-32",
            chat && "max-lg:py-14 lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-x-12",
          )}
        >
          <div className="lg:max-w-xl">
            <p className="font-mono text-sm text-brand">~/glyn.dev</p>
            <div className="mt-4">
              <Lines widths={["w-full", "w-4/5"]} row="h-10 sm:h-12" bar="h-7 sm:h-9" />
            </div>
            <div className="mt-5">
              <Lines widths={["w-full", "w-full", "w-2/5"]} row="h-[1.828rem]" bar="h-4" />
            </div>
          </div>
          {chat ? (
            <div className="mt-9 w-full max-w-xl rounded-[10px] border border-border/60 pt-[18px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-center">
              <div className="px-4">
                <Lines widths={["w-full", "w-3/5"]} row="h-[1.3rem]" bar="h-3" />
              </div>
              <div className="px-4 pt-2.5 pb-3">
                <Lines widths={["w-3/5", "w-1/2", "w-2/3"]} row="h-11 lg:h-[30px]" bar="h-3" />
              </div>
              <Skeleton className="h-[52px] rounded-t-none rounded-b-[9px]" />
            </div>
          ) : null}
          <div className="mt-8 flex items-center gap-3">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-5xl px-6 py-20">
        <Lines widths={["w-20"]} row="h-4" bar="h-3" />
        <div className="mt-2">
          <Lines widths={["w-40"]} row="h-8" bar="h-5" />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-72 rounded-lg" />
          ))}
        </div>
      </div>
    </>
  );
}
