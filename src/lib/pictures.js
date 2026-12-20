import { Fish, Sailboat, Sun, Star, Cat, Dog, Apple, Moon, Heart, TreePine, Car, Bird } from "lucide-react";

// Picture sign-in for KG to Grade 2 (Myri, 20 Dec 2026). Same ids and order as the
// student-logins edge function. Labels: English, then French for the printed card.
export const PICTURES = [
  { id: "fish", en: "fish", fr: "poisson", Icon: Fish, color: "#1F6FAF" },
  { id: "boat", en: "boat", fr: "bateau", Icon: Sailboat, color: "#1F6FAF" },
  { id: "sun", en: "sun", fr: "soleil", Icon: Sun, color: "#B07A00" },
  { id: "star", en: "star", fr: "étoile", Icon: Star, color: "#B07A00" },
  { id: "cat", en: "cat", fr: "chat", Icon: Cat, color: "#801524" },
  { id: "dog", en: "dog", fr: "chien", Icon: Dog, color: "#801524" },
  { id: "apple", en: "apple", fr: "pomme", Icon: Apple, color: "#2F7A5C" },
  { id: "moon", en: "moon", fr: "lune", Icon: Moon, color: "#4B3F8F" },
  { id: "heart", en: "heart", fr: "cœur", Icon: Heart, color: "#B23A3A" },
  { id: "tree", en: "tree", fr: "arbre", Icon: TreePine, color: "#2F7A5C" },
  { id: "car", en: "car", fr: "voiture", Icon: Car, color: "#3B4A4C" },
  { id: "bird", en: "bird", fr: "oiseau", Icon: Bird, color: "#946200" }
];
export const pictureById = (id) => PICTURES.find((p) => p.id === id);
