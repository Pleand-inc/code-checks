import { type Kind, kindOf, plain } from "code-checks/values/kind";
import { count, whole } from "code-checks/values/sets";

export const place = kindOf(["place"], count);

export type Place = Kind<typeof place>;

export const days = kindOf(["days"], whole);

export type Days = Kind<typeof days>;

export const line = kindOf(["line"], {
  names: count.names,
  holds: (value) => count.holds(value) && value > 0,
});

export type Line = Kind<typeof line>;

export function at<Item>(list: readonly Item[], where: Place) {
  return list.at(plain(where));
}

export function placed<Item>(list: readonly Item[]) {
  return list.map((item, index) => ({ item, place: place.of(index) }));
}
