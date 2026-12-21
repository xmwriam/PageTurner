/** Lets people drag files from their computer onto the page. Shows an overlay while dragging. */

/**
 * @param {{ overlay: HTMLElement, onFiles: (files: File[]) => void, isEnabled?: () => boolean }} options
 */
export function bindDropZone({ overlay, onFiles, isEnabled = () => true }) {
  let depth = 0; // dragenter/dragleave fire for every child element, so count instead of toggling

  const carriesFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes("Files");

  document.addEventListener("dragenter", (event) => {
    if (!isEnabled() || !carriesFiles(event)) return;
    event.preventDefault();
    depth++;
    overlay.hidden = false;
  });
  document.addEventListener("dragover", (event) => {
    if (isEnabled() && carriesFiles(event)) event.preventDefault(); // required, or the browser won't allow a drop
  });
  document.addEventListener("dragleave", (event) => {
    if (!carriesFiles(event)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0) overlay.hidden = true;
  });
  document.addEventListener("drop", (event) => {
    if (!carriesFiles(event)) return;
    depth = 0;
    overlay.hidden = true;
    if (!isEnabled()) return;
    event.preventDefault();
    onFiles([...event.dataTransfer.files]);
  });
}
