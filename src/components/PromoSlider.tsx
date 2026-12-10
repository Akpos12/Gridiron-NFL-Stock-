import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronLeft, ChevronRight, Ticket } from "lucide-react";
import { cn } from "../lib/utils";
import { getNFLImage } from "../utils/nflImages";

import stadiumVipImg from "../assets/images/stadium_vip_hospitality_1794821884684.jpg";

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  badge: string;
  linkText: string;
  accentColor: string;
  v?: number;
  updatedAt?: any;
}

const DEFAULT_BANNERS: PromoBanner[] = [
  {
    id: "promo-ceedee-dec26",
    title: "CEEDÉE LAMB PUBLIC MEET & GREET · DEC 26 · HELD-BACK $100 (5 ONLY)",
    subtitle: "AT&T STADIUM · CLUB LEVEL · ARLINGTON, TX",
    description: "Headlined by CeeDee Lamb with special guest Cowboys players & Dallas Cowboys Cheerleaders (First 25 early birds at $100 — SOLD OUT). Held-Back Release: $100 (5 only) · Public: $200 · All-In: $450. Off-field appearance at club level; game ticket not included.",
    imageUrl: "/assets/aistudio/IMG_1832_f33e4b9e.jpeg",
    badge: "DEC 26 · HELD-BACK $100 (5 ONLY)",
    linkText: "TAKE A SPOT — $100",
    accentColor: "from-[#013369] to-[#2563EB]"
  },
  {
    id: "promo-player-inquiry",
    title: "SUBMIT AN ENQUIRY FOR YOUR FAVORITE PLAYER'S MEET & GREET FOR $50",
    subtitle: "$50 ENQUIRY FEE · TICKET PRICE SEPARATE",
    description: "The $50 covers the enquiry only. Ticket price is separate. Choose your favorite player and let our concierge team guide you through the enquiry process.",
    imageUrl: stadiumVipImg,
    badge: "$50 ENQUIRY FEE",
    linkText: "SUBMIT A TICKET ENQUIRY – $50",
    accentColor: "from-[#013369] to-[#D50A0A]"
  },
  {
    id: "promo-1",
    title: "EXCLUSIVE PLAYER MEET & GREET ACCESS",
    subtitle: "HOSPITALITY ENQUIRY",
    description: "Submit an enquiry for an opportunity to attend private player appearances, autographs, and club-level Q&A sessions.",
    imageUrl: "/postimages/IMG-0463.jpg",
    badge: "FAN HOSPITALITY",
    linkText: "EXPLORE EXPERIENCES",
    accentColor: "from-[#013369] to-[#1D4ED8]"
  },
  {
    id: "promo-2",
    title: "BEHIND-THE-SCENES STADIUM RUN",
    subtitle: "LOCKER ROOM & TUNNEL TOUR",
    description: "Walk the hallowed turf, inspect stadium clubs, and book confirmed access tours across premier venues.",
    imageUrl: stadiumVipImg,
    badge: "GRIDIRON ACCESS",
    linkText: "EXPLORE STADIUMS",
    accentColor: "from-[#013369] to-[#2563EB]"
  },
  {
    id: "promo-3",
    title: "PRIVATE TRAINING FACILITIES",
    subtitle: "ELITE PACKAGES",
    description: "Tailor luxury hospitality experiences for groups, corporate outings, and game-day weekends.",
    imageUrl: "/postimages/341007003061882166.jpg",
    badge: "PRIVATE HOSPITALITY",
    linkText: "EXPLORE PACKAGES",
    accentColor: "from-[#013369] to-[#2563EB]"
  },
  {
    id: "promo-brock-purdy",
    title: "BROCK PURDY PRIVATE EXPERIENCE",
    subtitle: "SAN FRANCISCO 49ERS VIP ENCOUNTER",
    description: "Meet starting quarterback Brock Purdy 1-on-1 at Levi's Stadium. Includes exclusive sideline passes, signed memorabilia, and private photo session.",
    imageUrl: "/postimages/download-(4).jpg",
    badge: "PRIVATE VIP",
    linkText: "INQUIRE · BROCK PURDY",
    accentColor: "from-[#AA0000] to-[#B3995D]"
  }
];

