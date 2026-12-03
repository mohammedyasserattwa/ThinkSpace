"use client";

import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export function useDocumentId() {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
}

export function openDocument(id = "") {
  window.location.hash = id;
}
