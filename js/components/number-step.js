/**
 * Stepping the level form's numbers: the − and + buttons, the duration arrows and the mouse wheel over a focused field.
 */

/** Moves a number input one step up or down, inside its range and with its step's decimals. */
function stepNumberInput(input, direction) {
    const min = input.min === '' ? -1e9 : +input.min, max = input.max === '' ? 1e9 : +input.max;
    const step = Number(input.step) || 1, precision = (String(step).split('.')[1] || '').length;
    input.value = Number(Math.max(min, Math.min(max, Math.round(((+input.value || 0) + direction * step) / step) * step)).toFixed(precision));
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** How a level-form field steps, or null for a field that does not. Read-only totals have no step buttons. */
function fieldStepper(input) {
    if (input.dataset.duration)
        return stepDurationPart;
    return input.matches('.num input[type=number]') ? stepNumberInput : null;
}

/** The wheel steps only the focused field under the pointer: scrolling over any other field still scrolls the form. */
function wheelStep(event) {
    const input = event.target;
    if (input.form?.id != 'fm' || input !== document.activeElement || !event.deltaY)
        return;
    const stepper = fieldStepper(input);
    if (!stepper)
        return;
    event.preventDefault();
    stepper(input, event.deltaY < 0 ? 1 : -1);
}

document.addEventListener('wheel', wheelStep, { passive: false });
