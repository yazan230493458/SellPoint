import { Skeleton, SkeletonText } from "../../components/ui/Skeleton";

export default function StoreDashboardLoading() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 pt-20 sm:p-6 lg:pt-8">
      <Skeleton className="h-8 w-48" />
      <SkeletonText lines={2} />
      <div className="grid gap-3 md:grid-cols-3">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}