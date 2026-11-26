// Sets the theme on <html> before the page shows (UI-04): the reader's saved
// choice, else the OS setting, read once. Loaded in <head>, so it runs
// before the first paint; docs.js wires the switch.
(function () {
    document.documentElement.dataset.theme = theme_read();

    function theme_read() {
        try {
            const out = localStorage.getItem('authwall-docs-theme');
            if ((out === 'light') || (out === 'dark')) {
                return out;
            }
        }
        catch {
            // Site data blocked: the OS setting decides, for this page only.
        }
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
})();
