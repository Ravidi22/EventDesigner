import type { FilmEvent } from "../types";
import hall from "./hall.webp";
import hallS from "./hall-s.webp";
import hallNight from "./hall-night.webp";
import hallNightS from "./hall-night-s.webp";
import hallInk from "./hall-ink.webp";
import hallInkS from "./hall-ink-s.webp";
import hallMap from "./hall-map.webp";
import hallBloom from "./hall-bloom.webp";
import hallSpark from "./hall-spark.webp";
import table from "./table.webp";
import tableS from "./table-s.webp";
import tableNight from "./table-night.webp";
import tableNightS from "./table-night-s.webp";
import tableInk from "./table-ink.webp";
import tableInkS from "./table-ink-s.webp";
import tableMap from "./table-map.webp";
import tableBloom from "./table-bloom.webp";
import tableSpark from "./table-spark.webp";
import chandelier from "./chandelier.webp";
import chandelierS from "./chandelier-s.webp";
import chandelierInk from "./chandelier-ink.webp";
import chandelierInkS from "./chandelier-ink-s.webp";
import chandelierMap from "./chandelier-map.webp";
import chandelierBloom from "./chandelier-bloom.webp";
import chandelierSpark from "./chandelier-spark.webp";
import planInk from "./plan-ink.webp";
import planInkS from "./plan-ink-s.webp";
import planMap from "./plan-map.webp";
import hallRoom from "./hall-room.webp";
import hallRoomS from "./hall-room-s.webp";
import hallRoomNight from "./hall-room-night.webp";
import hallRoomNightS from "./hall-room-night-s.webp";

/** "Espresso draped ivory clouds", and midnight blue at night: the house's own event, and the first one every device sees. */
export const EVENT_01: FilmEvent = {
  id: "01",
  hall: { photo: [hall, hallS], night: [hallNight, hallNightS], ink: [hallInk, hallInkS], map: hallMap, bloom: hallBloom, spark: hallSpark },
  table: { photo: [table, tableS], night: [tableNight, tableNightS], ink: [tableInk, tableInkS], map: tableMap, bloom: tableBloom, spark: tableSpark },
  chandelier: { photo: [chandelier, chandelierS], ink: [chandelierInk, chandelierInkS], map: chandelierMap, bloom: chandelierBloom, spark: chandelierSpark },
  plan: { ink: [planInk, planInkS], map: planMap },
  draped: { photo: [hallRoom, hallRoomS], night: [hallRoomNight, hallRoomNightS] },
};
