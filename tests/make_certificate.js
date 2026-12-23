const crypto = require('crypto');

const DAY_MS = 24*60*60*1000;

// The DER tags of the types a certificate is written in.
const BOOLEAN = 0x01;
const INTEGER = 0x02;
const BIT_STRING = 0x03;
const OCTET_STRING = 0x04;
const OBJECT_ID = 0x06;
const UTF8_STRING = 0x0c;
const UTC_TIME = 0x17;
const SEQUENCE = 0x30;
const SET = 0x31;

// The object ids used here, as DER writes them.
const COMMON_NAME = Buffer.from('550403', 'hex');
const SUBJECT_ALT_NAME = Buffer.from('551d11', 'hex');
const BASIC_CONSTRAINTS = Buffer.from('551d13', 'hex');
const ECDSA_WITH_SHA256 = Buffer.from('2a8648ce3d040302', 'hex');

// A certificate for a TLS server of a test, with a key of its own, both
// made on the spot, so no private key lies in the repository and no openssl
// need be installed. It vouches for itself: a client takes it once it is
// told to trust `cert`. It holds for `host` alone, and for 127.0.0.1 too
// when that is localhost.
function make_certificate({host = 'localhost', days = 1} = {})
{
    const {privateKey: private_key, publicKey: public_key} = crypto.generateKeyPairSync('ec', {namedCurve: 'P-256'});
    const now = Date.now();
    const algorithm = der(SEQUENCE, der(OBJECT_ID, ECDSA_WITH_SHA256));
    const name = der(SEQUENCE, der(SET, der(SEQUENCE, der(OBJECT_ID, COMMON_NAME), der(UTF8_STRING, Buffer.from(host)))));

    // A negative number of days makes one that has ended.
    const validity = der(SEQUENCE, utc_time(now - 2*DAY_MS), utc_time(now + days*DAY_MS));
    const alt_names = [der(0x82, Buffer.from(host))];
    if (host === 'localhost') {
        alt_names.push(der(0x87, Buffer.from([127, 0, 0, 1])));
    }
    const extensions = der(SEQUENCE,
        der(SEQUENCE, der(OBJECT_ID, BASIC_CONSTRAINTS), der(BOOLEAN, Buffer.from([0xff])), der(OCTET_STRING, der(SEQUENCE, der(BOOLEAN, Buffer.from([0xff]))))),
        der(SEQUENCE, der(OBJECT_ID, SUBJECT_ALT_NAME), der(OCTET_STRING, der(SEQUENCE, ...alt_names))),
    );

    // Version 3, the one with extensions; the serial number's first bit is
    // 0, for it is a positive number.
    const body = der(SEQUENCE,
        der(0xa0, der(INTEGER, Buffer.from([2]))),
        der(INTEGER, Buffer.concat([Buffer.from([1]), crypto.randomBytes(8)])),
        algorithm,
        name,
        validity,
        name,
        public_key.export({type: 'spki', format: 'der'}),
        der(0xa3, extensions),
    );
    const signature = crypto.sign('sha256', body, private_key);
    const certificate = der(SEQUENCE, body, algorithm, der(BIT_STRING, Buffer.from([0]), signature));
    return {
        key: private_key.export({type: 'pkcs8', format: 'pem'}),
        cert: `-----BEGIN CERTIFICATE-----\n${certificate.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`,
    };
}

// One value of DER: its tag, how long it is, and what it holds.
function der(tag, ...parts)
{
    const content = Buffer.concat(parts);
    const {length} = content;
    if (length < 0x80) {
        return Buffer.concat([Buffer.from([tag, length]), content]);
    }
    const bytes = (length < 0x100) ? [0x81, length] : [0x82, length >> 8, length & 0xff];
    return Buffer.concat([Buffer.from([tag, ...bytes]), content]);
}

// 261222093000Z: two digits of the year.
function utc_time(ms)
{
    const digits = new Date(ms).toISOString().replace(/\D/g, '').slice(2, 14);
    return der(UTC_TIME, Buffer.from(`${digits}Z`));
}

module.exports = make_certificate;
