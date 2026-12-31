(function () {
    // The elements whose words make one text for a search's highlights.
    const TEXT_BLOCK_SELECTOR = 'p, li, td, th, pre, h1, h2, h3, h4, h5, h6, dt, dd, blockquote, figcaption, section, div';

    // Mermaid's classic build at the one version the diagrams were checked
    // with: a tag such as @13 runs whatever the CDN holds under it on the
    // day. The browser runs the file only when its bytes are the ones hashed
    // here, and refuses any other. A new version changes both lines; its hash
    // is `openssl dgst -sha384 -binary mermaid.min.js | openssl base64 -A`.
    const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js';
    const MERMAID_INTEGRITY = 'sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F';

    let mermaid_rerender = null;

    const theme_key = 'authwall-docs-theme';
    const root = document.documentElement;
    const button = document.querySelector('[data-theme-toggle]');

    function theme_apply(theme) {
        root.dataset.theme = theme;
        // <picture> dark variants follow the OS scheme by default; make them
        // follow the docs theme toggle instead.
        for (const source of document.querySelectorAll('picture > source[media*="prefers-color-scheme: dark"], picture > source[data-dark]')) {
            source.dataset.dark = '1';
            source.setAttribute('media', (theme === 'dark') ? 'all' : 'not all');
        }
        // The icon follows data-theme in docs.css; the label names the
        // current theme and what a click does (UI-02).
        if (button) {
            button.setAttribute('aria-label', (theme === 'dark') ? 'Dark theme. Switch to light theme.' : 'Light theme. Switch to dark theme.');
        }
    }

    // What a screen reader is told of what the page did on its own: how many
    // results a search found, and that Copy copied. Said once the page has
    // been still for a moment, so typing a word tells its count once.
    let announcer_timer = null;

    const announcer = document.createElement('div');
    announcer.className = 'visually-hidden';
    announcer.setAttribute('role', 'status');
    document.body.appendChild(announcer);

    // theme.js, in <head>, has set the theme before the first paint (UI-04).
    theme_apply((root.dataset.theme === 'dark') ? 'dark' : 'light');
    setup_code_copy_buttons();
    setup_current_section();
    setup_mermaid();
    setup_search();
    setup_drawer();
    setup_top_nav_menus();
    setup_focus_below_header();

    if (button) {
        button.addEventListener('click', function () {
            const next = (root.dataset.theme === 'dark') ? 'light' : 'dark';
            try {
                localStorage.setItem(theme_key, next);
            }
            catch {
                // Site data blocked: the choice holds for this page only.
            }
            theme_apply(next);
            if (mermaid_rerender) {
                mermaid_rerender();
            }
        });
    }

    function setup_current_section() {
        const links = Array.from(document.querySelectorAll('.sidebar a[href^="#"], .toc a[href^="#"]'));
        const ids = [];
        const seen = {};

        for (const link of links) {
            const id = decodeURIComponent(link.hash.slice(1));
            if (!id || seen[id]) {
                continue;
            }
            const target = document.getElementById(id);
            if (!target) {
                continue;
            }
            seen[id] = true;
            ids.push(id);
        }

        if (!ids.length) {
            return;
        }

        function current_id() {
            let current = ids[0];
            for (const id of ids) {
                const target = document.getElementById(id);
                if (target.getBoundingClientRect().top > 96) {
                    break;
                }
                current = id;
            }
            return current;
        }

        function refresh_current_section() {
            let current_sidebar_link = null;

            const id = current_id();
            for (const link of links) {
                const is_current = decodeURIComponent(link.hash.slice(1)) === id;
                link.classList.toggle('is-current', is_current);
                if (is_current && link.closest('.sidebar')) {
                    current_sidebar_link = link;
                }
            }
            if (current_sidebar_link) {
                scroll_list_to(current_sidebar_link.closest('.sidebar'), current_sidebar_link);
            }
        }

        refresh_current_section();
        window.addEventListener('scroll', refresh_current_section, {passive: true});
        window.addEventListener('resize', refresh_current_section);
    }

    async function setup_mermaid() {
        let counter = 0;
        let mermaid = null;

        const nodes = Array.from(document.querySelectorAll('pre.mermaid'));
        if (!nodes.length) {
            return;
        }

        // Keep the original diagram source so the theme toggle can re-render.
        for (const node of nodes) {
            node.dataset.source = node.textContent;
        }

        try {
            mermaid = await mermaid_load();
            refresh_diagrams();
            mermaid_rerender = refresh_diagrams;
        }
        catch {
            // Mermaid could not be loaded (e.g. offline) — the source stays visible.
        }

        function refresh_diagrams() {
            mermaid.initialize({
                startOnLoad: false,
                // strict keeps a diagram's text text, and its links to
                // the docs' pages still work.
                securityLevel: 'strict',
                // The themes the diagrams were drawn in, under the names
                // Mermaid 13 keeps them by: its `default` and `dark` are
                // new themes of its own.
                theme: (root.dataset.theme === 'dark') ? 'classic-dark' : 'classic',
                // A box as wide as its words, as it was: at Mermaid 13's
                // 120 a diagram outgrows the page and its letters shrink.
                flowchart: {minNodeWidth: 0},
                // Mermaid 13 works three colours of the dark theme out of
                // others, in CSS a browser before Chrome 119, Firefox 128
                // or Safari 18 cannot compute: there the words came out
                // black, on the theme's dark. Named here, by the values a
                // newer browser comes to, they are the same in every one.
                themeVariables: (root.dataset.theme === 'dark') ? {nodeTextColor: '#cccccc', clusterBkg: '#474949', flowchartEdgeLabelColor: '#cccccc'} : {},
            });
            for (const node of nodes) {
                refresh_diagram(node, `mermaid-svg-${counter++}`);
            }
        }

        async function refresh_diagram(node, id) {
            try {
                const result = await mermaid.render(id, node.dataset.source);
                node.innerHTML = result.svg;
                if (typeof result.bindFunctions === 'function') {
                    result.bindFunctions(node);
                }
                node.classList.add('mermaid-rendered');
            }
            catch {
                // Leave the diagram source visible if it fails to parse.
            }
        }
    }

    // The page's diagrams are the only reason to fetch Mermaid: a script
    // element, made when a page has one, which sets window.mermaid.
    function mermaid_load() {
        return new Promise(function (resolve, reject) {
            const script = document.createElement('script');
            script.src = MERMAID_URL;
            script.integrity = MERMAID_INTEGRITY;
            script.crossOrigin = 'anonymous';
            script.addEventListener('load', () => resolve(window.mermaid));
            script.addEventListener('error', reject);
            document.head.appendChild(script);
        });
    }

    function setup_code_copy_buttons() {
        const pres = Array.from(document.querySelectorAll('pre:not(.mermaid)'));

        for (const pre of pres) {
            const wrapper = document.createElement('div');
            const button = document.createElement('button');

            wrapper.className = 'code-block';
            button.className = 'code-copy';
            button.type = 'button';
            button.textContent = 'Copy';
            button.setAttribute('aria-label', 'Copy code to clipboard');

            pre.parentNode.insertBefore(wrapper, pre);
            wrapper.appendChild(pre);
            if (pre.dataset.lang) {
                const label = document.createElement('span');
                label.className = 'code-lang';
                label.textContent = pre.dataset.lang;
                wrapper.appendChild(label);
            }
            wrapper.appendChild(button);

            button.addEventListener('click', async function () {
                try {
                    await text_copy(pre.textContent);
                    button.textContent = 'Copied';
                    announcer_say('Copied to the clipboard');
                }
                catch {
                    button.textContent = 'Failed';
                    announcer_say('Copy failed');
                }
                window.setTimeout(() => (button.textContent = 'Copy'), 1200);
            });
        }
    }

    function text_copy(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text);
        }

        return new Promise(function (resolve, reject) {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.top = '-1000px';
            textarea.style.left = '-1000px';
            document.body.appendChild(textarea);
            textarea.select();

            try {
                if (document.execCommand('copy')) {
                    resolve();
                }
                else {
                    reject(new Error('Copy failed'));
                }
            }
            catch (error) {
                reject(error);
            }
            finally {
                document.body.removeChild(textarea);
            }
        });
    }

    function setup_search() {
        const box = document.querySelector('.search');
        const input = box ? box.querySelector('.search-input') : null;
        if (!input || (typeof window.filter1_from_spec_fuzzy !== 'function')) {
            return;
        }
        const clear_button = box.querySelector('.search-clear');

        if (box.dataset.mode === 'single') {
            setup_search_single(input);
        }
        else {
            setup_search_classic(input, box);
        }

        // The clear control appears whenever there is something to clear — text
        // in the box or leftover highlights — and resets both.
        function refresh_clear_button() {
            if (clear_button) {
                clear_button.hidden = !input.value && !document.querySelector('mark.search-hit');
            }
        }

        input.addEventListener('input', refresh_clear_button);

        if (clear_button) {
            clear_button.addEventListener('click', function () {
                input.value = '';
                input.dispatchEvent(new Event('input'));
                highlights_clear();
                refresh_clear_button();
            });
        }

        refresh_clear_button();

        let element_typed_on = null;

        // A character typed outside a field starts a search, that character
        // included (UIM-11). Every other key keeps what the browser does with
        // it: Enter and Space press, Shift+Tab goes back, the arrows scroll.
        // Ctrl+K (Cmd+K on a Mac), the key the box shows, goes to the search
        // from anywhere, a field included, and selects what is in it. Escape
        // in a search typing started takes the focus back where it was: a
        // key pressed by mistake on a link costs one key more
        // (notes/decisions.md).
        const keys = box.querySelector('.search-keys');
        if (keys && /Mac|iPhone|iPad/.test(navigator.platform)) {
            keys.textContent = '⌘ K';
        }
        document.addEventListener('keydown', function (event) {
            if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (event.key.toLowerCase() === 'k')) {
                event.preventDefault();
                input.focus();
                input.select();
            }
            else if (is_search_keystroke(event)) {
                const element_focused = document.activeElement;
                input.focus();
                element_typed_on = (element_focused === document.body) ? null : element_focused;
            }
        });
        input.addEventListener('focus', function () {
            element_typed_on = null;
        });
        // After the search's own Escape, which empties and leaves it.
        input.addEventListener('keydown', function (event) {
            if ((event.key === 'Escape') && element_typed_on && element_typed_on.isConnected) {
                element_typed_on.focus();
            }
        });
    }

    // Below 1024px the sidebar is a drawer over the page, a dialog while it is
    // open: the menu button opens it, the page behind is inert, and Tab and
    // Shift+Tab go round its links. Escape or the dimmed page closes it and
    // the focus goes back to the button; a link in it closes it on its way.
    // Widened to 1024px or more, the page closes it: the sidebar is a column
    // again.
    function setup_drawer() {
        const toggle = document.querySelector('.menu-toggle');
        const sidebar = document.querySelector('.sidebar');
        const backdrop = document.querySelector('.sidebar-backdrop');
        if (!toggle || !sidebar || !backdrop) {
            return;
        }

        const elements_behind = Array.from(document.querySelectorAll('.site-header, .content, .toc'));
        const narrow = window.matchMedia('(max-width: 1023px)');

        function drawer_set_open(open) {
            document.body.classList.toggle('sidebar-open', open);
            backdrop.hidden = !open;
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            toggle.setAttribute('aria-label', open ? 'Close the menu' : 'Open the menu');
            for (const element of elements_behind) {
                element.inert = open;
            }
            if (open) {
                sidebar.setAttribute('role', 'dialog');
                sidebar.setAttribute('aria-modal', 'true');
            }
            else {
                sidebar.removeAttribute('role');
                sidebar.removeAttribute('aria-modal');
            }
        }

        function is_open() {
            return document.body.classList.contains('sidebar-open');
        }

        function drawer_close_to_toggle() {
            drawer_set_open(false);
            toggle.focus();
        }

        toggle.addEventListener('click', function () {
            drawer_set_open(true);
            const first = sidebar.querySelector('.nav-link.is-active') || sidebar.querySelector('summary, a');
            if (first) {
                first.focus({preventScroll: true});
            }
        });

        backdrop.addEventListener('click', drawer_close_to_toggle);

        sidebar.addEventListener('click', function (event) {
            if (event.target.closest('a')) {
                drawer_set_open(false);
            }
        });

        // The links and group titles Tab can reach: none inside a closed
        // group, none a search has hidden.
        sidebar.addEventListener('keydown', function (event) {
            if ((event.key !== 'Tab') || !is_open()) {
                return;
            }
            const targets = Array.from(sidebar.querySelectorAll('a[href], summary')).filter(v => !v.closest('[hidden], details:not([open]) > :not(summary)'));
            const first = targets[0];
            const last = targets[targets.length - 1];
            if (event.shiftKey && (document.activeElement === first)) {
                event.preventDefault();
                last.focus();
            }
            else if (!event.shiftKey && (document.activeElement === last)) {
                event.preventDefault();
                first.focus();
            }
        });

        document.addEventListener('keydown', function (event) {
            if ((event.key === 'Escape') && is_open()) {
                drawer_close_to_toggle();
            }
        });

        // The change event by its older name: a media query has no
        // addEventListener in Safari before 14.
        narrow.addListener(function () {
            if (!narrow.matches && is_open()) {
                drawer_set_open(false);
            }
        });
    }

    // A menu of the top bar, Reference: Enter, Space or a click on its
    // button shows its pages and hides them again; the mouse resting on it
    // shows them until it leaves, and a click then keeps them. Escape, a
    // click outside, or the focus leaving it hides them. aria-expanded says
    // which, and the pages show by it alone.
    function setup_top_nav_menus() {
        for (const menu of document.querySelectorAll('.top-nav-menu')) {
            setup_top_nav_menu(menu);
        }
    }

    function setup_top_nav_menu(menu) {
        let previewed = false;

        const button = menu.querySelector('.top-nav-link');

        function menu_set_open(open) {
            previewed = false;
            button.setAttribute('aria-expanded', open ? 'true' : 'false');
        }

        function is_open() {
            return button.getAttribute('aria-expanded') === 'true';
        }

        button.addEventListener('click', function () {
            if (previewed) {
                previewed = false;
                return;
            }
            menu_set_open(!is_open());
        });

        menu.addEventListener('pointerenter', function (event) {
            if ((event.pointerType === 'mouse') && !is_open()) {
                menu_set_open(true);
                previewed = true;
            }
        });

        menu.addEventListener('pointerleave', function (event) {
            if ((event.pointerType === 'mouse') && previewed) {
                menu_set_open(false);
            }
        });

        menu.addEventListener('focusout', function (event) {
            if (event.relatedTarget && !menu.contains(event.relatedTarget)) {
                menu_set_open(false);
            }
        });

        document.addEventListener('click', function (event) {
            if (is_open() && !menu.contains(event.target)) {
                menu_set_open(false);
            }
        });

        document.addEventListener('keydown', function (event) {
            if ((event.key !== 'Escape') || !is_open()) {
                return;
            }
            const had_focus = menu.contains(document.activeElement);
            menu_set_open(false);
            if (had_focus) {
                button.focus();
            }
        });
    }

    // What Tab or Shift+Tab focuses in the article lands below the sticky
    // header, where scroll-margin puts what a browser scrolls to itself.
    // Firefox leaves a focused code block, a <pre> that scrolls sideways,
    // where it is, under the header too. matches() throws on a selector the
    // browser does not know.
    function setup_focus_below_header() {
        const header = document.querySelector('.site-header');
        const content = document.querySelector('.content');
        if (!header || !content || !CSS.supports('selector(:focus-visible)')) {
            return;
        }

        content.addEventListener('focusin', function (event) {
            const top = event.target.getBoundingClientRect().top;
            if (!event.target.matches(':focus-visible') || (top >= header.getBoundingClientRect().bottom)) {
                return;
            }
            const margin = parseFloat(getComputedStyle(event.target).scrollMarginTop);
            window.scrollBy({top: top - margin, behavior: 'instant'});
        });
    }

    function is_search_keystroke(event) {
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
            return false;
        }
        if (!/^\S$/u.test(event.key)) {
            return false;
        }
        if (event.target.isContentEditable) {
            return false;
        }
        return !event.target.closest('input, textarea, select');
    }

    // Single-page mode: every section is in the DOM, so filter it in place.
    function setup_search_single(input) {
        const sections = Array.from(document.querySelectorAll('.doc-section'));
        const pages = Array.from(document.querySelectorAll('.doc-page'));
        const nav_links = Array.from(document.querySelectorAll('.sidebar a.nav-link'));

        const no_matches = document.createElement('p');
        no_matches.className = 'search-no-matches';
        no_matches.textContent = 'No sections match your search.';
        no_matches.hidden = true;
        const main = document.querySelector('.content');
        if (main) {
            main.appendChild(no_matches);
        }

        // Hide sidebar entries whose target section/page is filtered out.
        function refresh_nav(filtering) {
            for (const link of nav_links) {
                const li = link.closest('li');
                if (!li) {
                    continue;
                }
                if (!filtering) {
                    li.hidden = false;
                    continue;
                }
                const id = link.hash ? decodeURIComponent(link.hash.slice(1)) : '';
                const target = id ? document.getElementById(id) : null;
                const host = target ? target.closest('.doc-section, .doc-page') : null;
                li.hidden = host ? host.hidden : false;
            }
        }

        function sections_reveal_all() {
            for (const section of sections) {
                section.hidden = false;
            }
            for (const page of pages) {
                page.hidden = false;
            }
            refresh_nav(false);
            no_matches.hidden = true;
            announcer_say('');
        }

        function sections_filter(value) {
            highlights_clear();
            const spec = value.trim().toLowerCase();
            if (!spec) {
                sections_reveal_all();
                return;
            }
            const match = window.filter1_from_spec_fuzzy(spec);
            const terms = terms_from_spec(spec);
            for (const section of sections) {
                const hit = match(section.textContent.toLowerCase());
                section.hidden = !hit;
                if (hit) {
                    node_highlight(section, terms);
                }
            }
            for (const page of pages) {
                page.hidden = !page.querySelector('.doc-section:not([hidden])');
            }
            refresh_nav(true);
            no_matches.hidden = sections.some(v => !v.hidden);
            const sections_shown = sections.filter(v => !v.hidden);
            announcer_say(plural(sections_shown.length, '# section matches', '# sections match', 'No sections match your search.'));
        }

        input.addEventListener('input', function () {
            sections_filter(input.value);
        });

        input.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                // Keep the filtered view (hidden sections stay hidden) and just
                // scroll to the first match; clearing the search restores them.
                event.preventDefault();
                const first = sections.find(v => !v.hidden);
                if (first) {
                    // A browser slides on 'smooth' for a person who asked for
                    // less motion too.
                    const is_motion_unwanted = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    first.scrollIntoView({behavior: is_motion_unwanted ? 'auto' : 'smooth', block: 'start'});
                }
                input.blur();
            }
            else if (event.key === 'Escape') {
                input.value = '';
                highlights_clear();
                sections_reveal_all();
                input.blur();
            }
        });
    }

    // Classic mode: only the current page is in the DOM, so search the
    // build-time index of every page and show matches in a dropdown. The box
    // is a combobox and the dropdown its list: a screen reader is told the
    // count, and which row the arrows chose and Enter opens.
    function setup_search_classic(input, box) {
        let entries = null;
        let results = [];
        let active = -1;
        let last_spec = '';

        const panel = box.querySelector('.search-results');

        panel.id = 'search-results';
        panel.setAttribute('aria-label', 'Search results');
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-controls', panel.id);
        input.setAttribute('aria-expanded', 'false');

        async function entries_load() {
            if (!entries) {
                const response = await fetch(box.dataset.index);
                entries = await response.json();
            }
            return entries;
        }

        async function search_run(value) {
            const spec = value.trim().toLowerCase();
            last_spec = spec;
            if (!spec) {
                panel_close();
                return;
            }
            // The index can arrive after more was typed, or the box was
            // cleared, and the answers to several requests in any order:
            // only the words in the box now get their results shown.
            try {
                const all = await entries_load();
                if (!is_spec_in_box(spec)) {
                    return;
                }
                const match = window.filter1_from_spec_fuzzy(spec);
                const terms = terms_from_spec(spec);
                const found = all.filter(v => match(v.text.toLowerCase()));
                results = found.slice(0, 40);
                active = results.length ? 0 : -1;
                refresh_results(terms);
                if (found.length > results.length) {
                    announcer_say(`${found.length} results, the first ${results.length} shown`);
                }
                else {
                    announcer_say(plural(found.length, '# result', '# results', 'No matches'));
                }
            }
            catch {
                if (is_spec_in_box(spec)) {
                    panel_close();
                }
            }
        }

        function is_spec_in_box(spec) {
            return input.value.trim().toLowerCase() === spec;
        }

        function refresh_results(terms) {
            if (!results.length) {
                panel.removeAttribute('role');
                panel.innerHTML = '<p class="search-empty">No matches</p>';
                panel.hidden = false;
                input.setAttribute('aria-expanded', 'false');
                input.removeAttribute('aria-activedescendant');
                return;
            }
            panel.setAttribute('role', 'listbox');
            const links = results.map(function (entry, i) {
                const href = entry.anchor ? `${entry.page}#${entry.anchor}` : entry.page;
                const heading = entry.heading ? ` <span class="search-crumb">›</span> ${html_escape(entry.heading)}` : '';
                return [
                    `<a class="search-result${(i === active) ? ' is-active' : ''}" href="${html_escape(href)}">`,
                    `<span class="search-result-crumb">${html_escape(entry.title)}${heading}</span>`,
                    `<span class="search-result-snippet">${make_snippet(entry.text, terms)}</span>`,
                    '</a>',
                ].join('');
            });
            panel.innerHTML = links.join('');
            const rows = panel.querySelectorAll('.search-result');
            for (const [i, row] of rows.entries()) {
                row.id = `search-option-${i}`;
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', String(i === active));
            }
            panel.hidden = false;
            input.setAttribute('aria-expanded', 'true');
            input.setAttribute('aria-activedescendant', `search-option-${active}`);
        }

        function refresh_active() {
            const rows = panel.querySelectorAll('.search-result');
            for (let i = 0, end = rows.length; i < end; ++i) {
                rows[i].classList.toggle('is-active', i === active);
                rows[i].setAttribute('aria-selected', String(i === active));
            }
            if (rows[active]) {
                scroll_list_to(panel, rows[active]);
                input.setAttribute('aria-activedescendant', rows[active].id);
            }
        }

        // What the search said goes when it closes, and only when it was
        // open: a click on Copy closes it too, and Copy's word stays.
        function panel_close() {
            if (!panel.hidden) {
                announcer_say('');
            }
            panel.hidden = true;
            panel.innerHTML = '';
            results = [];
            active = -1;
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
        }

        function result_open(i) {
            if ((i >= 0) && (i < results.length)) {
                const entry = results[i];
                const query = last_spec ? `?q=${encodeURIComponent(last_spec)}` : '';
                window.location.href = entry.page + query + (entry.anchor ? `#${entry.anchor}` : '');
            }
        }

        input.addEventListener('input', function () {
            search_run(input.value);
        });

        input.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                result_open((active < 0) ? 0 : active);
            }
            else if ((event.key === 'ArrowDown') && results.length) {
                event.preventDefault();
                active = (active + 1) % results.length;
                refresh_active();
            }
            else if ((event.key === 'ArrowUp') && results.length) {
                event.preventDefault();
                active = (active - 1 + results.length) % results.length;
                refresh_active();
            }
            else if (event.key === 'Escape') {
                input.value = '';
                panel_close();
                highlights_clear();
                input.blur();
            }
        });

        document.addEventListener('click', function (event) {
            if (!box.contains(event.target)) {
                panel_close();
            }
        });

        // The results are links Tab reaches: Escape on one goes back to the
        // input, and focus leaving the search closes them, as a click does.
        panel.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                input.focus();
                panel_close();
            }
        });

        box.addEventListener('focusout', function (event) {
            if (event.relatedTarget && !box.contains(event.relatedTarget)) {
                panel_close();
            }
        });

        // Landed here from a search result — keep the matched words highlighted
        // on the destination page (the query rides along as ?q=).
        const landed = new URLSearchParams(window.location.search).get('q');
        if (landed) {
            input.value = landed;
            const content = document.querySelector('.doc-content');
            if (content) {
                node_highlight(content, terms_from_spec(landed.trim().toLowerCase()));
            }
            if (window.location.hash) {
                const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
                if (target) {
                    target.scrollIntoView({block: 'start'});
                }
            }
        }
    }

    // What to highlight: only the LAST `/`-separated term. Earlier terms only
    // narrow the filter (`aa/bb` keeps sections matching aa AND bb, but bb is
    // the active term). A negated (`!`) last term highlights nothing; the `^`
    // before it and the `$` after it are anchors, read as the filter reads
    // them (filter1_from_spec_fuzzy.js): `$remote_addr` is highlighted whole.
    function terms_from_spec(spec) {
        const parts = spec.split('/').filter(Boolean);
        if (!parts.length) {
            return [];
        }
        const last = parts[parts.length - 1];
        const lead_marks = last.match(/^[!^]*/)[0];
        if (lead_marks.replace(/\^/g, '').length % 2) {
            return [];
        }
        const is_anchored_at_end = last.endsWith('$') && (last.length > lead_marks.length);
        const term = last.slice(lead_marks.length, is_anchored_at_end ? -1 : last.length);
        return term ? [term] : [];
    }

    function highlights_clear() {
        const parents = [];
        for (const mark of document.querySelectorAll('mark.search-hit')) {
            const parent = mark.parentNode;
            parent.replaceChild(document.createTextNode(mark.textContent), mark);
            parents.push(parent);
        }
        for (const parent of parents) {
            parent.normalize();
        }
    }

    // The words of a block are matched as one text, so a term found in code,
    // where each word of a line is a <span> of its own, is marked too:
    // `image: caddy:alpine` across five spans, a <mark> in each.
    function node_highlight(root, terms) {
        if (!terms.length) {
            return;
        }
        let node;

        const re = new RegExp(terms.map(escape_regexp).join('|'), 'gi');
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode: function (node) {
                if (node.parentElement && node.parentElement.closest('svg, pre.mermaid')) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        const text_nodes_by_block = new Map();
        while ((node = walker.nextNode())) {
            const block = node.parentElement.closest(TEXT_BLOCK_SELECTOR) || root;
            if (!text_nodes_by_block.has(block)) {
                text_nodes_by_block.set(block, []);
            }
            text_nodes_by_block.get(block).push(node);
        }
        for (const text_nodes of text_nodes_by_block.values()) {
            text_nodes_highlight(text_nodes, re);
        }
    }

    // The hits and the nodes both go in the order of the text: each node
    // takes the hits from the first that ends past its start.
    function text_nodes_highlight(text_nodes, re) {
        let node_begin = 0;
        let first_hit_index = 0;

        const text = text_nodes.map(v => v.nodeValue).join('');
        const hits = matches_from_text(text, re).map(v => ({begin: v.index, end: v.index + v[0].length}));
        for (const text_node of text_nodes) {
            const node_end = node_begin + text_node.nodeValue.length;
            while ((first_hit_index < hits.length) && (hits[first_hit_index].end <= node_begin)) {
                first_hit_index++;
            }
            const node_hits = [];
            for (let i = first_hit_index; (i < hits.length) && (hits[i].begin < node_end); i++) {
                node_hits.push(hits[i]);
            }
            if (node_hits.length) {
                text_node_mark_hits(text_node, node_begin, node_hits);
            }
            node_begin = node_end;
        }
    }

    // A hit that goes on into the next text node, or comes from the one
    // before, has no rounded corner on that side.
    function text_node_mark_hits(text_node, node_begin, hits) {
        let written_to = 0;

        const node_text = text_node.nodeValue;
        const node_end = node_begin + node_text.length;
        const fragment = document.createDocumentFragment();
        for (const hit of hits) {
            const mark_begin = Math.max(hit.begin - node_begin, 0);
            const mark_end = Math.min(hit.end - node_begin, node_text.length);
            if (mark_begin > written_to) {
                fragment.appendChild(document.createTextNode(node_text.slice(written_to, mark_begin)));
            }
            const mark = document.createElement('mark');
            mark.className = 'search-hit';
            mark.classList.toggle('search-hit-from-before', hit.begin < node_begin);
            mark.classList.toggle('search-hit-goes-on', hit.end > node_end);
            mark.textContent = node_text.slice(mark_begin, mark_end);
            fragment.appendChild(mark);
            written_to = mark_end;
        }
        if (written_to < node_text.length) {
            fragment.appendChild(document.createTextNode(node_text.slice(written_to)));
        }
        text_node.parentNode.replaceChild(fragment, text_node);
    }

    function make_snippet(text, terms) {
        let pos = -1;

        const lower = text.toLowerCase();
        for (const term of terms) {
            const at = lower.indexOf(term);
            if ((at >= 0) && ((pos < 0) || (at < pos))) {
                pos = at;
            }
        }
        const start = (pos > 48) ? pos - 48 : 0;
        let html = render_hits(text.slice(start, start + 200), terms);
        if (start > 0) {
            html = `… ${html}`;
        }
        if (start + 200 < text.length) {
            html = `${html} …`;
        }
        return html;
    }

    // The text as HTML, each hit of a term in a <mark>. The hits are found in
    // the text, and each piece is escaped on its own: a hit never falls inside
    // an escape such as &amp;, and nothing of the text becomes markup.
    function render_hits(text, terms) {
        if (!terms.length) {
            return html_escape(text);
        }

        let last = 0;

        const re = new RegExp(terms.map(escape_regexp).join('|'), 'gi');
        const parts = [];
        for (const match of matches_from_text(text, re)) {
            parts.push(html_escape(text.slice(last, match.index)));
            parts.push(`<mark class="search-hit">${html_escape(match[0])}</mark>`);
            last = match.index + match[0].length;
        }
        parts.push(html_escape(text.slice(last)));
        return parts.join('');
    }

    // Every match of a global regexp in the text, in order: matchAll, for the
    // browsers without it. The regexp takes at least one letter: exec would
    // find an empty match for ever.
    function matches_from_text(text, re) {
        let match;

        const out = [];
        while ((match = re.exec(text))) {
            out.push(match);
        }
        return out;
    }

    // Scrolls the list just far enough to show the whole row, and nothing
    // else: scrollIntoView moves the page too, in Safari before 14 always, to
    // put the row at its top.
    function scroll_list_to(list, row) {
        const list_top = list.getBoundingClientRect().top + list.clientTop;
        const list_bottom = list_top + list.clientHeight;
        const {top, bottom} = row.getBoundingClientRect();
        if (top < list_top) {
            list.scrollTop -= list_top - top;
        }
        else if (bottom > list_bottom) {
            list.scrollTop += bottom - list_bottom;
        }
    }

    // Tells a screen reader the text once the page has been still for 0.6 s;
    // a newer text replaces one not told yet.
    function announcer_say(text) {
        window.clearTimeout(announcer_timer);
        announcer_timer = window.setTimeout(announcer_write, 600);
        function announcer_write() {
            announcer.textContent = text;
        }
    }

    // The phrase for n, # where the number goes: singular for one, zero for
    // none when given (plural of @vbarbarosh/node-helpers).
    function plural(n, singular, many, zero) {
        if ((n === 0) && (typeof zero === 'string')) {
            return zero;
        }
        if (n === 1) {
            return singular.replace(/#/g, String(n));
        }
        return many.replace(/#/g, String(n));
    }

    function escape_regexp(value) {
        return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function html_escape(value) {
        return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
})();
