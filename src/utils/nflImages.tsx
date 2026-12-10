import React, { useState, useEffect } from "react";
import stadiumVipImg from "../assets/images/stadium_vip_hospitality_1794821884684.jpg";
import arenaMerchImg from "../assets/images/arena_shop_merch_1794821885880.jpg";
import shopVaporJerseyImg from "../assets/images/shop_vapor_jersey_studio_1796887416101.jpg";
import shopSaluteHoodieImg from "../assets/images/shop_salute_hoodie_studio_1796887416137.jpg";
import shopPaniniCardsImg from "../assets/images/shop_panini_cards_box_1796887417900.jpg";
import shopFocoBobbleheadImg from "../assets/images/shop_foco_bobblehead_1796887417393.jpg";
import shopRiddellHelmetImg from "../assets/images/shop_riddell_helmet_case_1796887416760.jpg";
import ticketsPrimetimeStadiumImg from "../assets/images/tickets_primetime_stadium_1796887418089.jpg";

/**
 * Gridiron VIP Asset Mapping Utility
 * Resolves curated local studio assets and team photography cleanly without broken third-party URLs.
 */
export const NFL_IMAGES = {
  stadiums: {
    DAL: ticketsPrimetimeStadiumImg,
    MIN: stadiumVipImg,
    KC: ticketsPrimetimeStadiumImg,
    PHI: stadiumVipImg,
    GB: ticketsPrimetimeStadiumImg,
    SF: stadiumVipImg,
    GENERIC: ticketsPrimetimeStadiumImg,
  },

  meetAndGreet: {
    autograph: "/postimages/IMG-0463.jpg",
    backstage: stadiumVipImg,
    playerTrophy: stadiumVipImg,
  },

  merchandise: {
    jerseyStudio: shopVaporJerseyImg,
    jerseyGreen: "/postimages/339feabb3b77fc4fd27637e3e0791cc9jersey.jpg",
    apparelFlatlay: arenaMerchImg,
    hoodie: shopSaluteHoodieImg,
    sidelineHoodie: "/postimages/5252ceda2d79871dfbdb18431d89a468hoodie.jpg",
    helmet: shopRiddellHelmetImg,
    cards: shopPaniniCardsImg,
    bobblehead: shopFocoBobbleheadImg,
    football: arenaMerchImg,
    jacket: arenaMerchImg,
  },

  matchDay: {
    crowd: ticketsPrimetimeStadiumImg,
    action: stadiumVipImg,
  },

  experiences: {
    tailgate: stadiumVipImg,
    vipLounge: stadiumVipImg,
  },
};

const IMAGE_KEY_MAP: Record<string, string> = {
  jersey_studio: shopVaporJerseyImg,
  salute_hoodie: shopSaluteHoodieImg,
  panini_cards: shopPaniniCardsImg,
  foco_bobblehead: shopFocoBobbleheadImg,
  riddell_helmet: shopRiddellHelmetImg,
  primetime_stadium: ticketsPrimetimeStadiumImg,
  stadium_vip: stadiumVipImg,
  arena_merch: arenaMerchImg,
};

/**
 * Normalizes input identifiers to resolve the perfect NFL-themed sports visual
 */
