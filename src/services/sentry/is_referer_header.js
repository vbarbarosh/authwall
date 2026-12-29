function is_referer_header(key)
{
    return ['referer', 'referrer'].includes(key.toLowerCase());
}

module.exports = is_referer_header;
