/**
 * The estimator over a level form: the dialog that the form's Estimate rank button opens to estimate the form's level.
 * The dialog never changes the form until the user picks a position, and then only its position field.
 */

/** The form's current values as the level to estimate, with the id of the saved level it edits, if any. */
const formEstimateLevel = form => ({ ...levelFromForm(form), id: form.dataset.id || null });

/** The Compare screen's estimate, kept aside while the dialog uses the estimator state. */
let estimateBehindForm = null;

/** Edit estimates the saved level whose position may change; Add estimates a level that is not in a list yet. */
function openFormEstimate(form) {
    const own = !!findLevel(form.dataset.id);
    estimateBehindForm = ui.estimate;
    ui.estimate = { ...emptyEstimate(), path: own ? 'own' : 'scratch', form };
    const dialog = document.createElement('dialog');
    dialog.className = 'modal estimate-overlay';
    dialog.setAttribute('aria-labelledby', 'estimate-overlay-title');
    dialog.innerHTML = `<div class="box estimate"><h2 id=estimate-overlay-title>${t('estRank')}</h2><p class="by estimate-note">${t('estNote')}</p><div class=estimate-body>${estimateBody()}</div><p class=dgb><button type=button data-act=estimate-close>${t('close')}</button></p></div>${dialogAnnouncements}`;
    document.body.append(dialog);
    dismissOnBackdropClick(dialog, () => closeFormEstimate());
    dialog.addEventListener('keydown', keepModalTab);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        closeFormEstimate();
    });
    dialog.showModal();
    revealEstimateChoice();
}

/** Puts the Compare screen's estimate back and returns to the form, focused on the button that opened the dialog unless told otherwise. */
function closeFormEstimate(focusTarget) {
    const dialog = qs('dialog.estimate-overlay'), form = ui.estimate.form;
    if (!dialog || !form)
        return;
    ui.estimate = estimateBehindForm || emptyEstimate();
    estimateBehindForm = null;
    dialog.close();
    dialog.remove();
    (focusTarget || form.querySelector('[data-act=estimate-form]'))?.focus({ preventScroll: true });
}

/** Writes the chosen position into the form as if typed, so its checks run; the level is saved only with the form. */
function useFormEstimatePosition(position) {
    const field = ui.estimate.form.elements.pos;
    field.value = position;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    closeFormEstimate(field);
}
