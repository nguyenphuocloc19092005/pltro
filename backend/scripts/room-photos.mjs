/**
 * Free-to-use interior photos from Unsplash (Unsplash License: free for commercial and
 * non-commercial use, no attribution required). Used only for demo data.
 */
const PARAMS = '?auto=format&fit=crop&w=1200&q=70';
const url = (id) => `https://images.unsplash.com/photo-${id}${PARAMS}`;

const BEDROOMS = [
  '1765464184843-105e144bd54b',
  '1758098491492-6501dfb2ae7d',
  '1781249144235-7dff19f6e7db',
  '1786886393825-a2aff98f5f0a',
  '1734599505058-6653a0d8d3ff',
  '1781249144056-ec397e444dfa',
  '1734599511415-cb4a52aea2fe',
  '1780884864627-3e1664eb8feb',
  '1781249144129-4ba0869707f5',
  '1780884864607-8601237e4b22',
  '1781249144182-b79f4a1d6a3a',
  '1702014857653-dcea938d51f0',
  '1652882860938-f90aa298e644',
  '1652882860902-7c6b0f88ef23',
  '1585128792103-0b591f96512e',
  '1702014859878-5d4743176d28',
].map(url);

/** Shared rooms (ký túc xá) get the bunk-bed photo first. */
const BUNK_BED = url('1734599505101-66d53bd36927');

const KITCHEN_LIVING = [
  '1702014862053-946a122b920d',
  '1665153515938-97aac6893f2c',
  '1702014861449-202805baa272',
  '1702014861373-527115231f8c',
  '1702014859908-d48b9b844240',
  '1702014860012-e0139aae6f69',
  '1785232244548-5cfe6fb60418',
].map(url);

const BATHROOMS = [
  '1552321554-5fefe8c9ef14',
  '1587527901949-ab0341697c1e',
  '1643949700215-e61cdca053f7',
  '1560448075-bb485b067938',
  '1630699376443-a79cea41ed80',
  '1737233523182-99e287258d58',
  '1643949700830-2420cd030678',
  '1737233536991-8ee3f92b7781',
].map(url);

/**
 * 3 photos per room, deterministic by index so re-running gives the same result:
 * main bedroom, kitchen/living (only if the room has a kitchen) or a second bedroom angle, bathroom.
 */
export function photosForRoom(index, amenities, maxOccupants) {
  const main = maxOccupants >= 4 ? BUNK_BED : BEDROOMS[index % BEDROOMS.length];
  const second = amenities.includes('KITCHEN')
    ? KITCHEN_LIVING[index % KITCHEN_LIVING.length]
    : BEDROOMS[(index + 7) % BEDROOMS.length];
  const bathroom = BATHROOMS[index % BATHROOMS.length];
  return [main, second, bathroom];
}
