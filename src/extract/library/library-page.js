/** Entry point of the library page (index.html): sign in, upload books, open or delete them. */
import "../styles/library.css";
import { $ } from "../lib/dom.js";
import { isConfigured } from "../config.js";
import { getSupabase } from "../lib/supabase-client.js";
import { listBooks, listProgress, deleteBook } from "../lib/books-api.js";
import { setupAuth } from "./auth-view.js";
import { createBookGrid } from "./book-grid.js";
import { uploadFiles } from "./upload.js";

function main() {
  if (!isConfigured) {
    $("#fatal-error").textContent =
      "Supabase isn’t configured. Copy .env.example to .env.local, fill it in, then restart the dev server.";
    return;
  }

  const supabase = getSupabase();
  const setStatus = (text) => ($("#upload-status").textContent = text);
  let userId = null;

  const grid = createBookGrid($("#book-grid"), {
    onOpen: (bookId) => (location.href = `reader.html#book=${bookId}`),
    onDelete: async (book) => {
      try {
        await deleteBook(supabase, book);
      } catch (error) {
        setStatus(`Couldn’t delete: ${error.message}`);
      }
      await refresh();
    },
  });

  async function refresh() {
    try {
      const [books, progress] = await Promise.all([listBooks(supabase), listProgress(supabase)]);
      grid.render(books, progress);
      $("#empty-hint").hidden = books.length > 0;
    } catch (error) {
      setStatus(`Couldn’t load your books: ${error.message}`);
    }
  }

  setupAuth({
    supabase,
    onSession(session) {
      userId = session?.user.id ?? null;
      $("#auth-section").hidden = Boolean(session);
      $("#library-section").hidden = !session;
      if (session) setTimeout(refresh, 0); // never await Supabase calls inside the auth callback
    },
  });

  $("#upload-btn").addEventListener("click", () => $("#file-input").click());
  $("#file-input").addEventListener("change", async (event) => {
    const files = [...event.target.files];
    event.target.value = "";
    $("#upload-btn").disabled = true;
    await uploadFiles({ files, supabase, userId, onStatus: setStatus, onBookAdded: refresh });
    $("#upload-btn").disabled = false;
  });
}

main();
