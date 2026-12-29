function render_log_summary_usage()
{
    return [
        'Usage: bin/log-summary [today|yesterday|YYYY-MM-DD|PATH] [options]',
        '',
        'Options:',
        '  --date YYYY-MM-DD  Read app-YYYY-MM-DD.log from the logs directory',
        '  --file PATH        Read an explicit log file',
        '  --logs-dir DIR     Directory containing daily app-YYYY-MM-DD.log files',
        '  --query            Group by full URL path including query string',
        '  --group GLOB       Collapse matching METHOD path values into one count row',
        '  --json             Print the summary as JSON',
        '  -h, --help         Show this help',
        '',
        'Examples:',
        '  bin/log-summary today',
        '  bin/log-summary yesterday',
        '  bin/log-summary 2026-04-26 --logs-dir data/authwall/logs',
        '  bin/log-summary today --group "GET /t/1024/*"',
        '  bin/log-summary --file data/authwall/logs/app-2026-04-26.log',
    ];
}

module.exports = render_log_summary_usage;
