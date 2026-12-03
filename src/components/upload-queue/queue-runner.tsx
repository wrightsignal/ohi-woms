"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { processQueue, startQueue } from "@/lib/upload-queue/queue";
import { useUploadQueue } from "./use-queue";

const RETRY_MS = 30_000;

/** Mounted once in the app shell: keeps sending queued logs and photos, and shows what's waiting. */
export function UploadQueueRunner() {
  const router = useRouter();
  const queue = useUploadQueue();

  useEffect(() => {
    void startQueue(() => router.refresh());
    const retry = () => void processQueue();
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    const timer = window.setInterval(retry, RETRY_MS);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
      window.clearInterval(timer);
    };
  }, [router]);

  if (queue.length === 0) return null;
  const failed = queue.filter((i) => i.failed).length;
  const waiting = queue.length - failed;

  return (
    <div className="fixed right-3 bottom-3 z-50 flex items-center gap-2 rounded-full border bg-background py-1 pr-1 pl-3 text-sm shadow-lg">
      {failed > 0 ? (
        <TriangleAlert className="size-4 text-destructive" />
      ) : (
        <CloudUpload className="size-4 animate-pulse text-blue-700" />
      )}
      <span>
        {waiting > 0 && `${waiting} waiting to upload`}
        {waiting > 0 && failed > 0 && " · "}
        {failed > 0 && `${failed} couldn't upload`}
      </span>
      <Button size="sm" variant="ghost" className="rounded-full" onClick={() => void processQueue()}>
        Retry
      </Button>
    </div>
  );
}