interface PromoSliderProps {
  customBanners?: PromoBanner[];
  onActionClick: (banner: PromoBanner) => void;
}

export const PromoSlider: React.FC<PromoSliderProps> = ({ customBanners, onActionClick }) => {
  const banners = customBanners && customBanners.length > 0 ? customBanners : DEFAULT_BANNERS;
  const [currentIdx, setCurrentIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIdx((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [banners.length]);

  const nextSlide = () => {
    setCurrentIdx((prev) => (prev + 1) % banners.length);
  };

  const prevSlide = () => {
    setCurrentIdx((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const activeBanner = banners[currentIdx];

  return (
    <div className="relative w-full h-[320px] md:h-[400px] rounded-3xl overflow-hidden border border-white/[0.08] bg-[#040711] shadow-2xl group/slider">
      {/* Background Image with Ambient Overlay */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeBanner.id}
          initial={{ opacity: 0, scale: 1.03 }}
          animate={{ opacity: 0.52, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.65 }}
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${getNFLImage(activeBanner)})` }}
        />
      </AnimatePresence>

      <div className="absolute inset-0 bg-gradient-to-t from-[#040711] via-[#040711]/75 to-black/30" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#040711] via-[#040711]/55 to-transparent" />

      {/* Slide Content */}
      <div className="absolute inset-0 p-6 sm:p-10 md:p-12 flex flex-col justify-end z-10 max-w-4xl">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeBanner.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35 }}
            className="space-y-3"
          >
            {/* Unboxed Editorial Kicker */}
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-sky-400">
              {activeBanner.badge}
              <span aria-hidden="true" className="mx-2 text-zinc-600">·</span>
              <span className="text-zinc-300">{activeBanner.subtitle}</span>
            </p>

            {/* Header Title */}
            <h2
              className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white uppercase leading-[1.02] max-w-2xl"
              style={{ textWrap: "balance" }}
            >
              {activeBanner.title}
            </h2>

            {/* Description Text */}
            <p className="text-xs sm:text-sm text-zinc-300 max-w-xl leading-relaxed">
              {activeBanner.description}
            </p>

            {/* Action CTA Button */}
            <div className="pt-2">
              {activeBanner.id === "promo-ceedee-dec26" ? (
                <a
                  href="https://whop.com/nfl-gridiron-f572/early-bird-ceedee-lamb-meet-greet-5-only/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] bg-white text-[#040711] hover:bg-zinc-200 text-xs font-extrabold uppercase tracking-wider rounded-xl transition-all shadow-md cursor-pointer"
                >
                  <Ticket className="w-4 h-4 text-[#040711]" />
                  {activeBanner.linkText}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onActionClick(activeBanner)}
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] bg-white text-[#040711] hover:bg-zinc-200 text-xs font-extrabold uppercase tracking-wider rounded-xl transition-all shadow-md cursor-pointer"
                >
                  <Ticket className="w-4 h-4 text-[#040711]" />
                  {activeBanner.linkText}
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Navigation Controls */}
      <button
        type="button"
        onClick={prevSlide}
        aria-label="Previous slide"
        className="absolute left-4 sm:left-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/75 hover:text-white hover:bg-black/80 transition-all opacity-0 group-hover/slider:opacity-100 z-20 cursor-pointer"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={nextSlide}
        aria-label="Next slide"
        className="absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/75 hover:text-white hover:bg-black/80 transition-all opacity-0 group-hover/slider:opacity-100 z-20 cursor-pointer"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Carousel Indicator Dots */}
      <div className="absolute right-6 sm:right-10 bottom-6 sm:bottom-8 flex gap-2 z-20">
        {banners.map((_, idx) => (
          <button
            key={idx}
            type="button"
            aria-label={`Go to slide ${idx + 1}`}
            onClick={() => setCurrentIdx(idx)}
            className={cn(
              "h-1.5 transition-all rounded-full cursor-pointer",
              idx === currentIdx ? "w-6 bg-white" : "w-1.5 bg-white/25 hover:bg-white/50"
            )}
          />
        ))}
      </div>
    </div>
  );
};
