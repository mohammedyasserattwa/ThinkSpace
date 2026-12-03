"use client";

import { Download } from "lucide-react";
import { usePwa } from "@/components/providers/pwa-provider";
import { Button } from "@/components/ui/button";

export const InstallAppButton = () => {
  const { canInstall, isInstalling, install } = usePwa();

  if (!canInstall) return null;

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isInstalling}
      onClick={install}
    >
      <Download aria-hidden="true" />
      {isInstalling ? "Installing..." : "Install app"}
    </Button>
  );
};
