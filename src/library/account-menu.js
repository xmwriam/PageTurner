/** The small round account button in the corner of the library, and the menu it opens (email + sign out). */

/** @param {{ button: HTMLElement, menu: HTMLElement }} elements */
export function bindAccountMenu({ button, menu }) {
  function setOpen(open) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }

  button.addEventListener("click", () => setOpen(menu.hidden));
  document.addEventListener("click", (event) => {
    if (!menu.hidden && !menu.contains(event.target) && !button.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", (event) => event.key === "Escape" && setOpen(false));

  return {
    /** Shows the button with the person's initial (or hides it when signed out). */
    showFor(email) {
      button.hidden = !email;
      button.textContent = email ? email[0].toUpperCase() : "";
      menu.querySelector("#user-email").textContent = email ?? "";
      if (!email) setOpen(false);
    },
  };
}
