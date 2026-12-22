// The title of a commit message as git keeps it: the first line that is
// neither blank nor a comment, its trailing spaces gone. An empty string
// for a message with no such line.
function commit_title_from_message(message, comment_prefix = '#')
{
    for (const line of message.split('\n')) {
        const title = line.trimEnd();
        if ((title !== '') && !title.startsWith(comment_prefix)) {
            return title;
        }
    }
    return '';
}

module.exports = commit_title_from_message;
