import { plain } from "code-checks/values/kind";
import { type Place, place } from "code-checks/values/places";

export function endOf(list: ArrayLike<unknown>) {
  return place.of(list.length);
}

export function placeAfter(from: Place, passed: ArrayLike<unknown>) {
  return place.of(plain(from) + passed.length);
}

export function nextPlace(from: Place) {
  return place.of(plain(from) + 1);
}

export function textBetween(text: string, from: Place, to: Place) {
  return text.slice(plain(from), plain(to));
}
