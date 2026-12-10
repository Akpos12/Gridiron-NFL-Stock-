import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Calendar, MapPin, ShieldCheck, X } from "lucide-react";
import { CeeDeeLiveAvailabilityBar } from "./common/CeeDeeLiveAvailabilityBar";

interface CeeDeePublicMeetGreetPopupProps {
  isOpen: boolean;
  onClose: () => void;
  onSecureSlot?: () => void;
}

// TODO: Manual stock counter — decrement HELD_BACK_RELEASE_LEFT by hand as tickets sell;
// keep this value in sync with Whop stock for early-bird-ceedee-lamb-meet-greet-5-only.
const HELD_BACK_RELEASE_LEFT = 5;

export const CeeDeePublicMeetGreetPopup: React.FC<CeeDeePublicMeetGreetPopupProps> = ({
  isOpen,
  onClose,
}) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[180] flex items-start sm:items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ceedee-public-popup-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#02050D]/85 backdrop-blur-md"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-4xl rounded-3xl overflow-hidden border border-[#B0B7BC]/30 bg-[#040B1A] shadow-[0_32px_90px_-12px_rgba(0,53,148,0.65)] my-auto"
          >
            {/* Stadium Floodlight Accent Glow */}
            <div
              className="absolute -top-24 -right-24 w-80 h-80 rounded-full pointer-events-none blur-[110px]"
              style={{ background: "rgba(0, 53, 148, 0.45)" }}
            />
            <div
              className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full pointer-events-none blur-[110px]"
              style={{ background: "rgba(176, 183, 188, 0.16)" }}
            />

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close announcement"
              className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-30 w-10 h-10 rounded-full bg-[#030712]/85 hover:bg-[#003594] border border-white/20 text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer shadow-lg"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12">
              {/* Left Portrait Column */}
              <div className="md:col-span-4 relative min-h-[220px] sm:min-h-[260px] md:min-h-full bg-[#020612] overflow-hidden border-b md:border-b-0 md:border-r border-white/10">
                <img
                  src="/assets/aistudio/IMG_1832_f33e4b9e.jpeg"
                  alt="CeeDee Lamb #88 Dallas Cowboys"
                  className="w-full h-full object-cover object-[center_15%]"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#040B1A] via-[#040B1A]/20 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#040B1A]/40 hidden md:block" />

                {/* Subtle Athlete Caption Over Scrim */}
                <div className="absolute bottom-4 left-4 right-4 z-10 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#B0B7BC]">
                      Dallas Cowboys · WR #88
                    </p>
                    <p className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white leading-none mt-0.5">
                      CeeDee Lamb
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-base font-black text-[#7DD3FC] block leading-none">
                      From $100
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#B0B7BC]">
                      5 Held-Back Left
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Content Column */}
              <div className="md:col-span-8 p-5 sm:p-7 flex flex-col justify-between space-y-4 bg-gradient-to-br from-[#040B1A] via-[#061430] to-[#030712]">
                <div className="space-y-3.5">
                  {/* Top Editorial Eyebrow */}
                  <div className="flex items-center gap-2 pr-8 text-xs font-bold uppercase tracking-[0.2em] text-[#B0B7BC]">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#38BDF8]" />
                    <span>Featured Fan Event · Official Announcement</span>
                  </div>

                  {/* Main Heading */}
                  <h2
                    id="ceedee-public-popup-title"
                    className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight leading-[1.02] text-white"
                  >
                    CEEDÉE LAMB{" "}
                    <span className="bg-gradient-to-r from-white via-[#E2E8F0] to-[#93C5FD] bg-clip-text text-transparent">
                      PUBLIC MEET &amp; GREET
                    </span>
                  </h2>

                  {/* Opening Description */}
                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed font-medium">
                    Get ready for an unforgettable fan experience! Headlined by CeeDee Lamb — plus special guest Dallas Cowboys players and Dallas Cowboys Cheerleaders — join us on December 26th at AT&amp;T Stadium.
                  </p>

                  {/* Date & Venue Details */}
                  <div className="rounded-2xl bg-[#030712]/80 border border-[#B0B7BC]/20 divide-y divide-white/[0.08]">
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="inline-flex items-center gap-2 text-[#B0B7BC] font-semibold">
                        <Calendar className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                        Date
                      </span>
                      <span className="font-bold text-white text-right">
                        Saturday, December 26, 2026 · 11:00am–3:00pm
                      </span>
                    </div>

                    <div className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="inline-flex items-center gap-2 text-[#B0B7BC] font-semibold">
                        <MapPin className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                        Venue
                      </span>
                      <span className="font-bold text-white text-right">
                        AT&amp;T Stadium · Club Level, Arlington, TX
                      </span>
                    </div>
                  </div>

                  {/* Live Real-Time Slot Counter & Latest Reservation */}
                  <CeeDeeLiveAvailabilityBar variant="compact" />

                  {/* Struck-Through Status Line + 3 Tier Cards */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#94A3B8] line-through">
                      First 25 early birds at $100 — SOLD OUT
                    </p>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 items-stretch">
                      {/* Card 1: HELD-BACK RELEASE — $100 (Visually Dominant) */}
                      <div className="h-full p-3.5 rounded-2xl bg-gradient-to-br from-[#0A2259] via-[#061539] to-[#030917] border-2 border-[#7DD3FC] ring-1 ring-[#38BDF8]/40 shadow-[0_16px_36px_-10px_rgba(56,189,248,0.5)] flex flex-col justify-between space-y-3">
                        <div className="space-y-2">
                          <div className="space-y-0.5">
                            <div className="flex items-start justify-between gap-1.5">
                              <h3 className="text-xs font-black uppercase tracking-tight text-white leading-snug">
                                HELD-BACK RELEASE — $100
                              </h3>
                              <span className="px-1.5 py-0.5 rounded bg-[#38BDF8]/20 border border-[#7DD3FC]/60 text-[9px] font-black uppercase tracking-wider text-[#BAE6FD] shrink-0">
                                5 ONLY
                              </span>
                            </div>
                            {/* TODO: Manual stock counter — decrement HELD_BACK_RELEASE_LEFT by hand as tickets sell and keep in sync with Whop stock. */}
                            <p className="text-[11px] font-extrabold font-mono text-[#7DD3FC]">
                              {HELD_BACK_RELEASE_LEFT} of 5 left
                            </p>
                          </div>
                          <ul className="space-y-1 text-[11px] text-[#E2E8F0] list-disc list-inside">
                            <li>Group line format</li>
                            <li>One photo with the player</li>
                            <li>Signed 8x10 included</li>
                          </ul>
                        </div>
                        <a
                          href="https://whop.com/nfl-gridiron-f572/early-bird-ceedee-lamb-meet-greet-5-only/"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={onClose}
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] via-[#60A5FA] to-[#3B82F6] hover:brightness-110 text-[#030712] border border-white/40 font-black text-[11px] uppercase tracking-wider shadow-[0_12px_28px_-6px_rgba(56,189,248,0.65)] transition-all duration-200 cursor-pointer inline-flex items-center justify-center gap-1 text-center"
                        >
                          <span>TAKE A SPOT — $100</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      </div>

                      {/* Card 2: PUBLIC — $200 */}
                      <div className="h-full p-3.5 rounded-2xl bg-[#030712]/85 border border-white/15 flex flex-col justify-between space-y-3">
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-1.5">
                            <h3 className="text-xs font-extrabold uppercase tracking-tight text-white leading-snug">
                              PUBLIC — $200
                            </h3>
                            <span className="text-[9px] font-bold uppercase tracking-wider text-[#93C5FD] shrink-0">
                              Most Popular
                            </span>
                          </div>
                          <ul className="space-y-1 text-[11px] text-[#CBD5E1] list-disc list-inside">
                            <li>Group line format</li>
                            <li>One photo with the player</li>
                            <li>Signed 8x10 included</li>
                          </ul>
                        </div>
                        <a
                          href="https://whop.com/nfl-gridiron-f572/ceedee-lamb-meet-greet-at-t-stadium-dec-26/"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={onClose}
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#08122B] hover:bg-[#10204A] text-white border border-[#60A5FA]/40 font-extrabold text-[11px] uppercase tracking-wider transition-all duration-200 cursor-pointer inline-flex items-center justify-center gap-1 text-center"
                        >
                          <span>SECURE YOUR SLOT — $200</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      </div>

                      {/* Card 3: ALL-IN — $450 */}
                      <div className="h-full p-3.5 rounded-2xl bg-[#040E24]/90 border border-[#60A5FA]/35 flex flex-col justify-between space-y-3">
                        <div className="space-y-2">
                          <h3 className="text-xs font-extrabold uppercase tracking-tight text-white leading-snug">
                            ALL-IN — $450
                          </h3>
                          <ul className="space-y-1 text-[11px] text-[#E2E8F0] list-disc list-inside">
                            <li>Group line format</li>
                            <li>One photo with the player</li>
                            <li>Signed 8x10 included</li>
                            <li>Signed jersey included</li>
                            <li>Pro photo emailed after</li>
                          </ul>
                        </div>
                        <a
                          href="https://whop.com/nfl-gridiron-f572/ceedee-lamb-meet-greet-at-t-stadium-dec-26/"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={onClose}
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B1C42] hover:bg-[#13295C] text-white border border-[#60A5FA]/45 font-extrabold text-[11px] uppercase tracking-wider transition-all duration-200 cursor-pointer inline-flex items-center justify-center gap-1 text-center"
                        >
                          <span>SECURE YOUR SLOT — $450</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#94A3B8] font-medium">
                      Off-field appearance at club level. Game ticket not included.
                    </p>
                  </div>
                </div>

                {/* Footer Policy & Dismiss Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                    <span>Non-ticketed family may watch &amp; take photos; ticket required to interact.</span>
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="font-semibold text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    Close Preview
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
