import React, { useEffect, useState } from "react";
import { Clock, Ticket } from "lucide-react";
import {
  CHECKOUT_PAUSED,
  CEEDEE_DEFAULT_TOTAL_SLOTS,
  CeeDeePublicSlotStats,
  subscribeToCeeDeePublicSlotStats,
} from "../../services/paymentControlService";
import { cn } from "../../lib/utils";

interface CeeDeeLiveAvailabilityBarProps {
  variant?: "full" | "compact";
  className?: string;
}

// Official AT&T Stadium Public Meet & Greet kickoff: Dec 26, 2026 at 12:00 PM CST (18:00 UTC)
const EVENT_TARGET_MS = Date.UTC(2026, 11, 26, 18, 0, 0);

function getCountdownParts(nowMs: number) {
  const remaining = Math.max(0, EVENT_TARGET_MS - nowMs);
  const totalSec = Math.floor(remaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return {
    expired: remaining <= 0,
    days,
    hours,
    minutes,
    seconds,
  };
}

const INITIAL_STATS: CeeDeePublicSlotStats = {
  totalSlots: CEEDEE_DEFAULT_TOTAL_SLOTS,
  claimedCount: 0,
  confirmedCount: 0,
  remainingSlots: CEEDEE_DEFAULT_TOTAL_SLOTS,
  percentFilled: 0,
  recentActivity: [],
  loaded: false,
};

export const CeeDeeLiveAvailabilityBar: React.FC<CeeDeeLiveAvailabilityBarProps> = ({
  variant = "full",
  className,
}) => {
  const [stats, setStats] = useState<CeeDeePublicSlotStats>(INITIAL_STATS);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const unsub = subscribeToCeeDeePublicSlotStats((next) => {
      setStats(next);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const countdown = getCountdownParts(nowMs);
  const pad2 = (n: number) => String(n).padStart(2, "0");

  if (variant === "compact") {
    return (
      <div
        className={cn(
          "rounded-[14px] border border-white/[0.1] bg-[#080F22] p-4 sm:p-5 space-y-3",
          className
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Ticket className={cn("w-4 h-4 shrink-0", CHECKOUT_PAUSED ? "text-amber-300" : "text-[#60A5FA]")} />
            {CHECKOUT_PAUSED ? (
              <span className="text-amber-300">
                No available tickets currently
                <span aria-hidden="true" className="text-[#94A3B8] mx-1.5">·</span>
                <span className="font-normal text-[#94A3B8]">All payments paused</span>
              </span>
            ) : stats.loaded ? (
              <span className="tabular-nums">
                {stats.claimedCount} of {stats.totalSlots} claimed
                <span aria-hidden="true" className="text-[#94A3B8] mx-1.5">·</span>
                <span className="font-normal text-[#94A3B8]">
                  {stats.remainingSlots} remaining
                </span>
              </span>
            ) : (
              <span className="font-normal text-[#94A3B8]">
                Loading slot availability...
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[13px] font-mono text-[#CBD5E1] tabular-nums">
            <Clock className="w-4 h-4 text-[#60A5FA] shrink-0" />
            {countdown.expired ? (
              <span>Event day · AT&amp;T Stadium</span>
            ) : (
              <span>
                {countdown.days}d {pad2(countdown.hours)}h {pad2(countdown.minutes)}m {pad2(countdown.seconds)}s left
              </span>
            )}
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              CHECKOUT_PAUSED ? "bg-amber-400/75" : "bg-gradient-to-r from-[#2563EB] to-[#60A5FA]"
            )}
            style={{ width: `${CHECKOUT_PAUSED ? 100 : Math.max(stats.loaded ? 4 : 0, stats.percentFilled)}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-[14px] border border-white/[0.1] bg-[#080F22] p-5 space-y-3",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 text-[15px]">
        <span className="inline-flex items-center gap-2 font-semibold text-white">
          <Ticket className={cn("w-4 h-4 shrink-0", CHECKOUT_PAUSED ? "text-amber-300" : "text-[#60A5FA]")} />
          {CHECKOUT_PAUSED ? (
            <span className="text-amber-300">
              No available tickets currently · All payments paused
            </span>
          ) : stats.loaded ? (
            <span className="tabular-nums">
              {stats.claimedCount} of {stats.totalSlots} claimed · {stats.remainingSlots} remaining
            </span>
          ) : (
            <span>Checking confirmed slot availability</span>
          )}
        </span>
        <span className="font-mono text-[14px] text-[#CBD5E1] tabular-nums">
          {countdown.expired
            ? "Event day · AT&T Stadium"
            : `${countdown.days}d ${pad2(countdown.hours)}h ${pad2(countdown.minutes)}m ${pad2(countdown.seconds)}s left`}
        </span>
      </div>

      <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            CHECKOUT_PAUSED ? "bg-amber-400/75" : "bg-gradient-to-r from-[#2563EB] to-[#60A5FA]"
          )}
          style={{ width: `${CHECKOUT_PAUSED ? 100 : Math.max(stats.loaded ? 4 : 0, stats.percentFilled)}%` }}
        />
      </div>
    </div>
  );
};
