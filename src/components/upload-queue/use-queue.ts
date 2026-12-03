"use client";

import { useSyncExternalStore } from "react";
import { getServerSnapshot, getSnapshot, subscribe } from "@/lib/upload-queue/queue";

/** Live list of logs and files still waiting to upload from this device. */
export function useUploadQueue() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
