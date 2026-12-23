import { ignoreSecondTap } from './secondTap'

/**
 * Focus `to` where it can be seen. A text field on touch opens the keyboard, whose height is not known before it is there:
 * the field goes to the top first when it is not in the upper part already. The cursor is after what was typed.
 */
export function focusField(to: HTMLElement) {
  ignoreSecondTap() // on the button that was pressed
  const r = to.getBoundingClientRect()
  if (to instanceof HTMLInputElement && to.type === 'text' && matchMedia('(pointer: coarse)').matches) {
    if (r.top < 0 || r.bottom > (window.visualViewport?.height ?? window.innerHeight) * 0.4) (to.closest('.access-field') ?? to).scrollIntoView({ block: 'start' })
    to.focus({ preventScroll: true })
    to.setSelectionRange(to.value.length, to.value.length)
    return
  }
  to.focus({ preventScroll: true })
  if (r.top < 0 || r.bottom > window.innerHeight) to.scrollIntoView({ block: 'nearest' })
}

/** The first board to tick; the search when none matches; Try again when they could not be loaded. */
export const firstOfBoards = (form: HTMLElement) =>
  form.querySelector<HTMLElement>('.board-picker-list label input') ?? form.querySelector<HTMLElement>('.board-picker .access-field input') ?? form.querySelector<HTMLElement>('.board-picker-list button')
