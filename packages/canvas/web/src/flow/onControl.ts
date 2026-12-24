/** Is this in a field of a card, or on a button of its reply box or unsent comment? A long press there opens no item menu. */
export const onControl = (t: EventTarget | null): boolean => t instanceof Element && Boolean(t.closest('textarea, input, select, .reply-box, .new-comment button'))
