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
  const chapters = CHAPTER_TITLES.map((title, chapterIndex) => {
    const paragraphs = Array.from({ length: PARAGRAPHS_PER_CHAPTER }, (_, p) =>
      Array.from({ length: 3 + (p % 2) }, (_, s) => SENTENCES[(p * 2 + s + chapterIndex) % SENTENCES.length]).join(" "),
    );
    // Include a couple of rich-text passages so the sample book showcases emphasis and blockquotes.
    if (chapterIndex === 0) {
      paragraphs.splice(1, 0, {
        runs: [
          { text: "He had promised himself he would " },
          { text: "never", em: true },
          { text: " let the lamp go dark — not while a single boat remained beyond the breakwater." },
        ],
      });
      paragraphs.splice(3, 0, {
        kind: "quote",
        runs: [
          { text: "Keep the northern lens clear until dawn. " },
          { text: "Do not answer the bell.", strong: true },
        ],
      });
    }
    return { title: `Chapter ${chapterIndex + 1}: ${title}`, paragraphs };
  });
  return { title: "The Last Light (sample)", author: "Sample", format: "epub", chapters };
}
