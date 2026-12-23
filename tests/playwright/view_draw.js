// Draws the view of `path` on the page open, as the demo bar does. One that
// says something was done is drawn by the post that did it, or so: opened by
// its address alone, it turns to another view.
async function view_draw(page, path)
{
    await page.evaluate(v => view_show(ROUTES[v], true, true), path);
}

module.exports = view_draw;
