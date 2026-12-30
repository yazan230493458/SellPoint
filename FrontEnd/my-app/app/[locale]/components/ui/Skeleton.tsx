import { cn } from "cn";

export const Skeleton = ({
  className,
}: {
  className?: string;
}) => (
  <div
    className={cn(
      "animate-pulse bg-raised/80 motion-reduce:animate-none dark:bg-surface/60",
      className,
    )}
    aria-hidden
  />
);

export const SkeletonText = ({ lines = 3 }: { lines?: number }) => (
  <div className="flex flex-col gap-2">
    {Array.from({ length: lines }).map((_, index) => (
      <Skeleton
        key={index}
        className={`h-3 ${index === lines - 1 ? "w-2/3" : "w-full"}`}
      />
    ))}
  </div>
);

export const SkeletonCard = () => (
  <div className="flex flex-col gap-3 border border-line-accent bg-surface p-4">
    <Skeleton className="h-40 w-full" />
    <Skeleton className="h-4 w-3/4" />
    <Skeleton className="h-3 w-1/2" />
  </div>
);