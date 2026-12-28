//! A stand-in for the few parts of `ring` that a Blasto program calls. It lets
//! a program compile offline. `tests/apple.mjs` checks real signatures.
pub mod rand {
    pub struct SystemRandom;
    impl SystemRandom {
        pub fn new() -> Self {
            Self
        }
    }
}

pub mod digest {
    pub static SHA256: () = ();
    pub fn digest(_: &'static (), _: &[u8]) -> Vec<u8> {
        unimplemented!()
    }
}

pub mod signature {
    pub struct EcdsaSigningAlgorithm;
    pub static ECDSA_P256_SHA256_ASN1_SIGNING: EcdsaSigningAlgorithm = EcdsaSigningAlgorithm;
    pub static ECDSA_P256_SHA256_FIXED_SIGNING: EcdsaSigningAlgorithm = EcdsaSigningAlgorithm;
    pub struct EcdsaKeyPair;
    impl EcdsaKeyPair {
        pub fn from_pkcs8(
            _: &'static EcdsaSigningAlgorithm,
            _: &[u8],
            _: &super::rand::SystemRandom,
        ) -> Result<Self, ()> {
            unimplemented!()
        }
        pub fn sign(&self, _: &super::rand::SystemRandom, _: &[u8]) -> Result<Vec<u8>, ()> {
            unimplemented!()
        }
    }
}
