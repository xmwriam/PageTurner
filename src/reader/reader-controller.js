/**
 * Connects the three pieces of reading: the session (where we are), the view (what's drawn)
 * and the progress saver (remembering the position). The page script calls these methods.
 */
import { BookSession } from "./book-session.js";

export function createReaderController({ view, onPageShown = () => {} }) {
  let session = null;
  let saver = null;

  function describe() {
    return {
      bookTitle: session.bookTitle,
      chapterIndex: session.chapterIndex,
      where: `${session.chapter.title} · page ${session.pageIndex + 1} of ${session.pageCount}`,
      percent: session.percent,
    };
  }

  function render() {
    const { from, to } = session.pageRange;
    view.renderPage(session.chapter, from, to);
    const status = describe();
    view.renderStatus(status);
    saver.save(session.position);
    onPageShown(status);
  }

  /** Runs a move on the session and redraws if it actually moved. */
  function move(action) {
    if (!session || !action()) return false;
    render();
    return true;
  }

  return {
    open(book, { saved, saver: progressSaver }) {
      saver?.flush?.();
      saver = progressSaver;
      session = new BookSession(book, (chapter) => view.paginate(chapter), saved);
      view.setBook(book);
      render();
    },
    flushProgress: () => saver?.flush?.(),
    get isOpen() {
      return session !== null;
    },
    get isAtStart() {
      return session?.isAtStart ?? true;
    },
    get isAtEnd() {
      return session?.isAtEnd ?? true;
    },
    describe: () => (session ? describe() : null),
    next: () => move(() => session.next()),
    prev: () => move(() => session.prev()),
    chapterStep: (delta) => move(() => session.goToChapter(session.chapterIndex + delta)),
    goToChapter: (index) => move(() => session.goToChapter(index)),
    /** Page size changed (zoom or resize): re-split the chapter but stay on the same passage. */
    repaginate() {
      if (!session) return;
      session.repaginate();
      render();
    },
  };
}
