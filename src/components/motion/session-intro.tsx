"use client";

import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { QuantumLogo } from "@/components/motion/quantum-logo";
import { QH_EASE } from "@/components/motion/tokens";

interface SessionIntroProps {
  visible: boolean;
  exitDurationSec?: number;
  onSkip: () => void;
  onExited: () => void;
}

export function SessionIntro({
  visible,
  exitDurationSec = 0.36,
  onSkip,
  onExited,
}: SessionIntroProps) {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence initial={false} onExitComplete={onExited}>
      {visible ? (
        <motion.div
          id="qh-session-intro"
          key="qh-session-intro"
          role="dialog"
          aria-modal="true"
          aria-label="QuantumHost opening experience"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, filter: "blur(6px)" }}
          transition={{ duration: reduced ? 0.12 : exitDurationSec, ease: QH_EASE }}
          onClick={onSkip}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0b0907] px-6 text-center"
        >
          {/* Ambient golden eclipse pulse behind logo — visible from 0ms */}
          <motion.div
            aria-hidden="true"
            initial={reduced ? undefined : { opacity: 0.5, scale: 0.88 }}
            animate={reduced ? undefined : { opacity: 1, scale: 1.06 }}
            transition={{ duration: 1.05, ease: QH_EASE }}
            className="pointer-events-none absolute h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(244,186,74,0.24)_0%,rgba(212,132,42,0.08)_45%,transparent_72%)] blur-xl"
          />

          <motion.div
            initial={reduced ? undefined : { opacity: 1, scale: 0.96 }}
            animate={reduced ? undefined : { opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, ease: QH_EASE }}
            className="relative z-10 flex flex-col items-center"
          >
            <QuantumLogo size="lg" showText showTagline={false} immediateCenter />

            {/* Subtle horizontal solar line */}
            <motion.div
              initial={reduced ? undefined : { scaleX: 0.15, opacity: 0.35 }}
              animate={reduced ? undefined : { scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.65, delay: 0.15, ease: QH_EASE }}
              className="mt-5 h-px w-44 origin-center bg-gradient-to-r from-transparent via-[#f4ba4a]/80 to-transparent"
            />

            <motion.p
              initial={reduced ? undefined : { opacity: 0, y: 6, letterSpacing: "0.34em" }}
              animate={reduced ? undefined : { opacity: 1, y: 0, letterSpacing: "0.28em" }}
              transition={{ duration: 0.55, delay: 0.28, ease: QH_EASE }}
              className="mt-3 font-sans text-[11px] font-light uppercase text-[#edd19a]"
            >
              Deploy Beyond Limits.
            </motion.p>
          </motion.div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSkip();
            }}
            className="absolute bottom-8 right-8 rounded-full border border-[#2a231b] bg-[#14110e]/85 px-3.5 py-1.5 font-sans text-[11px] text-[#9a9084] transition-colors hover:border-[#d49b4b]/50 hover:text-[#f7f3ec] cursor-pointer"
          >
            Skip
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