export function getNFLImage(item: {
  id?: string;
  name?: string;
  title?: string;
  experienceTitle?: string;
  description?: string;
  category?: string;
  badge?: string;
  type?: string;
  player?: string;
  teamId?: string;
  imageKey?: string;
  imageUrl?: string;
  image?: string;
  v?: number;
  updatedAt?: any;
}): string {
  if (!item) return ticketsPrimetimeStadiumImg;

  if (item.imageKey && IMAGE_KEY_MAP[item.imageKey]) {
    return IMAGE_KEY_MAP[item.imageKey];
  }

  const normId = (item.id || "").toUpperCase();
  const normTitle = (item.title || item.name || item.experienceTitle || "").toLowerCase();
  const normCategory = (item.category || item.badge || "").toLowerCase();
  const normType = (item.type || "").toLowerCase();
  const normPlayer = (item.player || "").toLowerCase();
  const normDesc = (item.description || "").toLowerCase();

  // 1. ABSOLUTE TOP PRIORITY: SPECIFIC STAR PLAYER ASSETS
  if (normId.includes("BROCK-PURDY") || normTitle.includes("brock purdy") || normTitle.includes("purdy") || normPlayer.includes("purdy") || normDesc.includes("brock purdy")) {
    return "https://i.postimg.cc/CM24tWsF/download-(4).jpg";
  }

  if (normId.includes("BO-NIX") || normTitle.includes("bo nix") || normPlayer.includes("bo nix")) {
    return "https://i.postimg.cc/90bgpRVV/IMG-0622.jpg";
  }

  if (normId.includes("JALEN-PITRE") || normTitle.includes("jalen pitre") || normPlayer.includes("jalen pitre") || normPlayer.includes("pitre")) {
    return "https://i.postimg.cc/655Vd9cd/IMG-0781.webp";
  }

  if (normId.includes("DREW-LOCK") || normTitle.includes("drew lock") || normPlayer.includes("drew lock")) {
    return "/postimages/Drew-Lock.jpg";
  }

  if (normId.includes("SEA-NE") || (normTitle.includes("seahawks") && normTitle.includes("patriot"))) {
    return "/postimages/IMG-0463.jpg";
  }

  let baseSrc = "";

  // PRIORITIZE EXPLICIT NON-BROKEN IMAGE
  const candidateSrc =
    (item.imageUrl && typeof item.imageUrl === "string" && item.imageUrl.trim()) ||
    (item.image && typeof item.image === "string" && item.image.trim()) ||
    "";

  if (candidateSrc) {
    if (IMAGE_KEY_MAP[candidateSrc]) {
      return IMAGE_KEY_MAP[candidateSrc];
    }
    baseSrc = candidateSrc;
  }

  // SANITIZE ANY DEPRECATED/BROKEN UNSPLASH IDS
  const BROKEN_PATTERNS = [
    "unsplash.com",
    "picsum.photos",
  ];
  if (baseSrc) {
    for (const pat of BROKEN_PATTERNS) {
      if (baseSrc.includes(pat)) {
        baseSrc = "";
        break;
      }
    }
  }

  if (!baseSrc) {
    let teamId = (item.teamId || "").toUpperCase();
    if (!teamId) {
      const fullText = `${normId} ${normTitle} ${normCategory} ${normType} ${normDesc}`.toUpperCase();
      if (fullText.includes("DAL") || fullText.includes("COWBOYS") || fullText.includes("DALLAS") || fullText.includes("ARLINGTON")) {
        teamId = "DAL";
      } else if (fullText.includes("MIN") || fullText.includes("VIKINGS") || fullText.includes("MINNESOTA")) {
        teamId = "MIN";
      } else if (fullText.includes("KC") || fullText.includes("CHIEFS") || fullText.includes("KANSAS")) {
        teamId = "KC";
      } else if (fullText.includes("PHI") || fullText.includes("EAGLES") || fullText.includes("PHILADELPHIA")) {
        teamId = "PHI";
      } else if (fullText.includes("GB") || fullText.includes("PACKERS") || fullText.includes("GREEN BAY")) {
        teamId = "GB";
      } else if (fullText.includes("SF") || fullText.includes("49ERS") || fullText.includes("SAN FRANCISCO")) {
        teamId = "SF";
      } else if (fullText.includes("SEA") || fullText.includes("SEAHAWKS") || fullText.includes("SEATTLE")) {
        teamId = "SEA";
      }
    }

    const isCards = normCategory === "cards" || normTitle.includes("panini") || normTitle.includes("prizm") || normTitle.includes("optic") || normTitle.includes("hobby box") || normTitle.includes("blaster");
    const isBobblehead = normCategory === "collectibles" || normTitle.includes("foco") || normTitle.includes("bobblehead") || normTitle.includes("figurine");
    const isJersey = normCategory.includes("jersey") || normTitle.includes("jersey") || normId.includes("jersey") || normId.startsWith("J");
    const isHoodieOrJacket = normCategory.includes("hoodie") || normTitle.includes("hoodie") || normTitle.includes("jacket") || normCategory.includes("limited") || normId.includes("hoodie") || normId.includes("limited") || normTitle.includes("fleece") || normTitle.includes("salute");
    const isHelmet = normCategory.includes("helmet") || normTitle.includes("helmet") || normId.includes("helmet");
    const isCap = normCategory.includes("hat") || normCategory.includes("cap") || normTitle.includes("hat") || normTitle.includes("cap") || normId.includes("hat") || normTitle.includes("39thirty") || normTitle.includes("9forty") || normTitle.includes("beanie");
    const isMemorabilia = normCategory.includes("memorabilia") || normTitle.includes("autograph") || normTitle.includes("signed") || normTitle.includes("ball") || normTitle.includes("football") || normId.includes("memorabilia") || normTitle.includes("canvas");

    const isStadiumTour = normType === "stadium_tour" || normType === "private_tour" || normCategory.includes("tour") || normCategory.includes("facility") || normTitle.includes("stadium tour") || normTitle.includes("facility tour") || normTitle.includes("access tour");
    const isMeetGreet = normType === "meet_greet" || normCategory.includes("meet") || normTitle.includes("meet & greet") || normTitle.includes("session") || normTitle.includes("masterclass") || normCategory.includes("greet");
    const isTicket = normCategory.includes("ticket") || normCategory.includes("match") || normId.startsWith("T") || normId.startsWith("ESPN-") || normId.startsWith("NFL-2026") || normTitle.includes("suite") || normTitle.includes("sideline") || normTitle.includes("endzone") || normCategory.includes("pass") || normTitle.includes(" vs ") || normTitle.includes(" @ ");
    const isFanCard = normTitle.includes("governance") || normTitle.includes("pass") || normTitle.includes("card") || normId.startsWith("FC") || normCategory.includes("fancard");

    if (isCards) {
      baseSrc = shopPaniniCardsImg;
    } else if (isBobblehead) {
      baseSrc = shopFocoBobbleheadImg;
    } else if (isJersey) {
      if (teamId === "SEA" && normTitle.includes("metcalf")) {
        baseSrc = "/postimages/Seattle-Seahawks-Dk-Metcalf-14-Nfl-Jersey-Grosse-L-Neu-Mit-Etikett.jpg";
      } else {
        baseSrc = shopVaporJerseyImg;
      }
    } else if (isHoodieOrJacket) {
      if (teamId === "SEA" && (normCategory.includes("limited") || normId.includes("limited") || normTitle.includes("jacket") || normTitle.includes("varsity"))) {
        baseSrc = "/postimages/Pro-Standard-NFL-SEATTLE-SEAHAWKS-OLD-ENGLISH-MEN-S-RIB-WOOL-VARSITY-JACKET-(MIDNIGHT-NAVY-WHITE)-M.jpg";
      } else if (normTitle.includes("salute") || normTitle.includes("therma")) {
        baseSrc = shopSaluteHoodieImg;
      } else if (teamId === "SEA") {
        baseSrc = "/postimages/Seattle-Seahawks-Initial-Home-Sideline-Men-s-Nike-Dri-FIT-NFL-Pullover-Hoodie.jpg";
      } else if (normCategory.includes("limited") || normId.includes("limited") || normTitle.includes("heritage") || normTitle.includes("jacket") || normTitle.includes("varsity")) {
        baseSrc = "/postimages/4bbf77eabd2406831269772d206b3186.jpg";
      } else {
        baseSrc = shopSaluteHoodieImg;
      }
    } else if (isHelmet) {
      if (teamId === "SEA" && normTitle.includes("mini")) {
        baseSrc = "/postimages/(Autographed)-Seahawks-Steve-Largent-HOF-1995-Signed-Lunar-Speed-Mini-Helmet-BAS-Witnessed.jpg";
      } else {
        baseSrc = shopRiddellHelmetImg;
      }
    } else if (isCap) {
      if (teamId === "SEA") {
        baseSrc = "/postimages/Seattle-Seahawks-NFL-Essentials-39THIRTY-Stretch-Fit-ML.jpg";
      } else {
        baseSrc = "/postimages/1528e7dd107557d7b35d48f4a8564c99cap.jpg";
      }
    } else if (isMemorabilia) {
      if (teamId === "SEA" && (normTitle.includes("canvas") || normTitle.includes("photo") || normTitle.includes("signed-photo"))) {
        baseSrc = "/postimages/DK-Metcalf-Signed-Seattle-Seahawks-Framed-16x20-Stretched-Canvas-Beckett-W-Holo.jpg";
      } else if (teamId === "SEA") {
        baseSrc = "/postimages/DK-Metcalf-Autographed-Seahawks-Football.jpg";
      } else {
        baseSrc = "/postimages/d970707799e1f952db7ea1ea6ddf218bmemo.jpg";
      }
    } else if (isStadiumTour || normCategory.includes("training") || normTitle.includes("training")) {
      if (teamId === "SEA" || normTitle.includes("seahawks")) baseSrc = "/postimages/341007003061882166.jpg";
      else baseSrc = stadiumVipImg;
    } else if (isMeetGreet) {
      baseSrc = NFL_IMAGES.meetAndGreet.backstage;
    } else if (isTicket) {
      if (normTitle.includes("suite") || normTitle.includes("season")) {
        baseSrc = stadiumVipImg;
      } else {
        baseSrc = ticketsPrimetimeStadiumImg;
      }
    } else if (isFanCard) {
      baseSrc = stadiumVipImg;
    } else {
      baseSrc = ticketsPrimetimeStadiumImg;
    }
  }

  let finalUrl = baseSrc;

  if (finalUrl) {
    if ((finalUrl.includes("postimg.cc") || finalUrl.includes("postimages.org")) && !finalUrl.includes("Houston-Texans")) {
      const parts = finalUrl.split("/");
      const rawFilename = parts[parts.length - 1].split("?")[0];
      if (rawFilename) {
        finalUrl = `/postimages/${rawFilename}`;
      }
    }

    if ((item.v || item.updatedAt) && !finalUrl.startsWith("data:") && !finalUrl.startsWith("/")) {
      const separator = finalUrl.includes("?") ? "&" : "?";
      finalUrl = `${finalUrl}${separator}cb=${item.v || item.updatedAt}`;
    }
  }

  return finalUrl;
}

