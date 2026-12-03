import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

export const Heading = () => (
    <div className="max-w-3xl space-y-4">
        <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold">
            Your Ideas, Documents, and Plans Unified. Welcome to <span>ThinkSpace</span>
        </h1>
        <h3 className="text-base sm:text-xl md:text-2xl font-medium">
            Your private workspace. Encrypted on your device, available offline. No account required.
        </h3>
        <Button asChild>
            <a href="/documents">
                Open ThinkSpace
                <ArrowRight className="h-4 w-4 ml-2" />
            </a>
        </Button>
    </div>
);
