/** Keeps the books whose title or author contains what was typed in the search box. */
export function filterBooks(books, query) {
  const needle = query.trim().toLowerCase();
  if (!needle) return books;
  return books.filter((book) => `${book.title} ${book.author ?? ""}`.toLowerCase().includes(needle));
}
