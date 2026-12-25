// Random boards for the workshop, by what presents they have (bowed, which
// stick on touching; plain, which stick when glued; or some of each) and how
// they start, sized so the page can search one through in a moment: glue
// multiplies the states a board has, so boards with plain presents are
// smaller. Tuned with tools/survey.mjs.
const SMALL = { w: 7, h: 7, blocks: 6 };
const MID = { w: 8, h: 8, blocks: 9 };
export const BOARDS = {
  "bows/singles": { ...MID, tiles: "AABBs", size: 3, most: 14, least: 6 },
  "bows/polys": { ...MID, tiles: "ABs", polys: 2, bows: true, size: 4, most: 14, least: 5 },
  "plain/singles": { ...SMALL, tiles: "aabb", size: 4, most: 14, least: 5 },
  "plain/polys": { ...SMALL, tiles: "ab", polys: 2, size: 4, most: 14, least: 5 },
  "mixed/singles": { ...SMALL, tiles: "AAbbs", size: 4, most: 14, least: 5 },
  "mixed/polys": { ...SMALL, tiles: "Ab", polys: 2, bows: true, size: 4, most: 14, least: 5 },
};
