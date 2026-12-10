import { NFL_TEAMS, getLogoUrl } from "../constants";

export interface NflVenueInfo {
  stadium: string;
  city: string;
  baseTicketPrice: number;
  starPlayer: string;
  starNumber: string;
  jerseyTitle: string;
}

export const NFL_TEAM_VENUES: Record<string, NflVenueInfo> = {
  ARI: { stadium: "State Farm Stadium", city: "Glendale, AZ", baseTicketPrice: 112, starPlayer: "Marvin Harrison Jr.", starNumber: "18", jerseyTitle: "Nike Vapor Limited Jersey" },
  ATL: { stadium: "Mercedes-Benz Stadium", city: "Atlanta, GA", baseTicketPrice: 118, starPlayer: "Bijan Robinson", starNumber: "7", jerseyTitle: "Nike Game Jersey" },
  BAL: { stadium: "M&T Bank Stadium", city: "Baltimore, MD", baseTicketPrice: 148, starPlayer: "Lamar Jackson", starNumber: "8", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
  BUF: { stadium: "Highmark Stadium", city: "Orchard Park, NY", baseTicketPrice: 164, starPlayer: "Josh Allen", starNumber: "17", jerseyTitle: "Nike Vapor F.U.S.E. Limited Jersey" },
  CAR: { stadium: "Bank of America Stadium", city: "Charlotte, NC", baseTicketPrice: 92, starPlayer: "Bryce Young", starNumber: "9", jerseyTitle: "Nike Game Jersey" },
  CHI: { stadium: "Soldier Field", city: "Chicago, IL", baseTicketPrice: 168, starPlayer: "Caleb Williams", starNumber: "18", jerseyTitle: "Nike Vapor Limited Jersey" },
  CIN: { stadium: "Paycor Stadium", city: "Cincinnati, OH", baseTicketPrice: 135, starPlayer: "Joe Burrow", starNumber: "9", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
  CLE: { stadium: "Huntington Bank Field", city: "Cleveland, OH", baseTicketPrice: 108, starPlayer: "Myles Garrett", starNumber: "95", jerseyTitle: "Nike Vapor Elite Jersey" },
  DAL: { stadium: "AT&T Stadium", city: "Arlington, TX", baseTicketPrice: 175, starPlayer: "CeeDee Lamb", starNumber: "88", jerseyTitle: "Nike Vapor Elite Jersey" },
  DEN: { stadium: "Empower Field at Mile High", city: "Denver, CO", baseTicketPrice: 142, starPlayer: "Bo Nix", starNumber: "10", jerseyTitle: "Nike Vapor Limited Jersey" },
  DET: { stadium: "Ford Field", city: "Detroit, MI", baseTicketPrice: 172, starPlayer: "Amon-Ra St. Brown", starNumber: "14", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
  GB: { stadium: "Lambeau Field", city: "Green Bay, WI", baseTicketPrice: 162, starPlayer: "Jordan Love", starNumber: "10", jerseyTitle: "Nike Game Jersey" },
  HOU: { stadium: "NRG Stadium", city: "Houston, TX", baseTicketPrice: 134, starPlayer: "C.J. Stroud", starNumber: "7", jerseyTitle: "Nike Vapor Limited Jersey" },
  IND: { stadium: "Lucas Oil Stadium", city: "Indianapolis, IN", baseTicketPrice: 109, starPlayer: "Jonathan Taylor", starNumber: "28", jerseyTitle: "Nike Game Jersey" },
  JAX: { stadium: "EverBank Stadium", city: "Jacksonville, FL", baseTicketPrice: 98, starPlayer: "Brian Thomas Jr.", starNumber: "7", jerseyTitle: "Nike Vapor Limited Jersey" },
  KC: { stadium: "GEHA Field at Arrowhead Stadium", city: "Kansas City, MO", baseTicketPrice: 178, starPlayer: "Patrick Mahomes", starNumber: "15", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
  LV: { stadium: "Allegiant Stadium", city: "Las Vegas, NV", baseTicketPrice: 158, starPlayer: "Brock Bowers", starNumber: "89", jerseyTitle: "Nike Vapor Limited Jersey" },
  LAC: { stadium: "SoFi Stadium", city: "Inglewood, CA", baseTicketPrice: 132, starPlayer: "Justin Herbert", starNumber: "10", jerseyTitle: "Nike Powder Blue Vapor Jersey" },
  LAR: { stadium: "SoFi Stadium", city: "Inglewood, CA", baseTicketPrice: 139, starPlayer: "Puka Nacua", starNumber: "17", jerseyTitle: "Nike Vapor Limited Jersey" },
  MIA: { stadium: "Hard Rock Stadium", city: "Miami Gardens, FL", baseTicketPrice: 129, starPlayer: "Jaylen Waddle", starNumber: "17", jerseyTitle: "Nike Aqua Throwback Jersey" },
  MIN: { stadium: "U.S. Bank Stadium", city: "Minneapolis, MN", baseTicketPrice: 149, starPlayer: "Justin Jefferson", starNumber: "18", jerseyTitle: "Nike Vapor Limited Jersey" },
  NE: { stadium: "Gillette Stadium", city: "Foxborough, MA", baseTicketPrice: 154, starPlayer: "Drake Maye", starNumber: "10", jerseyTitle: "Nike Game Jersey" },
  NO: { stadium: "Caesars Superdome", city: "New Orleans, LA", baseTicketPrice: 112, starPlayer: "Chris Olave", starNumber: "12", jerseyTitle: "Nike Game Jersey" },
  NYG: { stadium: "MetLife Stadium", city: "East Rutherford, NJ", baseTicketPrice: 128, starPlayer: "Malik Nabers", starNumber: "1", jerseyTitle: "Nike Vapor Limited Jersey" },
  NYJ: { stadium: "MetLife Stadium", city: "East Rutherford, NJ", baseTicketPrice: 118, starPlayer: "Garrett Wilson", starNumber: "5", jerseyTitle: "Nike Legacy Jersey" },
  PHI: { stadium: "Lincoln Financial Field", city: "Philadelphia, PA", baseTicketPrice: 184, starPlayer: "Saquon Barkley", starNumber: "26", jerseyTitle: "Nike Midnight Green Game Jersey" },
  PIT: { stadium: "Acrisure Stadium", city: "Pittsburgh, PA", baseTicketPrice: 155, starPlayer: "T.J. Watt", starNumber: "90", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
  SF: { stadium: "Levi's Stadium", city: "Santa Clara, CA", baseTicketPrice: 169, starPlayer: "Brock Purdy", starNumber: "13", jerseyTitle: "Nike Vapor F.U.S.E. Jersey" },
  SEA: { stadium: "Lumen Field", city: "Seattle, WA", baseTicketPrice: 152, starPlayer: "Jaxon Smith-Njigba", starNumber: "11", jerseyTitle: "Nike Game Jersey" },
  TB: { stadium: "Raymond James Stadium", city: "Tampa, FL", baseTicketPrice: 124, starPlayer: "Baker Mayfield", starNumber: "6", jerseyTitle: "Nike Creamsicle Alternate Jersey" },
  TEN: { stadium: "Nissan Stadium", city: "Nashville, TN", baseTicketPrice: 99, starPlayer: "Tony Pollard", starNumber: "20", jerseyTitle: "Nike Game Jersey" },
  WAS: { stadium: "Northwest Stadium", city: "Landover, MD", baseTicketPrice: 146, starPlayer: "Jayden Daniels", starNumber: "5", jerseyTitle: "Nike Burgundy Game Jersey" },
};

interface RawScheduledGame {
  id: string;
  weekNumber: number;
  weekLabel: string;
  awayAbbr: string;
  homeAbbr: string;
  date: string; // YYYY-MM-DD
  timeEt: string; // e.g. "8:15 PM ET"
  kickoffIso: string; // ISO string with offset
  broadcast: string;
  isPrimetime?: boolean;
  isHoliday?: boolean;
  homeWinPct: number;
}

const RAW_2026_SCHEDULE: RawScheduledGame[] = [
  // WEEK 14 (Dec 10 – Dec 14, 2026)
  { id: "nfl-2026-w14-min-ne", weekNumber: 14, weekLabel: "Week 14 · Thursday Night Football", awayAbbr: "MIN", homeAbbr: "NE", date: "2026-12-10", timeEt: "8:15 PM ET", kickoffIso: "2026-12-10T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, homeWinPct: 51.4 },
  { id: "nfl-2026-w14-kc-cin", weekNumber: 14, weekLabel: "Week 14 · AFC Showcase", awayAbbr: "KC", homeAbbr: "CIN", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 46.8 },
  { id: "nfl-2026-w14-ind-phi", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "IND", homeAbbr: "PHI", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "FOX", homeWinPct: 62.5 },
  { id: "nfl-2026-w14-chi-mia", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "CHI", homeAbbr: "MIA", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "FOX", homeWinPct: 49.2 },
  { id: "nfl-2026-w14-tb-bal", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "TB", homeAbbr: "BAL", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 58.6 },
  { id: "nfl-2026-w14-hou-was", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "HOU", homeAbbr: "WAS", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 52.1 },
  { id: "nfl-2026-w14-den-nyj", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "DEN", homeAbbr: "NYJ", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 45.4 },
  { id: "nfl-2026-w14-atl-cle", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "ATL", homeAbbr: "CLE", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "FOX", homeWinPct: 48.0 },
  { id: "nfl-2026-w14-ten-det", weekNumber: 14, weekLabel: "Week 14 · Regular Season", awayAbbr: "TEN", homeAbbr: "DET", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "CBS", homeWinPct: 67.3 },
  { id: "nfl-2026-w14-no-car", weekNumber: 14, weekLabel: "Week 14 · NFC South", awayAbbr: "NO", homeAbbr: "CAR", date: "2026-12-13", timeEt: "1:00 PM ET", kickoffIso: "2026-12-13T13:00:00-05:00", broadcast: "FOX", homeWinPct: 53.5 },
  { id: "nfl-2026-w14-lac-lv", weekNumber: 14, weekLabel: "Week 14 · AFC West Rivalry", awayAbbr: "LAC", homeAbbr: "LV", date: "2026-12-13", timeEt: "4:05 PM ET", kickoffIso: "2026-12-13T16:05:00-05:00", broadcast: "CBS", homeWinPct: 44.2 },
  { id: "nfl-2026-w14-nyg-sea", weekNumber: 14, weekLabel: "Week 14 · Lumen Field", awayAbbr: "NYG", homeAbbr: "SEA", date: "2026-12-13", timeEt: "4:05 PM ET", kickoffIso: "2026-12-13T16:05:00-05:00", broadcast: "FOX", homeWinPct: 64.1 },
  { id: "nfl-2026-w14-lar-sf", weekNumber: 14, weekLabel: "Week 14 · NFC West Clash", awayAbbr: "LAR", homeAbbr: "SF", date: "2026-12-13", timeEt: "4:25 PM ET", kickoffIso: "2026-12-13T16:25:00-05:00", broadcast: "FOX", homeWinPct: 55.9 },
  { id: "nfl-2026-w14-buf-gb", weekNumber: 14, weekLabel: "Week 14 · Sunday Night Football", awayAbbr: "BUF", homeAbbr: "GB", date: "2026-12-13", timeEt: "8:20 PM ET", kickoffIso: "2026-12-13T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 50.8 },
  { id: "nfl-2026-w14-pit-jax", weekNumber: 14, weekLabel: "Week 14 · Monday Night Football", awayAbbr: "PIT", homeAbbr: "JAX", date: "2026-12-14", timeEt: "8:15 PM ET", kickoffIso: "2026-12-14T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 47.6 },

  // WEEK 15 (Dec 17 – Dec 21, 2026)
  { id: "nfl-2026-w15-sf-lac", weekNumber: 15, weekLabel: "Week 15 · Thursday Night Football", awayAbbr: "SF", homeAbbr: "LAC", date: "2026-12-17", timeEt: "8:15 PM ET", kickoffIso: "2026-12-17T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, homeWinPct: 48.5 },
  { id: "nfl-2026-w15-sea-phi", weekNumber: 15, weekLabel: "Week 15 · Saturday Spotlight", awayAbbr: "SEA", homeAbbr: "PHI", date: "2026-12-19", timeEt: "5:00 PM ET", kickoffIso: "2026-12-19T17:00:00-05:00", broadcast: "FOX", isPrimetime: true, homeWinPct: 56.4 },
  { id: "nfl-2026-w15-chi-buf", weekNumber: 15, weekLabel: "Week 15 · Saturday Primetime", awayAbbr: "CHI", homeAbbr: "BUF", date: "2026-12-19", timeEt: "8:20 PM ET", kickoffIso: "2026-12-19T20:20:00-05:00", broadcast: "CBS", isPrimetime: true, homeWinPct: 59.1 },
  { id: "nfl-2026-w15-bal-pit", weekNumber: 15, weekLabel: "Week 15 · AFC North Rivalry", awayAbbr: "BAL", homeAbbr: "PIT", date: "2026-12-20", timeEt: "1:00 PM ET", kickoffIso: "2026-12-20T13:00:00-05:00", broadcast: "CBS", homeWinPct: 51.2 },
  { id: "nfl-2026-w15-cin-car", weekNumber: 15, weekLabel: "Week 15 · Regular Season", awayAbbr: "CIN", homeAbbr: "CAR", date: "2026-12-20", timeEt: "1:00 PM ET", kickoffIso: "2026-12-20T13:00:00-05:00", broadcast: "FOX", homeWinPct: 43.8 },
  { id: "nfl-2026-w15-mia-gb", weekNumber: 15, weekLabel: "Week 15 · Lambeau Field", awayAbbr: "MIA", homeAbbr: "GB", date: "2026-12-20", timeEt: "1:00 PM ET", kickoffIso: "2026-12-20T13:00:00-05:00", broadcast: "CBS", homeWinPct: 61.7 },
  { id: "nfl-2026-w15-dal-lar", weekNumber: 15, weekLabel: "Week 15 · America's Game of the Week", awayAbbr: "DAL", homeAbbr: "LAR", date: "2026-12-20", timeEt: "4:25 PM ET", kickoffIso: "2026-12-20T16:25:00-05:00", broadcast: "FOX", homeWinPct: 52.4 },
  { id: "nfl-2026-w15-den-lv", weekNumber: 15, weekLabel: "Week 15 · AFC West", awayAbbr: "DEN", homeAbbr: "LV", date: "2026-12-20", timeEt: "4:25 PM ET", kickoffIso: "2026-12-20T16:25:00-05:00", broadcast: "CBS", homeWinPct: 44.0 },
  { id: "nfl-2026-w15-det-min", weekNumber: 15, weekLabel: "Week 15 · Sunday Night Football", awayAbbr: "DET", homeAbbr: "MIN", date: "2026-12-20", timeEt: "8:20 PM ET", kickoffIso: "2026-12-20T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 51.0 },
  { id: "nfl-2026-w15-ne-kc", weekNumber: 15, weekLabel: "Week 15 · Monday Night Football", awayAbbr: "NE", homeAbbr: "KC", date: "2026-12-21", timeEt: "8:15 PM ET", kickoffIso: "2026-12-21T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 60.5 },

  // WEEK 16 (Dec 24 – Dec 28, 2026 — Includes Christmas Day Tripleheader)
  { id: "nfl-2026-w16-hou-phi", weekNumber: 16, weekLabel: "Week 16 · Christmas Eve TNF", awayAbbr: "HOU", homeAbbr: "PHI", date: "2026-12-24", timeEt: "8:15 PM ET", kickoffIso: "2026-12-24T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, isHoliday: true, homeWinPct: 57.2 },
  { id: "nfl-2026-w16-gb-chi", weekNumber: 16, weekLabel: "Week 16 · Christmas Day Tripleheader", awayAbbr: "GB", homeAbbr: "CHI", date: "2026-12-25", timeEt: "1:00 PM ET", kickoffIso: "2026-12-25T13:00:00-05:00", broadcast: "Netflix", isPrimetime: true, isHoliday: true, homeWinPct: 50.3 },
  { id: "nfl-2026-w16-buf-den", weekNumber: 16, weekLabel: "Week 16 · Christmas Day Tripleheader", awayAbbr: "BUF", homeAbbr: "DEN", date: "2026-12-25", timeEt: "4:30 PM ET", kickoffIso: "2026-12-25T16:30:00-05:00", broadcast: "Netflix", isPrimetime: true, isHoliday: true, homeWinPct: 48.1 },
  { id: "nfl-2026-w16-lar-sea", weekNumber: 16, weekLabel: "Week 16 · Christmas Night Game", awayAbbr: "LAR", homeAbbr: "SEA", date: "2026-12-25", timeEt: "8:15 PM ET", kickoffIso: "2026-12-25T20:15:00-05:00", broadcast: "Netflix", isPrimetime: true, isHoliday: true, homeWinPct: 55.6 },
  { id: "nfl-2026-w16-sf-kc", weekNumber: 16, weekLabel: "Week 16 · Late Window Showcase", awayAbbr: "SF", homeAbbr: "KC", date: "2026-12-27", timeEt: "4:25 PM ET", kickoffIso: "2026-12-27T16:25:00-05:00", broadcast: "CBS", homeWinPct: 54.0 },
  { id: "nfl-2026-w16-jax-dal", weekNumber: 16, weekLabel: "Week 16 · Sunday Night Football", awayAbbr: "JAX", homeAbbr: "DAL", date: "2026-12-27", timeEt: "8:20 PM ET", kickoffIso: "2026-12-27T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 57.5 },
  { id: "nfl-2026-w16-nyg-det", weekNumber: 16, weekLabel: "Week 16 · Monday Night Football", awayAbbr: "NYG", homeAbbr: "DET", date: "2026-12-28", timeEt: "8:15 PM ET", kickoffIso: "2026-12-28T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 68.2 },

  // WEEK 17 (Dec 31, 2026 – Jan 4, 2027)
  { id: "nfl-2026-w17-bal-cin", weekNumber: 17, weekLabel: "Week 17 · New Year's Eve TNF", awayAbbr: "BAL", homeAbbr: "CIN", date: "2026-12-31", timeEt: "8:15 PM ET", kickoffIso: "2026-12-31T20:15:00-05:00", broadcast: "Prime Video", isPrimetime: true, isHoliday: true, homeWinPct: 49.0 },
  { id: "nfl-2026-w17-den-ne", weekNumber: 17, weekLabel: "Week 17 · AFC Contenders", awayAbbr: "DEN", homeAbbr: "NE", date: "2027-01-03", timeEt: "1:00 PM ET", kickoffIso: "2027-01-03T13:00:00-05:00", broadcast: "CBS", homeWinPct: 53.0 },
  { id: "nfl-2026-w17-nyg-dal", weekNumber: 17, weekLabel: "Week 17 · NFC East", awayAbbr: "NYG", homeAbbr: "DAL", date: "2027-01-03", timeEt: "1:00 PM ET", kickoffIso: "2027-01-03T13:00:00-05:00", broadcast: "FOX", homeWinPct: 61.2 },
  { id: "nfl-2026-w17-kc-lac", weekNumber: 17, weekLabel: "Week 17 · AFC West Clash", awayAbbr: "KC", homeAbbr: "LAC", date: "2027-01-03", timeEt: "4:25 PM ET", kickoffIso: "2027-01-03T16:25:00-05:00", broadcast: "CBS", homeWinPct: 47.4 },
  { id: "nfl-2026-w17-phi-sf", weekNumber: 17, weekLabel: "Week 17 · Sunday Night Football", awayAbbr: "PHI", homeAbbr: "SF", date: "2027-01-03", timeEt: "8:20 PM ET", kickoffIso: "2027-01-03T20:20:00-05:00", broadcast: "NBC", isPrimetime: true, homeWinPct: 51.8 },
  { id: "nfl-2026-w17-hou-gb", weekNumber: 17, weekLabel: "Week 17 · Monday Night Football", awayAbbr: "HOU", homeAbbr: "GB", date: "2027-01-04", timeEt: "8:15 PM ET", kickoffIso: "2027-01-04T20:15:00-05:00", broadcast: "ESPN", isPrimetime: true, homeWinPct: 56.5 },
];

export function buildUpcomingTicketsFromSchedule(nowMs = Date.now()) {
  const cutoffMs = nowMs - 3 * 3600 * 1000;
  return RAW_2026_SCHEDULE.filter((g) => {
    const t = new Date(g.kickoffIso).getTime();
    return Number.isFinite(t) && t >= cutoffMs;
  })
    .sort((a, b) => new Date(a.kickoffIso).getTime() - new Date(b.kickoffIso).getTime())
    .map((g, idx) => {
      const homeMeta = NFL_TEAMS.find((t) => t.id === g.homeAbbr) || { id: g.homeAbbr, city: "", name: g.homeAbbr, color: "#013369" };
      const awayMeta = NFL_TEAMS.find((t) => t.id === g.awayAbbr) || { id: g.awayAbbr, city: "", name: g.awayAbbr, color: "#1E293B" };
      const venue = NFL_TEAM_VENUES[g.homeAbbr] || { stadium: "NFL Stadium", city: "USA", baseTicketPrice: 125 };
      const premiumMult = g.isHoliday ? 1.25 : g.isPrimetime ? 1.15 : 1;
      const cheapestPrice = Math.round(venue.baseTicketPrice * premiumMult);
      const lowerBowlPrice = Math.round(cheapestPrice * 1.9);
      const clubPrice = Math.round(cheapestPrice * 2.85);
      const vipPrice = Math.round(cheapestPrice * 4.5);

      return {
        id: g.id,
        name: `${awayMeta.city} ${awayMeta.name} at ${homeMeta.city} ${homeMeta.name}`,
        homeTeam: homeMeta.name,
        awayTeam: awayMeta.name,
        homeFull: `${homeMeta.city} ${homeMeta.name}`,
        awayFull: `${awayMeta.city} ${awayMeta.name}`,
        homeAbbr: g.homeAbbr,
        awayAbbr: g.awayAbbr,
        homeLogo: getLogoUrl(g.homeAbbr),
        awayLogo: getLogoUrl(g.awayAbbr),
        homeColor: homeMeta.color,
        awayColor: awayMeta.color,
        stadium: venue.stadium,
        city: venue.city,
        date: g.date,
        kickoffIso: g.kickoffIso,
        time: g.timeEt,
        weekNumber: g.weekNumber,
        weekLabel: g.weekLabel,
        broadcast: g.broadcast,
        competition: `${g.weekLabel} · ${g.broadcast}`,
        status: g.isHoliday ? "Holiday Primetime" : g.isPrimetime ? "Primetime Showcase" : "Box Office Open",
        location: `${venue.stadium}, ${venue.city}`,
        isPrimetime: Boolean(g.isPrimetime),
        isHoliday: Boolean(g.isHoliday),
        availableListings: 18 + ((idx * 17) % 64),
        winProbability: {
          home: `${g.homeWinPct.toFixed(1)}%`,
          away: `${(100 - g.homeWinPct).toFixed(1)}%`,
          homeTeam: homeMeta.name,
          awayTeam: awayMeta.name,
        },
        cheapestPrice,
        lowerBowlPrice,
        clubPrice,
        vipPrice,
        seatDetails: "Mobile QR Transfer · Verified Sec 100–300",
        imageKey: "primetime_stadium",
        url: `https://www.ticketmaster.com/search?q=${encodeURIComponent(`${homeMeta.city} ${homeMeta.name} tickets`)}`,
        isResale: idx % 3 === 1,
      };
    });
}

export interface ShopProductItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  teamId: string;
  teamLabel: string;
  player?: string;
  description: string;
  price: number;
  originalPrice: number;
  discount: number;
  rating: number;
  reviewsCount: number;
  recentOrdersLabel: string;
  fulfillmentNote: string;
  sizes?: string[];
  tag?: string;
  inStock: boolean;
  trending: boolean;
  image?: string;
  imageKey?: string;
  images?: string[];
  isPatriotsSignedMerch?: boolean;
  purchaseUrl: string;
}

const LEAGUE_BEST_SELLERS_2026: ShopProductItem[] = [
  {
    id: "fan-buf-allen-17",
    name: "Josh Allen #17 Buffalo Bills Nike Vapor F.U.S.E. Limited Jersey",
    brand: "Nike Official",
    category: "jerseys",
    teamId: "BUF",
    teamLabel: "Buffalo Bills",
    player: "Josh Allen",
    description: "No. 1 trending Fanatics & Amazon gameday jersey with stitched tackle-twill numbers, Vapor F.U.S.E. chassis, and breathable mesh side panels.",
    price: 174.99,
    originalPrice: 174.99,
    discount: 0,
    rating: 4.9,
    reviewsCount: 2418,
    recentOrdersLabel: "1K+ bought in past week",
    fulfillmentNote: "Free 2-Day Express · Official Licensed",
    sizes: ["S", "M", "L", "XL", "2XL"],
    tag: "#1 Best Seller",
    inStock: true,
    trending: true,
    imageKey: "jersey_studio",
    purchaseUrl: "https://www.fanatics.com/nfl/buffalo-bills/josh-allen-jerseys",
  },
  {
    id: "fan-phi-barkley-26",
    name: "Saquon Barkley #26 Philadelphia Eagles Nike Midnight Green Game Jersey",
    brand: "Nike Official",
    category: "jerseys",
    teamId: "PHI",
    teamLabel: "Philadelphia Eagles",
    player: "Saquon Barkley",
    description: "Top-selling Amazon & NFL Shop Midnight Green jersey with heat-sealed twill name & numbers and mesh ventilation panels.",
    price: 129.99,
    originalPrice: 139.99,
    discount: 7,
    rating: 4.9,
    reviewsCount: 1930,
    recentOrdersLabel: "800+ bought in past week",
    fulfillmentNote: "Ships within 24 hrs · Verified Official",
    sizes: ["S", "M", "L", "XL", "2XL"],
    tag: "Fanatics Top Pick",
    inStock: true,
    trending: true,
    imageKey: "jersey_studio",
    purchaseUrl: "https://www.fanatics.com/nfl/philadelphia-eagles/saquon-barkley-jerseys",
  },
  {
    id: "fan-ne-maye-10",
    name: "Drake Maye #10 New England Patriots Nike Game Jersey — Navy",
    brand: "Nike Official",
    category: "jerseys",
    teamId: "NE",
    teamLabel: "New England Patriots",
    player: "Drake Maye",
    description: "Top AFC East seller featuring breathable tricot mesh, satin woven jock tag, and bold #10 Patriots numerals.",
    price: 129.99,
    originalPrice: 129.99,
    discount: 0,
    rating: 4.8,
    reviewsCount: 1120,
    recentOrdersLabel: "600+ bought in past week",
    fulfillmentNote: "In Stock · Ships Direct",
    sizes: ["S", "M", "L", "XL", "2XL"],
    tag: "Trending Now",
    inStock: true,
    trending: true,
    imageKey: "jersey_studio",
    purchaseUrl: "https://www.fanatics.com/nfl/new-england-patriots/drake-maye-jerseys",
  },
  {
    id: "fan-chi-williams-18",
    name: "Caleb Williams #18 Chicago Bears Nike Vapor Limited Jersey",
    brand: "Nike Official",
    category: "jerseys",
    teamId: "CHI",
    teamLabel: "Chicago Bears",
    player: "Caleb Williams",
    description: "Classic Monsters of the Midway navy Vapor chassis with metallic NFL Shield collar and precision stitched trim.",
    price: 174.99,
    originalPrice: 174.99,
    discount: 0,
    rating: 4.8,
    reviewsCount: 985,
    recentOrdersLabel: "500+ bought in past week",
    fulfillmentNote: "Ships within 24 hrs",
    sizes: ["S", "M", "L", "XL", "2XL"],
    tag: "Best Seller",
    inStock: true,
    trending: true,
    imageKey: "jersey_studio",
    purchaseUrl: "https://www.fanatics.com/nfl/chicago-bears/caleb-williams-jerseys",
  },
  {
    id: "fan-sea-jsn-11",
    name: "Jaxon Smith-Njigba #11 Seattle Seahawks Nike Action & Navy Game Jersey",
    brand: "Nike Official",
    category: "jerseys",
    teamId: "SEA",
    teamLabel: "Seattle Seahawks",
    player: "Jaxon Smith-Njigba",
    description: "Official Seahawks #11 wideout jersey engineered with moisture-wicking Dri-FIT mesh side panels and crisp screen-printed graphics.",
    price: 129.99,
    originalPrice: 145.00,
    discount: 10,
    rating: 4.9,
    reviewsCount: 842,
    recentOrdersLabel: "450+ bought in past week",
    fulfillmentNote: "Ships within 24 hrs",
    sizes: ["S", "M", "L", "XL", "2XL"],
    inStock: true,
    trending: true,
    image: "/postimages/Seattle-Seahawks-Dk-Metcalf-14-Nfl-Jersey-Grosse-L-Neu-Mit-Etikett.jpg",
    imageKey: "jersey_studio",
    purchaseUrl: "https://www.fanatics.com/nfl/seattle-seahawks",
  },
  {
    id: "fan-dal-lamb-88",
    name: "CeeDee Lamb #88 Dallas Cowboys Nike Vapor Elite Player Jersey",
    brand: "Nike Official",
    category: "jerseys",
    teamId: "DAL",
    teamLabel: "Dallas Cowboys",
    player: "CeeDee Lamb",
    description: "On-field authentic pro-cut Cowboys #88 jersey with laser-perforated stretch zone and tackle-twill lettering.",
    price: 349.99,
    originalPrice: 369.99,
    discount: 5,
    rating: 5.0,
    reviewsCount: 1615,
    recentOrdersLabel: "700+ bought in past week",
    fulfillmentNote: "Authentic On-Field Cut",
    sizes: ["M", "L", "XL", "2XL"],
    tag: "Pro Authentic",
    inStock: true,
    trending: true,
    imageKey: "jersey_studio",
    purchaseUrl: "https://www.fanatics.com/nfl/dallas-cowboys/ceedee-lamb-jerseys",
  },
  {
    id: "fan-salute-hoodie-2026",
    name: "NFL Nike Salute to Service Therma-FIT Pullover Hoodie — Olive",
    brand: "Nike Sideline",
    category: "hoodies",
    teamId: "ALL",
    teamLabel: "NFL Official",
    description: "Amazon & Fanatics seasonal #1 outerwear hit. Midweight Therma-FIT fleece with tonal woven flag sleeve emblem and warm kangaroo pocket.",
    price: 99.99,
    originalPrice: 115.00,
    discount: 13,
    rating: 4.9,
    reviewsCount: 3140,
    recentOrdersLabel: "2K+ bought in past month",
    fulfillmentNote: "Free Express Delivery",
    sizes: ["S", "M", "L", "XL", "2XL"],
    tag: "Amazon & Fanatics #1",
    inStock: true,
    trending: true,
    imageKey: "salute_hoodie",
    purchaseUrl: "https://www.amazon.com/s?k=nfl+salute+to+service+hoodie",
  },
  {
    id: "fan-panini-prizm-hobby",
    name: "2026 Panini Prizm NFL Football Sealed Hobby & Silver Pack Bundle",
    brand: "Panini America",
    category: "cards",
    teamId: "ALL",
    teamLabel: "NFL Trading Cards",
    description: "Factory-sealed Panini Prizm Football Collector Box + Bonus Silver Prizm Pack. Chase rookie autographs, numbered parallels & Silver Prizms.",
    price: 299.99,
    originalPrice: 329.99,
    discount: 9,
    rating: 4.8,
    reviewsCount: 684,
    recentOrdersLabel: "500+ boxes sold this week",
    fulfillmentNote: "Factory Shrink-Wrapped · Insured",
    tag: "Collector Hit",
    inStock: true,
    trending: true,
    imageKey: "panini_cards",
    purchaseUrl: "https://www.amazon.com/s?k=panini+prizm+nfl+football+box",
  },
  {
    id: "fan-panini-optic-blaster",
    name: "2026 Panini Donruss Optic Football Factory-Sealed Blaster Box",
    brand: "Panini America",
    category: "cards",
    teamId: "ALL",
    teamLabel: "NFL Trading Cards",
    description: "Popular Amazon sports card gift pick: 6 packs per box, look for Rated Rookie Holos and Downtown! ultra-rare inserts.",
    price: 39.99,
    originalPrice: 44.99,
    discount: 11,
    rating: 4.7,
    reviewsCount: 1520,
    recentOrdersLabel: "3K+ bought in past month",
    fulfillmentNote: "Ready to Ship",
    inStock: true,
    trending: false,
    imageKey: "panini_cards",
    purchaseUrl: "https://www.amazon.com/s?k=panini+optic+football+blaster+box",
  },
  {
    id: "fan-foco-qb-bobble",
    name: "FOCO Limited-Edition Quarterback Action Resin Bobblehead (Numbered /500)",
    brand: "FOCO Collectibles",
    category: "collectibles",
    teamId: "ALL",
    teamLabel: "Official NFL Collectible",
    description: "Hand-painted and handcrafted resin stadium yard-line bobblehead by FOCO inside collector window box. Individually numbered to 500 units.",
    price: 64.99,
    originalPrice: 74.99,
    discount: 13,
    rating: 4.9,
    reviewsCount: 412,
    recentOrdersLabel: "250+ bought in past week",
    fulfillmentNote: "Collector Mint Box",
    tag: "Limited /500",
    inStock: true,
    trending: true,
    imageKey: "foco_bobblehead",
    purchaseUrl: "https://www.foco.com/collections/nfl-bobbleheads",
  },
  {
    id: "fan-riddell-speed-helmet",
    name: "Riddell Speed Authentic Full-Size Pro Helmet + Acrylic Display Pedestal",
    brand: "Riddell Official",
    category: "helmets",
    teamId: "ALL",
    teamLabel: "NFL Authentic",
    description: "Polycarbonate Speed shell with steel polyvinyl-coated facemask, 4-point chinstrap, and UV-protected acrylic display base.",
    price: 349.99,
    originalPrice: 379.99,
    discount: 8,
    rating: 4.9,
    reviewsCount: 518,
    recentOrdersLabel: "180+ bought in past month",
    fulfillmentNote: "Insured Ground Included",
    inStock: true,
    trending: false,
    imageKey: "riddell_helmet",
    purchaseUrl: "https://www.fanatics.com/nfl-helmets",
  },
  {
    id: "fan-newera-sideline-cap",
    name: "New Era 2026 Official NFL Sideline 39THIRTY Stretch Fit Cap",
    brand: "New Era",
    category: "hats",
    teamId: "SEA",
    teamLabel: "NFL Sideline",
    description: "On-field structured stretch-fit cap worn by coaches and players, featuring raised embroidered emblem and breathable Dashmark mesh.",
    price: 37.99,
    originalPrice: 41.99,
    discount: 10,
    rating: 4.8,
    reviewsCount: 1290,
    recentOrdersLabel: "900+ bought in past week",
    fulfillmentNote: "Ships within 24 hrs",
    inStock: true,
    trending: false,
    image: "/postimages/Seattle-Seahawks-NFL-Essentials-39THIRTY-Stretch-Fit-ML.jpg",
    purchaseUrl: "https://www.fanatics.com/nfl-hats",
  },
  {
    id: "m-NE-signed-merchandise",
    name: "New England Patriots Official Signed Merchandise Collection (Beckett COA)",
    brand: "Fanatics Authentic",
    category: "memorabilia",
    teamId: "NE",
    teamLabel: "New England Patriots",
    description: "Exclusive certified authentic New England Patriots official autographed collector's vault piece with tamper-evident hologram & Beckett COA.",
    price: 3500.00,
    originalPrice: 3500.00,
    discount: 0,
    rating: 5.0,
    reviewsCount: 68,
    recentOrdersLabel: "Vault Certified Collector Piece",
    fulfillmentNote: "FedEx Insured 2-Day",
    tag: "Beckett COA",
    inStock: true,
    trending: true,
    image: "/postimages/460844974351086634.jpg",
    images: [
      "/postimages/460844974351086634.jpg",
      "/postimages/New-England-Patriots.jpg",
      "/postimages/H8897-L411218893-original.jpg",
      "/postimages/59049311-1.jpg",
      "/postimages/s-l1600.jpg",
      "/postimages/original.jpg",
      "/postimages/2545198.jpg"
    ],
    isPatriotsSignedMerch: true,
    purchaseUrl: "https://www.fanatics.com/nfl/new-england-patriots/collectibles-and-memorabilia",
  },
];

export function getCuratedShopCatalog(opts: {
  teamId?: string;
  category?: string;
  search?: string;
}): ShopProductItem[] {
  const { teamId = "ALL", category = "all", search = "" } = opts;

  let baseList: ShopProductItem[] = [];

  if (!teamId || teamId === "ALL") {
    baseList = [...LEAGUE_BEST_SELLERS_2026];
  } else {
    const teamMeta = NFL_TEAMS.find((t) => t.id === teamId) || { id: teamId, city: "Minnesota", name: "Vikings" };
    const venue = NFL_TEAM_VENUES[teamId] || NFL_TEAM_VENUES.MIN;

    const teamCatalog: ShopProductItem[] = [
      {
        id: `m-${teamMeta.id}-jersey`,
        name: `${venue.starPlayer} #${venue.starNumber} ${teamMeta.city} ${teamMeta.name} ${venue.jerseyTitle}`,
        brand: "Nike Official",
        category: "jerseys",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        player: venue.starPlayer,
        description: `Authentic Nike Vapor jersey featuring crisp ${venue.starPlayer} (#${venue.starNumber}) graphics, breathable side mesh panels, and satin woven NFL Shield.`,
        price: 159.99,
        originalPrice: 174.99,
        discount: 9,
        rating: 4.9,
        reviewsCount: 642,
        recentOrdersLabel: "300+ bought in past week",
        fulfillmentNote: "Ships within 24 hrs · Official Licensed",
        sizes: ["S", "M", "L", "XL", "2XL"],
        tag: "Team Best Seller",
        inStock: true,
        trending: true,
        image: teamMeta.id === "SEA"
          ? "/postimages/Seattle-Seahawks-Dk-Metcalf-14-Nfl-Jersey-Grosse-L-Neu-Mit-Etikett.jpg"
          : undefined,
        imageKey: "jersey_studio",
        purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${teamMeta.city} ${teamMeta.name} ${venue.starPlayer} jersey`)}`,
      },
      {
        id: `m-${teamMeta.id}-salute-hoodie`,
        name: `${teamMeta.city} ${teamMeta.name} Nike Salute to Service Therma-FIT Hoodie`,
        brand: "Nike Sideline",
        category: "hoodies",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        description: `Official Therma-FIT sideline pullover engineered with double-brushed fleece, woven American flag patch, and ${teamMeta.name} chest crest.`,
        price: 99.99,
        originalPrice: 115.00,
        discount: 13,
        rating: 4.9,
        reviewsCount: 418,
        recentOrdersLabel: "250+ bought in past week",
        fulfillmentNote: "Free Express Shipping",
        sizes: ["S", "M", "L", "XL", "2XL"],
        tag: "Top Rated",
        inStock: true,
        trending: true,
        image: teamMeta.id === "SEA"
          ? "/postimages/Seattle-Seahawks-Initial-Home-Sideline-Men-s-Nike-Dri-FIT-NFL-Pullover-Hoodie.jpg"
          : undefined,
        imageKey: "salute_hoodie",
        purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${teamMeta.city} ${teamMeta.name} salute to service hoodie`)}`,
      },
      {
        id: `m-${teamMeta.id}-panini-cards`,
        name: `2026 Panini Prizm ${teamMeta.city} ${teamMeta.name} Collector Hobby Box`,
        brand: "Panini America",
        category: "cards",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        description: `Factory-sealed Panini Prizm NFL box featuring team parallels, rookie silver prizms, and ${venue.starPlayer} chase inserts.`,
        price: 279.99,
        originalPrice: 299.99,
        discount: 7,
        rating: 4.8,
        reviewsCount: 204,
        recentOrdersLabel: "150+ bought in past week",
        fulfillmentNote: "Factory Shrink-Wrapped",
        tag: "Collector Drop",
        inStock: true,
        trending: true,
        imageKey: "panini_cards",
        purchaseUrl: `https://www.amazon.com/s?k=${encodeURIComponent(`${teamMeta.name} panini prizm`)}`,
      },
      {
        id: `m-${teamMeta.id}-foco-bobble`,
        name: `FOCO ${venue.starPlayer} ${teamMeta.name} Limited Edition Bobblehead`,
        brand: "FOCO Collectibles",
        category: "collectibles",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        player: venue.starPlayer,
        description: `Individually numbered handcrafted FOCO resin collectible on miniature ${venue.stadium} turf base.`,
        price: 64.99,
        originalPrice: 74.99,
        discount: 13,
        rating: 4.9,
        reviewsCount: 164,
        recentOrdersLabel: "90+ bought this week",
        fulfillmentNote: "Mint Packaging",
        inStock: true,
        trending: false,
        imageKey: "foco_bobblehead",
        purchaseUrl: `https://www.foco.com/search?q=${encodeURIComponent(venue.starPlayer)}`,
      },
      {
        id: `m-${teamMeta.id}-helmet`,
        name: `${teamMeta.city} ${teamMeta.name} Riddell Speed Authentic Display Helmet`,
        brand: "Riddell Official",
        category: "helmets",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        description: `Full-size polycarbonate Riddell Speed replica helmet with metallic facemask and display base.`,
        price: 349.99,
        originalPrice: 369.99,
        discount: 5,
        rating: 4.9,
        reviewsCount: 128,
        recentOrdersLabel: "65+ bought this month",
        fulfillmentNote: "Insured Courier Included",
        inStock: true,
        trending: false,
        image: teamMeta.id === "SEA"
          ? "/postimages/(Autographed)-Seahawks-Steve-Largent-HOF-1995-Signed-Lunar-Speed-Mini-Helmet-BAS-Witnessed.jpg"
          : undefined,
        imageKey: "riddell_helmet",
        purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${teamMeta.city} ${teamMeta.name} helmet`)}`,
      },
      {
        id: `m-${teamMeta.id}-hat`,
        name: `${teamMeta.city} ${teamMeta.name} New Era 2026 Sideline 39THIRTY Cap`,
        brand: "New Era",
        category: "hats",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        description: `Official on-field New Era 39THIRTY stretch-fit cap with raised embroidered ${teamMeta.name} crest.`,
        price: 37.99,
        originalPrice: 41.99,
        discount: 10,
        rating: 4.8,
        reviewsCount: 388,
        recentOrdersLabel: "300+ bought this week",
        fulfillmentNote: "Ships within 24 hrs",
        inStock: true,
        trending: false,
        image: teamMeta.id === "SEA"
          ? "/postimages/Seattle-Seahawks-NFL-Essentials-39THIRTY-Stretch-Fit-ML.jpg"
          : "/postimages/1528e7dd107557d7b35d48f4a8564c99cap.jpg",
        purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${teamMeta.city} ${teamMeta.name} hats`)}`,
      },
      {
        id: teamMeta.id === "NE" ? "m-NE-signed-merchandise" : `m-${teamMeta.id}-memorabilia`,
        name: teamMeta.id === "NE"
          ? "New England Patriots Official Signed Merchandise Collection"
          : `${venue.starPlayer} Autographed Official Wilson NFL Football (Beckett COA)`,
        brand: "Fanatics Authentic",
        category: "memorabilia",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        player: venue.starPlayer,
        description: teamMeta.id === "NE"
          ? "Exclusive certified authentic New England Patriots official autographed collector's vault piece with tamper-evident hologram & Beckett COA."
          : `Hand-signed official Wilson NFL leather football by ${venue.starPlayer}, authenticated with serialized Beckett hologram & certificate.`,
        price: teamMeta.id === "NE" ? 3500.00 : 599.00,
        originalPrice: teamMeta.id === "NE" ? 3500.00 : 649.00,
        discount: teamMeta.id === "NE" ? 0 : 8,
        rating: 5.0,
        reviewsCount: teamMeta.id === "NE" ? 68 : 44,
        recentOrdersLabel: "Authenticated Vault Piece",
        fulfillmentNote: "Insured 2-Day Delivery",
        tag: "Beckett COA",
        inStock: true,
        trending: true,
        image: teamMeta.id === "NE"
          ? "/postimages/460844974351086634.jpg"
          : teamMeta.id === "SEA"
          ? "/postimages/DK-Metcalf-Autographed-Seahawks-Football.jpg"
          : "/postimages/d970707799e1f952db7ea1ea6ddf218bmemo.jpg",
        images: teamMeta.id === "NE"
          ? [
              "/postimages/460844974351086634.jpg",
              "/postimages/New-England-Patriots.jpg",
              "/postimages/H8897-L411218893-original.jpg",
              "/postimages/59049311-1.jpg",
              "/postimages/s-l1600.jpg",
              "/postimages/original.jpg",
              "/postimages/2545198.jpg",
            ]
          : undefined,
        isPatriotsSignedMerch: teamMeta.id === "NE",
        purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${teamMeta.city} ${teamMeta.name} memorabilia`)}`,
      },
      {
        id: `m-${teamMeta.id}-limited`,
        name: `${teamMeta.city} ${teamMeta.name} Pro Standard Wool & Leather Heritage Jacket`,
        brand: "Pro Standard",
        category: "limited",
        teamId: teamMeta.id,
        teamLabel: `${teamMeta.city} ${teamMeta.name}`,
        description: `Heavyweight melton wool body with genuine leather sleeves and chenille ${teamMeta.name} heritage patches.`,
        price: 360.00,
        originalPrice: 450.00,
        discount: 20,
        rating: 4.9,
        reviewsCount: 52,
        recentOrdersLabel: "Limited Seasonal Run",
        fulfillmentNote: "Free Insured Shipping",
        sizes: ["S", "M", "L", "XL", "2XL"],
        inStock: true,
        trending: false,
        image: teamMeta.id === "SEA"
          ? "/postimages/Pro-Standard-NFL-SEATTLE-SEAHAWKS-OLD-ENGLISH-MEN-S-RIB-WOOL-VARSITY-JACKET-(MIDNIGHT-NAVY-WHITE)-M.jpg"
          : "/postimages/4bbf77eabd2406831269772d206b3186.jpg",
        purchaseUrl: `https://www.fanatics.com/?query=${encodeURIComponent(`${teamMeta.city} ${teamMeta.name} varsity jacket`)}`,
      },
    ];

    baseList = teamCatalog;
  }

  let filtered = baseList;
  if (category && category !== "all") {
    filtered = filtered.filter((p) => p.category.toLowerCase() === category.toLowerCase());
  }
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.teamLabel.toLowerCase().includes(q) ||
        (p.player && p.player.toLowerCase().includes(q))
    );
  }

  return filtered;
}