interface NFLImageProps {
  item: {
    id?: string;
    name?: string;
    title?: string;
    experienceTitle?: string;
    description?: string;
    category?: string;
    badge?: string;
    type?: string;
    player?: string;
    teamId?: string;
    imageKey?: string;
    imageUrl?: string;
    image?: string;
    v?: number;
    updatedAt?: any;
  };
  className?: string;
  style?: React.CSSProperties;
  alt?: string;
}

export const NFLImage: React.FC<NFLImageProps> = ({ item, className, style, alt }) => {
  const [currentSrc, setCurrentSrc] = useState<string>("");
  const [loaded, setLoaded] = useState<boolean>(false);
  const [attemptCount, setAttemptCount] = useState<number>(0);

  useEffect(() => {
    const updatedSrc = getNFLImage(item);
    setCurrentSrc(updatedSrc);
    setLoaded(false);
    setAttemptCount(0);
  }, [
    item?.id,
    item?.imageKey,
    item?.imageUrl,
    item?.image,
    item?.v,
    item?.updatedAt,
    item?.title,
    item?.name,
    item?.experienceTitle,
    item?.teamId,
    item?.player
  ]);

  const handleError = () => {
    if (attemptCount === 0) {
      setAttemptCount(1);
      if (currentSrc && (currentSrc.includes("download-(4)") || currentSrc.includes("CM24tWsF") || currentSrc.includes("purdy") || currentSrc.includes("brock")) && !currentSrc.startsWith("/postimages/")) {
        setCurrentSrc("/postimages/download-(4).jpg");
        return;
      }
      if (currentSrc && (currentSrc.includes("Houston-Texans") || currentSrc.includes("jalen_pitre") || currentSrc.includes("IMG-0781") || currentSrc.includes("tank-dell.jpg")) && !currentSrc.startsWith("/postimages/")) {
        setCurrentSrc("/postimages/IMG-0781.webp");
        return;
      }
      if (currentSrc && currentSrc.includes("IMG-0622") && !currentSrc.startsWith("/postimages/")) {
        setCurrentSrc("/postimages/IMG-0622.jpg");
        return;
      }
      if (currentSrc && !currentSrc.includes("weserv.nl") && currentSrc.startsWith("http")) {
        setCurrentSrc(`https://images.weserv.nl/?url=${encodeURIComponent(currentSrc)}`);
        return;
      }
      setCurrentSrc(ticketsPrimetimeStadiumImg);
    } else if (attemptCount === 1) {
      setAttemptCount(2);
      setCurrentSrc(stadiumVipImg);
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#11131A] flex items-center justify-center">
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#11131A] via-zinc-800/40 to-[#11131A]" />
      )}

      {currentSrc && (
        <img
          src={currentSrc}
          alt={alt || item?.title || item?.name || item?.experienceTitle || "NFL Asset"}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={handleError}
          className={`${className || ""} transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
          style={style}
        />
      )}
    </div>
  );
};
