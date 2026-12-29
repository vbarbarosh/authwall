const MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

// The time in UTC, and it says so: "Nov 28, 2026 · 05:53 UTC". A mail is
// read in any zone; the server's own zone would pass for the reader's.
function format_date_pretty_24(date)
{
    const d = !date ? new Date() : ((date instanceof Date) ? date : new Date(date));

    const month = MONTHS[d.getUTCMonth()];
    const day = d.getUTCDate();
    const year = d.getUTCFullYear();

    const hours = String(d.getUTCHours()).padStart(2, '0');
    const minutes = String(d.getUTCMinutes()).padStart(2, '0');

    return `${month} ${day}, ${year} · ${hours}:${minutes} UTC`;
}

module.exports = format_date_pretty_24;
