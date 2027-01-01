import { Skeleton } from '@/components/ui/Skeleton';

export default function SettingsLoading() {
  return (
    <div className="max-w-5xl mx-auto py-1 sm:py-2 space-y-5 animate-pulse">
      <div className="border-b border-[#E8E8E3] pb-4 space-y-2.5">
        <Skeleton className="h-3.5 w-36 rounded-full" />
        <Skeleton className="h-8 w-56 rounded-xl" />
      </div>

      <div className="bg-white rounded-[24px] border border-[#E8E8E3] overflow-hidden grid grid-cols-1 md:grid-cols-[260px_1fr] min-h-[360px]">
        <div className="border-b md:border-b-0 md:border-r border-[#E8E8E3] p-5 space-y-4">
          <div className="flex items-center gap-3 pb-4 border-b border-[#E8E8E3]">
            <Skeleton className="w-11 h-11 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>
        <div className="p-6 sm:p-8 space-y-5">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
