// The flows that are on, as AUTHWALL_FLOWS names them.
function flow_names_from_flows(flows)
{
    const out = [];
    if (flows.password.enabled && flows.password.allow_username) {
        out.push('username');
    }
    if (flows.password.enabled && flows.password.allow_email) {
        out.push('email');
    }
    if (flows.magic_link.enabled) {
        out.push(`magic_${flows.magic_link.mode}`);
    }
    for (const name of ['google', 'github', 'microsoft', 'facebook', 'twitter', 'discord']) {
        if (flows[name].enabled) {
            out.push(name);
        }
    }
    return out;
}

module.exports = flow_names_from_flows;
