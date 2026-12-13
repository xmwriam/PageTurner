/** A short made-up book so the reader can be tried without uploading anything. */

const SENTENCES = [
  "The lighthouse keeper had not spoken to anyone in three weeks, and the silence had begun to feel like a second kind of weather.",
  "She walked along the harbour wall, counting the boats that had not yet come home.",
  "“You shouldn’t have come here,” he said, without looking up from the lamp he was mending.",
  "By evening the fog had thickened into something almost solid, swallowing the lanterns one by one.",
  "Maria folded the letter twice and tucked it into her coat pocket, next to the key she had promised herself she would never use.",
];

const CHAPTER_TITLES = ["The Keeper", "Fog", "The Letter"];
const PARAGRAPHS_PER_CHAPTER = 14;

export function createSampleBook() {
  const chapters = CHAPTER_TITLES.map((title, chapterIndex) => ({
    title: `Chapter ${chapterIndex + 1}: ${title}`,
    paragraphs: Array.from({ length: PARAGRAPHS_PER_CHAPTER }, (_, p) =>
      Array.from({ length: 3 + (p % 2) }, (_, s) => SENTENCES[(p * 2 + s + chapterIndex) % SENTENCES.length]).join(" "),
    ),
  }));
  return { title: "The Last Light (sample)", author: "Sample", format: "epub", chapters };
}
