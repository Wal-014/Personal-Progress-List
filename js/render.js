/**
 * Draws the whole app (shared shell and active screen).
 */

/** Selector that finds the same control again after the page is rebuilt, or null when there is none. */
function controlSelector(el) {
    if (!el || !qs('#app').contains(el))
        return null;
    if (el.id)
        return '#' + CSS.escape(el.id);
    if (el.closest?.('.lh .ms'))
        return '.lh .ms summary';
    const attrs = ['data-act', 'data-id', 'data-v', 'data-wp', 'popovertarget', 'name'].filter(a => el.hasAttribute(a));
    return attrs.length ? el.tagName.toLowerCase() + attrs.map(a => `[${a}="${CSS.escape(el.getAttribute(a))}"]`).join('') : null;
}

function captureView() {
    const active = document.activeElement;
    const focused = active?.closest?.('[popover]') ? overlayOpener(active).selector : controlSelector(active);
    const isLevelList = isListTab(), sameTab = ui.renderedTab == ui.tab;
    const oldList = sameTab ? qs(LIST_PANE) : null, oldPanel = sameTab ? qs('.rcol.has') : null;
    // The hidden mobile list reports a scroll position of zero while detail is open.
    const listScrollTop = oldList?.getClientRects().length ? scrollerOf(oldList).scrollTop : sameTab ? ui.listReturnY : 0;
    ui.listReturnY = listScrollTop;
    if (isLevelList && !selectedListLevel()) {
        ui.sel = null;
        ui.edit = 0;
    }
    const detailScrollTop = oldPanel && oldPanel.dataset.level === String(ui.sel) && !oldPanel.querySelector('#fm') && !ui.edit ? scrollerOf(oldPanel).scrollTop : 0;
    const contentSelector = ui.tab == 'wish' && ui.wl ? '.legacy-surface > .wl' : ui.tab == 'compare' && ui.compareView == 'lists' ? '.compare-list' : ui.tab == 'home' ? '.shell-main' : '.legacy-surface';
    const sameScreen = { stats: true, home: true, compare: ui.renderedCompareView == ui.compareView, wish: ui.renderedWishlist == ui.wl }[ui.tab];
    const changedView = ui.tab == 'compare' && ui.renderedTab == 'compare' && ui.renderedCompareView != ui.compareView;
    const contentScroll = ui.renderedTab == ui.tab && sameScreen ? scrollerOf(qs(contentSelector))?.scrollTop : 0;
    ui.renderedWishlist = ui.wl;
    ui.renderedCompareView = ui.compareView;
    const changedMode = isLevelList && ['classic', 'platform'].includes(ui.renderedTab) && ui.renderedTab != ui.tab;
    ui.renderedTab = ui.tab;
    return { focused, listScrollTop, detailScrollTop, contentSelector, contentScroll, changedMode, changedView };
}

function currentScreen() {
    return !canEdit() && !viewing.identity ? publicViewScreen() : ui.tab == 'wish' ? currentWishlist() ? wishView() : wishlistsIndex() : isListTab() ? `<div class=split><div class=lcol>${lcol()}</div><div class="rcol ${ui.sel != null ? 'has' : ''}" data-level="${escapeHtml(ui.sel)}">${panel()}</div></div>` : ui.tab == 'stats' ? stats() : ui.tab == 'compare' ? compareScreen() : home();
}

function syncDocumentAttributes() {
    document.documentElement.dataset.theme = ui.theme;
    document.documentElement.dataset.bg = ui.background;
    document.documentElement.dataset.motif = ui.tab == 'classic' ? 'stars' : ui.tab == 'platform' ? 'moons' : 'mixed';
    document.documentElement.lang = ui.lang;
}

/** Puts each visible pane back where it was. A pane that scrolls with the page sets the page, so a new screen also starts at the top. */
function restoreScroll(view) {
    const { listScrollTop, detailScrollTop, contentSelector, contentScroll } = view;
    const shown = node => node?.getClientRects().length ? node : null;
    for (const [pane, top] of [[shown(qs(LIST_PANE)), listScrollTop], [shown(qs('.rcol.has')), detailScrollTop], [qs(contentSelector), contentScroll]]) {
        if (pane)
            scrollerOf(pane).scrollTop = top || 0;
    }
}

/** Preserves list scroll when redrawing the same screen. */
function render() {
    const view = captureView();
    const screen = currentScreen();
    qs('#app').innerHTML = sharedShell(screen);
    if (view.changedMode)
        qs('.list-surface')?.classList.add('mode-enter');
    if (view.changedView)
        qs('.compare-screen')?.classList.add('view-enter');
    syncDrawer();
    syncDocumentAttributes();
    if (viewing?.identity?.bio) {
        updatePublicBio();
        document.fonts?.ready.then(updatePublicBio);
    }
    restoreScroll(view);
    finishBackToTop();
    syncBackToTop();
    refreshScrollFades();
    initSort();
    initWishlistSort();
    renderTagSuggestions();
    rememberLevelForm(qs('.rcol'));
    // Rebuilding #app drops keyboard focus to <body>; put it back on the same control when it still exists
    if (view.focused)
        qs(view.focused)?.focus({ preventScroll: true });
    if (qs('[data-act=bell]'))
        syncNotificationCount(Number(qs('[data-act=bell] .bdg')?.textContent || 0));
    accountRendered();
}
