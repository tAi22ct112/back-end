const EARTH_RADIUS_KM = 6371;
const GEOHASH_BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

const GEOHASH_NEIGHBORS = {
  n: ["p0r21436x8zb9dcf5h7kjnmqesgutwvy", "bc01fg45238967deuvhjyznpkmstqrwx"],
  s: ["14365h7k9dcfesgujnmqp0r2twvyx8zb", "238967debc01fg45kmstqrwxuvhjyznp"],
  e: ["bc01fg45238967deuvhjyznpkmstqrwx", "p0r21436x8zb9dcf5h7kjnmqesgutwvy"],
  w: ["238967debc01fg45kmstqrwxuvhjyznp", "14365h7k9dcfesgujnmqp0r2twvyx8zb"]
} as const;

const GEOHASH_BORDERS = {
  n: ["prxz", "bcfguvyz"],
  s: ["028b", "0145hjnp"],
  e: ["bcfguvyz", "prxz"],
  w: ["0145hjnp", "028b"]
} as const;

const GEOHASH_MIN_CELL_KM: Record<number, number> = {
  1: 5000,
  2: 625,
  3: 156,
  4: 19.5,
  5: 4.89,
  6: 0.61,
  7: 0.153,
  8: 0.0191,
  9: 0.00477,
  10: 0.000596,
  11: 0.000149,
  12: 0.0000186
};

const toRad = (deg: number): number => (deg * Math.PI) / 180;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
};

export const encodeGeohash = (latitude: number, longitude: number, precision = 9): string => {
  let latMin = -90;
  let latMax = 90;
  let lonMin = -180;
  let lonMax = 180;
  let bit = 0;
  let current = 0;
  let isEvenBit = true;
  let hash = "";

  const lat = clamp(latitude, -90, 90);
  const lon = clamp(longitude, -180, 180);
  const boundedPrecision = clamp(Math.floor(precision), 1, 12);

  while (hash.length < boundedPrecision) {
    if (isEvenBit) {
      const mid = (lonMin + lonMax) / 2;
      if (lon >= mid) {
        current = (current << 1) + 1;
        lonMin = mid;
      } else {
        current <<= 1;
        lonMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        current = (current << 1) + 1;
        latMin = mid;
      } else {
        current <<= 1;
        latMax = mid;
      }
    }

    isEvenBit = !isEvenBit;
    bit += 1;

    if (bit === 5) {
      hash += GEOHASH_BASE32[current];
      bit = 0;
      current = 0;
    }
  }

  return hash;
};

const geohashAdjacent = (hash: string, direction: keyof typeof GEOHASH_NEIGHBORS): string => {
  if (!hash) return hash;

  const normalized = hash.toLowerCase();
  const lastChar = normalized[normalized.length - 1];
  const parent = normalized.slice(0, -1);
  const parity = normalized.length % 2 === 0 ? 0 : 1;
  const borderSet = GEOHASH_BORDERS[direction][parity];
  const neighborSet = GEOHASH_NEIGHBORS[direction][parity];

  const resolvedParent =
    parent && borderSet.includes(lastChar) ? geohashAdjacent(parent, direction) : parent;
  const neighborIndex = neighborSet.indexOf(lastChar);

  if (neighborIndex === -1) {
    return normalized;
  }

  return `${resolvedParent}${GEOHASH_BASE32[neighborIndex]}`;
};

const geohashNeighbors = (hash: string): string[] => {
  const north = geohashAdjacent(hash, "n");
  const south = geohashAdjacent(hash, "s");
  const east = geohashAdjacent(hash, "e");
  const west = geohashAdjacent(hash, "w");

  return [north, south, east, west, geohashAdjacent(north, "e"), geohashAdjacent(north, "w"), geohashAdjacent(south, "e"), geohashAdjacent(south, "w")].filter(Boolean);
};

export const geohashPrecisionForRadius = (radiusKm: number): number => {
  const safeRadius = Math.max(radiusKm, 0.05);

  for (let precision = 9; precision >= 1; precision -= 1) {
    const minCellKm = GEOHASH_MIN_CELL_KM[precision];
    if (minCellKm * 1.5 >= safeRadius) {
      return precision;
    }
  }

  return 1;
};

export const geohashPrefixesForRadiusSearch = (
  latitude: number,
  longitude: number,
  radiusKm: number
): string[] => {
  const precision = geohashPrecisionForRadius(radiusKm);
  const center = encodeGeohash(latitude, longitude, precision);
  return Array.from(new Set([center, ...geohashNeighbors(center)]));
};
