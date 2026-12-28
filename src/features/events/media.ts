import afroNight from "./media/afro-night.jpg";
import beachDrums from "./media/beach-drums-poster.jpg";
import blockParty from "./media/block-party.jpg";
import goldCarnival from "./media/gold-carnival.jpg";
import greenDance from "./media/green-dance.jpg";
import grownDisco from "./media/grown-disco.jpg";
import hall from "./media/hall.jpg";
import balcony from "./media/balcony.jpg";
import pinkTrio from "./media/pink-trio.jpg";
import mural from "./media/mural-trio.jpg";
import ife from "./media/p-ife.jpg";
import kwame from "./media/p-kwame.jpg";
import morenike from "./media/p-morenike.jpg";
import thandi from "./media/p-thandi.jpg";
import zuri from "./media/p-zuri.jpg";
import dj from "./media/night-out-poster.jpg";
import paint from "./media/paint-portrait.jpg";
import road from "./media/road-poster.jpg";
import rooftop from "./media/rooftop-bar.jpg";
import skewers from "./media/skewers.jpg";
import supper from "./media/supper.jpg";

/** Photos the organiser can pick from. TODO(backend): their own uploads. */
export const PHOTOS = {
  afroNight,
  beachDrums,
  blockParty,
  goldCarnival,
  greenDance,
  grownDisco,
  hall,
  balcony,
  pinkTrio,
  mural,
  ife,
  kwame,
  morenike,
  thandi,
  zuri,
  dj,
  paint,
  road,
  rooftop,
  skewers,
  supper,
};
export const LIBRARY: { src: string; name: string }[] = [
  { src: afroNight, name: "Dancer in red light" },
  { src: dj, name: "DJ from behind the decks" },
  { src: blockParty, name: "Friends dancing at night" },
  { src: grownDisco, name: "Man laughing on a dance floor" },
  { src: rooftop, name: "DJ and friends at a bar" },
  { src: beachDrums, name: "Man in red cloth under a pale sky" },
  { src: goldCarnival, name: "Gold feathered headdress" },
  { src: road, name: "Masqueraders on the road" },
  { src: greenDance, name: "Dancer in green feathers" },
  { src: paint, name: "Portrait with a parrot" },
  { src: balcony, name: "Three friends on a red balcony" },
  { src: pinkTrio, name: "Three women in pink light" },
  { src: mural, name: "Friends in front of a mural" },
  { src: hall, name: "Bright exhibition hall" },
  { src: supper, name: "Table full of dishes" },
  { src: skewers, name: "Grilled skewers" },
];

/** Accents to start from: the BRDRS palette and the two sample events' own colours. */
export const ACCENTS = [
  { name: "Detty blue", hex: "#0b66f5" },
  { name: "Mash Up pink", hex: "#e0115f" },
  { name: "Poui yellow", hex: "#ffc21f" },
  { name: "Oxblood", hex: "#8f0d1f" },
  { name: "Lagoon", hex: "#12a08c" },
  { name: "Violet", hex: "#8b3dff" },
  { name: "Sunset", hex: "#ff8a4c" },
];
