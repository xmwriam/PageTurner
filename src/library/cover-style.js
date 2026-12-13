/** The generated cover used when a book has no picture: the same title always gets the same colours. */

export function coverHue(title) {
  return [...title].reduce((hue, character) => (hue * 31 + character.charCodeAt(0)) % 360, 7);
}

export function coverGradient(title) {
  const hue = coverHue(title);
  return `linear-gradient(160deg, hsl(${hue}, 42%, 38%), hsl(${(hue + 40) % 360}, 45%, 26%))`;
}
