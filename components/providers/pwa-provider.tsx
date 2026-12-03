"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  canInstall: boolean;
  isInstalling: boolean;
  install: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export const PwaProvider = ({ children }: { children: ReactNode }) => {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const onBeforeInstallPrompt = (event: Event) => {
      if (standalone.matches) return;
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);
    const onDisplayModeChange = () => {
      if (standalone.matches) setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    standalone.addEventListener("change", onDisplayModeChange);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      }).then((registration) => {
        const watchInstallation = () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed") {
              if (navigator.serviceWorker.controller) {
                toast.info("An update is ready. Close all ThinkSpace windows and reopen to apply it.");
              } else {
                toast.success("ThinkSpace is ready to use offline.");
              }
            }
            if (worker.state === "redundant") {
              console.error("ThinkSpace offline app files could not be installed.");
              toast.error("Offline files could not be saved. Stay online and reload to retry.");
            }
          });
        };
        watchInstallation();
        registration.addEventListener("updatefound", watchInstallation);
        if (registration.waiting) {
          toast.info("An update is ready. Close all ThinkSpace windows and reopen to apply it.");
        }
      }).catch((error: unknown) => {
        console.error("Failed to register the ThinkSpace service worker:", error);
        toast.error("Offline support could not be enabled. Please reload to retry.");
      });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      standalone.removeEventListener("change", onDisplayModeChange);
    };
  }, []);

  const install = async () => {
    if (!installPrompt || isInstalling) return;
    setIsInstalling(true);

    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch (error) {
      console.error("Failed to show the ThinkSpace install prompt:", error);
      toast.error("Installation could not start. Try your browser's install menu.");
    } finally {
      // Each browser install prompt can only be used once.
      setInstallPrompt(null);
      setIsInstalling(false);
    }
  };

  return (
    <PwaContext.Provider value={{ canInstall: !!installPrompt, isInstalling, install }}>
      {children}
    </PwaContext.Provider>
  );
};

export const usePwa = () => {
  const context = useContext(PwaContext);
  if (!context) {
    throw new Error("usePwa must be used within a PwaProvider");
  }
  return context;
};
