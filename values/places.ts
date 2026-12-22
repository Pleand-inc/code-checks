import { type Kind, kindOf, plain } from "code-checks/values/kind";
import { count, whole } from "code-checks/values/sets";

export const place = kindOf(["place"], count);

export type Place = Kind<typeof place>;

export const days = kindOf(["days"], whole);

export type Days = Kind<typeof days>;

export function at<Item>(list: readonly Item[], where: Place) {
  return list[plain(where)];
}

export function placed<Item>(list: readonly Item[]) {
  return list.map((item, index) => ({ item, place: place.of(index) }));
}
