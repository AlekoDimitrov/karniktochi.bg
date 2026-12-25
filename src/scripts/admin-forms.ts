// Every admin form that reloads the page: sending it twice sends it once, and before one form is sent the page says if
// another form (another order's note, another size's price) has unsaved typing, which the reload would lose.
// Forms handled by their own script (photos) prevent the submit and are left alone.

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const fieldsOf = (form: HTMLFormElement) => Array.from(form.querySelectorAll('input, textarea, select')) as unknown as Field[];

/** Whether the user changed anything in the form since the page was drawn. */
export const isEdited = (form: HTMLFormElement) =>
  fieldsOf(form).some((el) => {
    if (el instanceof HTMLSelectElement) {
      const start = Array.from(el.options).findIndex((o) => o.defaultSelected);
      return el.selectedIndex !== Math.max(0, start);
    }
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return el.checked !== el.defaultChecked;
    return el.type !== 'hidden' && el.value !== el.defaultValue;
  });

export function guardForms(selector: string) {
  let sent = false;
  let warned: HTMLFormElement | null = null;
  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    if (e.defaultPrevented || form.method !== 'post') return;
    if (sent) {
      e.preventDefault();
      return;
    }
    const other = form.matches(selector) && warned !== form
      ? Array.from(document.querySelectorAll<HTMLFormElement>(selector)).find((f) => f !== form && isEdited(f))
      : undefined;
    if (other) {
      e.preventDefault();
      warned = form;
      document.querySelector('[data-other-edited]')?.remove();
      const note = document.createElement('p');
      note.className = 'form-error';
      note.dataset.otherEdited = '';
      note.setAttribute('role', 'alert');
      note.textContent = `Not saved yet: you also changed ${other.dataset.name ?? 'another row'}, and saving here would lose that. Save it first, or press Save here again to go on without it.`;
      form.appendChild(note);
      return;
    }
    sent = true;
  });
  // Back restores the page as it was when it was sent.
  addEventListener('pageshow', () => { sent = false; });
}
