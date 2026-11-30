"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { SessionIntro } from "@/components/motion/session-intro";
import { cn } from "@/lib/utils";

type IntroPhase = "playing" | "exiting" | "done";

const INTRO_HOLD_MS = 1550;
const INTRO_EXIT_MS = 360;

// In-memory per-window flag: resets on every fresh page load / entry into the app,
// while avoiding re-playing on client-side SPA back-navigation from /docs or /pricing.
let introPlayedInWindow = false;

const LandingIntroContext = createContext<boolean>(true);

export function useLandingIntroReady(): boolean {
  return useContext(LandingIntroContext);
}

export function LandingIntroGate({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<IntroPhase>(() =>
    introPlayedInWindow ? "done" : "playing"
  );

  const finishImmediately = useCallback(() => {
    introPlayedInWindow = true;
    setPhase("done");
  }, []);

  const beginExit = useCallback(() => {
    setPhase((current) => (current === "playing" ? "exiting" : current));
  }, []);

  useEffect(() => {
    if (phase === "done") return;

    const skipRequested =
      reduced ||
      document.documentElement.dataset.qhSkipIntro === "1" ||
      window.location.search.includes("error=") ||
      window.location.hash.length > 1;

    if (skipRequested) {
      const frame = window.requestAnimationFrame(() => {
        finishImmediately();
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (phase === "playing") {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";

      const holdTimer = window.setTimeout(() => {
        setPhase("exiting");
      }, INTRO_HOLD_MS);

      return () => {
        document.body.style.overflow = prevOverflow;
        window.clearTimeout(holdTimer);
      };
    }

    if (phase === "exiting") {
      document.body.style.overflow = "";
      const exitTimer = window.setTimeout(() => {
        finishImmediately();
      }, INTRO_EXIT_MS + 30);

      return () => window.clearTimeout(exitTimer);
    }
  }, [phase, reduced, finishImmediately]);

  const introReady = phase === "done";

  return (
    <LandingIntroContext.Provider value={introReady}>
      <SessionIntro
        visible={phase === "playing"}
        exitDurationSec={INTRO_EXIT_MS / 1000}
        onSkip={beginExit}
        onExited={finishImmediately}
      />

      <div
        id="qh-landing-content"
        aria-hidden={!introReady || undefined}
        className={cn(
          "transition-opacity duration-300 ease-out",
          introReady
            ? "opacity-100"
            : "pointer-events-none max-h-screen select-none overflow-hidden opacity-0"
        )}
      >
        {children}
      </div>
    </LandingIntroContext.Provider>
  );
}
