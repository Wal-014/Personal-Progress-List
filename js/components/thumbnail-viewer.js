/**
 * The expanded level's thumbnail, enlarged in a dialog above its panel.
 */

/** The detail panel's thumbnail as a button that opens the viewer. */
function thumbnailTrigger(full, small, name) {
    const label = t('thumbOpen').replace('{name}', () => name);
    return `<button type=button class=hero data-act=thumbview data-th="${escapeHtml(full)}" data-th-small="${escapeHtml(small)}" aria-haspopup=dialog aria-label="${escapeHtml(label)}"><span class=hero-zoom aria-hidden=true>${ICONS.actionZoom}</span></button>`;
}

/** The small copy paints under the full image, so the viewer shows something while it loads and if it fails. */
function thumbnailViewerUI(full, small, name) {
    return `<div class=thumb-viewer><h2 class=visually-hidden>${escapeHtml(name)}</h2><img src="${escapeHtml(full)}" data-th-small="${escapeHtml(small)}" alt="${escapeHtml(t('thumbAlt').replace('{name}', () => name))}" decoding=async><button type=button class=thumb-close data-act=close aria-label="${t('close')}">${ICONS.listClear}</button></div>`;
}

/** Shows the image the trigger already displays, with the same small fallback; the selected level and its panel stay as they are. */
function openThumbnailViewer(trigger) {
    const { th: full, thSmall: small } = trigger.dataset;
    if (!isThumbnailUrl(full))
        return;
    // Safari does not focus a clicked button, and the viewer returns focus to whatever had it.
    trigger.focus({ preventScroll: true });
    openModal(thumbnailViewerUI(full, small, selectedListLevel()?.name || ''));
    const image = qs('#md .thumb-viewer img');
    image.addEventListener('error', () => {
        if (isThumbnailUrl(small) && image.getAttribute('src') !== small)
            image.src = small;
    });
}
