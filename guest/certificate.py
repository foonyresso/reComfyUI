"""The certificate of the friend's port. It is made here once, and the friend's program trusts only this one, so nobody
in between can read the traffic or pretend to be this computer."""
import datetime
import os

from . import config

CERTIFICATE = os.path.join(config.HOME, "certificate.pem")
PRIVATE = os.path.join(config.HOME, "private.pem")


def ensure():
    """Returns the paths of the certificate and its key. ImportError without the `cryptography` package."""
    if os.path.isfile(CERTIFICATE) and os.path.isfile(PRIVATE):
        return CERTIFICATE, PRIVATE
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "reComfyUI")])
    now = datetime.datetime.now(datetime.timezone.utc)
    certificate = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
                   .serial_number(x509.random_serial_number())
                   .not_valid_before(now - datetime.timedelta(days=2))  # the friend's clock may be behind
                   .not_valid_after(now + datetime.timedelta(days=365 * 20))
                   .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
                   .sign(key, hashes.SHA256()))
    config.write_private(PRIVATE, key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                    serialization.NoEncryption()))
    config.write_private(CERTIFICATE, certificate.public_bytes(serialization.Encoding.PEM))
    return CERTIFICATE, PRIVATE
